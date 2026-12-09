// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  EAR_EXERCISES,
  EAR_LEVELS,
  EAR_LEVEL_COUNT,
  EAR_OPTIONS,
  EMPTY_EAR_SCORE,
  answerText,
  buildQuestion,
  checkAnswer,
  createQuestion,
  recordAnswer,
  sanitizeOptionIds,
  type EarPlaybackSettings,
} from './ear-training';
import { findScale, spellScale } from './scales';
import { formatPitchName } from './spelling';

/** Generador congruencial con semilla fija (resultados reproducibles). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const ASC: EarPlaybackSettings = { intervalPlayback: 'ascending', chordPlayback: 'strum' };

describe('niveles (Spec 034 §2.2)', () => {
  it('hay 4 niveles acumulativos por ejercicio, el último con todas las opciones', () => {
    for (const ex of EAR_EXERCISES) {
      const levels = EAR_LEVELS[ex];
      expect(levels).toHaveLength(EAR_LEVEL_COUNT);
      for (let i = 1; i < levels.length; i++) {
        expect(levels[i]!.length).toBeGreaterThan(levels[i - 1]!.length);
        for (const id of levels[i - 1]!) expect(levels[i]).toContain(id);
      }
      expect([...levels[3]!].sort()).toEqual(EAR_OPTIONS[ex].map((o) => o.id).sort());
    }
    expect(EAR_LEVELS.intervals[0]).toEqual(['m3', 'M3']);
    expect(EAR_LEVELS.intervals[3]).toHaveLength(12);
    expect(EAR_LEVELS.chords[3]).toEqual(
      expect.arrayContaining(['m7b5', 'dim7', 'sus2', 'sus4'])
    );
    expect(EAR_LEVELS.modes[3]).toHaveLength(7);
  });

  it('con semilla fija, cada nivel solo pregunta por respuestas de su conjunto y usa las 12 raíces', () => {
    for (const ex of EAR_EXERCISES) {
      for (const level of EAR_LEVELS[ex]) {
        const rng = seeded(42);
        const answers = new Set<string>();
        const roots = new Set<number>();
        for (let i = 0; i < 300; i++) {
          const q = createQuestion(ex, level, ASC, rng);
          expect(level).toContain(q.answerId);
          answers.add(q.answerId);
          roots.add(q.rootPc);
        }
        expect(answers.size).toBe(level.length);
        expect(roots.size).toBe(12);
      }
    }
  });

  it('no repite la misma respuesta sobre la misma raíz que la pregunta anterior', () => {
    const rng = seeded(7);
    let prev = createQuestion('intervals', ['m3', 'M3'], ASC, rng);
    for (let i = 0; i < 200; i++) {
      const q = createQuestion('intervals', ['m3', 'M3'], ASC, rng, prev);
      expect(q.answerId === prev.answerId && q.rootPc === prev.rootPc).toBe(false);
      prev = q;
    }
  });

  it('sanitizeOptionIds descarta ids ajenos y respeta el orden del catálogo', () => {
    expect(sanitizeOptionIds('chords', ['m7', 'xx', 'maj', 'm7'])).toEqual(['maj', 'm7']);
  });
});

describe('alturas que se tocan', () => {
  it('intervalo ascendente, descendente y armónico sobre C3', () => {
    const asc = buildQuestion('intervals', 'M3', 0, ASC);
    expect(asc.timeline.map((e) => [e.midi, e.atSec])).toEqual([[48, 0], [52, 0.75]]);
    expect(asc.notes.map(formatPitchName)).toEqual(['C', 'E']);
    expect(asc.referenceMidi).toBe(48);
    expect(answerText(asc)).toBe('3ª mayor · C–E');

    const desc = buildQuestion('intervals', 'M3', 0, { ...ASC, intervalPlayback: 'descending' });
    expect(desc.timeline.map((e) => [e.midi, e.atSec])).toEqual([[52, 0], [48, 0.75]]);

    const harm = buildQuestion('intervals', 'P5', 9, { ...ASC, intervalPlayback: 'harmonic' });
    expect(harm.timeline.map((e) => [e.midi, e.atSec])).toEqual([[57, 0], [64, 0]]);
    expect(harm.notes.map(formatPitchName)).toEqual(['A', 'E']);
  });

  it('cada intervalo suena con sus semitonos exactos (octava = 12)', () => {
    const expected: Record<string, number> = {
      m2: 1, M2: 2, m3: 3, M3: 4, P4: 5, TT: 6, P5: 7, m6: 8, M6: 9, m7: 10, M7: 11, P8: 12,
    };
    for (const [id, st] of Object.entries(expected)) {
      for (let pc = 0; pc < 12; pc++) {
        const q = buildQuestion('intervals', id, pc, ASC);
        expect(q.timeline[1]!.midi - q.timeline[0]!.midi).toBe(st);
        expect(q.timeline[0]!.midi).toBe(48 + pc);
      }
    }
  });

  it('elige la ortografía de la raíz con menos alteraciones (D♭–F y no C♯–E♯)', () => {
    expect(buildQuestion('intervals', 'M3', 1, ASC).notes.map(formatPitchName)).toEqual(['D♭', 'F']);
    expect(buildQuestion('chords', 'maj', 6, ASC).notes.map(formatPitchName)).toEqual(['F♯', 'A♯', 'C♯']);
    for (const ex of EAR_EXERCISES) {
      for (const o of EAR_OPTIONS[ex]) {
        for (let pc = 0; pc < 12; pc++) {
          const notes = buildQuestion(ex, o.id, pc, ASC).notes;
          // Solo la 7.ª disminuida (B𝄫 en C°7) y la 5.ª aumentada de B+ (F𝄪) piden doble alteración.
          const allowed = o.id === 'dim7' || (o.id === 'aug' && pc === 11);
          if (!allowed) expect(notes.some((n) => Math.abs(n.accidental) >= 2)).toBe(false);
        }
      }
    }
  });

  it('acordes rasgueados (30 ms) y arpegiados, con las alturas del tipo', () => {
    const strum = buildQuestion('chords', 'm7', 9, ASC);
    expect(strum.timeline.map((e) => e.midi)).toEqual([57, 60, 64, 67]);
    expect(strum.timeline.map((e) => e.atSec)).toEqual([0, 0.03, 0.06, 0.09]);
    expect(strum.notes.map(formatPitchName)).toEqual(['A', 'C', 'E', 'G']);

    const arp = buildQuestion('chords', 'dim', 0, { ...ASC, chordPlayback: 'arpeggio' });
    expect(arp.timeline.map((e) => e.midi)).toEqual([48, 51, 54]);
    expect(arp.timeline[1]!.atSec).toBeCloseTo(0.38, 5);
  });

  it('los modos tocan la escala de spellScale (una octava) y después el acorde de la tónica', () => {
    const q = buildQuestion('modes', 'dorian', 2, ASC);
    expect(q.notes).toEqual(spellScale(q.root, findScale('dorian')!));
    expect(q.notes.map(formatPitchName)).toEqual(['D', 'E', 'F', 'G', 'A', 'B', 'C']);
    const midis = q.timeline.map((e) => e.midi);
    expect(midis.slice(0, 8)).toEqual([50, 52, 53, 55, 57, 59, 60, 62]);
    expect(midis.slice(8)).toEqual([50, 53, 57]); // Dm
    expect(q.timeline[8]!.atSec).toBeGreaterThan(q.timeline[7]!.atSec);
    expect(q.referenceMidi).toBeNull();

    const locrian = buildQuestion('modes', 'locrian', 11, ASC);
    expect(locrian.timeline.slice(8).map((e) => e.midi)).toEqual([59, 62, 65]); // B°
    const lydian = buildQuestion('modes', 'lydian', 5, ASC);
    expect(lydian.notes.map(formatPitchName)).toEqual(['F', 'G', 'A', 'B', 'C', 'D', 'E']);
  });
});

describe('corrección y puntaje (Spec 034 §2.3–2.4)', () => {
  it('checkAnswer compara con la respuesta', () => {
    const q = buildQuestion('intervals', 'm3', 0, ASC);
    expect(checkAnswer(q, 'm3')).toBe(true);
    expect(checkAnswer(q, 'M3')).toBe(false);
  });

  it('recordAnswer suma aciertos, racha y la cuenta de cada opción', () => {
    let s = EMPTY_EAR_SCORE;
    s = recordAnswer(s, 'M3', true);
    s = recordAnswer(s, 'M3', true);
    s = recordAnswer(s, 'm3', false);
    s = recordAnswer(s, 'M3', true);
    expect(s.asked).toBe(4);
    expect(s.correct).toBe(3);
    expect(s.streak).toBe(1);
    expect(s.perOption).toEqual({ M3: { correct: 3, total: 3 }, m3: { correct: 0, total: 1 } });
  });
});
