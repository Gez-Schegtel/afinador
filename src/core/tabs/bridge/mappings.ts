// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tablas y funciones puras de traducción entre enumeraciones/tipos de `alphaTab.model` y el
 * modelo canónico `ScoreDocument`. Núcleo 100 % puro sin dependencias de DOM ni React.
 */

import * as alphaTab from '@coderline/alphatab/core';
import {
  mod12,
  parseSpelledNote,
  spellMidi,
  defaultSharpPitchName,
  type Accidental,
  type SpelledNote,
} from '../../music/spelling';
import {
  type AccentType,
  type BendPoint,
  type BrushType,
  type DynamicLevel,
  type GraceType,
  type HarmonicType,
  type PickStroke,
  type SlideInType,
  type SlideOutType,
  type StructuralDirection,
  type TrackClef,
  type TrackFamily,
  type TripletFeel,
  type VibratoType,
} from '../model';
import type { BaseDuration } from '../rhythm';

const { model: m } = alphaTab;

export const TRIPLET_FEEL_TO_ALPHATAB: Readonly<Record<TripletFeel, number>> = {
  none: 0,
  'triplet-16th': 1,
  'triplet-8th': 2,
  'dotted-16th': 3,
  'dotted-8th': 4,
  'scottish-16th': 5,
  'scottish-8th': 6,
};

export function mapTripletFeelFromAlphaTab(raw: number): TripletFeel | undefined {
  const entry = (Object.entries(TRIPLET_FEEL_TO_ALPHATAB) as [TripletFeel, number][]).find(
    ([, v]) => v === raw
  );
  return entry && entry[0] !== 'none' ? entry[0] : undefined;
}

/** `NoteAccidentalMode` de alphaTab ↔ alteración escrita (solo los modos que fuerzan ortografía). */
export const ACCIDENTAL_TO_MODE: Readonly<Record<Accidental, number>> = {
  [-2]: 6, // ForceDoubleFlat
  [-1]: 5, // ForceFlat
  0: 2, // ForceNatural
  1: 3, // ForceSharp
  2: 4, // ForceDoubleSharp
};

export function mapAccidentalModeFromAlphaTab(mode: number): Accidental | undefined {
  const entry = Object.entries(ACCIDENTAL_TO_MODE).find(([, v]) => v === mode);
  return entry ? (Number(entry[0]) as Accidental) : undefined;
}

const FLAT_KEY_PC_SPELLINGS: readonly string[] = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
];

export function spellOpenMidiForKey(midi: number, keyFifths: number): SpelledNote {
  if (keyFifths < 0) {
    const pitchName = FLAT_KEY_PC_SPELLINGS[mod12(midi)]!;
    const octave = Math.floor(midi / 12) - 1;
    return parseSpelledNote(`${pitchName}${octave}`);
  }
  const pitch = defaultSharpPitchName(midi);
  return spellMidi(midi, pitch);
}

export function clampBaseDuration(raw: number): BaseDuration {
  switch (raw) {
    case 1:
    case 2:
    case 4:
    case 8:
    case 16:
    case 32:
    case 64:
      return raw;
    case -4:
    case -2:
      return 1;
    case 128:
    case 256:
      return 64;
    default:
      return 4;
  }
}

export function durationFromBase(d: BaseDuration): alphaTab.model.Duration {
  switch (d) {
    case 1:
      return m.Duration.Whole;
    case 2:
      return m.Duration.Half;
    case 4:
      return m.Duration.Quarter;
    case 8:
      return m.Duration.Eighth;
    case 16:
      return m.Duration.Sixteenth;
    case 32:
      return m.Duration.ThirtySecond;
    case 64:
      return m.Duration.SixtyFourth;
  }
}

export function mapHarmonicFromAlphaTab(h: alphaTab.model.HarmonicType): HarmonicType | undefined {
  switch (h) {
    case m.HarmonicType.Natural:
      return 'natural';
    case m.HarmonicType.Artificial:
      return 'artificial';
    case m.HarmonicType.Pinch:
      return 'pinch';
    case m.HarmonicType.Tap:
      return 'tap';
    case m.HarmonicType.Semi:
      return 'semi';
    default:
      return undefined;
  }
}

export function mapHarmonicToAlphaTab(h: HarmonicType | undefined): alphaTab.model.HarmonicType {
  switch (h) {
    case 'natural':
      return m.HarmonicType.Natural;
    case 'artificial':
      return m.HarmonicType.Artificial;
    case 'pinch':
      return m.HarmonicType.Pinch;
    case 'tap':
      return m.HarmonicType.Tap;
    case 'semi':
      return m.HarmonicType.Semi;
    default:
      return m.HarmonicType.None;
  }
}

export function mapSlideInFromAlphaTab(s: alphaTab.model.SlideInType): SlideInType | undefined {
  switch (s) {
    case m.SlideInType.IntoFromBelow:
      return 'intoFromBelow';
    case m.SlideInType.IntoFromAbove:
      return 'intoFromAbove';
    default:
      return undefined;
  }
}

export function mapSlideInToAlphaTab(s: SlideInType | undefined): alphaTab.model.SlideInType {
  switch (s) {
    case 'intoFromBelow':
      return m.SlideInType.IntoFromBelow;
    case 'intoFromAbove':
      return m.SlideInType.IntoFromAbove;
    default:
      return m.SlideInType.None;
  }
}

export function mapSlideOutFromAlphaTab(s: alphaTab.model.SlideOutType): SlideOutType | undefined {
  switch (s) {
    case m.SlideOutType.Shift:
      return 'shift';
    case m.SlideOutType.Legato:
      return 'legato';
    case m.SlideOutType.OutUp:
      return 'outUp';
    case m.SlideOutType.OutDown:
      return 'outDown';
    default:
      return undefined;
  }
}

export function mapSlideOutToAlphaTab(s: SlideOutType | undefined): alphaTab.model.SlideOutType {
  switch (s) {
    case 'shift':
      return m.SlideOutType.Shift;
    case 'legato':
      return m.SlideOutType.Legato;
    case 'outUp':
      return m.SlideOutType.OutUp;
    case 'outDown':
      return m.SlideOutType.OutDown;
    default:
      return m.SlideOutType.None;
  }
}

export function mapVibratoFromAlphaTab(v: alphaTab.model.VibratoType): VibratoType {
  switch (v) {
    case m.VibratoType.Slight:
      return 'slight';
    case m.VibratoType.Wide:
      return 'wide';
    default:
      return 'none';
  }
}

export function mapVibratoToAlphaTab(v: VibratoType | undefined): alphaTab.model.VibratoType {
  switch (v) {
    case 'slight':
      return m.VibratoType.Slight;
    case 'wide':
      return m.VibratoType.Wide;
    default:
      return m.VibratoType.None;
  }
}

export function mapBrushFromAlphaTab(b: alphaTab.model.BrushType): BrushType | undefined {
  switch (b) {
    case m.BrushType.BrushUp:
      return 'brushUp';
    case m.BrushType.BrushDown:
      return 'brushDown';
    case m.BrushType.ArpeggioUp:
      return 'arpeggioUp';
    case m.BrushType.ArpeggioDown:
      return 'arpeggioDown';
    default:
      return undefined;
  }
}

export function mapBrushToAlphaTab(b: BrushType | undefined): alphaTab.model.BrushType {
  switch (b) {
    case 'brushUp':
      return m.BrushType.BrushUp;
    case 'brushDown':
      return m.BrushType.BrushDown;
    case 'arpeggioUp':
      return m.BrushType.ArpeggioUp;
    case 'arpeggioDown':
      return m.BrushType.ArpeggioDown;
    default:
      return m.BrushType.None;
  }
}

export function mapPickFromAlphaTab(p: alphaTab.model.PickStroke): PickStroke | undefined {
  switch (p) {
    case m.PickStroke.Up:
      return 'up';
    case m.PickStroke.Down:
      return 'down';
    default:
      return undefined;
  }
}

export function mapPickToAlphaTab(p: PickStroke | undefined): alphaTab.model.PickStroke {
  switch (p) {
    case 'up':
      return m.PickStroke.Up;
    case 'down':
      return m.PickStroke.Down;
    default:
      return m.PickStroke.None;
  }
}

export function mapDynamicFromAlphaTab(d: alphaTab.model.DynamicValue): DynamicLevel | undefined {
  switch (d) {
    case m.DynamicValue.PPP:
    case m.DynamicValue.PPPP:
    case m.DynamicValue.PPPPP:
    case m.DynamicValue.PPPPPP:
      return 'ppp';
    case m.DynamicValue.PP:
      return 'pp';
    case m.DynamicValue.P:
      return 'p';
    case m.DynamicValue.MP:
      return 'mp';
    case m.DynamicValue.MF:
      return 'mf';
    case m.DynamicValue.F:
      return 'f';
    case m.DynamicValue.FF:
      return 'ff';
    case m.DynamicValue.FFF:
    case m.DynamicValue.FFFF:
    case m.DynamicValue.FFFFF:
    case m.DynamicValue.FFFFFF:
      return 'fff';
    default:
      return undefined;
  }
}

export function mapDynamicToAlphaTab(d: DynamicLevel | undefined): alphaTab.model.DynamicValue {
  switch (d) {
    case 'ppp':
      return m.DynamicValue.PPP;
    case 'pp':
      return m.DynamicValue.PP;
    case 'p':
      return m.DynamicValue.P;
    case 'mp':
      return m.DynamicValue.MP;
    case 'mf':
      return m.DynamicValue.MF;
    case 'f':
      return m.DynamicValue.F;
    case 'ff':
      return m.DynamicValue.FF;
    case 'fff':
      return m.DynamicValue.FFF;
    default:
      return m.DynamicValue.F;
  }
}

export function mapAccentFromAlphaTab(a: alphaTab.model.AccentuationType): AccentType {
  switch (a) {
    case m.AccentuationType.Normal:
      return 'normal';
    case m.AccentuationType.Heavy:
      return 'heavy';
    default:
      return 'none';
  }
}

export function mapAccentToAlphaTab(a: AccentType): alphaTab.model.AccentuationType {
  switch (a) {
    case 'normal':
      return m.AccentuationType.Normal;
    case 'heavy':
      return m.AccentuationType.Heavy;
    default:
      return m.AccentuationType.None;
  }
}

export function mapGraceFromAlphaTab(g: alphaTab.model.GraceType): GraceType | undefined {
  switch (g) {
    case m.GraceType.OnBeat:
      return 'onBeat';
    case m.GraceType.BeforeBeat:
    case m.GraceType.BendGrace:
      return 'beforeBeat';
    default:
      return undefined;
  }
}

export function mapGraceToAlphaTab(g: GraceType | undefined): alphaTab.model.GraceType {
  switch (g) {
    case 'onBeat':
      return m.GraceType.OnBeat;
    case 'beforeBeat':
      return m.GraceType.BeforeBeat;
    default:
      return m.GraceType.None;
  }
}

export function mapBendPointsFromAlphaTab(
  points: readonly alphaTab.model.BendPoint[] | null | undefined
): BendPoint[] {
  if (!points || points.length === 0) return [];
  return points.map((p) => ({
    offset: Math.max(0, Math.min(100, Math.round((p.offset / 60) * 100))),
    value: p.value,
  }));
}

export function decodeAlternateEndingsMask(mask: number): number[] {
  if (!mask) return [];
  const list: number[] = [];
  for (let bit = 0; bit < 16; bit++) {
    if ((mask & (1 << bit)) !== 0) list.push(bit + 1);
  }
  return list;
}

export function encodeAlternateEndingsMask(endings: readonly number[]): number {
  let mask = 0;
  for (const num of endings) {
    if (num >= 1 && num <= 16) mask |= 1 << (num - 1);
  }
  return mask;
}

export function inferTrackFamily(
  staff: alphaTab.model.Staff | undefined,
  program: number,
  primaryChannel: number,
  tuningMidis: readonly number[],
  trackName: string,
  staffCount: number = 1
): TrackFamily {
  if (staff?.isPercussion || primaryChannel === 9) return 'drums';
  if (program >= 32 && program <= 39) return 'bass';
  if (program >= 24 && program <= 31) return 'guitar';
  // Sin programa en el archivo, alphaTab deja `0` (piano): si la pista tiene cuerdas, mandan ellas.
  if (program >= 0 && program <= 23 && tuningMidis.length === 0) return 'keyboard';
  if (staffCount >= 2 && tuningMidis.length === 0) return 'keyboard';
  if (tuningMidis.length >= 4 && tuningMidis.length <= 8) {
    const lowest = Math.min(...tuningMidis);
    if (lowest <= 33 && tuningMidis.length <= 6 && /bass|bajo/i.test(trackName)) {
      return 'bass';
    }
    return 'guitar';
  }
  if (/bass|bajo/i.test(trackName)) return 'bass';
  if (/drum|bat|perc/i.test(trackName)) return 'drums';
  if (/piano|key|teclad|synth|organ|pad|acompa/i.test(trackName) || (program >= 88 && program <= 95)) {
    return 'keyboard';
  }
  return 'other';
}

export interface AlphaTabClefConfig {
  readonly clef: alphaTab.model.Clef;
  readonly ottava: alphaTab.model.Ottavia;
  readonly displayTranspositionPitch: number;
  readonly isGrandStaff: boolean;
}

/** Traduce `TrackClef` a la configuración exacta de `alphaTab` preservando alturas reales y 8vb. */
export function mapTrackClefToAlphaTab(
  clef: TrackClef,
  hasTuning: boolean
): AlphaTabClefConfig {
  switch (clef) {
    case 'percussion':
      return {
        clef: m.Clef.Neutral,
        ottava: m.Ottavia.Regular,
        displayTranspositionPitch: 0,
        isGrandStaff: false,
      };
    case 'grand':
      return {
        clef: m.Clef.G2,
        ottava: m.Ottavia.Regular,
        displayTranspositionPitch: 0,
        isGrandStaff: true,
      };
    case 'treble':
      return {
        clef: m.Clef.G2,
        ottava: m.Ottavia.Regular,
        displayTranspositionPitch: 0,
        isGrandStaff: false,
      };
    case 'treble-8vb':
      return {
        clef: m.Clef.G2,
        ottava: m.Ottavia._8vb,
        displayTranspositionPitch: 0,
        isGrandStaff: false,
      };
    case 'bass':
      return {
        clef: m.Clef.F4,
        ottava: m.Ottavia.Regular,
        displayTranspositionPitch: 0,
        isGrandStaff: false,
      };
    case 'bass-8vb':
      return {
        clef: m.Clef.F4,
        ottava: hasTuning ? m.Ottavia.Regular : m.Ottavia._8vb,
        displayTranspositionPitch: hasTuning ? -12 : 0,
        isGrandStaff: false,
      };
    case 'alto':
      return {
        clef: m.Clef.C3,
        ottava: m.Ottavia.Regular,
        displayTranspositionPitch: 0,
        isGrandStaff: false,
      };
    case 'tenor':
      return {
        clef: m.Clef.C4,
        ottava: m.Ottavia.Regular,
        displayTranspositionPitch: 0,
        isGrandStaff: false,
      };
  }
}

/** Infiere la clave canónica desde un `alphaTab.model.Track` importado. */
export function inferTrackClefFromAlphaTab(
  abTrack: alphaTab.model.Track,
  isPercussion: boolean,
  hasTuning: boolean
): TrackClef | undefined {
  if (isPercussion) return 'percussion';
  if (!hasTuning && abTrack.staves.length >= 2) return 'grand';
  const primaryStaff = abTrack.staves[0];
  const firstBar = primaryStaff?.bars[0];
  if (!primaryStaff || !firstBar) return undefined;
  switch (firstBar.clef) {
    case m.Clef.C3:
      return 'alto';
    case m.Clef.C4:
      return 'tenor';
    case m.Clef.F4:
      if (
        (hasTuning &&
          (primaryStaff.displayTranspositionPitch === -12 ||
            firstBar.clefOttava === m.Ottavia._8vb)) ||
        (!hasTuning && firstBar.clefOttava === m.Ottavia._8vb)
      ) {
        return 'bass-8vb';
      }
      return 'bass';
    case m.Clef.G2:
      if (
        firstBar.clefOttava === m.Ottavia._8vb ||
        (hasTuning && primaryStaff.displayTranspositionPitch === -12)
      ) {
        return 'treble-8vb';
      }
      return 'treble';
    default:
      return undefined;
  }
}

export function mapDirectionsFromMasterBar(mb: alphaTab.model.MasterBar): StructuralDirection[] | undefined {
  if (!mb.directions || mb.directions.size === 0) return undefined;
  const out: StructuralDirection[] = [];
  for (const dir of mb.directions) {
    if (dir === m.Direction.JumpDaCapo || dir === m.Direction.JumpDaCapoAlCoda || dir === m.Direction.JumpDaCapoAlFine) {
      out.push('dc');
    } else if (dir === m.Direction.JumpDalSegno || dir === m.Direction.JumpDalSegnoAlCoda || dir === m.Direction.JumpDalSegnoAlFine) {
      out.push('ds');
    } else if (dir === m.Direction.TargetSegno || dir === m.Direction.TargetSegnoSegno) {
      out.push('segno');
    } else if (dir === m.Direction.TargetCoda || dir === m.Direction.JumpDaCoda) {
      out.push('coda');
    } else if (dir === m.Direction.TargetFine) {
      out.push('fine');
    }
  }
  return out.length > 0 ? out : undefined;
}
