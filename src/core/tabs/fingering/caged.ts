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
import type { FrettedScaleNote, ScaleDegreeInfo, ScalePosition } from './types';

function findWindowFretsForString(
  openMidi: number,
  lookup: Map<number, ScaleDegreeInfo>,
  minFret: number,
  maxFret: number,
  preferOpenInFirstPos: boolean
): Array<{ fret: number; midi: number; info: ScaleDegreeInfo }> {
  const hits: Array<{ fret: number; midi: number; info: ScaleDegreeInfo }> = [];
  if (preferOpenInFirstPos && minFret <= 1) {
    const openInfo = lookup.get(mod12(openMidi));
    if (openInfo) hits.push({ fret: 0, midi: openMidi, info: openInfo });
  }
  for (let fret = Math.max(preferOpenInFirstPos && minFret <= 1 ? 1 : 0, minFret); fret <= maxFret; fret++) {
    const midi = openMidi + fret;
    const info = lookup.get(mod12(midi));
    if (info) hits.push({ fret, midi, info });
  }
  return hits;
}

const STANDARD_GUITAR6_DIFFS: readonly number[] = [5, 5, 5, 4, 5];

function isStandardGuitar6Tuning(tuning: readonly SpelledNote[]): boolean {
  if (tuning.length !== 6) return false;
  const midis = tuning.map(spelledToMidi);
  return STANDARD_GUITAR6_DIFFS.every((diff, i) => midis[i + 1]! - midis[i]! === diff);
}

function cagedQuality(scale: ScaleDefinition): 'major' | 'minor' | null {
  if (scale.id === 'chromatic') return null;
  if (scale.displayDegreeLabels.includes('3')) return 'major';
  if (scale.displayDegreeLabels.includes('♭3')) return 'minor';
  return null;
}

const CAGED_ANCHORS: ReadonlyArray<{
  readonly offset: number;
  readonly major: string;
  readonly minor: string;
}> = [
  { offset: -1, major: 'E', minor: 'Em' },
  { offset: 2, major: 'D', minor: 'Dm' },
  { offset: 4, major: 'C', minor: 'Cm' },
  { offset: 7, major: 'A', minor: 'Am' },
  { offset: 9, major: 'G', minor: 'Gm' },
];

export function buildBoxAt(
  tuning: readonly SpelledNote[],
  windowStart: number,
  maxFret: number,
  lookup: Map<number, ScaleDegreeInfo>
): FrettedScaleNote[] {
  const windowEnd = Math.min(maxFret, windowStart + 4);
  const preferOpen = windowStart === 0;
  const result: FrettedScaleNote[] = [];
  let minAllowedMidi = -1;

  tuning.forEach((openNote, stringIndex) => {
    const openMidi = spelledToMidi(openNote);
    const nextString = tuning[stringIndex + 1];
    const nextOpenMidi = nextString ? spelledToMidi(nextString) : Infinity;
    // En posición abierta, una nota pisada que ya suena al aire en la cuerda siguiente se toca
    // al aire (p. ej. el Si del 4.º traste de la 3.ª cuerda pasa a la 2.ª al aire): así lo
    // digitan las cajas abiertas habituales y se evita el estiramiento al 4.º traste.
    const keep = (h: { fret: number; midi: number }) =>
      h.midi > minAllowedMidi && !(preferOpen && h.fret > 0 && h.midi >= nextOpenMidi);
    let hits = findWindowFretsForString(openMidi, lookup, windowStart, windowEnd, preferOpen)
      .filter(keep);

    // Tolerancia de extensión de 1 traste si una cuerda queda vacía
    if (hits.length === 0 && windowEnd + 1 <= maxFret) {
      hits = findWindowFretsForString(openMidi, lookup, windowStart, windowEnd + 1, preferOpen)
        .filter(keep);
    }
    if (hits.length === 0 && windowStart > 0) {
      hits = findWindowFretsForString(openMidi, lookup, windowStart - 1, windowEnd, preferOpen)
        .filter(keep);
    }

    for (const h of hits) {
      result.push(makeNote(stringIndex, h.fret, h.midi, h.info));
      minAllowedMidi = h.midi;
    }
  });

  return result;
}

/**
 * Agrega las notas de la escala que la ventana de 5 trastes deja sin tocar entre dos cuerdas a más de
 * 5 semitonos, como en Drop D (Spec 051). Cada una va donde la mano se estira menos: más arriba en la
 * cuerda grave o antes en la siguiente. En la posición abierta, siempre en la grave.
 */
function fillSkippedNotes(
  notes: readonly FrettedScaleNote[],
  tuning: readonly SpelledNote[],
  windowStart: number,
  neckFrets: number,
  lookup: Map<number, ScaleDegreeInfo>
): FrettedScaleNote[] {
  const windowEnd = windowStart + 4;
  const result: FrettedScaleNote[] = [];
  notes.forEach((note, i) => {
    result.push(note);
    const next = notes[i + 1];
    if (!next || next.stringIndex === note.stringIndex) return;
    const lowOpen = spelledToMidi(tuning[note.stringIndex]!);
    const highOpen = spelledToMidi(tuning[next.stringIndex]!);
    for (let midi = note.midi + 1; midi < next.midi; midi++) {
      const info = lookup.get(mod12(midi));
      if (!info) continue;
      const lowFret = midi - lowOpen;
      const highFret = midi - highOpen;
      const onHighString =
        windowStart > 0 &&
        highFret >= 0 &&
        (lowFret > neckFrets || windowStart - highFret < lowFret - windowEnd);
      result.push(
        onHighString
          ? makeNote(next.stringIndex, highFret, midi, info)
          : makeNote(note.stringIndex, lowFret, midi, info)
      );
    }
  });
  return result;
}

export function listBoxPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number
): ScalePosition[] {
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const lowOpen = spelledToMidi(tuning[0]!);
  const firstRootFret = mod12(rootPc - mod12(lowOpen));
  const quality = isStandardGuitar6Tuning(tuning) ? cagedQuality(scale) : null;

  const seen = new Set<string>();
  const raw: Array<{
    start: number;
    minFret: number;
    maxFret: number;
    shapeName?: string;
    notes: FrettedScaleNote[];
  }> = [];

  for (const anchor of CAGED_ANCHORS) {
    const starts: number[] = [];
    if (anchor.offset === -1 && firstRootFret === 0) {
      starts.push(0);
      for (let s = 11; s <= maxFret; s += 12) starts.push(s);
    } else {
      const first = mod12(firstRootFret + anchor.offset);
      for (let s = first; s <= maxFret; s += 12) starts.push(s);
    }

    for (const start of starts) {
      const box = buildBoxAt(tuning, start, start + 5, lookup);
      const notes = fillSkippedNotes(box, tuning, start, maxFret, lookup);
      if (notes.length === 0) continue;
      const bounds = positionBounds(notes);
      if (bounds.maxFret > maxFret) continue;
      const sig = noteSignature(notes);
      if (seen.has(sig)) continue;
      seen.add(sig);
      raw.push({
        start,
        minFret: bounds.minFret,
        maxFret: bounds.maxFret,
        ...(quality ? { shapeName: anchor[quality] } : {}),
        notes,
      });
    }
  }

  raw.sort((a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret || a.start - b.start);
  return raw.map((p, i) => ({
    index: i + 1,
    minFret: p.minFret,
    maxFret: p.maxFret,
    ...(p.shapeName ? { shapeName: p.shapeName } : {}),
    label: formatPositionLabel(i + 1, p.minFret, p.maxFret, p.shapeName),
    notes: p.notes,
  }));
}
