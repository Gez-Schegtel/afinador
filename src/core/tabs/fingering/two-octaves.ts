// SPDX-License-Identifier: GPL-3.0-or-later
import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../../music/spelling';
import type { ScaleDefinition } from '../../music/scales';
import {
  buildPcLookup,
  formatPositionLabel,
  makeNote,
  noteSignature,
  positionBounds,
} from './fretboard-map';
import type { FrettedScaleNote, ScalePosition } from './types';

/**
 * Dos octavas completas desde la tónica (en la 6.ª o la 5.ª cuerda, en cada octava donde entren
 * completas hasta `maxFret`), ordenadas por traste y sin repetidas (Spec 015 §2.2).
 */
export function listTwoOctavesPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number
): ScalePosition[] {
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const sortedIntervals = [...scale.intervals].map(mod12).sort((a, b) => a - b);
  const expected = sortedIntervals.length * 2 + 1;

  const openMidis = tuning.map(spelledToMidi);
  const walk = (startString: number, startFret: number) => {
    const startMidi = openMidis[startString]! + startFret;
    const targetMidis: number[] = [];
    for (let oct = 0; oct < 2; oct++) {
      for (const st of sortedIntervals) targetMidis.push(startMidi + oct * 12 + st);
    }
    targetMidis.push(startMidi + 24);

    // Alcanzabilidad hacia atrás sin saltear cuerdas para no encerrar el recorrido en el tope del mástil.
    const lastIdx = targetMidis.length - 1;
    const canFinish: boolean[][] = Array.from({ length: targetMidis.length }, () =>
      Array<boolean>(tuning.length).fill(false)
    );
    for (let s = 0; s < tuning.length; s++) {
      const f = targetMidis[lastIdx]! - openMidis[s]!;
      canFinish[lastIdx]![s] = f >= 0 && f <= maxFret;
    }
    for (let i = lastIdx - 1; i >= 0; i--) {
      for (let s = 0; s < tuning.length; s++) {
        const f = targetMidis[i]! - openMidis[s]!;
        if (f < 0 || f > maxFret) continue;
        const maxNext = Math.min(tuning.length - 1, s + 1);
        for (let ns = s; ns <= maxNext; ns++) {
          if (canFinish[i + 1]![ns]) {
            canFinish[i]![s] = true;
            break;
          }
        }
      }
    }

    const notes: FrettedScaleNote[] = [];
    let minString = startString;
    let prevFret = startFret;
    let handCenter = Math.max(2, startFret);
    for (let idx = 0; idx < targetMidis.length; idx++) {
      const targetMidi = targetMidis[idx]!;
      let chosen: { stringIndex: number; fret: number; cost: number } | null = null;
      for (let sIdx = minString; sIdx < tuning.length; sIdx++) {
        const fret = targetMidi - openMidis[sIdx]!;
        if (fret < 0 || fret > maxFret) continue;
        const stretch = fret === 0 ? (handCenter <= 4 ? 0.5 : handCenter) : Math.abs(fret - handCenter);
        const jump = sIdx - minString;
        const skipPenalty = jump > 1 ? 1000 * (jump - 1) : 0;
        const sameStringShift =
          notes.length > 0 && sIdx === minString && Math.abs(fret - prevFret) > 4 ? 3 : 0;
        const deadEndPenalty = canFinish[idx]![sIdx] ? 0 : 1000;
        const cost = stretch + jump * 0.4 + skipPenalty + sameStringShift + deadEndPenalty;
        if (!chosen || cost < chosen.cost) chosen = { stringIndex: sIdx, fret, cost };
      }
      if (!chosen) break;
      notes.push(makeNote(chosen.stringIndex, chosen.fret, targetMidi, lookup.get(mod12(targetMidi))!));
      minString = chosen.stringIndex;
      prevFret = chosen.fret;
      if (chosen.fret > 0) handCenter = 0.7 * handCenter + 0.3 * chosen.fret;
    }
    return notes;
  };

  const candidateStrings = tuning.length >= 2 ? [0, 1] : [0];
  const seen = new Set<string>();
  const raw: Array<{
    minFret: number;
    maxFret: number;
    notes: FrettedScaleNote[];
  }> = [];

  for (const sIdx of candidateStrings) {
    const openMidi = spelledToMidi(tuning[sIdx]!);
    const baseFret = mod12(rootPc - mod12(openMidi));
    for (let f = baseFret; f <= maxFret; f += 12) {
      const notes = walk(sIdx, f);
      if (notes.length < expected) continue;
      const sig = noteSignature(notes);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const bounds = positionBounds(notes);
      raw.push({ minFret: bounds.minFret, maxFret: bounds.maxFret, notes });
    }
  }

  raw.sort(
    (a, b) =>
      a.minFret - b.minFret ||
      a.maxFret - b.maxFret ||
      a.notes[0]!.fret - b.notes[0]!.fret ||
      a.notes[0]!.stringIndex - b.notes[0]!.stringIndex
  );

  return raw.map((p, i) => ({
    index: i + 1,
    minFret: p.minFret,
    maxFret: p.maxFret,
    label: formatPositionLabel(i + 1, p.minFret, p.maxFret),
    notes: p.notes,
  }));
}
