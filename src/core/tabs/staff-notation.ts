// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Motor puro de notación en pentagrama (Spec 046): geometría diatónica por clave,
 * posiciones de armadura, resolución de alteraciones por compás, líneas adicionales,
 * desplazamiento de segundas y agrupación de tresillos/grupos irregulares.
 *
 * 100 % libre de React y DOM (`GEMINI.md §2.4`). Cifrado inglés `C D E F G A B` (`Spec 039`).
 */

import { keySignatureAccidental } from '../music/key-signature';
import {
  LETTERS,
  defaultFlatPitchName,
  defaultSharpPitchName,
  letterIndex,
  letterPitchClass,
  mod12,
  pitchNameFromAccidental,
  spellMidi,
  type Accidental,
  type Letter,
  type SpelledNote,
} from '../music/spelling';
import { resolveTrackClef, type ScoreBeat, type ScoreTrack, type TrackClef } from './model';
import type { TupletRatio } from './rhythm';

export type SingleStaffClef =
  | 'treble'
  | 'treble-8vb'
  | 'bass'
  | 'bass-8vb'
  | 'alto'
  | 'tenor';

export interface KeySignatureOption {
  readonly fifths: number;
  readonly label: string;
}

export const KEY_SIGNATURE_OPTIONS: readonly KeySignatureOption[] = [
  { fifths: -7, label: '7♭ (C♭ mayor / A♭m)' },
  { fifths: -6, label: '6♭ (G♭ mayor / E♭m)' },
  { fifths: -5, label: '5♭ (D♭ mayor / B♭m)' },
  { fifths: -4, label: '4♭ (A♭ mayor / Fm)' },
  { fifths: -3, label: '3♭ (E♭ mayor / Cm)' },
  { fifths: -2, label: '2♭ (B♭ mayor / Gm)' },
  { fifths: -1, label: '1♭ (F mayor / Dm)' },
  { fifths: 0, label: '0 (C mayor / Am)' },
  { fifths: 1, label: '1♯ (G mayor / Em)' },
  { fifths: 2, label: '2♯ (D mayor / Bm)' },
  { fifths: 3, label: '3♯ (A mayor / F♯m)' },
  { fifths: 4, label: '4♯ (E mayor / C♯m)' },
  { fifths: 5, label: '5♯ (B mayor / G♯m)' },
  { fifths: 6, label: '6♯ (F♯ mayor / D♯m)' },
  { fifths: 7, label: '7♯ (C♯ mayor / A♯m)' },
];

export interface StaffClefGeometry {
  /** Paso diatónico (`octave * 7 + letterIdx`) de la línea inferior (step 0) tal como se escribe. */
  readonly writtenBottomStep: number;
  /** Octavas sumadas al escribir respecto del sonido real (`+1` para `8vb`, `0` para altura real). */
  readonly displayOctaveOffset: 0 | 1;
  /** Posiciones verticales (`0` = 1.ª línea, `8` = 5.ª línea) de los 7 sostenidos `F C G D A E B`. */
  readonly sharpLineSteps: readonly number[];
  /** Posiciones verticales de los 7 bemoles `B E A D G C F`. */
  readonly flatLineSteps: readonly number[];
  /** Texto visible del símbolo de clave. */
  readonly glyph: string;
}

export const STAFF_CLEF_GEOMETRY: Readonly<Record<SingleStaffClef, StaffClefGeometry>> = {
  treble: {
    writtenBottomStep: 30, // E4
    displayOctaveOffset: 0,
    sharpLineSteps: [8, 5, 9, 6, 3, 7, 4],
    flatLineSteps: [4, 7, 3, 6, 2, 5, 1],
    glyph: '𝄞',
  },
  'treble-8vb': {
    writtenBottomStep: 30, // E4 escrito (suena E3)
    displayOctaveOffset: 1,
    sharpLineSteps: [8, 5, 9, 6, 3, 7, 4],
    flatLineSteps: [4, 7, 3, 6, 2, 5, 1],
    glyph: '𝄞8',
  },
  bass: {
    writtenBottomStep: 18, // G2
    displayOctaveOffset: 0,
    sharpLineSteps: [6, 3, 7, 4, 1, 5, 2],
    flatLineSteps: [2, 5, 1, 4, 0, 3, -1],
    glyph: '𝄢',
  },
  'bass-8vb': {
    writtenBottomStep: 18, // G2 escrito (suena G1)
    displayOctaveOffset: 1,
    sharpLineSteps: [6, 3, 7, 4, 1, 5, 2],
    flatLineSteps: [2, 5, 1, 4, 0, 3, -1],
    glyph: '𝄢8',
  },
  alto: {
    writtenBottomStep: 24, // F3 (C4 en línea 3 = paso 4)
    displayOctaveOffset: 0,
    sharpLineSteps: [7, 4, 8, 5, 2, 6, 3],
    flatLineSteps: [3, 6, 2, 5, 1, 4, 0],
    glyph: '𝄡',
  },
  tenor: {
    writtenBottomStep: 22, // D3 (C4 en línea 4 = paso 6)
    displayOctaveOffset: 0,
    sharpLineSteps: [2, 6, 3, 7, 4, 8, 5],
    flatLineSteps: [5, 8, 4, 7, 3, 6, 2],
    glyph: '𝄡',
  },
};

export function spelledToDiatonicStep(note: Pick<SpelledNote, 'letter' | 'octave'>): number {
  return note.octave * 7 + letterIndex(note.letter);
}

export function diatonicStepToLetterOctave(step: number): { letter: Letter; octave: number } {
  const octave = Math.floor(step / 7);
  const idx = ((step % 7) + 7) % 7;
  return { letter: LETTERS[idx]!, octave };
}

export function diatonicStepToMidi(step: number, accidental: Accidental = 0): number {
  const { letter, octave } = diatonicStepToLetterOctave(step);
  return Math.max(0, Math.min(127, (octave + 1) * 12 + letterPitchClass(letter) + accidental));
}

export function subClefsForTrack(clef: TrackClef): readonly SingleStaffClef[] {
  if (clef === 'grand') return ['treble', 'bass'];
  if (clef === 'percussion') return ['treble'];
  return [clef];
}

export function defaultReferenceMidiForClef(clef: TrackClef): number {
  switch (clef) {
    case 'treble':
      return 71; // B4
    case 'treble-8vb':
      return 59; // B3 (escrito B4)
    case 'bass':
      return 50; // D3
    case 'bass-8vb':
      return 38; // D2 (escrito D3)
    case 'alto':
      return 60; // C4
    case 'tenor':
      return 57; // A3
    case 'grand':
      return 60; // C4
    case 'percussion':
      return 60;
  }
}

export function staffLineStepForSpelled(
  spelled: Pick<SpelledNote, 'letter' | 'octave'>,
  subClef: SingleStaffClef
): number {
  const geom = STAFF_CLEF_GEOMETRY[subClef];
  const writtenStep = spelledToDiatonicStep(spelled) + geom.displayOctaveOffset * 7;
  return writtenStep - geom.writtenBottomStep;
}

export function spelledFromStaffLineStep(
  staffLineStep: number,
  subClef: SingleStaffClef,
  fifths: number
): SpelledNote {
  const geom = STAFF_CLEF_GEOMETRY[subClef];
  const writtenStep = geom.writtenBottomStep + Math.round(staffLineStep);
  const soundingStep = writtenStep - geom.displayOctaveOffset * 7;
  const { letter, octave } = diatonicStepToLetterOctave(soundingStep);
  const accidental = keySignatureAccidental(fifths, letter);
  return { letter, accidental, octave };
}

export function keySignatureGlyphSteps(
  fifths: number,
  subClef: SingleStaffClef
): readonly { readonly step: number; readonly symbol: '♯' | '♭' }[] {
  const clamped = Math.max(-7, Math.min(7, Math.trunc(fifths)));
  if (clamped === 0) return [];
  const geom = STAFF_CLEF_GEOMETRY[subClef];
  if (clamped > 0) {
    return geom.sharpLineSteps.slice(0, clamped).map((step) => ({ step, symbol: '♯' as const }));
  }
  return geom.flatLineSteps.slice(0, -clamped).map((step) => ({ step, symbol: '♭' as const }));
}

/**
 * Deletrea un MIDI según la armadura `fifths` (y opcionalmente `forcedAccidental`),
 * priorizando los grados diatónicos propios de la tonalidad.
 */
export function spellNoteForKeySignature(
  midi: number,
  fifths: number,
  forcedAccidental?: Accidental
): SpelledNote {
  const rounded = Math.max(0, Math.min(127, Math.round(midi)));
  if (forcedAccidental !== undefined) {
    const explicit = pitchNameFromAccidental(rounded, forcedAccidental);
    if (explicit) return spellMidi(rounded, explicit);
  }
  const pc = mod12(rounded);
  for (const letter of LETTERS) {
    const acc = keySignatureAccidental(fifths, letter);
    if (mod12(letterPitchClass(letter) + acc) === pc) {
      return spellMidi(rounded, { letter, accidental: acc });
    }
  }
  const fallback = fifths < 0 ? defaultFlatPitchName(pc) : defaultSharpPitchName(pc);
  return spellMidi(rounded, fallback);
}

/** Elige la altura más cercana a `refMidi` para la letra dada respetando la armadura `fifths`. */
export function nearestDiatonicMidiForLetter(
  letter: Letter,
  refMidi: number,
  fifths: number
): { readonly midi: number; readonly spelled: SpelledNote } {
  const acc = keySignatureAccidental(fifths, letter);
  const basePc = letterPitchClass(letter) + acc;
  let bestMidi = 60;
  let bestDist = Infinity;
  let bestOctave = 4;
  for (let oct = 1; oct <= 7; oct++) {
    const candidateMidi = (oct + 1) * 12 + basePc;
    if (candidateMidi < 21 || candidateMidi > 108) continue;
    const dist = Math.abs(candidateMidi - refMidi);
    if (dist < bestDist) {
      bestDist = dist;
      bestMidi = candidateMidi;
      bestOctave = oct;
    }
  }
  return {
    midi: bestMidi,
    spelled: { letter, accidental: acc, octave: bestOctave },
  };
}

/** Pasos pares donde hay que dibujar líneas adicionales (`<= -2` o `>= 10`). */
export function computeLedgerLines(staffLineStep: number): number[] {
  const lines: number[] = [];
  if (staffLineStep <= -2) {
    for (let s = -2; s >= staffLineStep; s -= 2) lines.push(s);
  } else if (staffLineStep >= 10) {
    for (let s = 10; s <= staffLineStep; s += 2) lines.push(s);
  }
  return lines;
}

export interface StaffDisplayNote {
  readonly noteId: string;
  readonly midi: number;
  readonly spelled: SpelledNote;
  readonly subStaffIndex: 0 | 1;
  readonly subClef: SingleStaffClef;
  readonly staffLineStep: number;
  readonly displayedAccidental: Accidental | null;
  readonly ledgerLines: readonly number[];
  readonly headShiftX: 0 | 1;
  readonly tieDestination: boolean;
  readonly deadNote: boolean;
  readonly ghostNote: boolean;
}

export interface StaffDisplayBeat {
  readonly beatId: string;
  readonly notes: readonly StaffDisplayNote[];
  readonly stemDirectionByStaff: readonly ('up' | 'down')[];
}

export function resolveSubStaffForNote(
  midi: number,
  clef: TrackClef
): { readonly subStaffIndex: 0 | 1; readonly subClef: SingleStaffClef } {
  if (clef === 'grand') {
    return midi >= 60
      ? { subStaffIndex: 0, subClef: 'treble' }
      : { subStaffIndex: 1, subClef: 'bass' };
  }
  if (clef === 'percussion') {
    return { subStaffIndex: 0, subClef: 'treble' };
  }
  return { subStaffIndex: 0, subClef: clef };
}

/**
 * Resuelve posiciones verticales, desplazamiento de segundas y alteraciones accidentales
 * visibles dentro de un compás (aplicando cancelación por compás según armadura).
 */
export function resolveBarDisplayBeats(
  beats: readonly ScoreBeat[],
  fifths: number,
  clef: TrackClef
): StaffDisplayBeat[] {
  const subClefs = subClefsForTrack(clef);
  const barAccidentals = new Map<string, Accidental>();

  return beats.map((beat) => {
    if (beat.isRest || beat.notes.length === 0) {
      return {
        beatId: beat.id,
        notes: [],
        stemDirectionByStaff: subClefs.map(() => 'up' as const),
      };
    }

    const rawNotes: StaffDisplayNote[] = beat.notes.map((note) => {
      const spelled = spellNoteForKeySignature(note.midi, fifths, note.spelledAccidental);
      const { subStaffIndex, subClef } = resolveSubStaffForNote(note.midi, clef);
      const staffLineStep = staffLineStepForSpelled(spelled, subClef);
      const stateKey = `${subStaffIndex}:${staffLineStep}`;
      const keyAcc = keySignatureAccidental(fifths, spelled.letter);
      const activeAcc = barAccidentals.has(stateKey) ? barAccidentals.get(stateKey)! : keyAcc;

      let displayedAccidental: Accidental | null = null;
      if (spelled.accidental !== activeAcc) {
        displayedAccidental = spelled.accidental;
        barAccidentals.set(stateKey, spelled.accidental);
      }

      return {
        noteId: note.id,
        midi: note.midi,
        spelled,
        subStaffIndex,
        subClef,
        staffLineStep,
        displayedAccidental,
        ledgerLines: computeLedgerLines(staffLineStep),
        headShiftX: 0,
        tieDestination: note.tieDestination,
        deadNote: note.deadNote,
        ghostNote: note.ghostNote,
      };
    });

    const positionedBySub: StaffDisplayNote[] = [];
    const stemDirectionByStaff: ('up' | 'down')[] = subClefs.map((_, sIdx) => {
      const inStaff = rawNotes
        .filter((n) => n.subStaffIndex === sIdx)
        .sort((a, b) => a.staffLineStep - b.staffLineStep);
      if (inStaff.length === 0) return 'up';
      let prevShift: 0 | 1 = 0;
      let prevStep = -999;
      let stepSum = 0;
      for (const n of inStaff) {
        const shift: 0 | 1 = n.staffLineStep - prevStep === 1 && prevShift === 0 ? 1 : 0;
        positionedBySub.push(shift === 0 ? n : { ...n, headShiftX: 1 });
        prevStep = n.staffLineStep;
        prevShift = shift;
        stepSum += n.staffLineStep;
      }
      return stepSum / inStaff.length >= 4 ? 'down' : 'up';
    });

    return {
      beatId: beat.id,
      notes: positionedBySub,
      stemDirectionByStaff,
    };
  });
}

export interface StaffTupletBracket {
  readonly startBeatIndex: number;
  readonly endBeatIndex: number;
  readonly ratio: TupletRatio;
}

/** Agrupa pulsos consecutivos con la misma razón de grupo irregular hasta `enter` notas. */
export function computeTupletBrackets(beats: readonly ScoreBeat[]): StaffTupletBracket[] {
  const brackets: StaffTupletBracket[] = [];
  let i = 0;
  while (i < beats.length) {
    const first = beats[i]!;
    if (!first.tuplet) {
      i++;
      continue;
    }
    const { enter, in: normal } = first.tuplet;
    const start = i;
    let count = 1;
    while (i + 1 < beats.length && count < enter) {
      const next = beats[i + 1]!;
      if (!next.tuplet || next.tuplet.enter !== enter || next.tuplet.in !== normal) break;
      i++;
      count++;
    }
    brackets.push({ startBeatIndex: start, endBeatIndex: i, ratio: { enter, in: normal } });
    i++;
  }
  return brackets;
}

/** Devuelve la lista legible de notas del pulso (p. ej. `C4 + E4`) en cifrado inglés. */
export function formatBeatNotesLabel(
  beat: ScoreBeat,
  fifths: number,
  track?: Pick<ScoreTrack, 'clef' | 'isPercussion' | 'family' | 'tuning'>
): string {
  if (beat.isRest || beat.notes.length === 0) return '—';
  if (track && track.isPercussion) {
    return beat.notes.map((n) => String(n.percussionArticulation ?? n.midi)).join('+');
  }
  const sorted = [...beat.notes].sort((a, b) => a.midi - b.midi);
  const clef = track ? resolveTrackClef(track) : 'treble';
  void clef;
  return sorted
    .map((n) => {
      const sp = spellNoteForKeySignature(n.midi, fifths, n.spelledAccidental);
      return `${sp.letter}${sp.accidental === -2 ? '𝄫' : sp.accidental === -1 ? '♭' : sp.accidental === 1 ? '♯' : sp.accidental === 2 ? '𝄪' : ''}${sp.octave}`;
    })
    .join(' ');
}
