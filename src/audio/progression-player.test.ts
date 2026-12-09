// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_METRONOME_SETTINGS,
  MetronomeTimeline,
  type MetronomeSettings,
} from '../core/rhythm/meters';
import { ProgressionPlayer, STRUM_STEP_S, type PlayerProgram } from './progression-player';

interface Started {
  readonly freq: number;
  readonly at: number;
}

/** AudioContext mínimo: registra cuándo arranca cada oscilador fundamental. */
class FakeCtx {
  currentTime = 0;
  sampleRate = 48000;
  outputLatency = 0;
  baseLatency = 0;
  destination = { connect() {}, disconnect() {} };
  started: Started[] = [];
  gains = 0;

  private param() {
    return {
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
    };
  }

  createGain() {
    this.gains++;
    return { gain: this.param(), connect() {}, disconnect() {} };
  }

  createBiquadFilter() {
    return { type: 'lowpass', frequency: this.param(), connect() {}, disconnect() {} };
  }

  createOscillator() {
    let freq = 0;
    const started = this.started;
    return {
      type: 'sine',
      frequency: { setValueAtTime: (v: number) => (freq = v) },
      onended: null,
      connect() {},
      disconnect() {},
      start(at: number) {
        started.push({ freq, at });
      },
      stop() {},
    };
  }
}

const settings = (over: Partial<MetronomeSettings> = {}): MetronomeSettings => ({
  ...DEFAULT_METRONOME_SETTINGS,
  bpm: 120,
  ...over,
});

// Un oscilador por parcial: para seguir cada nota se mira el que suena en su frecuencia fundamental.
const C = [48, 52, 55];
const G = [43, 47, 50];
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const isFundamentalOf = (midis: readonly number[]) => (s: Started) =>
  midis.some((m) => Math.abs(s.freq - midiHz(m)) < 0.01);

function drive(player: ProgressionPlayer, ctx: FakeCtx, s: MetronomeSettings, until: number, timeline?: MetronomeTimeline) {
  const tl = timeline ?? new MetronomeTimeline(s, 0);
  for (const click of tl.collectUntil(until)) {
    player.onClickScheduled(click, ctx as unknown as AudioContext, ctx.destination as unknown as AudioNode, s);
  }
  return tl;
}

describe('ProgressionPlayer (Spec 036 §2.3)', () => {
  it('programa un golpe en click.time de cada pulso, rasgueado cada 30 ms', () => {
    const player = new ProgressionPlayer();
    const program: PlayerProgram = { chips: [{ midis: C, bars: 1 }, { midis: G, bars: 1 }], strum: 'pulse' };
    player.setProgram(program);
    player.activate();
    const ctx = new FakeCtx();
    const s = settings();
    drive(player, ctx, s, 2.0); // 2 compases de 4/4 a 120: pulsos cada 0,5 s

    const rootAt = (m: number) => ctx.started.filter((x) => Math.abs(x.freq - midiHz(m)) < 0.01).map((x) => x.at);
    expect(rootAt(48)).toEqual([0, 0.5, 1, 1.5]); // compás 0: C en cada pulso
    expect(rootAt(55)[0]).toBeCloseTo(2 * STRUM_STEP_S, 9); // la 3.ª cuerda del golpe, 60 ms después
    expect(ctx.started.filter(isFundamentalOf(G))).toHaveLength(0); // G recién en el compás 1 (t = 2)
  });

  it('empieza en el próximo compás y aplica una lista nueva desde el compás siguiente', () => {
    const player = new ProgressionPlayer();
    player.setProgram({ chips: [{ midis: C, bars: 1 }], strum: 'bar' });
    const ctx = new FakeCtx();
    const s = settings();
    const tl = new MetronomeTimeline(s, 0);
    // Pulsos 1 y 2 del compás 0 pasan sin acompañar; se activa a mitad de compás.
    drive(player, ctx, s, 0.6, tl);
    player.activate();
    drive(player, ctx, s, 1.9, tl);
    expect(ctx.started).toHaveLength(0);

    drive(player, ctx, s, 2.1, tl); // compás 1 (t = 2): golpe de C
    const rootAt = (m: number) => ctx.started.filter((x) => Math.abs(x.freq - midiHz(m)) < 0.01).map((x) => x.at);
    expect(rootAt(48)).toEqual([2]);

    // Cambio a mitad del compás 1: sigue C hasta el compás 2, donde entra G.
    player.setProgram({ chips: [{ midis: G, bars: 1 }], strum: 'bar' });
    drive(player, ctx, s, 6.1, tl);
    expect(rootAt(48)).toEqual([2]);
    expect(rootAt(43)).toEqual([4, 6]);
  });

  it('acordes de ½ compás golpean en la segunda mitad y la posición marca la ficha y el compás', () => {
    const player = new ProgressionPlayer();
    player.setProgram({
      chips: [{ midis: C, bars: 0.5 }, { midis: G, bars: 0.5 }, { midis: [45, 49, 52], bars: 2 }],
      strum: 'bar',
    });
    player.activate();
    const ctx = new FakeCtx();
    const s = settings({ numerator: 3, denominator: 4, accents: [] });
    drive(player, ctx, s, 4.4); // 3/4 a 120: compás = 1,5 s
    const rootAt = (m: number) => ctx.started.filter((x) => Math.abs(x.freq - midiHz(m)) < 0.01).map((x) => x.at);
    expect(rootAt(48)).toEqual([0]);
    expect(rootAt(43)).toEqual([1]); // segunda mitad del 3/4 = pulso 3 (t = 1,0)
    expect(rootAt(45)).toEqual([1.5, 3]);

    ctx.currentTime = 1.2;
    expect(player.getPosition()).toMatchObject({ chipIndex: 1, bar: 1, totalBars: 3 });
    ctx.currentTime = 3.1;
    expect(player.getPosition()).toMatchObject({ chipIndex: 2, bar: 3, totalBars: 3 });
  });

  it('abajo–arriba en corcheas de 6/8 y compás mudo del metrónomo sin acordes', () => {
    const player = new ProgressionPlayer();
    player.setProgram({ chips: [{ midis: C, bars: 1 }], strum: 'eighths' });
    player.activate();
    const ctx = new FakeCtx();
    const s = settings({
      numerator: 6,
      denominator: 8,
      accents: [],
      bpm: 60, // negra con puntillo = 1 s: corcheas cada 1/3 s
      gap: { enabled: true, playBars: 1, muteBars: 1 },
    });
    drive(player, ctx, s, 3.9);
    const roots = ctx.started.filter((x) => Math.abs(x.freq - midiHz(48)) < 0.01).map((x) => Number(x.at.toFixed(3)));
    // Golpes hacia abajo: la fundamental es la primera; hacia arriba, la última (+2 × 30 ms).
    expect(roots).toEqual([0, 0.393, 0.667, 1.06, 1.333, 1.727]);
    // Compás 1 (t = 2..4) mudo: nada.
    expect(ctx.started.every((x) => x.at < 2)).toBe(true);
  });

  it('onStop deja de acompañar y avisa a la interfaz', () => {
    const player = new ProgressionPlayer();
    let calls = 0;
    const off = player.subscribe(() => calls++);
    player.activate();
    expect(player.isActive()).toBe(true);
    player.onStop();
    expect(player.isActive()).toBe(false);
    expect(calls).toBe(2);
    off();
  });
});
