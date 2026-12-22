// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale } from '../music/scales';
import { formatPitchName, mod12, parsePitchName, pitchClassOf } from '../music/spelling';
import { defaultFretCount, findTuning } from '../music/tunings';
import { validateScoreDocument } from './model';
import { listScalePositions, type FingeringSystem, type FrettedScaleNote } from './scale-fingering';
import { generateScaleExercise } from './scale-generator';
import {
  availableJoins,
  buildJoinedSegments,
  buildRelativeSegments,
  exerciseLength,
  formatExerciseSeconds,
  relativePair,
  type PositionJoin,
} from './scale-multi-position';
import type { MelodicPatternId } from './scale-exercise-options';

const TONICS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function setup(root: string, scaleId: string, system: FingeringSystem = 'caged', tuningId = 'guitar6-standard') {
  const tuningDef = findTuning(tuningId)!;
  const scale = findScale(scaleId)!;
  const pitch = parsePitchName(root);
  const maxFret = defaultFretCount(tuningDef.instrument);
  const positions = listScalePositions({ tuning: tuningDef.notes, root: pitch, scale, system, maxFret });
  return { tuning: tuningDef.notes, scale, root: pitch, maxFret, positions };
}

function segments(
  ctx: ReturnType<typeof setup>,
  join: PositionJoin,
  selected?: readonly number[],
  pattern: MelodicPatternId = 'asc-desc'
) {
  const positions = selected ? ctx.positions.filter((p) => selected.includes(p.index)) : ctx.positions;
  return buildJoinedSegments({ ...ctx, positions, join, pattern, fromRoot: true, repeatTurn: true });
}

const cell = (n: FrettedScaleNote) => `${n.stringIndex}:${n.fret}`;
const cellsOf = (ctx: ReturnType<typeof setup>, selected: readonly number[]) =>
  new Set(ctx.positions.filter((p) => selected.includes(p.index)).flatMap((p) => p.notes.map(cell)));

describe('Escalas por varias posiciones (Spec 049)', () => {
  it('relativas enlazadas de A menor pentatónica, posiciones 3 a 6: la tabla del spec, exacta', () => {
    const ctx = setup('A', 'pentatonic-minor');
    const out = segments(ctx, 'relatives', [3, 4, 5, 6]);
    expect(out.map((s) => s.label)).toEqual([
      'Pos. 3 · A menor',
      'Pos. 4 · C mayor',
      'Pos. 5 · A menor',
      'Pos. 6 · C mayor',
    ]);
    // Cuerda (6 = grave) y traste donde empieza cada tramo.
    expect(out.map((s) => [6 - s.notes[0]!.stringIndex, s.notes[0]!.fret])).toEqual([[6, 5], [6, 8], [5, 12], [5, 15]]);
    for (const s of out) expect(s.notes[s.notes.length - 1]).toBe(s.notes[0]);
    expect(out.reduce((sum, s) => sum + s.notes.length, 0)).toBe(80);
  });

  it('empieza por la escala elegida: en C mayor pentatónica, por C', () => {
    const out = segments(setup('C', 'pentatonic-major'), 'relatives', [3, 4]);
    expect(out.map((s) => s.center?.label)).toEqual(['C mayor', 'A menor']);
  });

  it('las relativas alternan en las 12 tónicas, en guitarra y bajo, con todas las posiciones', () => {
    for (const root of TONICS) {
      for (const scaleId of ['pentatonic-minor', 'pentatonic-major', 'blues-minor', 'blues-major', 'aeolian', 'ionian']) {
        for (const system of ['caged', '3nps'] as const) {
          for (const tuningId of ['guitar6-standard', 'bass4-standard']) {
            const ctx = setup(root, scaleId, system, tuningId);
            const pair = relativePair(ctx.root, ctx.scale)!;
            const out = buildRelativeSegments(ctx.positions, pair);
            const where = `${root} ${scaleId} ${system} ${tuningId}`;
            expect(out, where).toHaveLength(ctx.positions.length);
            out.forEach((s, i) => {
              expect(s.center, `${where}, tramo ${i + 1}`).toBe(pair[i % 2]);
              expect(mod12(s.notes[0]!.midi), where).toBe(pitchClassOf(s.center!.root));
            });
          }
        }
      }
    }
  });

  it('el par de relativas escribe bien la otra tónica y no existe donde las notas no coinciden', () => {
    const partner = (root: string, scaleId: string) => {
      const pair = relativePair(parsePitchName(root), findScale(scaleId)!);
      return pair && `${formatPitchName(pair[1].root)} · ${pair[1].label}`;
    };
    expect(partner('A', 'pentatonic-minor')).toBe('C · C mayor');
    expect(partner('C', 'ionian')).toBe('A · A menor');
    expect(partner('Eb', 'ionian')).toBe('C · C menor');
    expect(partner('F#', 'aeolian')).toBe('A · A mayor');
    expect(partner('E', 'blues-minor')).toBe('G · G mayor');
    for (const id of ['harmonic-minor', 'dorian', 'chromatic', 'arp-min']) expect(partner('A', id)).toBeNull();
  });

  it('ofrece solo las uniones que se pueden tocar', () => {
    const joins = (scaleId: string, system: FingeringSystem, wholeNeck: boolean) =>
      availableJoins(parsePitchName('A'), findScale(scaleId)!, system, wholeNeck);
    expect(joins('pentatonic-minor', 'caged', true)).toEqual(['chained', 'one-by-one', 'relatives', 'diagonal']);
    expect(joins('pentatonic-minor', 'caged', false)).toEqual(['chained', 'one-by-one', 'relatives']);
    expect(joins('harmonic-minor', 'caged', true)).toEqual(['chained', 'one-by-one', 'diagonal']);
    expect(joins('aeolian', 'sweep', false)).toEqual(['chained', 'one-by-one']);
    expect(joins('chromatic', 'caged', true)).toEqual(['chained', 'one-by-one']);
  });

  it('con las posiciones 3, 4 y 5 no se toca ninguna casilla fuera de ellas', () => {
    for (const tuningId of ['guitar6-standard', 'bass4-standard']) {
      const ctx = setup('A', 'pentatonic-minor', 'caged', tuningId);
      for (const selected of [[3, 4, 5], [1, 4], [2]]) {
        const allowed = cellsOf(ctx, selected);
        for (const join of ['chained', 'one-by-one', 'relatives'] as const) {
          const used = segments(ctx, join, selected).flatMap((s) => s.notes.map(cell));
          expect(used.length).toBeGreaterThan(0);
          expect(used.filter((c) => !allowed.has(c)), `${tuningId} ${join} ${selected.join(',')}`).toEqual([]);
        }
      }
    }
  });

  it('encadenadas no repite la misma casilla seguida ni salta entre posiciones vecinas', () => {
    for (const root of TONICS) {
      const ctx = setup(root, 'aeolian');
      for (let i = 0; i + 1 < ctx.positions.length; i++) {
        for (const selected of [[i + 1, i + 2], [i + 1, i + 2, i + 3]]) {
          const [only, ...rest] = segments(ctx, 'chained', selected);
          expect(rest).toEqual([]);
          const notes = only!.notes;
          for (let k = 1; k < notes.length; k++) {
            expect(cell(notes[k]!)).not.toBe(cell(notes[k - 1]!));
            expect(Math.abs(notes[k]!.midi - notes[k - 1]!.midi)).toBeLessThanOrEqual(5);
          }
        }
      }
    }
  });

  it('una tras otra repite el patrón melódico elegido en cada posición, en orden y con su rótulo', () => {
    const ctx = setup('A', 'pentatonic-minor');
    const out = segments(ctx, 'one-by-one', [3, 5], 'groups-4');
    expect(out.map((s) => s.label)).toEqual(['Pos. 3 · trastes 5–8', 'Pos. 5 · trastes 9–13']);
    const single = segments(ctx, 'one-by-one', [5], 'groups-4');
    expect(out[1]!.notes).toEqual(single[0]!.notes);
    expect(out[0]!.notes.length).toBeGreaterThan(segments(ctx, 'one-by-one', [3], 'asc')[0]!.notes.length);
  });

  it('la diagonal ahora sube y también baja, de tónica a tónica', () => {
    const [diagonal, ...rest] = segments(setup('G', 'ionian'), 'diagonal');
    expect(rest).toEqual([]);
    const midis = diagonal!.notes.map((n) => n.midi);
    const top = midis.indexOf(Math.max(...midis));
    expect(midis.slice(top)).toEqual(midis.slice(0, top + 1).reverse());
    expect(mod12(midis[0]!)).toBe(7);
  });

  it('una unión que la escala no admite se toca encadenada', () => {
    const ctx = setup('A', 'harmonic-minor');
    expect(segments(ctx, 'relatives', [2, 3])).toEqual(segments(ctx, 'chained', [2, 3]));
    const chromatic = setup('A', 'chromatic');
    expect(segments(chromatic, 'diagonal')).toEqual(segments(chromatic, 'chained'));
  });

  it('la partitura: compás nuevo, rótulo, tónica larga y acorde propio en cada posición', () => {
    const ctx = setup('A', 'pentatonic-minor');
    const doc = generateScaleExercise({
      ...ctx,
      system: 'caged',
      join: 'relatives',
      positions: [3, 4, 5, 6],
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      backing: 'progression',
      bpm: 100,
    });
    expect(validateScoreDocument(doc).valid).toBe(true);
    // 80 notas en 12 compases de 4/4: 28,8 s a 100 BPM.
    expect(exerciseLength(doc)).toEqual({ notes: 80, seconds: 28.8 });

    const starts = doc.masterBars.flatMap((mb, i) => (mb.section ? [[i, mb.section.text]] : []));
    expect(starts).toEqual([
      [0, 'Pos. 3 · A menor'],
      [3, 'Pos. 4 · C mayor'],
      [6, 'Pos. 5 · A menor'],
      [9, 'Pos. 6 · C mayor'],
    ]);
    const bars = doc.tracks[0]!.bars.map((b) => b.voices[0]!.beats);
    const tonics = [9, 0, 9, 0];
    starts.forEach(([start], i) => {
      expect(bars[start as number]![0]!.notes[0]!.midi % 12).toBe(tonics[i]);
      const closing = bars[(start as number) + 2]!.filter((b) => !b.isRest).at(-1)!;
      expect(closing.notes[0]!.midi % 12).toBe(tonics[i]);
      expect(closing.duration).toBeLessThan(8); // más larga que las corcheas del ejercicio
    });

    // El acompañamiento sigue a cada posición: tres compases sobre A, tres sobre C…
    const pad = doc.tracks.find((t) => t.id === 'track-drone')!;
    const roots = pad.bars.map((b) => b.voices[0]!.beats[0]!.notes[0]!.midi % 12);
    expect(roots).toEqual([9, 9, 9, 0, 0, 0, 9, 9, 9, 0, 0, 0]);
  });

  it('todas las uniones dan compases válidos con cada figura, digitación e instrumento', () => {
    for (const tuningId of ['guitar6-standard', 'bass4-standard']) {
      for (const system of ['caged', '3nps', 'two-octaves', 'sweep'] as const) {
        const ctx = setup('E', 'aeolian', system, tuningId);
        for (const join of availableJoins(ctx.root, ctx.scale, system, true)) {
          for (const rhythm of ['quarter', 'eighth', 'triplet-eighth', 'sixteenth'] as const) {
            const doc = generateScaleExercise({
              ...ctx,
              system,
              join,
              positions: ctx.positions.map((p) => p.index),
              pattern: 'thirds',
              rhythm,
              articulation: 'legato',
              backing: 'pedal',
              drumStyle: 'rock',
            });
            const report = validateScoreDocument(doc);
            expect(report.valid, `${tuningId} ${system} ${join} ${rhythm}: ${JSON.stringify(report.issues)}`).toBe(true);
            expect(new Set(doc.tracks.map((t) => t.bars.length))).toEqual(new Set([doc.masterBars.length]));
          }
        }
      }
    }
  });

  it('escribe la duración en minutos y segundos', () => {
    expect([28.8, 59.6, 125].map(formatExerciseSeconds)).toEqual(['0:29', '1:00', '2:05']);
  });
});
