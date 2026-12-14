// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { workers } = vi.hoisted(() => ({
  workers: [] as { onmessage: (() => void) | null; postMessage: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn> }[],
}));

vi.mock('./metronome-timer.worker.ts?worker', () => ({
  default: class FakeWorker {
    public onmessage: (() => void) | null = null;
    public postMessage = vi.fn();
    public terminate = vi.fn();
    constructor() {
      workers.push(this);
    }
  },
}));

import {
  DEFAULT_METRONOME_SETTINGS,
  type MetronomeSettings,
} from '../core/rhythm/meters';
import { MetronomeEngine } from './metronome-engine';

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

interface RecordedOscillator {
  type: OscillatorType;
  frequency: { value: number };
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface RecordedBufferSource {
  buffer: unknown;
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface RecordedFilter {
  type: BiquadFilterType;
  frequency: { value: number };
  Q: { value: number };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface RecordedGain {
  gain: {
    value: number;
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    setTargetAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

let contexts: FakeAudioContext[] = [];
let resumeGate: Deferred<void> | null = null;

class FakeAudioContext {
  state: AudioContextState = 'suspended';
  sampleRate = 48000;
  currentTime = 0;
  outputLatency = 0;
  baseLatency = 0;
  closed = false;
  destination = {};

  oscillators: RecordedOscillator[] = [];
  bufferSources: RecordedBufferSource[] = [];
  filters: RecordedFilter[] = [];
  gains: RecordedGain[] = [];
  createBufferCalls = 0;

  constructor() {
    contexts.push(this);
  }

  async resume(): Promise<void> {
    if (resumeGate) await resumeGate.promise;
    this.state = 'running';
  }

  async close(): Promise<void> {
    this.closed = true;
    this.state = 'closed';
  }

  createGain(): RecordedGain {
    const gainParam = {
      value: 1,
      setValueAtTime: vi.fn((v: number) => {
        gainParam.value = v;
      }),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn((v: number) => {
        gainParam.value = v;
      }),
    };
    const node: RecordedGain = {
      gain: gainParam,
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.gains.push(node);
    return node;
  }

  createOscillator(): RecordedOscillator {
    const osc: RecordedOscillator = {
      type: 'sine',
      frequency: { value: 440 },
      onended: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.oscillators.push(osc);
    return osc;
  }

  createBiquadFilter(): RecordedFilter {
    const filter: RecordedFilter = {
      type: 'lowpass',
      frequency: { value: 350 },
      Q: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.filters.push(filter);
    return filter;
  }

  createBuffer(channels: number, length: number, sampleRate: number) {
    this.createBufferCalls++;
    const data = new Float32Array(length);
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: () => data,
    };
  }

  createBufferSource(): RecordedBufferSource {
    const src: RecordedBufferSource = {
      buffer: null,
      onended: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.bufferSources.push(src);
    return src;
  }
}

const settings = (over: Partial<MetronomeSettings> = {}): MetronomeSettings => ({
  ...DEFAULT_METRONOME_SETTINGS,
  ...over,
});

beforeEach(() => {
  contexts = [];
  workers.length = 0;
  resumeGate = null;
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MetronomeEngine (Spec 017, etapa 1)', () => {
  it('impide la carrera al iniciar con doble start() rápido (crea un solo AudioContext)', async () => {
    const engine = new MetronomeEngine(settings());
    resumeGate = deferred<void>();

    const first = engine.start();
    const second = engine.start();
    expect(second).toBe(first);
    expect(engine.isRunning()).toBe(false);

    resumeGate.resolve();
    await Promise.all([first, second]);

    expect(contexts).toHaveLength(1);
    expect(engine.isRunning()).toBe(true);
    await engine.stop();
    expect(contexts[0]!.closed).toBe(true);
    engine.dispose();
  });

  it('stop() durante starting aborta y cierra el AudioContext cuando termina resume()', async () => {
    const runningChanges: boolean[] = [];
    const engine = new MetronomeEngine(settings(), {
      onRunningChange: (v) => runningChanges.push(v),
    });

    resumeGate = deferred<void>();
    const starting = engine.start();
    expect(contexts).toHaveLength(1);

    await engine.stop();
    resumeGate.resolve();
    await starting;

    expect(engine.isRunning()).toBe(false);
    expect(contexts[0]!.closed).toBe(true);
    expect(runningChanges).not.toContain(true);

    // Se puede volver a arrancar limpiamente después de cancelar.
    resumeGate = null;
    await engine.start();
    expect(engine.isRunning()).toBe(true);
    expect(contexts).toHaveLength(2);
    await engine.stop();
    engine.dispose();
  });

  it('sintetiza los 4 timbres en los 4 niveles sin errores y preasigna el buffer de madera', async () => {
    const base74 = {
      numerator: 7,
      denominator: 4 as const,
      grouping: [4, 3],
      accents: ['strong', 'normal', 'normal', 'normal', 'group', 'normal', 'normal'] as const,
      subdivision: 'eighths' as const,
      bpm: 300, // 0.1 s por corchea; 14 clics en 1.4 s cubren accent, group, beat y subdivision
    };

    const advanceFullBar = (ctx: FakeAudioContext) => {
      const worker = workers.at(-1)!;
      for (let t = 0.1; t <= 1.35; t += 0.1) {
        ctx.currentTime = t;
        worker.onmessage?.();
      }
    };

    const classicEngine = new MetronomeEngine(settings({ ...base74, sound: 'classic' }));
    await classicEngine.start();
    const classicCtx = contexts.at(-1)!;
    advanceFullBar(classicCtx);
    expect(classicCtx.oscillators).toHaveLength(14);
    expect(classicCtx.oscillators.every((o) => o.type === 'triangle')).toBe(true);
    await classicEngine.stop();
    classicEngine.dispose();

    const beepEngine = new MetronomeEngine(settings({ ...base74, sound: 'beep' }));
    await beepEngine.start();
    const beepCtx = contexts.at(-1)!;
    advanceFullBar(beepCtx);
    expect(beepCtx.oscillators).toHaveLength(14);
    expect(beepCtx.oscillators.every((o) => o.type === 'sine')).toBe(true);
    await beepEngine.stop();
    beepEngine.dispose();

    const cowbellEngine = new MetronomeEngine(settings({ ...base74, sound: 'cowbell' }));
    await cowbellEngine.start();
    const cowbellCtx = contexts.at(-1)!;
    advanceFullBar(cowbellCtx);
    expect(cowbellCtx.oscillators).toHaveLength(28); // 2 osciladores por cada clic
    expect(cowbellCtx.oscillators.every((o) => o.type === 'square')).toBe(true);
    expect(cowbellCtx.filters.filter((f) => f.type === 'bandpass')).toHaveLength(14);
    await cowbellEngine.stop();
    cowbellEngine.dispose();

    const woodEngine = new MetronomeEngine(settings({ ...base74, sound: 'wood' }));
    await woodEngine.start();
    const woodCtx = contexts.at(-1)!;
    advanceFullBar(woodCtx);
    expect(woodCtx.createBufferCalls).toBe(1);
    expect(woodCtx.bufferSources).toHaveLength(14);
    expect(woodCtx.filters.filter((f) => f.type === 'bandpass')).toHaveLength(14);
    const firstBuf = woodCtx.bufferSources[0]!.buffer;
    expect(woodCtx.bufferSources.every((s) => s.buffer === firstBuf)).toBe(true);
    await woodEngine.stop();
    woodEngine.dispose();
  });

  it('aplica el volumen maestro en el arranque y en vivo al actualizar preferencias', async () => {
    const engine = new MetronomeEngine(settings({ volume: 60 }));
    await engine.start();
    const ctx = contexts[0]!;
    const masterGain = ctx.gains[0]!;
    expect(masterGain.gain.value).toBeCloseTo(0.6, 5);

    engine.updateSettings(settings({ volume: 35 }));
    expect(masterGain.gain.value).toBeCloseTo(0.35, 5);

    await engine.stop();
    engine.dispose();
  });

  it('pulso en silencio y compás mudo omiten audio pero emiten eventos visuales', async () => {
    const engine = new MetronomeEngine(
      settings({
        numerator: 2,
        denominator: 4,
        bpm: 300, // 0.2 s por pulso: t=0.08 (< lookahead 0.12)
        accents: ['mute', 'normal'],
      })
    );
    await engine.start();
    const ctx = contexts[0]!;
    expect(ctx.oscillators).toHaveLength(0);

    ctx.currentTime = 0.09;
    const visual = engine.getVisualClick();
    expect(visual).not.toBeNull();
    expect(visual?.pulseIndex).toBe(0);
    expect(visual?.audible).toBe(false);
    await engine.stop();
    engine.dispose();

    // Compás mudo: playBars=1, muteBars=1 en 1/4 a 300 BPM (t=0.08 bar0 suena, t=0.28 bar1 mudo)
    const gapEngine = new MetronomeEngine(
      settings({
        numerator: 1,
        denominator: 4,
        bpm: 300,
        accents: ['strong'],
        gap: { enabled: true, playBars: 1, muteBars: 1 },
      })
    );
    await gapEngine.start();
    const gapCtx = contexts.at(-1)!;
    const worker = workers.at(-1)!;
    expect(gapCtx.oscillators).toHaveLength(1);

    // Disparar tick en t=0.25 -> lookahead alcanza t=0.28 (bar 1 mudo)
    gapCtx.currentTime = 0.25;
    worker.onmessage?.();
    expect(gapCtx.oscillators).toHaveLength(1); // No creó oscilador en el compás mudo

    gapCtx.currentTime = 0.29;
    const bar1Visual = gapEngine.getVisualClick();
    expect(bar1Visual).toMatchObject({ barIndex: 1, audible: false, barMuted: true });

    await gapEngine.stop();
    gapEngine.dispose();
  });

  it('el oyente de Spec 036 recibe cada evento una sola vez, con el mismo time que el clic', async () => {
    const engine = new MetronomeEngine(
      settings({ numerator: 4, denominator: 4, bpm: 300, accents: ['strong', 'normal', 'mute', 'normal'] })
    );
    const seen: { time: number; pulseIndex: number; audible: boolean }[] = [];
    const onStop = vi.fn();
    engine.setClickListener({
      onClickScheduled: (click, ctx, destination, current) => {
        expect(destination).toBe(ctx.destination);
        expect(current.bpm).toBe(300);
        seen.push({ time: click.time, pulseIndex: click.pulseIndex, audible: click.audible });
      },
      onStop,
    });
    await engine.start();
    const ctx = contexts.at(-1)!;
    const worker = workers.at(-1)!;
    for (let t = 0.05; t <= 1.0; t += 0.05) {
      ctx.currentTime = t;
      worker.onmessage?.();
      worker.onmessage?.(); // dos tics seguidos no repiten eventos
    }
    const times = seen.map((s) => s.time);
    expect(new Set(times).size).toBe(times.length);
    expect(seen.length).toBeGreaterThanOrEqual(5);
    // El clic audible se programa exactamente en el mismo instante que recibe el oyente.
    const audibleTimes = seen.filter((s) => s.audible).map((s) => s.time);
    const oscStarts = ctx.oscillators.map((o) => (o.start as ReturnType<typeof vi.fn>).mock.calls[0]![0] as number);
    expect(oscStarts).toEqual(audibleTimes);
    // El pulso en silencio también llega (los acordes suenan aunque el clic calle).
    expect(seen.some((s) => s.pulseIndex === 2 && !s.audible)).toBe(true);

    await engine.stop();
    expect(onStop).toHaveBeenCalledTimes(1);
    // Al detenerse se quita el oyente: un nuevo arranque no lo llama.
    const before = seen.length;
    await engine.start();
    const ctx2 = contexts.at(-1)!;
    ctx2.currentTime = 0.3;
    workers.at(-1)!.onmessage?.();
    expect(seen.length).toBe(before);
    await engine.stop();
    engine.dispose();
  });

  it('setClickMuted silencia solo el clic audible sin cambiar el volumen guardado y se restablece al parar (Spec 036 §7)', async () => {
    const base = settings({ numerator: 4, denominator: 4, bpm: 300, volume: 60 });
    const engine = new MetronomeEngine(base);
    const seen: number[] = [];
    engine.setClickListener({
      onClickScheduled: (click) => seen.push(click.time),
    });
    engine.setClickMuted(true);

    await engine.start();
    const ctx = contexts[0]!;
    const worker = workers[0]!;
    const masterGain = ctx.gains[0]!;
    expect(masterGain.gain.value).toBe(0);
    expect(ctx.oscillators).toHaveLength(0);

    ctx.currentTime = 0.25;
    worker.onmessage?.();
    expect(ctx.oscillators).toHaveLength(0);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(engine.getVisualClick()).not.toBeNull();

    // Cambiar el volumen del metrónomo mientras está silenciado no reabre el clic.
    engine.updateSettings(settings({ numerator: 4, denominator: 4, bpm: 300, volume: 80 }));
    expect(masterGain.gain.value).toBe(0);

    // Reactivar el clic en marcha restaura el volumen real y vuelve a crear osciladores.
    engine.setClickMuted(false);
    expect(masterGain.gain.value).toBeCloseTo(0.8, 5);
    ctx.currentTime = 0.45;
    worker.onmessage?.();
    expect(ctx.oscillators.length).toBeGreaterThanOrEqual(1);

    // Quitar el oyente en marcha también restablece clickMuted = false.
    engine.setClickMuted(true);
    expect(masterGain.gain.value).toBe(0);
    engine.setClickListener(null);
    expect(masterGain.gain.value).toBeCloseTo(0.8, 5);

    // Detener con el clic silenciado no deja el siguiente arranque mudo ni altera settings.volume.
    engine.setClickMuted(true);
    await engine.stop();
    await engine.start();
    const ctx2 = contexts.at(-1)!;
    expect(ctx2.gains[0]!.gain.value).toBeCloseTo(0.8, 5);
    expect(ctx2.oscillators.length).toBeGreaterThanOrEqual(1);

    await engine.stop();
    engine.dispose();
  });
});
