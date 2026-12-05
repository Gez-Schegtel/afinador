// SPDX-License-Identifier: GPL-3.0-or-later
import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../../music/spelling';
import type { ScaleDefinition } from '../../music/scales';
import {
  buildPcLookup,
  formatPositionLabel,
  isFingeringSystemAvailable,
  makeNote,
  noteSignature,
  positionBounds,
} from './fretboard-map';
import type { FrettedScaleNote, ScalePosition } from './types';

/**
 * Notas por cuerda fijas a lo largo de todo el mástil: 3 en escalas de 6 a 8 notas (3NPS) y 2 en
 * pentatónicas (2NPS). Si una forma no entra o excede la apertura ergonómica, se descarta (nunca
 * se reemplaza en silencio por una caja, Spec 015 §2.2).
 */
export function listNpsPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number
): ScalePosition[] {
  if (!isFingeringSystemAvailable('3nps', scale)) return [];
  const n = scale.intervals.length;
  const perString = n >= 6 ? 3 : 2;
  const sortedIntervals = [...scale.intervals].map(mod12).sort((a, b) => a - b);
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const open0 = spelledToMidi(tuning[0]!);

  const seen = new Set<string>();
  const raw: Array<{
    minFret: number;
    maxFret: number;
    notes: FrettedScaleNote[];
  }> = [];

  for (let startDegIdx = 0; startDegIdx < n; startDegIdx++) {
    const targetStartPc = mod12(rootPc + sortedIntervals[startDegIdx]!);
    const baseFret = mod12(targetStartPc - mod12(open0));

    for (let shift = 0; baseFret + shift <= maxFret; shift += 12) {
      const notes: FrettedScaleNote[] = [];
      let degIdx = startDegIdx;
      let prevMidi = open0 + baseFret + shift - 1;
      let ok = true;
      let maxSpan = 0;

      for (let stringIndex = 0; stringIndex < tuning.length; stringIndex++) {
        const openMidi = spelledToMidi(tuning[stringIndex]!);
        const stringNotes: FrettedScaleNote[] = [];
        for (let count = 0; count < perString; count++) {
          const pc = mod12(rootPc + sortedIntervals[degIdx % n]!);
          const info = lookup.get(pc)!;
          let midi = prevMidi + 1;
          while (mod12(midi) !== pc) midi++;
          const fret = midi - openMidi;
          if (fret < 0 || fret > maxFret) {
            ok = false;
            break;
          }
          stringNotes.push(makeNote(stringIndex, fret, midi, info));
          prevMidi = midi;
          degIdx++;
        }
        if (!ok) break;
        const span = stringNotes[perString - 1]!.fret - stringNotes[0]!.fret;
        if (span > maxSpan) maxSpan = span;
        notes.push(...stringNotes);
      }

      if (!ok || maxSpan > 6) continue;
      const sig = noteSignature(notes);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const bounds = positionBounds(notes);
      raw.push({ minFret: bounds.minFret, maxFret: bounds.maxFret, notes });
    }
  }

  raw.sort((a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret || a.notes[0]!.fret - b.notes[0]!.fret);
  return raw.map((p, i) => ({
    index: i + 1,
    minFret: p.minFret,
    maxFret: p.maxFret,
    label: formatPositionLabel(i + 1, p.minFret, p.maxFret),
    notes: p.notes,
  }));
}
