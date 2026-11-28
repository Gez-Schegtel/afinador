// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale } from '../music/scales';
import { parsePitchName } from '../music/spelling';
import { findTuning } from '../music/tunings';
import { documentToAlphaTabScore } from './alphatab-bridge';
import type { ScoreDocument, ScoreNote } from './model';
import { getFactoryExamples } from './factory-examples';
import { validateScoreDocument } from './model';
import {
  generateScaleExercise,
  type MelodicPatternId,
  type ScaleArticulation,
  type ScaleRhythmFigure,
} from './scale-generator';

describe('Generador procedimental de escalas y 16 ejemplos de fábrica (Spec 010)', () => {
  it('genera los 16 ejemplos curados de fábrica con compases 100% válidos en PPQ = 960', () => {
    const examples = getFactoryExamples();
    expect(examples).toHaveLength(16);

    const bassExamples = examples.filter((ex) => ex.tracks[0]?.family === 'bass');
    expect(bassExamples.length).toBeGreaterThanOrEqual(1);

    for (const ex of examples) {
      const report = validateScoreDocument(ex);
      expect(report.valid, `${ex.id}: ${JSON.stringify(report.issues)}`).toBe(true);
      expect(report.barCountMatches).toBe(true);
      expect(ex.scaleContext).toBeDefined();
      expect(ex.origin.kind).toBe('factory');

      // Debe convertirse limpiamente a alphaTab Score para Práctica
      const ab = documentToAlphaTabScore(ex);
      expect(ab.tracks.length).toBe(ex.tracks.length);
      expect(ab.masterBars.length).toBe(ex.masterBars.length);
    }
  });

  it('cierra exactamente todos los patrones melódicos, figuras rítmicas y articulaciones en PPQ = 960', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    const dorian = findScale('dorian')!;
    const root = parsePitchName('D');

    const patterns: MelodicPatternId[] = [
      'asc-desc',
      'asc',
      'desc',
      'thirds',
      'groups-3',
      'groups-4',
      'pedal-tone',
      'string-skipping',
      'sweep',
    ];
    const figures: ScaleRhythmFigure[] = [
      'quarter',
      'eighth',
      'triplet-eighth',
      'sixteenth',
    ];
    const articulations: ScaleArticulation[] = ['alternate', 'legato', 'palm-mute'];

    for (const pattern of patterns) {
      for (const rhythm of figures) {
        const doc = generateScaleExercise({
          tuning,
          root,
          scale: dorian,
          system: pattern === 'sweep' ? 'sweep' : 'caged',
          position: 1,
          pattern,
          rhythm,
          articulation: articulations[0]!,
          drumStyle: rhythm === 'triplet-eighth' ? 'shuffle' : 'rock',
          modalDrone: true,
        });
        const check = validateScoreDocument(doc);
        expect(check.valid, `${pattern} + ${rhythm}`).toBe(true);
      }
    }

    const legatoDoc = generateScaleExercise({
      tuning,
      root,
      scale: dorian,
      system: '3nps',
      pattern: 'asc',
      rhythm: 'eighth',
      articulation: 'legato',
    });
    expect(validateScoreDocument(legatoDoc).valid).toBe(true);
    const hasHp = legatoDoc.tracks[0]!.bars.some((b) =>
      b.voices[0]!.beats.some((bt) => bt.notes.some((n) => n.hammerOrPull))
    );
    expect(hasHp).toBe(true);
  });

  const leadNotes = (doc: ScoreDocument): ScoreNote[] =>
    doc.tracks[0]!.bars.flatMap((b) => b.voices[0]!.beats.flatMap((bt) => bt.notes));

  it('empieza y termina en la tónica aunque la posición tenga notas más graves (Sol mayor, caja 1)', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    const base = {
      tuning,
      root: parsePitchName('G'),
      scale: findScale('ionian')!,
      system: 'caged' as const,
      position: 1,
      rhythm: 'eighth' as const,
      articulation: 'alternate' as const,
    };
    const G = 7;
    for (const pattern of ['asc-desc', 'asc', 'desc', 'thirds', 'groups-3', 'groups-4'] as const) {
      const notes = leadNotes(generateScaleExercise({ ...base, pattern }));
      expect(notes[0]!.midi % 12, pattern).toBe(G);
      expect(notes[notes.length - 1]!.midi % 12, pattern).toBe(G);
    }
    // Ascendente y descendente recorre igual la caja completa (incluido el Fa♯ más grave).
    const full = leadNotes(generateScaleExercise({ ...base, pattern: 'asc-desc' }));
    expect(full.some((n) => n.stringIndex === 0 && n.fret === 2)).toBe(true);
    // Sin la opción, arranca en la nota más grave de la caja (Fa♯).
    const raw = leadNotes(generateScaleExercise({ ...base, pattern: 'asc', fromRoot: false }));
    expect(raw[0]!.midi % 12).toBe(6);
  });

  it('alarga la tónica final en vez de repetirla y nunca cierra con un salto de octavas', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    for (const ex of getFactoryExamples()) {
      const notes = leadNotes(ex);
      const last = notes[notes.length - 1]!;
      const prev = notes[notes.length - 2]!;
      expect(last.midi === prev.midi && last.fret === prev.fret, ex.id).toBe(false);
      expect(Math.abs(last.midi - prev.midi), ex.id).toBeLessThanOrEqual(12);
    }
    const doc = generateScaleExercise({
      tuning,
      root: parsePitchName('G'),
      scale: findScale('mixolydian')!,
      system: '3nps',
      pattern: 'groups-4',
      rhythm: 'sixteenth',
      articulation: 'alternate',
    });
    const notes = leadNotes(doc);
    expect(notes[notes.length - 1]!.midi).toBe(notes[0]!.midi);
  });

  it('el pedal tone usa la tónica de la octava en curso (sin saltos de más de 3 cuerdas)', () => {
    const doc = generateScaleExercise({
      tuning: findTuning('guitar6-standard')!.notes,
      root: parsePitchName('A'),
      scale: findScale('harmonic-minor')!,
      system: '3nps',
      pattern: 'pedal-tone',
      rhythm: 'sixteenth',
      articulation: 'alternate',
    });
    const notes = leadNotes(doc);
    for (let i = 1; i < notes.length; i++) {
      expect(Math.abs(notes[i]!.stringIndex - notes[i - 1]!.stringIndex)).toBeLessThanOrEqual(3);
    }
  });

  it('los ejercicios de fábrica arrancan en la tónica y el 1-2-3-4 es un dedo por traste', () => {
    const examples = getFactoryExamples();
    for (const ex of examples) {
      if (ex.id === 'factory-01-chromatic' || ex.id === 'factory-15-ii-v-i') continue;
      const first = leadNotes(ex)[0]!;
      expect((first.midi - ex.scaleContext!.rootMidi) % 12, ex.id).toBe(0);
    }

    const chrom = leadNotes(examples.find((e) => e.id === 'factory-01-chromatic')!);
    expect(chrom).toHaveLength(48);
    expect(chrom.slice(0, 8).map((n) => `${n.stringIndex}:${n.fret}`)).toEqual([
      '0:1', '0:2', '0:3', '0:4', '1:1', '1:2', '1:3', '1:4',
    ]);

    // II–V–I: cada compás arranca en la fundamental de su acorde (Re, Sol, Do) y resuelve en Do.
    const iiVI = examples.find((e) => e.id === 'factory-15-ii-v-i')!;
    const barRoots = iiVI.tracks[0]!.bars.map((b) => b.voices[0]!.beats[0]!.notes[0]!.midi % 12);
    expect(barRoots).toEqual([2, 7, 0, 0]);
    expect(iiVI.masterBars.map((mb) => mb.section?.text)).toEqual(['Dm7', 'G7', 'Cmaj7', 'Cmaj7']);
  });
});
