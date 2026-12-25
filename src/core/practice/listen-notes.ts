// SPDX-License-Identifier: GPL-3.0-or-later
/** Notas de un ejercicio para tocarlo mientras la app escucha (Spec 050). Puro. */

import {
  defaultFlatPitchName,
  defaultSharpPitchName,
  mod12,
  pitchClassOf,
  pitchNameFromAccidental,
  type PitchName,
} from '../music/spelling';
import type { ScoreDocument } from '../tabs/model';
import type { FollowSummary } from './note-follower';

export interface ListenNote {
  readonly midi: number;
  /** Índice de cuerda: 0 = la más grave. */
  readonly stringIndex: number;
  readonly fret: number;
  readonly pitch: PitchName;
}

/**
 * Notas de la primera pista, en orden. Dos veces seguidas la misma altura cuentan como una: de oído
 * no se distingue si se volvió a tocar o si sigue sonando.
 */
export function listenNotesFromScore(doc: ScoreDocument): ListenNote[] {
  const out: ListenNote[] = [];
  for (const bar of doc.tracks[0]?.bars ?? []) {
    for (const beat of bar.voices[0]?.beats ?? []) {
      const note = beat.isRest ? undefined : beat.notes[0];
      if (!note || note.tieDestination || out[out.length - 1]?.midi === note.midi) continue;
      out.push({
        midi: note.midi,
        stringIndex: note.stringIndex,
        fret: note.fret,
        pitch:
          (note.spelledAccidental !== undefined
            ? pitchNameFromAccidental(note.midi, note.spelledAccidental)
            : undefined) ?? defaultSharpPitchName(note.midi),
      });
    }
  }
  return out;
}

/** Nombre de una nota oída: como la escribe la escala; si es ajena, con bemoles si la escala los usa. */
export function nameHeardNote(midi: number, scale: readonly PitchName[]): PitchName {
  const pc = mod12(midi);
  const inScale = scale.find((p) => pitchClassOf(p) === pc);
  if (inScale) return inScale;
  return scale.some((p) => p.accidental < 0) ? defaultFlatPitchName(pc) : defaultSharpPitchName(pc);
}

/** `cuerda 3 · traste 7`, `cuerda 6 al aire`. */
export function formatListenPlace(note: ListenNote, stringCount: number): string {
  const string = `cuerda ${stringCount - note.stringIndex}`;
  return note.fret === 0 ? `${string} al aire` : `${string} · traste ${note.fret}`;
}

export const HARDEST_NOTES_MAX = 3;

/**
 * Las notas que más costaron: las salteadas y las que sonaron mal, juntando las repeticiones del mismo
 * lugar del mástil. Primero las que fallaron más veces y, si empatan, las que llevaron más tiempo.
 */
export function hardestNotes(notes: readonly ListenNote[], summary: FollowSummary): ListenNote[] {
  const byPlace = new Map<string, { note: ListenNote; fails: number; ms: number }>();
  summary.results.forEach((result, i) => {
    const note = notes[i];
    if (!note || (!result.missed && !result.skipped)) return;
    const key = `${note.stringIndex}:${note.fret}`;
    const entry = byPlace.get(key) ?? { note, fails: 0, ms: 0 };
    entry.fails++;
    entry.ms += result.ms;
    byPlace.set(key, entry);
  });
  return [...byPlace.values()]
    .sort((a, b) => b.fails - a.fails || b.ms - a.ms)
    .slice(0, HARDEST_NOTES_MAX)
    .map((e) => e.note);
}
