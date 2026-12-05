// SPDX-License-Identifier: GPL-3.0-or-later
import { mod12, spelledToMidi, type PitchName, type SpelledNote } from '../../music/spelling';
import type { ScaleDefinition } from '../../music/scales';
import {
  buildFretboardScaleMap,
  buildPcLookup,
  formatPositionLabel,
  makeNote,
  positionBounds,
} from './fretboard-map';
import type { FrettedScaleNote, ScalePosition } from './types';

export function generateSingleStringFingering(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  stringIndex: number,
  maxFret: number
): FrettedScaleNote[] {
  const safeIdx = Math.max(0, Math.min(tuning.length - 1, stringIndex));
  const openMidi = spelledToMidi(tuning[safeIdx]!);
  const lookup = buildPcLookup(root, scale);
  const limit = Math.max(15, maxFret);
  const out: FrettedScaleNote[] = [];
  let started = false;

  for (let fret = 0; fret <= limit; fret++) {
    const midi = openMidi + fret;
    const info = lookup.get(mod12(midi));
    if (!info) continue;
    if (!started && info.role === 'root') started = true;
    if (started) {
      out.push(makeNote(safeIdx, fret, midi, info));
    }
  }
  if (out.length < 4) {
    // Fallback si la tónica recién aparece muy arriba del diapasón
    return buildFretboardScaleMap([tuning[safeIdx]!], root, scale, limit).map((n) => ({
      ...n,
      stringIndex: safeIdx,
    }));
  }
  return out;
}

export function listSingleStringPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  stringIndex: number,
  maxFret: number
): ScalePosition[] {
  const notes = generateSingleStringFingering(tuning, root, scale, stringIndex, maxFret);
  if (notes.length === 0) return [];
  const bounds = positionBounds(notes);
  return [
    {
      index: 1,
      minFret: bounds.minFret,
      maxFret: bounds.maxFret,
      label: formatPositionLabel(1, bounds.minFret, bounds.maxFret),
      notes,
    },
  ];
}
