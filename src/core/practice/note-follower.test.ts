// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DetectionController } from '../dsp/detection-controller';
import { ANALYSIS_HOP_SIZE, ANALYSIS_WINDOW_SIZE, AnalysisFrontEnd } from '../dsp/frontend';
import { MPMDetector } from '../dsp/mpm';
import { midiToFrequency } from '../music/notes';
import { NoteFollower, SILENCE_HINT_MS, WRONG_FRAMES } from './note-follower';

const FRAME_MS = 1000 / 47;

/** Toca notas sobre un seguidor: cada una dura `frames` lecturas. */
function player(follower: NoteFollower, a4 = 440) {
  let t = 0;
  const feed = (hz: number | null, frames: number) => {
    let changes = 0;
    for (let i = 0; i < frames; i++) {
      t += FRAME_MS;
      if (follower.push(hz, t)) changes++;
    }
    return changes;
  };
  return {
    play: (midi: number, frames = 12, cents = 0) => feed(midiToFrequency(midi, a4) * 2 ** (cents / 1200), frames),
    rest: (ms: number) => feed(null, Math.ceil(ms / FRAME_MS)),
    /** El micrófono se apaga: pasa el tiempo y no llega ninguna lectura. */
    micOff: (ms: number) => void (t += ms),
    skip: () => follower.skip(t),
  };
}

const AM = [57, 60, 62, 64]; // A3 C4 D4 E4

describe('NoteFollower (Spec 050 §2.3)', () => {
  it('avanza con cada nota correcta y termina con todas a la primera', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    for (const [i, midi] of AM.entries()) {
      expect(f.getProgress().index).toBe(i);
      expect(p.play(midi)).toBe(1); // un solo cambio por nota: React no se entera de cada lectura
    }
    expect(f.getProgress()).toMatchObject({ index: 4, finished: true, feedback: null });
    expect(f.getSummary()).toMatchObject({ notes: 4, firstTry: 4, skipped: 0 });
    expect(p.play(40)).toBe(0); // terminado: lo que suene después no cuenta
  });

  it('una lectura suelta no alcanza para avanzar ni para marcar un error', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(57, 1);
    p.rest(50);
    p.play(57, 1);
    p.play(61, WRONG_FRAMES - 1);
    p.play(63, WRONG_FRAMES - 1);
    expect(f.getProgress()).toMatchObject({ index: 0, feedback: null });
  });

  it('otra nota no avanza: dice cuál sonó y cuenta un solo error aunque se repita', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(57);
    p.play(59);
    expect(f.getProgress()).toMatchObject({ index: 1, feedback: { kind: 'wrong', heardMidi: 59 } });
    p.rest(300);
    expect(f.getProgress().feedback).toEqual({ kind: 'wrong', heardMidi: 59 }); // el aviso queda a la vista
    p.play(61);
    expect(f.getProgress().feedback).toEqual({ kind: 'wrong', heardMidi: 61 });
    p.play(60);
    expect(f.getProgress()).toMatchObject({ index: 2, feedback: null });
    p.play(62);
    p.play(64);
    expect(f.getSummary()).toMatchObject({ firstTry: 3, skipped: 0 });
    expect(f.getSummary().results.map((r) => r.missed)).toEqual([false, true, false, false]);
  });

  it('la nota anterior y la equivocada que siguen sonando no son un error', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(57);
    p.play(57, 40);
    expect(f.getProgress()).toMatchObject({ index: 1, feedback: null });
    p.play(59); // equivocada
    p.play(60);
    p.play(59, 20); // sigue sonando la equivocada
    expect(f.getProgress()).toMatchObject({ index: 2, feedback: null });
    p.play(62);
    p.play(59, 20); // una nota después ya no hay excusa
    expect(f.getProgress().feedback).toEqual({ kind: 'wrong', heardMidi: 59 });
  });

  it('la misma nota en otra octava avisa, no avanza y no cuenta como error', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(45);
    expect(f.getProgress()).toMatchObject({ index: 0, feedback: { kind: 'octave' } });
    p.play(57);
    expect(f.getSummary().results[0]).toMatchObject({ missed: false, skipped: false });
  });

  it('saltar anota la nota y no toma por error lo que estaba sonando', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(57);
    p.play(66, 3);
    p.skip();
    p.play(66, 20);
    expect(f.getProgress()).toMatchObject({ index: 2, feedback: null });
    p.play(62);
    p.play(64);
    p.skip(); // ya terminó: no hace nada
    expect(f.getSummary()).toMatchObject({ notes: 4, firstTry: 3, skipped: 1 });
  });

  it('avisa una vez tras 8 s sin oír nada y el aviso se va al volver a tocar', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    expect(p.rest(SILENCE_HINT_MS - 100)).toBe(0);
    expect(p.rest(3000)).toBe(1);
    expect(f.getProgress().feedback).toEqual({ kind: 'silent' });
    expect(p.play(57, 1)).toBe(1);
    expect(f.getProgress().feedback).toBeNull();
  });

  it('el tiempo corre desde la primera nota que se oye, no desde que se abre la pantalla', () => {
    const f = new NoteFollower([57, 60]);
    const p = player(f);
    p.rest(5000);
    p.play(57, 47);
    p.play(60, 47);
    expect(f.getSummary().ms).toBeGreaterThan(900);
    expect(f.getSummary().ms).toBeLessThan(1200);
  });

  it('con el micrófono apagado el tiempo no corre, tampoco al saltar una nota', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(57, 47);
    p.micOff(30_000);
    p.play(60, 47);
    p.micOff(20_000);
    p.skip();
    p.micOff(20_000);
    p.play(64, 47);
    const { ms, results } = f.getSummary();
    expect(ms).toBeGreaterThan(1500);
    expect(ms).toBeLessThan(2500);
    expect(Math.max(...results.map((r) => r.ms))).toBeLessThan(1200);
  });

  it('al volver el micrófono, los 8 s para «No te escucho» empiezan de cero', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(57);
    p.rest(6000);
    p.micOff(30_000);
    expect(p.rest(SILENCE_HINT_MS - 100)).toBe(0);
    expect(p.rest(200)).toBe(1);
    expect(f.getProgress().feedback).toEqual({ kind: 'silent' });
    p.micOff(30_000);
    expect(p.rest(100)).toBe(1); // el aviso viejo se va: recién vuelve a escuchar
    expect(f.getProgress().feedback).toBeNull();
  });

  it('usa el A4 elegido y avisa si la guitarra está corrida más de 25 cents en promedio', () => {
    const scale = [57, 60, 62, 64, 67, 69];
    const run = (cents: number, a4 = 440) => {
      const f = new NoteFollower(scale, a4);
      const p = player(f, a4);
      for (const midi of scale) p.play(midi, 12, cents);
      expect(f.getProgress().finished).toBe(true);
      return f.getProgress().outOfTune;
    };
    expect(run(0, 432)).toBe(false);
    expect(run(15)).toBe(false);
    expect(run(-35)).toBe(true);
    expect(run(35)).toBe(true);
  });

  it('empezar de nuevo borra todo', () => {
    const f = new NoteFollower(AM);
    const p = player(f);
    p.play(59);
    p.play(57);
    f.restart();
    expect(f.getProgress()).toEqual({ index: 0, finished: false, feedback: null, outOfTune: false });
    expect(f.getSummary()).toEqual({ notes: 4, firstTry: 0, skipped: 0, ms: 0, results: [] });
  });
});

const SR = 48000;

/** Cuerda sintetizada (8 armónicos que se apagan) por nota; la anterior sigue sonando `ringMs`. */
function renderScale(midis: readonly number[], noteMs: number, ringMs: number): Float32Array {
  const step = Math.round((noteMs / 1000) * SR);
  const out = new Float32Array(step * midis.length + SR / 2);
  midis.forEach((midi, i) => {
    const len = Math.min(step + Math.round((ringMs / 1000) * SR), out.length - i * step);
    const fade = 0.03 * SR;
    for (let k = 1; k <= 8; k++) {
      const w = (2 * Math.PI * midiToFrequency(midi) * k * Math.sqrt(1 + 6e-5 * k * k)) / SR;
      const gain = (0.15 * Math.abs(Math.sin(k * Math.PI * 0.2))) / k;
      const decay = Math.exp(-(1 + 0.3 * (k - 1)) / (1.2 * SR));
      let env = gain;
      for (let n = 0; n < len; n++) {
        out[i * step + n]! += env * Math.min(1, n / 96, (len - n) / fade) * Math.sin(w * n + k);
        env *= decay;
      }
    }
  });
  return out;
}

/** Mismo camino que `pitch-worklet.ts` en modo Cromático, sin el estabilizador del afinador. */
function follow(samples: Float32Array, follower: NoteFollower): void {
  const frontEnd = new AnalysisFrontEnd(SR);
  const detector = new MPMDetector(ANALYSIS_WINDOW_SIZE);
  const controller = new DetectionController();
  controller.setTarget(null);
  for (let i = 0; i < samples.length; i++) {
    if (!frontEnd.push(samples[i]!)) continue;
    const reading = detector.detect(frontEnd.frame, frontEnd.analysisRate, controller.options());
    controller.observe(reading, frontEnd.frame, ANALYSIS_HOP_SIZE);
    follower.push(reading.frequency, (i / SR) * 1000);
  }
}

describe('NoteFollower con el detector real (Spec 050 §5)', () => {
  // A pentatónica menor, trastes 5–8, subida y bajada: 23 notas.
  const up = [45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72];
  const scale = [...up, ...up.slice(0, -1).reverse()];

  for (const [noteMs, ringMs] of [[500, 0], [500, 250], [250, 0], [250, 150]] as const) {
    it(`sigue la escala entera a ${1000 / noteMs} notas por segundo${ringMs ? ' dejando sonar la anterior' : ''}, sin errores falsos`, () => {
      const f = new NoteFollower(scale);
      follow(renderScale(scale, noteMs, ringMs), f);
      expect(f.getProgress().finished).toBe(true);
      expect(f.getSummary()).toMatchObject({ notes: 23, firstTry: 23, skipped: 0 });
    });
  }

  it('marca la nota equivocada en su lugar y sigue al corregirla', () => {
    const f = new NoteFollower(scale);
    // La 5.ª nota sale un traste más arriba y después se toca bien.
    follow(renderScale([...scale.slice(0, 4), scale[4]! + 1, ...scale.slice(4)], 400, 0), f);
    expect(f.getProgress().finished).toBe(true);
    const missed = f.getSummary().results.flatMap((r, i) => (r.missed ? [i] : []));
    expect(missed).toEqual([4]);
  });
});
