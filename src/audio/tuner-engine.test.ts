// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./pitch-worklet.ts?worker&url', () => ({ default: 'pitch-worklet.js' }));

import {
  MIC_LOST_MESSAGE,
  TunerEngine,
  VOICE_FILTER_WARNING_MESSAGE,
  type AudioInputDiagnostics,
  type TunerEngineStatus,
} from './tuner-engine';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

class FakeTrack {
  stopped = false;
  readyState: MediaStreamTrackState = 'live';
  settings: MediaTrackSettings = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
  };
  private listeners = new Map<string, Set<EventListener>>();

  getSettings(): MediaTrackSettings {
    return this.settings;
  }

  addEventListener(type: string, fn: EventListener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: EventListener) {
    this.listeners.get(type)?.delete(fn);
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }

  emit(type: string) {
    if (type === 'ended') this.readyState = 'ended';
    for (const fn of Array.from(this.listeners.get(type) ?? [])) {
      fn(new Event(type));
    }
  }

  stop() {
    this.stopped = true;
    this.readyState = 'ended';
  }
}

class FakeStream {
  readonly tracks = [new FakeTrack()];
  getTracks() {
    return this.tracks;
  }
}

const fakeNode = () => ({ connect: vi.fn(), disconnect: vi.fn() });

let contexts: FakeAudioContext[] = [];
let addModuleGate: Deferred<void> | null = null;
let addModuleError: Error | null = null;

class FakeAudioContext {
  state: AudioContextState | 'interrupted' = 'running';
  sampleRate = 48000;
  closed = false;
  destination = {};
  private listeners = new Map<string, Set<EventListener>>();
  resumeImpl: (() => Promise<void>) | null = null;
  resumeCalls = 0;

  audioWorklet = {
    addModule: async () => {
      if (addModuleGate) await addModuleGate.promise;
      if (addModuleError) throw addModuleError;
    },
  };
  constructor() {
    contexts.push(this);
  }
  addEventListener(type: string, fn: EventListener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }
  removeEventListener(type: string, fn: EventListener) {
    this.listeners.get(type)?.delete(fn);
  }
  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
  emit(type: string) {
    for (const fn of Array.from(this.listeners.get(type) ?? [])) {
      fn(new Event(type));
    }
  }
  async resume() {
    this.resumeCalls++;
    if (this.resumeImpl) {
      await this.resumeImpl();
      return;
    }
    this.state = 'running';
  }
  async close() {
    this.closed = true;
    this.state = 'closed';
  }
  createMediaStreamSource() {
    return fakeNode();
  }
  createGain() {
    return { ...fakeNode(), gain: { value: 1 } };
  }
}

class FakeWorkletNode {
  port = { onmessage: null as unknown, postMessage: vi.fn() };
  connect = vi.fn();
  disconnect = vi.fn();
}

let streams: FakeStream[] = [];
let getUserMediaGate: Deferred<void> | null = null;

beforeEach(() => {
  contexts = [];
  streams = [];
  addModuleGate = null;
  addModuleError = null;
  getUserMediaGate = null;
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('AudioWorkletNode', FakeWorkletNode);
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: async () => {
        if (getUserMediaGate) await getUserMediaGate.promise;
        const stream = new FakeStream();
        streams.push(stream);
        return stream;
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function createEngine() {
  const statuses: TunerEngineStatus[] = [];
  const errors: string[] = [];
  const engine = new TunerEngine({
    onPitch: () => undefined,
    onStatusChange: (s) => statuses.push(s),
    onError: (m) => errors.push(m),
  });
  return { engine, statuses, errors };
}

describe('TunerEngine — arranque y detención robustos (Spec 006)', () => {
  it('un doble start() durante el arranque crea un único motor', async () => {
    const { engine } = createEngine();
    getUserMediaGate = deferred<void>();
    const first = engine.start();
    const second = engine.start();
    expect(second).toBe(first);
    getUserMediaGate.resolve();
    await Promise.all([first, second]);

    expect(engine.getStatus()).toBe('running');
    expect(streams).toHaveLength(1);
    expect(contexts).toHaveLength(1);

    await engine.stop();
    expect(engine.getStatus()).toBe('idle');
    expect(streams[0]!.tracks[0]!.stopped).toBe(true);
    expect(contexts[0]!.closed).toBe(true);
  });

  it('stop() durante el arranque libera el micrófono y el AudioContext adquiridos después', async () => {
    const { engine, statuses } = createEngine();
    addModuleGate = deferred<void>();
    const starting = engine.start();
    // Esperar a que el arranque llegue a addModule (micrófono y contexto ya adquiridos).
    await vi.waitFor(() => expect(contexts).toHaveLength(1));

    await engine.stop();
    addModuleGate.resolve();
    await starting;

    expect(engine.getStatus()).toBe('idle');
    expect(streams[0]!.tracks[0]!.stopped).toBe(true);
    expect(contexts[0]!.closed).toBe(true);
    expect(statuses).not.toContain('running');
  });

  it('si addModule falla, detiene las pistas y cierra el contexto', async () => {
    const { engine, errors } = createEngine();
    addModuleError = new Error('no se pudo cargar el worklet');
    await engine.start();

    expect(engine.getStatus()).toBe('idle');
    expect(streams[0]!.tracks[0]!.stopped).toBe(true);
    expect(contexts[0]!.closed).toBe(true);
    expect(errors[0]).toContain('no se pudo cargar el worklet');
  });

  it('se puede volver a arrancar después de una cancelación', async () => {
    const { engine } = createEngine();
    getUserMediaGate = deferred<void>();
    const cancelledStart = engine.start();
    await engine.stop();
    getUserMediaGate.resolve();
    await cancelledStart;
    // El stream que llegó tarde se liberó sin quedar asociado al motor.
    expect(streams[0]!.tracks[0]!.stopped).toBe(true);

    getUserMediaGate = null;
    await engine.start();
    expect(engine.getStatus()).toBe('running');
    expect(streams).toHaveLength(2);
    await engine.stop();
  });

  it('si la pista del micrófono emite ended, detiene el motor, libera recursos y muestra el aviso (Spec 021)', async () => {
    const stateChanges: Array<{ running: boolean; sampleRate: number | null }> = [];
    const errors: string[] = [];
    const engine = new TunerEngine({
      onPitch: () => undefined,
      onStateChange: (running, sampleRate) => stateChanges.push({ running, sampleRate }),
      onError: (m) => errors.push(m),
    });

    await engine.start();
    const track = streams[0]!.tracks[0]!;
    const ctx = contexts[0]!;
    expect(track.listenerCount('ended')).toBe(1);
    expect(ctx.listenerCount('statechange')).toBe(1);

    track.emit('ended');

    await vi.waitFor(() => expect(engine.getStatus()).toBe('idle'));
    expect(track.stopped).toBe(true);
    expect(ctx.closed).toBe(true);
    expect(track.listenerCount('ended')).toBe(0);
    expect(ctx.listenerCount('statechange')).toBe(0);
    expect(stateChanges[stateChanges.length - 1]).toEqual({ running: false, sampleRate: null });
    expect(errors).toEqual([MIC_LOST_MESSAGE]);
  });

  it('stop() manual quita los listeners sin disparar falsos avisos', async () => {
    const { engine, errors } = createEngine();
    await engine.start();
    const track = streams[0]!.tracks[0]!;
    const ctx = contexts[0]!;

    await engine.stop();
    expect(track.listenerCount('ended')).toBe(0);
    expect(ctx.listenerCount('statechange')).toBe(0);

    track.emit('ended');
    ctx.state = 'suspended';
    ctx.emit('statechange');
    expect(errors).toEqual([]);
  });

  it('si AudioContext queda interrumpido con la app visible, intenta resume() y si falla avisa y detiene', async () => {
    const { engine, errors } = createEngine();
    await engine.start();
    const ctx = contexts[0]!;

    // Caso 1: resume() logra recuperar el contexto sin cortar el afinador
    ctx.state = 'interrupted';
    ctx.emit('statechange');
    await vi.waitFor(() => expect(ctx.resumeCalls).toBe(1));
    expect(engine.getStatus()).toBe('running');
    expect(errors).toEqual([]);

    // Caso 2: resume() falla cuando otra app retiene el micrófono
    ctx.resumeImpl = async () => {
      throw new Error('interrumpido');
    };
    ctx.state = 'suspended';
    ctx.emit('statechange');

    await vi.waitFor(() => expect(engine.getStatus()).toBe('idle'));
    expect(ctx.closed).toBe(true);
    expect(errors).toEqual([MIC_LOST_MESSAGE]);
  });

  it('diagnostica los ajustes reales del micrófono y advierte si hay filtros de voz activos (Spec 026)', async () => {
    const diagnosticsLog: Array<AudioInputDiagnostics | null> = [];
    const engine = new TunerEngine({
      onPitch: () => undefined,
      onDiagnosticsChange: (d) => diagnosticsLog.push(d),
    });

    // Primero forzamos noiseSuppression = true antes de resolver getUserMedia
    getUserMediaGate = deferred<void>();
    const startP = engine.start();
    getUserMediaGate.resolve();
    await startP;

    // Con la configuración por defecto (todos false) no debe advertir
    expect(diagnosticsLog.at(-1)?.voiceFilterWarning).toBeNull();
    expect(diagnosticsLog.at(-1)?.sampleRate).toBe(48000);
    expect(diagnosticsLog.at(-1)?.decimation).toBe(1);
    await engine.stop();
    expect(diagnosticsLog.at(-1)).toBeNull();

    // Segundo arranque simulando navegador que impone noiseSuppression: true
    addModuleGate = deferred<void>();
    const secondP = engine.start();
    await vi.waitFor(() => expect(streams).toHaveLength(2));
    streams[1]!.tracks[0]!.settings = {
      echoCancellation: false,
      noiseSuppression: true,
      autoGainControl: false,
      channelCount: 1,
    };
    addModuleGate.resolve();
    await secondP;

    const activeDiag = engine.getDiagnostics();
    expect(activeDiag).not.toBeNull();
    expect(activeDiag!.activeVoiceFilters).toEqual(['noiseSuppression']);
    expect(activeDiag!.voiceFilterWarning).toBe(VOICE_FILTER_WARNING_MESSAGE);
    expect(diagnosticsLog.at(-1)).toEqual(activeDiag);

    await engine.stop();
  });

  it('guarda la serie reciente en un buffer circular preasignado sin crecer en memoria (Spec 026)', async () => {
    const worklets: FakeWorkletNode[] = [];
    class CapturingWorkletNode extends FakeWorkletNode {
      constructor() {
        super();
        worklets.push(this);
      }
    }
    vi.stubGlobal('AudioWorkletNode', CapturingWorkletNode);

    const engine = new TunerEngine({ onPitch: () => undefined });
    await engine.start();
    const ring = engine.getPitchHistory();
    const portHandler = worklets[0]!.port.onmessage as ((ev: MessageEvent) => void) | null;
    expect(portHandler).not.toBeNull();

    for (let i = 0; i < 300; i++) {
      portHandler!({
        data: { frequency: 82.41, clarity: 0.96, rms: 0.08 },
      } as MessageEvent);
    }

    expect(ring.capacity).toBe(256);
    expect(ring.length).toBe(256);

    await engine.stop();
    expect(ring.length).toBe(0);
  });

  it('envía las cuerdas del modo Cuerdas al arrancar, las quita al cambiar de modo y respeta narrowRange (Spec 044)', async () => {
    const worklets: FakeWorkletNode[] = [];
    class CapturingWorkletNode extends FakeWorkletNode {
      constructor() {
        super();
        worklets.push(this);
      }
    }
    vi.stubGlobal('AudioWorkletNode', CapturingWorkletNode);

    const readings: (number | null)[] = [];
    const engine = new TunerEngine({ onPitch: (r) => readings.push(r.frequency) });
    engine.setTargetFrequency(null, true);
    engine.setStringFrequencies([82.41, 110, 146.83]);
    await engine.start();
    const port = worklets[0]!.port;
    expect(port.postMessage).toHaveBeenLastCalledWith({ type: 'set-strings', stringsHz: [82.41, 110, 146.83] });

    // Claridad 0,70: solo pasa si el detector buscó alrededor de una cuerda reconocida.
    const handler = port.onmessage as (ev: MessageEvent) => void;
    handler({ data: { frequency: 110, clarity: 0.7, rms: 0.01, narrowRange: false } } as MessageEvent);
    expect(readings.at(-1)).toBeNull();
    handler({ data: { frequency: 110, clarity: 0.7, rms: 0.01, narrowRange: true } } as MessageEvent);
    expect(readings.at(-1)).toBeCloseTo(110, 6);

    engine.setTargetFrequency(null, true);
    expect(port.postMessage).toHaveBeenLastCalledWith({ type: 'set-target', targetHz: null });
    await engine.stop();
    port.postMessage.mockClear();
    await engine.start();
    const restarted = worklets.at(-1)!.port;
    expect(restarted.postMessage).not.toHaveBeenCalled();
    await engine.stop();
  });
});

describe('TunerEngine — lectura sin suavizar (Spec 050)', () => {
  it('onRawPitch recibe cada lectura del detector tal cual, sin cambiar lo que recibe onPitch', async () => {
    const readings = [
      { frequency: 110, clarity: 0.95, rms: 0.05, narrowRange: false },
      { frequency: 220, clarity: 0.95, rms: 0.05, narrowRange: false },
      { frequency: null, clarity: 0, rms: 0, narrowRange: false },
    ];
    let clock = 0;
    vi.stubGlobal('performance', { now: () => clock });
    const run = async (onRawPitch?: (frequency: number | null, nowMs: number) => void) => {
      const nodes: FakeWorkletNode[] = [];
      vi.stubGlobal(
        'AudioWorkletNode',
        class extends FakeWorkletNode {
          constructor() {
            super();
            nodes.push(this);
          }
        }
      );
      const smoothed: (number | null)[] = [];
      const engine = new TunerEngine({ onPitch: (r) => smoothed.push(r.frequency), onRawPitch });
      await engine.start();
      clock = 0;
      for (const data of readings) {
        clock += 21;
        (nodes[0]!.port.onmessage as (e: { data: unknown }) => void)({ data });
      }
      await engine.stop();
      return smoothed;
    };

    const raw: [number | null, number][] = [];
    const withRaw = await run((frequency, nowMs) => raw.push([frequency, nowMs]));
    expect(raw).toEqual([
      [110, 21],
      [220, 42],
      [null, 63],
    ]);
    expect(await run()).toEqual(withRaw);
  });
});
