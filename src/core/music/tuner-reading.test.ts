// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { INITIAL_TUNER_ANNOUNCEMENT, formatTunerAnnouncement, stepTunerAnnouncement } from './a11y-descriptions';
import { applyGuidedTuneReading, createGuidedTuningSession } from './guided-tuning';
import { IN_TUNE_DWELL_MS, midiToFrequency } from './notes';
import { INTONATION_TOLERANCE_CENTS } from './intonation';
import { nearestStringIndex } from './string-detection';
import { TunerReadingResolver, type TunerReadingConfig } from './tuner-reading';
import { resolveTuningSelection } from './tunings';

const STANDARD = resolveTuningSelection('guitar6', 'guitar6-standard').tuning;
const E_FLAT = resolveTuningSelection('guitar6', 'guitar6-half-down').tuning;

const at = (midi: number, cents: number, a4 = 440) => midiToFrequency(midi, a4) * Math.pow(2, cents / 1200);

function config(partial: Partial<TunerReadingConfig> = {}): TunerReadingConfig {
  return { mode: 'strings', targetMidi: 40, targetSpelling: null, tuning: STANDARD, ...partial };
}

describe('Cuerda más cercana (Spec 044 §2.4)', () => {
  const midis = [40, 45, 50, 55, 59, 64];

  it('elige la cuerda más cercana y no la nota cromática', () => {
    expect(nearestStringIndex(40 - 0.8, midis, null)).toBe(0); // E2 −80 ct
    expect(nearestStringIndex(45.3, midis, null)).toBe(1);
    expect(nearestStringIndex(64.2, midis, null)).toBe(5);
  });

  it('con histéresis: a mitad de camino se queda en la cuerda anterior hasta 0,5 st más allá', () => {
    // Entre E2 (40) y A2 (45) el punto medio es 42,5.
    expect(nearestStringIndex(42.6, midis, 0)).toBe(0);
    expect(nearestStringIndex(42.74, midis, 0)).toBe(0);
    expect(nearestStringIndex(42.76, midis, 0)).toBe(1);
    expect(nearestStringIndex(42.4, midis, 1)).toBe(1);
    expect(nearestStringIndex(42.2, midis, 1)).toBe(0);
  });

  it('a más de 6 semitonos de toda cuerda no asigna ninguna; cuerdas repetidas no rompen nada', () => {
    expect(nearestStringIndex(64 + 6.5, midis, null)).toBeNull();
    expect(nearestStringIndex(64 + 6.5, midis, 5)).toBeNull();
    expect(nearestStringIndex(40.1, [40, 40, 52], null)).toBe(0);
    expect(nearestStringIndex(40.1, [40, 40, 52], 1)).toBe(1);
    expect(nearestStringIndex(Number.NaN, midis, null)).toBeNull();
    expect(nearestStringIndex(40, [], null)).toBeNull();
  });
});

describe('TunerReadingResolver (Spec 044)', () => {
  it('Cuerdas: una 6ª cuerda 80 cents baja es «6ª, E2 −80», no «D♯2»', () => {
    const resolver = new TunerReadingResolver();
    const { match } = resolver.resolve(at(40, -80), 440, config(), 0, false);
    expect(match.note.fullName).toBe('E2');
    expect(match.cents).toBeCloseTo(-80, 6);
    expect(match.stringNumber).toBe(6);
    expect(match.direction).toBe('flat');
    expect(formatTunerAnnouncement(match)).toBe('6.ª cuerda, E 2, 80 cents bajo');
  });

  it('Cuerdas: usa la ortografía de la afinación (E♭2 en la estándar medio tono abajo)', () => {
    const resolver = new TunerReadingResolver();
    const { match } = resolver.resolve(at(39, 5), 440, config({ tuning: E_FLAT }), 0, false);
    expect(match.note.fullName).toBe('E♭2');
    expect(match.stringNumber).toBe(6);
  });

  it('Cuerdas: muy lejos de toda cuerda muestra la nota cromática sin cuerda', () => {
    const resolver = new TunerReadingResolver();
    const { match } = resolver.resolve(at(64 + 9, 0), 440, config(), 0, false);
    expect(match.note.fullName).toBe('C♯5');
    expect(match.stringNumber).toBeUndefined();
  });

  it('Cromático y Manual se comportan como antes', () => {
    const resolver = new TunerReadingResolver();
    const chromatic = resolver.resolve(at(40, -80), 440, config({ mode: 'chromatic' }), 0, false);
    expect(chromatic.match.note.fullName).toBe('D♯2');
    expect(chromatic.match.stringNumber).toBeUndefined();

    resolver.reset();
    const manual = resolver.resolve(at(43, 0), 440, config({ mode: 'manual', targetMidi: 55 }), 0, false);
    expect(manual.match.note.fullName).toBe('G3');
    expect(manual.match.cents).toBeCloseTo(-1200, 6);
  });

  it('el verde se confirma recién tras 0,3 s seguidos dentro de ±4 cents y sale fuera de ±6', () => {
    const resolver = new TunerReadingResolver();
    const cfg = config();
    let r = resolver.resolve(at(45, -1), 440, cfg, 1000, false);
    expect(r.match.direction).toBe('flat');
    expect(r.match.pendingInTune).toBe(true);
    expect(formatTunerAnnouncement(r.match)).toBe('5.ª cuerda, A 2, casi afinado');

    r = resolver.resolve(at(45, 1), 440, cfg, 1000 + IN_TUNE_DWELL_MS - 10, false);
    expect(r.match.direction).toBe('sharp');
    expect(r.match.pendingInTune).toBe(true);

    r = resolver.resolve(at(45, 1), 440, cfg, 1000 + IN_TUNE_DWELL_MS, false);
    expect(r.match.direction).toBe('in-tune');
    expect(r.match.pendingInTune).toBeUndefined();
    expect(r.inToleranceForMs).toBe(IN_TUNE_DWELL_MS);

    // Ya en verde, se mantiene hasta ±6 cents…
    r = resolver.resolve(at(45, 5.9), 440, cfg, 1400, false);
    expect(r.match.direction).toBe('in-tune');
    // …y sale más allá.
    r = resolver.resolve(at(45, 6.1), 440, cfg, 1420, false);
    expect(r.match.direction).toBe('sharp');
    expect(r.match.pendingInTune).toBeUndefined();
    expect(r.inToleranceForMs).toBe(0);
  });

  it('la cuenta vuelve a cero al salir de la tolerancia, al cambiar de cuerda o al reiniciar', () => {
    const resolver = new TunerReadingResolver();
    const cfg = config();
    resolver.resolve(at(45, 0), 440, cfg, 0, false);
    resolver.resolve(at(45, 5), 440, cfg, 200, false); // sale de ±4
    let r = resolver.resolve(at(45, 0), 440, cfg, 400, false);
    expect(r.match.pendingInTune).toBe(true);
    r = resolver.resolve(at(45, 0), 440, cfg, 650, false);
    expect(r.match.pendingInTune).toBe(true);

    r = resolver.resolve(at(40, 0), 440, cfg, 700, false); // otra cuerda
    expect(r.match.stringNumber).toBe(6);
    expect(r.match.pendingInTune).toBe(true);

    resolver.reset();
    r = resolver.resolve(at(40, 0), 440, cfg, 1200, false);
    expect(r.match.pendingInTune).toBe(true);
  });

  it('mientras se retiene la última lectura (cuerda apagada) no se confirma el verde', () => {
    const resolver = new TunerReadingResolver();
    const cfg = config();
    resolver.resolve(at(45, 0), 440, cfg, 0, false);
    const held = resolver.resolve(at(45, 0), 440, cfg, 500, true);
    expect(held.match.direction).not.toBe('in-tune');
    expect(held.match.pendingInTune).toBe(true);

    // Si ya estaba en verde, sigue en verde mientras se retiene.
    const fresh = new TunerReadingResolver();
    fresh.resolve(at(45, 0), 440, cfg, 0, false);
    fresh.resolve(at(45, 0), 440, cfg, 300, false);
    expect(fresh.resolve(at(45, 0), 440, cfg, 600, true).match.direction).toBe('in-tune');
  });
});

describe('Margen de afinado con cuerdas reales (Spec 044 §10)', () => {
  const FRAME_MS = 1024 / 48;

  /** Pasa una curva de cents por el modo Cuerdas y cuenta qué ve quien está afinando. */
  function play(midi: number, centsAt: (ms: number) => number, durationMs: number) {
    const resolver = new TunerReadingResolver();
    const out = { greenAt: null as number | null, lost: 0, greenFrames: 0, frames: 0, notes: new Set<string>() };
    let wasGreen = false;
    for (let t = 0; t <= durationMs; t += FRAME_MS) {
      const cents = centsAt(t);
      const { match } = resolver.resolve(at(midi, cents), 440, config(), t, false);
      const green = match.direction === 'in-tune';
      if (green) out.greenAt ??= t;
      if (wasGreen && !green) out.lost++;
      wasGreen = green;
      out.frames++;
      out.greenFrames += green ? 1 : 0;
      out.notes.add(match.note.fullName);
      expect(match.cents).toBeCloseTo(cents, 6); // la aguja y el número siguen diciendo la verdad
    }
    return out;
  }

  // 6.ª de una acústica grabada: arranca 3,3 cents arriba de su centro y termina 3,2 abajo en 11,5 s.
  const naturalDrift = (offset: number) => (ms: number) => offset - 3.7 + 7 * Math.exp(-ms / 4400);

  it.each([0, 1, -1, 2, -2])(
    'una cuerda que un pedal da por buena (a %s cents) llega al verde y no lo pierde aunque baje sola al apagarse',
    (offset) => {
      const seen = play(40, naturalDrift(offset), 11_500);
      expect(seen.greenAt).not.toBeNull();
      expect(seen.greenAt!).toBeLessThan(1_500);
      expect(seen.lost).toBe(0);
      expect([...seen.notes]).toEqual(['E2']);
    }
  );

  it.each([8, -8, 10, -10, 15])('una cuerda a %s cents sigue marcándose desafinada en las seis cuerdas', (offset) => {
    for (const midi of [40, 45, 50, 55, 59, 64]) {
      expect(play(midi, (ms) => offset + 0.8 * Math.sin(ms / 150), 4_000).greenFrames).toBe(0);
    }
  });

  it('si se gira la clavija con el verde encendido, se apaga al pasar los 6 cents', () => {
    const seen = play(45, (ms) => Math.max(0, ms - 1_000) * 0.01, 2_500); // 10 cents por segundo
    expect(seen.lost).toBe(1);
    expect(seen.greenFrames * FRAME_MS).toBeGreaterThan(1_200);
    expect(seen.greenFrames * FRAME_MS).toBeLessThan(1_400);
  });

  it('la Octavación conserva su margen propio, más fino', () => {
    expect(INTONATION_TOLERANCE_CENTS).toBe(2);
  });
});

describe('Anuncio del lector de pantalla (Spec 044 §2.4)', () => {
  it('se renueva al pasar de Cuerdas a Cromático aunque la nota y el estado sean los mismos', () => {
    const resolver = new TunerReadingResolver();
    resolver.resolve(at(45, 0), 440, config(), 0, false);
    const strings = resolver.resolve(at(45, 0), 440, config(), 300, false).match;
    let state = stepTunerAnnouncement(INITIAL_TUNER_ANNOUNCEMENT, strings, 300);
    expect(state.text).toBe('5.ª cuerda, A 2, afinado');

    const chromatic = { ...strings, stringNumber: undefined };
    state = stepTunerAnnouncement(state, chromatic, 800);
    expect(state.text).toBe('5.ª cuerda, A 2, afinado'); // todavía dentro del segundo
    state = stepTunerAnnouncement(state, chromatic, 1400);
    expect(state.text).toBe('A 2, afinado');
  });
});

describe('Guiado: marca la cuerda mientras suena (Spec 044 §2.3)', () => {
  it('marca tras 0,4 s dentro de la tolerancia sin esperar a que se apague', () => {
    const session = createGuidedTuningSession({
      docId: 'doc',
      songTitle: 'Tema',
      trackName: 'Guitarra',
      tuning: STANDARD.notes.map((n) => ({ ...n })),
      capo: 0,
    });
    const resolver = new TunerReadingResolver();
    const cfg = config({ mode: 'manual', targetMidi: 40 });

    let r = resolver.resolve(at(40, 0.5), 440, cfg, 0, false);
    expect(applyGuidedTuneReading(session, r.match, false, r.inToleranceForMs).completedStrings[0]).toBe(false);
    r = resolver.resolve(at(40, 0.5), 440, cfg, 300, false); // verde, 0,3 s
    expect(r.match.direction).toBe('in-tune');
    expect(applyGuidedTuneReading(session, r.match, false, r.inToleranceForMs).completedStrings[0]).toBe(false);
    r = resolver.resolve(at(40, 0.5), 440, cfg, 400, false); // 0,4 s
    expect(applyGuidedTuneReading(session, r.match, false, r.inToleranceForMs).completedStrings[0]).toBe(true);
  });
});
