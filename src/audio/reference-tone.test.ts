// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioArbitrator } from '../shell/audio-arbitrator';
import {
  ReferenceToneEngine,
  STORAGE_A4_KEY,
  computePluckedStringHarmonics,
  loadConfiguredA4Hz,
} from './reference-tone';

interface CreatedOsc {
  type: OscillatorType;
  freqSet: Array<[number, number]>;
  startTimes: number[];
  stopTimes: number[];
  stopped: boolean;
  disconnected: boolean;
}

class FakeAudioContext {
  state: AudioContextState = 'running';
  currentTime = 1.0;
  sampleRate = 48000;
  destination = {};
  oscillators: CreatedOsc[] = [];
  allNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
  closeCalls = 0;

  createOscillator() {
    const rec: CreatedOsc = {
      type: 'sine',
      freqSet: [],
      startTimes: [],
      stopTimes: [],
      stopped: false,
      disconnected: false,
    };
    this.oscillators.push(rec);
    const osc = {
      set type(t: OscillatorType) {
        rec.type = t;
      },
      get type() {
        return rec.type;
      },
      frequency: {
        setValueAtTime: (val: number, when: number) => {
          rec.freqSet.push([val, when]);
        },
      },
      connect: vi.fn(),
      disconnect: vi.fn(() => {
        rec.disconnected = true;
      }),
      start: vi.fn((when = 0) => {
        rec.startTimes.push(when);
      }),
      stop: vi.fn((when?: number) => {
        if (when !== undefined) rec.stopTimes.push(when);
        else rec.stopped = true;
      }),
    };
    this.allNodes.push(osc);
    return osc;
  }

  createGain() {
    const node = {
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.allNodes.push(node);
    return node;
  }

  createBiquadFilter() {
    const node = {
      type: 'lowpass',
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.allNodes.push(node);
    return node;
  }

  resume = vi.fn(async () => {
    this.state = 'running';
  });

  close = vi.fn(async () => {
    this.closeCalls++;
    this.state = 'closed';
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Tono de referencia audible y exclusión en AudioArbitrator (Spec 012)', () => {
  it('calcula frecuencias exactas según A4 (432, 440 y 442 Hz)', () => {
    const a4_432 = computePluckedStringHarmonics(69, 432);
    const a4_440 = computePluckedStringHarmonics(69, 440);
    const a4_442 = computePluckedStringHarmonics(69, 442);

    expect(a4_432.fundamentalHz).toBeCloseTo(432, 6);
    expect(a4_440.fundamentalHz).toBeCloseTo(440, 6);
    expect(a4_442.fundamentalHz).toBeCloseTo(442, 6);
    expect(a4_440.partials[1]?.freqHz).toBeCloseTo(880, 6);
  });

  it('garantiza exclusión mutua bidireccional entre el tono guía y el micrófono en AudioArbitrator', async () => {
    const arb = new AudioArbitrator({ onBusyChange: () => {} });
    const stopTuner = vi.fn();
    const stopTone = vi.fn();

    arb.register('tuner', { stop: stopTuner });
    arb.register('tone', { stop: stopTone });

    // Con el micrófono activo, iniciar tono detiene el micrófono
    arb.setActive('tuner', true);
    await arb.acquire('tone');
    expect(stopTuner).toHaveBeenCalledTimes(1);

    // Con el tono activo, activar el micrófono detiene el tono de referencia
    arb.setActive('tone', true);
    arb.stopConflictsSync('tuner');
    expect(stopTone).toHaveBeenCalledTimes(1);
  });

  it('playChord respeta el micrófono activo (no suena si el afinador está escuchando)', async () => {
    const arb = new AudioArbitrator({ onBusyChange: () => {} });
    const stopTuner = vi.fn();
    arb.register('tuner', { stop: stopTuner });
    arb.setActive('tuner', true);

    const engine = new ReferenceToneEngine(arb);
    await engine.playChord([48, 52, 55, 59], 440);
    expect(stopTuner).not.toHaveBeenCalled();
    expect(arb.isActive('tuner')).toBe(true);
    expect(arb.isActive('tone')).toBe(false);
    engine.dispose();
  });

  it('playSequence toca las notas una tras otra y no suena con el afinador escuchando (Spec 040)', async () => {
    vi.useFakeTimers();
    try {
      const ctx = new FakeAudioContext();
      vi.stubGlobal('window', { AudioContext: function MockCtx() { return ctx; } });
      const arb = new AudioArbitrator({ onBusyChange: () => {} });
      const engine = new ReferenceToneEngine(arb);

      expect(await engine.playSequence([57, 60, 62], 440, { noteMs: 250, durationSec: 0.4 })).toBe(true);
      expect(ctx.oscillators).toHaveLength(12);
      expect(ctx.oscillators[0]?.startTimes[0]).toBeCloseTo(1.0, 5);
      expect(ctx.oscillators[4]?.startTimes[0]).toBeCloseTo(1.25, 5);
      expect(ctx.oscillators[8]?.startTimes[0]).toBeCloseTo(1.5, 5);
      expect(arb.isActive('tone')).toBe(true);
      vi.advanceTimersByTime(1000);
      expect(arb.isActive('tone')).toBe(false);

      arb.register('tuner', { stop: vi.fn() });
      arb.setActive('tuner', true);
      ctx.oscillators = [];
      expect(await engine.playSequence([57, 60], 440)).toBe(false);
      expect(ctx.oscillators).toHaveLength(0);
      engine.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('playTimeline programa cada nota en currentTime + atSec y stop() cancela todo (Spec 034)', async () => {
    vi.useFakeTimers();
    try {
      const ctx = new FakeAudioContext();
      vi.stubGlobal('window', { AudioContext: function MockCtx() { return ctx; } });
      const arb = new AudioArbitrator({ onBusyChange: () => {} });
      const engine = new ReferenceToneEngine(arb);

      const played = await engine.playTimeline(
        [
          { midi: 50, atSec: 0, durationSec: 0.5 },
          { midi: 52, atSec: 0.34, durationSec: 0.5 },
          { midi: 53, atSec: 0.68, durationSec: 0.5 },
        ],
        440
      );
      expect(played).toBe(true);
      expect(ctx.oscillators.map((o) => o.startTimes[0])).toEqual(
        [1, 1, 1, 1, 1.34, 1.34, 1.34, 1.34, 1.68, 1.68, 1.68, 1.68].map((t) => expect.closeTo(t, 5))
      );
      expect(arb.isActive('tone')).toBe(true);

      engine.stop();
      expect(ctx.oscillators.every((o) => o.stopped && o.disconnected)).toBe(true);
      expect(arb.isActive('tone')).toBe(false);
      engine.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('crea los 4 armónicos de cuerda pulsada y cancela todos los nodos del tono anterior al reproducir otro (Spec 022 §2.2)', async () => {
    vi.useFakeTimers();
    try {
      const ctx = new FakeAudioContext();
      vi.stubGlobal('window', { AudioContext: function MockCtx() { return ctx; } });
      const arb = new AudioArbitrator({ onBusyChange: () => {} });
      const engine = new ReferenceToneEngine(arb);

      // La4 (MIDI 69) con A4=440 Hz → 440, 880, 1320 y 1760 Hz
      await engine.play(69, 440, 1.0);
      expect(ctx.oscillators).toHaveLength(4);
      expect(ctx.oscillators.map((o) => o.type)).toEqual(['triangle', 'sine', 'sine', 'sine']);
      expect(ctx.oscillators.map((o) => o.freqSet[0]?.[0])).toEqual([440, 880, 1320, 1760]);
      expect(arb.isActive('tone')).toBe(true);

      const firstOscs = [...ctx.oscillators];
      const firstNodes = [...ctx.allNodes];

      // Al tocar una nueva nota mientras suena la anterior, debe cancelar todos los nodos previos
      await engine.play(64, 440, 1.0);
      for (const osc of firstOscs) {
        expect(osc.stopped).toBe(true);
        expect(osc.disconnected).toBe(true);
      }
      for (const node of firstNodes) {
        expect(node.disconnect).toHaveBeenCalled();
      }
      expect(ctx.oscillators).toHaveLength(8);
      expect(ctx.oscillators.slice(4).map((o) => o.freqSet[0]?.[0])).toEqual([
        expect.closeTo(329.628, 2),
        expect.closeTo(659.255, 2),
        expect.closeTo(988.883, 2),
        expect.closeTo(1318.51, 2),
      ]);

      engine.dispose();
      expect(ctx.closeCalls).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('playChord escalona las notas por strumMs, omite armónicos por encima de Nyquist/0.45 y lee A4 configurado', async () => {
    vi.useFakeTimers();
    try {
      const ctx = new FakeAudioContext();
      ctx.sampleRate = 10000; // Nyquist guard 4500 Hz filtrará parciales agudos en MIDI 93 (A6=1760Hz)
      vi.stubGlobal('window', { AudioContext: function MockCtx() { return ctx; } });

      const arb = new AudioArbitrator({ onBusyChange: () => {} });
      const engine = new ReferenceToneEngine(arb);

      await engine.playChord([48, 52, 55], 440, { strumMs: 30, durationSec: 1.0 });
      expect(ctx.oscillators).toHaveLength(12);
      // Tres grupos con inicio escalonado: t=1.00, 1.03, 1.06 s
      expect(ctx.oscillators[0]?.startTimes[0]).toBeCloseTo(1.0, 5);
      expect(ctx.oscillators[4]?.startTimes[0]).toBeCloseTo(1.03, 5);
      expect(ctx.oscillators[8]?.startTimes[0]).toBeCloseTo(1.06, 5);

      // Con A6 (1760 Hz) a sampleRate 10000 Hz, solo parciales < 4500 Hz (1x=1760, 2x=3520) pasan
      ctx.oscillators = [];
      await engine.play(93, 440, 0.5);
      expect(ctx.oscillators.map((o) => o.freqSet[0]?.[0])).toEqual([1760, 3520]);

      engine.dispose();

      // Lectura segura de loadConfiguredA4Hz
      const store = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
      });
      expect(loadConfiguredA4Hz()).toBe(440);
      store.set(STORAGE_A4_KEY, '432');
      expect(loadConfiguredA4Hz()).toBe(432);
      store.set(STORAGE_A4_KEY, '999');
      expect(loadConfiguredA4Hz()).toBe(466);
      store.set(STORAGE_A4_KEY, 'no-valido');
      expect(loadConfiguredA4Hz()).toBe(440);
    } finally {
      vi.useRealTimers();
    }
  });

  it('no deja un rechazo sin capturar si dispose() cierra el AudioContext durante resume()', async () => {
    let rejectResume: ((reason?: unknown) => void) | null = null;
    const ctx = new FakeAudioContext();
    ctx.state = 'suspended';
    ctx.resume = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectResume = reject;
        })
    );
    ctx.close = vi.fn(async () => {
      ctx.closeCalls++;
      ctx.state = 'closed';
      rejectResume?.(new DOMException('Closed before resume completed', 'InvalidStateError'));
    });

    vi.stubGlobal('window', { AudioContext: function MockCtx() { return ctx; } });
    const arb = new AudioArbitrator({ onBusyChange: () => {} });
    const engine = new ReferenceToneEngine(arb);

    const pending = engine.playChord([48, 52, 55], 440);
    engine.dispose();
    await expect(pending).resolves.toBeUndefined();

    expect(ctx.closeCalls).toBe(1);
    expect(ctx.oscillators).toHaveLength(0);
    expect(arb.isActive('tone')).toBe(false);
  });
});
