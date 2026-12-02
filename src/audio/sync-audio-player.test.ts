// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./wsola.worklet.ts?worker&url', () => ({ default: 'wsola.worklet.js' }));

import { audioArbitrator } from '../shell/audio-arbitrator';
import { SyncAudioPlayer } from './sync-audio-player';

interface PostedMessage {
  type: string;
  speed?: number;
  timeSec?: number;
  samples?: Float32Array;
  sourceSampleRate?: number;
}

class FakeWorkletNode {
  static instances: FakeWorkletNode[] = [];
  posted: PostedMessage[] = [];
  port = {
    onmessage: null as ((ev: MessageEvent<{ type: string; timeSec?: number }>) => void) | null,
    postMessage: (msg: PostedMessage) => {
      this.posted.push(msg);
    },
  };
  connect = vi.fn();
  disconnect = vi.fn();
  constructor() {
    FakeWorkletNode.instances.push(this);
  }
  emitMessage(data: { type: string; timeSec?: number }) {
    this.port.onmessage?.({ data } as MessageEvent<{ type: string; timeSec?: number }>);
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = 'running';
  gainNode = {
    gain: { value: 1 },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  audioWorklet = {
    addModule: vi.fn(async () => {}),
  };
  destination = {};
  decodeBuffer = {
    length: 4,
    sampleRate: 44100,
    duration: 2.5,
    numberOfChannels: 2,
    getChannelData: (ch: number) =>
      ch === 0
        ? new Float32Array([0.2, 0.4, -0.2, 0.0])
        : new Float32Array([0.6, 0.0, -0.6, 0.8]),
  };
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createGain() {
    return this.gainNode;
  }
  decodeAudioData = vi.fn(async () => this.decodeBuffer);
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  close = vi.fn(async () => {
    this.state = 'closed';
  });
}

describe('SyncAudioPlayer y WsolaWorkletProcessor (Spec 014 / Spec 022 §2.2)', () => {
  beforeEach(() => {
    FakeWorkletNode.instances = [];
    FakeAudioContext.instances = [];
    audioArbitrator.setActive('tabs', false);
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    vi.stubGlobal('AudioWorkletNode', FakeWorkletNode);
  });

  afterEach(() => {
    audioArbitrator.setActive('tabs', false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodifica a mono, acota la velocidad entre 15 % y 150 % y conserva la posición al cambiar velocidad', async () => {
    const positions: number[] = [];
    const onEnded = vi.fn();
    const player = new SyncAudioPlayer({
      onPosition: (t) => positions.push(t),
      onEnded,
    });

    // No reproduce antes de cargar audio
    await player.play();
    expect(player.isPlaying()).toBe(false);

    const info = await player.loadAudioBytes(new Uint8Array([1, 2, 3, 4]), 'pista.wav');
    expect(info.fileName).toBe('pista.wav');
    expect(info.sampleRate).toBe(44100);
    expect(Array.from(info.monoSamples)).toEqual([
      expect.closeTo(0.4, 5),
      expect.closeTo(0.2, 5),
      expect.closeTo(-0.4, 5),
      expect.closeTo(0.4, 5),
    ]);
    expect(player.getInfo()).toBe(info);

    const worklet = FakeWorkletNode.instances[0]!;
    expect(worklet.posted[0]?.type).toBe('load');

    await player.play();
    expect(player.isPlaying()).toBe(true);
    expect(audioArbitrator.isActive('tabs')).toBe(true);

    // El worklet reporta posición actual a 2.5 s
    worklet.emitMessage({ type: 'position', timeSec: 2.5 });
    expect(positions).toEqual([2.5]);

    // Rango de velocidad 15–150 % y cero reinicio de posición al cambiar de velocidad
    player.setSpeed(0.05);
    player.setSpeed(2.5);
    player.setSpeed(0.5);
    const speedMsgs = worklet.posted.filter((m) => m.type === 'set-speed').map((m) => m.speed);
    expect(speedMsgs).toEqual([1.0, 0.15, 1.5, 0.5]);
    expect(worklet.posted.some((m) => m.type === 'seek')).toBe(false);

    // Siguiente reporte del worklet continúa desde 2.75 s sin saltar a 0
    worklet.emitMessage({ type: 'position', timeSec: 2.75 });
    expect(positions).toEqual([2.5, 2.75]);

    player.seek(4.2);
    expect(worklet.posted.at(-1)).toEqual({ type: 'seek', timeSec: 4.2 });

    player.setVolume(-1);
    expect(FakeAudioContext.instances[0]!.gainNode.gain.value).toBe(0);
    player.setVolume(2);
    expect(FakeAudioContext.instances[0]!.gainNode.gain.value).toBe(1.2);

    worklet.emitMessage({ type: 'ended' });
    expect(player.isPlaying()).toBe(false);
    expect(onEnded).toHaveBeenCalledTimes(1);

    player.pause();
    expect(audioArbitrator.isActive('tabs')).toBe(false);

    player.dispose();
    expect(FakeAudioContext.instances[0]!.close).toHaveBeenCalledTimes(1);
  });

  it('el AudioWorklet WSOLA avanza de forma monótona al cambiar velocidad en mitad de la pista', async () => {
    vi.resetModules();
    let registeredCtor:
      | (new () => {
          port: {
            onmessage: ((ev: MessageEvent<unknown>) => void) | null;
          };
          process: (inputs: Float32Array[][], outputs: Float32Array[][]) => boolean;
        })
      | null = null;

    const posted: Array<{ type: string; timeSec?: number }> = [];
    class BaseWorkletProcessor {
      readonly port = {
        onmessage: null as ((ev: MessageEvent<unknown>) => void) | null,
        postMessage: (msg: { type: string; timeSec?: number }) => {
          posted.push(msg);
        },
      };
    }

    vi.stubGlobal('AudioWorkletProcessor', BaseWorkletProcessor);
    vi.stubGlobal('sampleRate', 48000);
    vi.stubGlobal('registerProcessor', (_name: string, ctor: typeof registeredCtor) => {
      registeredCtor = ctor;
    });

    await import('./wsola.worklet');
    expect(registeredCtor).not.toBeNull();
    const proc = new registeredCtor!();

    // 3 segundos de señal limpia a 48 kHz
    const samples = new Float32Array(48000 * 3);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * 220 * i) / 48000);
    }

    proc.port.onmessage?.({
      data: { type: 'load', samples, sourceSampleRate: 48000 },
    } as MessageEvent<unknown>);
    proc.port.onmessage?.({ data: { type: 'play' } } as MessageEvent<unknown>);

    const out = new Float32Array(128);
    for (let i = 0; i < 36; i++) {
      proc.process([], [[out]]);
    }
    const posAt1x = posted.filter((m) => m.type === 'position').at(-1)?.timeSec ?? 0;
    expect(posAt1x).toBeGreaterThan(0);

    // Cambiar velocidad a 0.5x sin volver a 0 y avanzar
    proc.port.onmessage?.({
      data: { type: 'set-speed', speed: 0.5 },
    } as MessageEvent<unknown>);
    const beforeSlow = posted.length;
    for (let i = 0; i < 36; i++) {
      proc.process([], [[out]]);
    }
    const slowPositions = posted
      .slice(beforeSlow)
      .filter((m) => m.type === 'position')
      .map((m) => m.timeSec!);
    expect(slowPositions.length).toBeGreaterThan(0);
    expect(slowPositions[0]!).toBeGreaterThan(posAt1x);
    expect(Number.isFinite(slowPositions.at(-1)!)).toBe(true);
    // El avance en el tiempo fuente a 0.5x es aproximadamente la mitad que a 1.0x
    const deltaAt1x = posAt1x;
    const deltaAtHalf = slowPositions.at(-1)! - posAt1x;
    expect(deltaAtHalf).toBeLessThan(deltaAt1x * 0.75);

    // Acotar velocidad a 1.5x aunque se pida 3.0x y verificar monotonicidad tras seek
    proc.port.onmessage?.({ data: { type: 'seek', timeSec: 1.5 } } as MessageEvent<unknown>);
    proc.port.onmessage?.({
      data: { type: 'set-speed', speed: 3.0 },
    } as MessageEvent<unknown>);
    const beforeFast = posted.length;
    for (let i = 0; i < 20; i++) {
      proc.process([], [[out]]);
    }
    const fastPos = posted
      .slice(beforeFast)
      .find((m) => m.type === 'position')?.timeSec;
    expect(fastPos).toBeDefined();
    expect(fastPos!).toBeGreaterThan(1.5);
  });
});
