// SPDX-License-Identifier: GPL-3.0-or-later
import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../../music/spelling';
import { spellScale, type ScaleDefinition } from '../../music/scales';
import type {
  FingeringSystem,
  FrettedScaleNote,
  FretboardNoteRole,
  ScaleDegreeInfo,
} from './types';

export function buildPcLookup(root: PitchName, scale: ScaleDefinition): Map<number, ScaleDegreeInfo> {
  const spelled = spellScale(root, scale);
  const rootPc = pitchClassOf(root);
  const chordIndices = new Set(scale.chordDegreeIndices);
  const charSet = new Set(scale.characteristicDegrees);
  const map = new Map<number, ScaleDegreeInfo>();

  scale.intervals.forEach((semi, idx) => {
    const pc = mod12(rootPc + semi);
    if (map.has(pc)) return;
    const label = scale.displayDegreeLabels[idx]!;
    let role: FretboardNoteRole = 'scale';
    if (idx === 0) role = 'root';
    else if (charSet.has(label)) role = 'characteristic';
    else if (chordIndices.has(idx)) role = 'chord';
    map.set(pc, {
      degreeIndex: idx,
      pitch: spelled[idx]!,
      degreeLabel: label,
      role,
    });
  });

  return map;
}

export function makeNote(
  stringIndex: number,
  fret: number,
  midi: number,
  info: ScaleDegreeInfo
): FrettedScaleNote {
  return {
    stringIndex,
    fret,
    midi,
    pitch: info.pitch,
    degreeLabel: info.degreeLabel,
    role: info.role,
  };
}

/** Mapa completo de notas válidas de la escala en todo el diapasón (para diagrama de vista previa). */
export function buildFretboardScaleMap(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number = 15
): FrettedScaleNote[] {
  const lookup = buildPcLookup(root, scale);
  const out: FrettedScaleNote[] = [];
  tuning.forEach((openNote, stringIndex) => {
    const openMidi = spelledToMidi(openNote);
    for (let fret = 0; fret <= maxFret; fret++) {
      const midi = openMidi + fret;
      const info = lookup.get(mod12(midi));
      if (info) out.push(makeNote(stringIndex, fret, midi, info));
    }
  });
  return out;
}

export function defaultMaxFretForTuning(tuning: readonly SpelledNote[]): number {
  if (tuning.length === 4) return 20;
  if (tuning.length === 5) return 24;
  if (tuning.length === 6 && spelledToMidi(tuning[0]!) <= 28) return 24;
  return 22;
}

export function noteSignature(notes: readonly FrettedScaleNote[]): string {
  return notes.map((n) => `${n.stringIndex}:${n.fret}`).join(',');
}

export function positionBounds(notes: readonly FrettedScaleNote[]): { minFret: number; maxFret: number } {
  if (notes.length === 0) return { minFret: 0, maxFret: 0 };
  let minFret = Infinity;
  let maxFret = -Infinity;
  for (const n of notes) {
    if (n.fret < minFret) minFret = n.fret;
    if (n.fret > maxFret) maxFret = n.fret;
  }
  return { minFret, maxFret };
}

export function formatPositionLabel(
  index: number,
  minFret: number,
  maxFret: number,
  shapeName?: string,
  startRootText?: string
): string {
  let label = `Posición ${index} · trastes ${minFret}–${maxFret}`;
  if (startRootText) label += ` · desde ${startRootText}`;
  return shapeName ? `${label} · forma de ${shapeName}` : label;
}

/** Sistemas que tienen sentido para la escala (3NPS solo en escalas de 5 a 8 notas, no arpegios). */
export function isFingeringSystemAvailable(system: FingeringSystem, scale: ScaleDefinition): boolean {
  if (system === '3nps') {
    return !scale.isArpeggio && scale.intervals.length >= 5 && scale.intervals.length <= 8;
  }
  return true;
}
