// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale } from '../music/scales';
import { formatPitchName, parsePitchName, spelledToMidi, type PitchName } from '../music/spelling';
import { standardTuningFor } from '../music/tunings';
import { generateScaleExercise, type ScaleExerciseOptions } from '../tabs/scale-generator';
import { formatListenPlace, hardestNotes, listenNotesFromScore, nameHeardNote } from './listen-notes';
import type { FollowedNote } from './note-follower';

const guitar = standardTuningFor('guitar6').notes;
const names = (pitches: readonly PitchName[]) => pitches.map(formatPitchName).join(' ');

function exercise(root: string, scaleId: string, extra: Partial<ScaleExerciseOptions> = {}) {
  return generateScaleExercise({
    tuning: guitar,
    root: parsePitchName(root),
    scale: findScale(scaleId)!,
    system: 'caged',
    position: 1,
    maxFret: 22,
    pattern: 'asc-desc',
    rhythm: 'eighth',
    articulation: 'alternate',
    drumStyle: 'rock',
    backing: 'pedal',
    ...extra,
  });
}

describe('listenNotesFromScore (Spec 050 §2.2)', () => {
  it('da las notas de «Practicar ahora», en orden, sin dos iguales seguidas y sin acompañamiento', () => {
    const doc = exercise('A', 'pentatonic-minor');
    const notes = listenNotesFromScore(doc);
    const written = doc.tracks[0]!.bars
      .flatMap((b) => b.voices[0]!.beats)
      .filter((b) => !b.isRest)
      .map((b) => b.notes[0]!.midi);
    expect(notes.map((n) => n.midi)).toEqual(written.filter((m, i) => m !== written[i - 1]));
    expect(notes.length).toBeGreaterThan(10);
    for (const n of notes) {
      expect(n.midi).toBe(spelledToMidi(guitar[n.stringIndex]!) + n.fret);
    }
  });

  it('escribe las notas como la escala: B♭ mayor con bemoles y la cromática según suba o baje', () => {
    const flat = listenNotesFromScore(exercise('Bb', 'ionian'));
    expect(new Set(flat.map((n) => formatPitchName(n.pitch)))).toEqual(
      new Set(['B♭', 'C', 'D', 'E♭', 'F', 'G', 'A'])
    );
    const chromatic = names(listenNotesFromScore(exercise('A', 'chromatic')).map((n) => n.pitch));
    expect(chromatic).toContain('C C♯ D');
    expect(chromatic).toContain('D D♭ C');
  });

  it('sin pistas no hay notas', () => {
    expect(listenNotesFromScore({ ...exercise('A', 'ionian'), tracks: [] })).toEqual([]);
  });
});

describe('nombres y resumen (Spec 050 §2.3 y §2.5)', () => {
  it('nombra la nota oída como la escala, y la ajena con bemoles si la escala los usa', () => {
    const bFlat = ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A'].map(parsePitchName);
    expect(formatPitchName(nameHeardNote(63, bFlat))).toBe('E♭');
    expect(formatPitchName(nameHeardNote(61, bFlat))).toBe('D♭');
    expect(formatPitchName(nameHeardNote(61, ['A', 'C', 'D', 'E', 'G'].map(parsePitchName)))).toBe('C♯');
  });

  it('dice cuerda y traste contando desde la más aguda', () => {
    const note = { midi: 62, stringIndex: 3, fret: 7, pitch: parsePitchName('D') };
    expect(formatListenPlace(note, 6)).toBe('cuerda 3 · traste 7');
    expect(formatListenPlace({ ...note, stringIndex: 0, fret: 0 }, 4)).toBe('cuerda 4 al aire');
  });

  it('elige hasta tres notas que costaron y junta las repetidas en el mismo lugar', () => {
    const at = (fret: number) => ({ midi: 57 + fret, stringIndex: 3, fret, pitch: parsePitchName('A') });
    const notes = [at(2), at(4), at(5), at(7), at(5), at(4), at(2)];
    const ok: FollowedNote = { missed: false, skipped: false, ms: 9000 };
    const results: FollowedNote[] = [
      { missed: true, skipped: false, ms: 500 },
      ok,
      { missed: true, skipped: false, ms: 900 },
      { missed: false, skipped: true, ms: 4000 },
      { missed: true, skipped: false, ms: 900 },
      { missed: true, skipped: false, ms: 700 },
      ok,
    ];
    const summary = { notes: 7, firstTry: 2, skipped: 1, ms: 0, results };
    expect(hardestNotes(notes, summary).map((n) => n.fret)).toEqual([5, 7, 4]);
    expect(hardestNotes(notes, { ...summary, results: notes.map(() => ok) })).toEqual([]);
  });
});
