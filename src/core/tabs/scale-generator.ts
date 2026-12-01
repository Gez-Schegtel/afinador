// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generador procedimental determinístico de ejercicios de escalas, modos y arpegios en
 * formato `ScoreDocument` (Spec 010). Usa aritmética exacta PPQ = 960 y cero IA.
 */

import { findQuality, spellChord, type ChordQuality } from '../music/chords';
import { modalProgression } from '../music/harmony';
import { interval, transpose } from '../music/intervals';
import { keySignatureForScale } from '../music/key-signature';
import { type ScaleDefinition } from '../music/scales';
import {
  defaultFlatPitchName,
  defaultSharpPitchName,
  mod12,
  pitchClassOf,
  spelledToMidi,
  type Accidental,
  type PitchName,
  type SpelledNote,
} from '../music/spelling';
import {
  PPQ,
  WHOLE_TICKS,
  barCapacityTicks,
  rational,
  ticksToNumberFloor,
  type BaseDuration,
  type DotCount,
  type TupletRatio,
} from './rhythm';
import {
  type AccentType,
  type BrushType,
  type DynamicLevel,
  type KeySignature,
  type MasterBar,
  type PickStroke,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
  type ScoreOrigin,
  type ScoreTrack,
  type TrackFamily,
  type TripletFeel,
} from './model';
import {
  buildFretboardScaleMap,
  computeScaleFingering,
  isFingeringSystemAvailable,
  listScalePositions,
  type FingeringRequest,
  type FingeringSystem,
  type FrettedScaleNote,
  type ScalePosition,
} from './scale-fingering';

export type MelodicPatternId =
  | 'asc-desc'
  | 'asc'
  | 'desc'
  | 'thirds'
  | 'groups-3'
  | 'groups-4'
  | 'pedal-tone'
  | 'string-skipping'
  | 'sweep'
  | 'neck-tour';

export const MELODIC_PATTERN_LABELS: Readonly<Record<MelodicPatternId, string>> = {
  'asc-desc': 'Ascendente y descendente',
  asc: 'Solo ascendente',
  desc: 'Solo descendente',
  thirds: 'Por terceras diatónicas',
  'groups-3': 'Grupos de 3 notas (1-2-3, 2-3-4…)',
  'groups-4': 'Grupos de 4 notas (1-2-3-4…)',
  'pedal-tone': 'Pedal Tone (nota pivote)',
  'string-skipping': 'String Skipping (salto de cuerda)',
  sweep: 'Sweep Picking (ciclo cerrado)',
  'neck-tour': 'Recorrido por el mástil',
};

export type ScaleRhythmFigure =
  | 'quarter'
  | 'eighth'
  | 'triplet-eighth'
  | 'sixteenth';

export const SCALE_RHYTHM_LABELS: Readonly<Record<ScaleRhythmFigure, string>> = {
  quarter: 'Negras (1/4)',
  eighth: 'Corcheas (1/8)',
  'triplet-eighth': 'Tresillos de corchea (3)',
  sixteenth: 'Semicorcheas (1/16)',
};

export type ScaleArticulation = 'alternate' | 'legato' | 'palm-mute';

export const SCALE_ARTICULATION_LABELS: Readonly<Record<ScaleArticulation, string>> = {
  alternate: 'Púa alterna',
  legato: 'Legato (Hammer / Pull)',
  'palm-mute': 'Palm Mute',
};

export type DrumBackingStyle = 'none' | 'rock' | 'ballad' | 'shuffle' | 'hihat';

export const DRUM_BACKING_LABELS: Readonly<Record<DrumBackingStyle, string>> = {
  none: 'Sin batería',
  rock: 'Rock 4/4',
  ballad: 'Balada (half-time)',
  shuffle: 'Shuffle / Swing',
  hihat: 'Clic de Hi-Hat',
};

export type ScaleBackingMode = 'none' | 'pedal' | 'progression';

export const SCALE_BACKING_LABELS: Readonly<Record<ScaleBackingMode, string>> = {
  none: 'Sin acompañamiento',
  pedal: 'Acorde pedal',
  progression: 'Progresión del modo',
};

export interface ScaleExerciseOptions {
  readonly id?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly bpm?: number;
  readonly tuning: readonly SpelledNote[];
  readonly instrumentFamily?: TrackFamily;
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly system: FingeringSystem;
  readonly position?: number;
  readonly maxFret?: number;
  readonly stringIndex?: number;
  readonly sweepStrings?: 3 | 4 | 5;
  readonly pattern: MelodicPatternId;
  /** Recorrido en una sola pasada cambiando de posición en cada cuerda (Spec 015 §2.5). */
  readonly diagonal3nps?: boolean;
  /**
   * Empieza (y termina) el ejercicio en la tónica aunque la posición elegida tenga notas más
   * graves que ella. Por defecto `true`. Con `false` se recorre la posición desde su nota más grave.
   */
  readonly fromRoot?: boolean;
  /** Secuencia ya digitada (omite digitación y patrón): estudios de fábrica hechos a medida. */
  readonly sequence?: readonly FrettedScaleNote[];
  /**
   * Repite la nota más aguda en el cambio de dirección para terceras, grupos de 3 y grupos de 4.
   * Por defecto `true`; con `false` la bajada empieza en la nota siguiente (Spec 020 §2.1).
   */
  readonly repeatTurn?: boolean;
  /** Cierra con una nota larga en la tónica (por defecto `true`). */
  readonly closeOnRoot?: boolean;
  readonly rhythm: ScaleRhythmFigure;
  readonly articulation: ScaleArticulation;
  readonly drumStyle?: DrumBackingStyle;
  readonly modalDrone?: boolean;
  /** Modo de acompañamiento armónico: `'none'`, `'pedal'` o `'progression'` (Spec 016 §2.5). */
  readonly backing?: ScaleBackingMode;
  readonly origin?: ScoreOrigin;
  readonly tags?: readonly string[];
  readonly difficulty?: 'beginner' | 'intermediate' | 'advanced';
}

function makeNote(
  id: string,
  n: FrettedScaleNote,
  palmMute: boolean
): ScoreNote {
  return {
    id,
    stringIndex: n.stringIndex,
    fret: n.fret,
    midi: n.midi,
    spelledAccidental: n.pitch.accidental,
    tieDestination: false,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none',
    palmMute,
    letRing: false,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none',
  };
}

/**
 * Aplica el patrón melódico determinístico sobre la lista ordenada (ascendente) de notas digitadas.
 *
 * Con `fromRoot`, el ejercicio arranca en la tónica más grave de la posición:
 * - `asc-desc` recorre igual la posición completa (tónica → nota más aguda → nota más grave →
 *   tónica), como se estudian las posiciones y cajas;
 * - el resto de los patrones trabaja de tónica a tónica.
 */
export function applyMelodicPattern(
  notes: readonly FrettedScaleNote[],
  pattern: MelodicPatternId,
  fromRoot: boolean = false,
  repeatTurn: boolean = true
): FrettedScaleNote[] {
  if (notes.length === 0) return [];

  const firstRoot = fromRoot ? notes.findIndex((n) => n.role === 'root') : -1;
  if (firstRoot > 0 && pattern === 'asc-desc') {
    const k = notes.length;
    return [
      ...notes.slice(firstRoot),
      ...notes.slice(0, k - 1).reverse(),
      ...notes.slice(1, firstRoot + 1),
    ];
  }
  if (firstRoot >= 0) {
    let lastRoot = -1;
    for (let i = notes.length - 1; i >= 0; i--) {
      if (notes[i]!.role === 'root') {
        lastRoot = i;
        break;
      }
    }
    // Con una sola tónica en la posición se sube desde ella hasta la nota más aguda.
    notes = notes.slice(firstRoot, lastRoot > firstRoot ? lastRoot + 1 : undefined);
  }

  const k = notes.length;
  if (k === 1) return [...notes];

  switch (pattern) {
    case 'asc':
      return [...notes];
    case 'desc':
      return [...notes].reverse();
    case 'asc-desc':
    case 'neck-tour':
      return [...notes, ...notes.slice(0, -1).reverse()];
    case 'sweep': {
      const down = notes.slice(1, -1).reverse();
      return [...notes, ...down];
    }
    case 'thirds': {
      if (k < 3) return [...notes];
      const out: FrettedScaleNote[] = [];
      for (let i = 0; i + 2 < k; i++) {
        out.push(notes[i]!, notes[i + 2]!);
      }
      const descStart = repeatTurn ? k - 1 : k - 2;
      for (let i = descStart; i >= 2; i--) {
        out.push(notes[i]!, notes[i - 2]!);
      }
      return out;
    }
    case 'groups-3': {
      if (k < 3) return [...notes];
      const out: FrettedScaleNote[] = [];
      for (let i = 0; i + 2 < k; i++) {
        out.push(notes[i]!, notes[i + 1]!, notes[i + 2]!);
      }
      const descStart = repeatTurn ? k - 1 : k - 2;
      for (let i = descStart; i >= 2; i--) {
        out.push(notes[i]!, notes[i - 1]!, notes[i - 2]!);
      }
      return out;
    }
    case 'groups-4': {
      if (k < 4) return [...notes];
      const out: FrettedScaleNote[] = [];
      for (let i = 0; i + 3 < k; i++) {
        out.push(notes[i]!, notes[i + 1]!, notes[i + 2]!, notes[i + 3]!);
      }
      const descStart = repeatTurn ? k - 1 : k - 2;
      for (let i = descStart; i >= 3; i--) {
        out.push(notes[i]!, notes[i - 1]!, notes[i - 2]!, notes[i - 3]!);
      }
      return out;
    }
    case 'pedal-tone': {
      // Pedal en la tónica de la octava en curso: al subir, la última tónica por la que se pasó
      // (la de abajo); al bajar, la de arriba. La mano no salta de la 6.ª a la 1.ª cuerda y el
      // cambio de octava nunca supera una 10.ª, como en las secuencias neoclásicas de pedal.
      const rootIdx = notes.flatMap((n, i) => (n.role === 'root' ? [i] : []));
      if (rootIdx.length === 0) return [...notes];
      const below = (i: number) => notes[[...rootIdx].reverse().find((r) => r <= i) ?? rootIdx[0]!]!;
      const above = (i: number) => {
        const r = rootIdx.find((x) => x >= i);
        return r === undefined ? below(i) : notes[r]!;
      };
      const out: FrettedScaleNote[] = [];
      for (let i = 1; i < k; i++) {
        const pedal = below(i);
        if (notes[i] !== pedal) out.push(pedal, notes[i]!);
      }
      for (let i = k - 2; i >= 1; i--) {
        const pedal = above(i);
        if (notes[i] !== pedal) out.push(pedal, notes[i]!);
      }
      out.push(notes[0]!);
      return out;
    }
    case 'string-skipping': {
      // Cuerdas 1-3, 2-4, 3-5… (saltando una) y de vuelta: 6.ª, 4.ª, 5.ª, 3.ª, 4.ª, 2.ª…
      // Empieza en la cuerda de la primera nota (la tónica) y termina en ella.
      const strings = [...new Set(notes.map((n) => n.stringIndex))];
      if (strings.length < 3) return [...notes, ...notes.slice(0, -1).reverse()];
      const onString = (s: number) => notes.filter((n) => n.stringIndex === s);
      const up: FrettedScaleNote[] = [];
      for (let j = 0; j + 2 < strings.length; j++) {
        up.push(...onString(strings[j]!), ...onString(strings[j + 2]!));
      }
      return [...up, ...up.slice(0, -1).reverse()];
    }
  }
}

export interface NeckTourSegment {
  readonly positionIndex: number;
  readonly direction: 'up' | 'down';
  readonly notes: readonly FrettedScaleNote[];
}

function sameFrettedNote(a: FrettedScaleNote, b: FrettedScaleNote): boolean {
  return a.midi === b.midi && a.stringIndex === b.stringIndex && a.fret === b.fret;
}

function closestAnchorIndex(posNotes: readonly FrettedScaleNote[], prev: FrettedScaleNote): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < posNotes.length; i++) {
    const n = posNotes[i]!;
    const d = Math.abs(n.midi - prev.midi) * 2 + (n.stringIndex === prev.stringIndex ? 0 : 1);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function segmentFromAnchor(
  posNotes: readonly FrettedScaleNote[],
  prev: FrettedScaleNote,
  dir: 'up' | 'down',
  stopIndex?: number
): FrettedScaleNote[] {
  if (posNotes.length === 0) return [];
  const anchorIdx = closestAnchorIndex(posNotes, prev);

  if (dir === 'down') {
    const minIdx = stopIndex ?? 0;
    const anchor = posNotes[anchorIdx]!;
    const startIdx =
      anchor.midi > prev.midi || (anchor.midi === prev.midi && anchorIdx > minIdx)
        ? anchorIdx - 1
        : anchorIdx;
    if (startIdx >= minIdx) {
      const slice = posNotes.slice(minIdx, startIdx + 1).reverse();
      if (slice.length > 1 && sameFrettedNote(slice[0]!, prev)) {
        return slice.slice(1);
      }
      return slice;
    }
    // Respaldo si `prev` quedara por debajo de `minIdx`: bajar desde la cima hasta `minIdx`.
    let hi = posNotes.length - 1;
    if (hi > minIdx && sameFrettedNote(posNotes[hi]!, prev)) hi--;
    return posNotes.slice(minIdx, hi + 1).reverse();
  }

  const anchor = posNotes[anchorIdx]!;
  const startIdx =
    anchor.midi < prev.midi || (anchor.midi === prev.midi && anchorIdx < posNotes.length - 1)
      ? anchorIdx + 1
      : anchorIdx;
  if (startIdx < posNotes.length) {
    const slice = posNotes.slice(startIdx);
    if (slice.length > 1 && sameFrettedNote(slice[0]!, prev)) {
      return slice.slice(1);
    }
    return slice;
  }
  let lo = 0;
  if (lo < posNotes.length - 1 && sameFrettedNote(posNotes[lo]!, prev)) lo++;
  return posNotes.slice(lo);
}

/**
 * Recorrido por el mástil (Spec 015 §2.5): toca ascendente en la posición 1, enlaza con la 2
 * desde la nota común más cercana sin repetir el tramo compartido, llega hasta la última posición
 * y vuelve en orden descendente hasta la tónica de la posición 1.
 */
export function buildNeckTourSegments(
  positions: readonly ScalePosition[],
  fromRoot: boolean = true
): NeckTourSegment[] {
  if (positions.length === 0) return [];
  const pos0 = positions[0]!;
  if (pos0.notes.length === 0) return [];

  const rootIdx = fromRoot ? pos0.notes.findIndex((n) => n.role === 'root') : 0;
  const firstRoot = rootIdx >= 0 ? rootIdx : 0;

  if (positions.length === 1) {
    const up = pos0.notes.slice(firstRoot);
    const down = up.length > 1 ? up.slice(0, -1).reverse() : [];
    const out: NeckTourSegment[] = [{ positionIndex: pos0.index, direction: 'up', notes: up }];
    if (down.length > 0) {
      out.push({ positionIndex: pos0.index, direction: 'down', notes: down });
    }
    return out;
  }

  const segments: NeckTourSegment[] = [];
  const seg0Notes = pos0.notes.slice(firstRoot);
  segments.push({ positionIndex: pos0.index, direction: 'up', notes: seg0Notes });
  let lastNote = seg0Notes[seg0Notes.length - 1]!;

  // Ida: 2 .. P alternando bajada y subida para continuar siempre desde el extremo alcanzado.
  for (let p = 1; p < positions.length; p++) {
    const pos = positions[p]!;
    const dir: 'up' | 'down' = p % 2 === 0 ? 'up' : 'down';
    const segNotes = segmentFromAnchor(pos.notes, lastNote, dir);
    if (segNotes.length > 0) {
      segments.push({ positionIndex: pos.index, direction: dir, notes: segNotes });
      lastNote = segNotes[segNotes.length - 1]!;
    }
  }

  // Vuelta: P .. 1 invirtiendo el sentido en cada posición sin repetir la nota de giro.
  for (let p = positions.length - 1; p >= 0; p--) {
    const pos = positions[p]!;
    const dir: 'up' | 'down' = p % 2 === 0 ? 'down' : 'up';
    const stopIndex = p === 0 && fromRoot ? firstRoot : undefined;
    const segNotes = segmentFromAnchor(pos.notes, lastNote, dir, stopIndex);
    if (segNotes.length > 0) {
      segments.push({ positionIndex: pos.index, direction: dir, notes: segNotes });
      lastNote = segNotes[segNotes.length - 1]!;
    }
  }

  return segments;
}

/** Aplana los segmentos del recorrido por el mástil en la secuencia de notas digitadas. */
export function buildNeckTourSequence(
  positions: readonly ScalePosition[],
  fromRoot: boolean = true
): FrettedScaleNote[] {
  return buildNeckTourSegments(positions, fromRoot).flatMap((seg) => seg.notes);
}

/**
 * Escala diagonal (3NPS) en una sola pasada de la zona grave hacia la última posición (Spec 015 §2.5),
 * repartiendo las alturas en orden estricto cambiando progresivamente de traste en cada cuerda.
 */
export function buildDiagonal3npsSequence(
  req: Omit<FingeringRequest, 'position' | 'system'>,
  fromRoot: boolean = true
): FrettedScaleNote[] {
  const { tuning, root, scale } = req;
  if (tuning.length === 0) return [];
  const openMidis = tuning.map(spelledToMidi);
  const maxFret =
    req.maxFret ?? (tuning.length === 4 ? 20 : tuning.length >= 5 && openMidis[0]! <= 28 ? 24 : 22);

  const scaleMap = buildFretboardScaleMap(tuning, root, scale, maxFret);
  const byMidi = new Map<number, FrettedScaleNote>();
  for (const n of scaleMap) {
    if (!byMidi.has(n.midi)) byMidi.set(n.midi, n);
  }
  const allMidis = [...byMidi.values()].sort((a, b) => a.midi - b.midi);
  if (allMidis.length === 0) return [];

  let startIdx = 0;
  let endIdx = allMidis.length - 1;
  if (fromRoot) {
    const firstRoot = allMidis.findIndex((n) => n.role === 'root');
    let lastRoot = -1;
    for (let i = allMidis.length - 1; i >= 0; i--) {
      if (allMidis[i]!.role === 'root') {
        lastRoot = i;
        break;
      }
    }
    if (firstRoot >= 0 && lastRoot > firstRoot) {
      startIdx = firstRoot;
      endIdx = lastRoot;
    }
  }

  const targets = allMidis.slice(startIdx, endIdx + 1);
  const M = targets.length;
  const S = tuning.length;
  const endString = S - 1;
  if (M === 0) return [];

  interface DpState {
    readonly pos: number;
    readonly prevStartFret: number;
    readonly cost: number;
    readonly chunkStart: number;
    readonly prev: DpState | null;
  }

  let bestGlobalCost = Infinity;
  let bestFinalState: DpState | null = null;
  let bestStartString = 0;

  for (let startString = 0; startString < S; startString++) {
    const startFret = targets[0]!.midi - openMidis[startString]!;
    if (startFret < 0 || startFret > Math.min(maxFret, 12)) continue;
    const K = S - startString;
    if (K > M) continue;
    if (K === 1 && startString < endString) continue;

    const idealLen = M / K;
    const maxChunk = Math.min(M, Math.max(7, Math.ceil(idealLen) + 3));
    const startCost =
      startString * 2.5 + startFret * 0.5 + (startFret > 9 ? (startFret - 9) * 3 : 0);

    const chunkPenalty = (
      len: number,
      fStart: number,
      fEnd: number,
      prevStart: number | null,
      isLast: boolean
    ) => {
      const span = fEnd - fStart;
      let c = Math.abs(len - idealLen) * 3.5;
      if (len === 1 && !isLast) c += 8;
      if (span > 6) c += (span - 6) * 10;
      else if (span > 5) c += (span - 5) * 1.5;
      if (prevStart !== null) {
        const shift = fStart - prevStart;
        if (shift < 0) c += Math.abs(shift) * 6;
        else if (shift === 0) c += 2.5;
        else if (shift > 4) c += (shift - 4) * 3;
      }
      return c;
    };

    if (K === 1) {
      const fEnd = targets[M - 1]!.midi - openMidis[endString]!;
      if (fEnd <= maxFret) {
        const c = startCost + chunkPenalty(M, startFret, fEnd, null, true);
        if (c < bestGlobalCost) {
          bestGlobalCost = c;
          bestStartString = startString;
          bestFinalState = {
            pos: M,
            prevStartFret: startFret,
            cost: c,
            chunkStart: 0,
            prev: null,
          };
        }
      }
      continue;
    }

    let layer = new Map<string, DpState>();
    // Primera cuerda del recorrido (`s = startString`)
    for (let len = 1; len <= maxChunk && len <= M - (K - 1); len++) {
      const fEnd = targets[len - 1]!.midi - openMidis[startString]!;
      if (fEnd > maxFret) break;
      const c = startCost + chunkPenalty(len, startFret, fEnd, null, false);
      const st: DpState = { pos: len, prevStartFret: startFret, cost: c, chunkStart: 0, prev: null };
      layer.set(`${len}:${startFret}`, st);
    }

    // Cuerdas intermedias (`startString + 1 .. endString - 1`)
    for (let s = startString + 1; s < endString; s++) {
      const nextLayer = new Map<string, DpState>();
      const remStringsAfter = endString - s;
      const openMidi = openMidis[s]!;
      for (const st of layer.values()) {
        for (let len = 1; len <= maxChunk && st.pos + len <= M - remStringsAfter; len++) {
          const fStart = targets[st.pos]!.midi - openMidi;
          if (fStart < 0) continue;
          const fEnd = targets[st.pos + len - 1]!.midi - openMidi;
          if (fEnd > maxFret) break;
          const c = st.cost + chunkPenalty(len, fStart, fEnd, st.prevStartFret, false);
          const key = `${st.pos + len}:${fStart}`;
          const prevBest = nextLayer.get(key);
          if (!prevBest || c < prevBest.cost) {
            nextLayer.set(key, {
              pos: st.pos + len,
              prevStartFret: fStart,
              cost: c,
              chunkStart: st.pos,
              prev: st,
            });
          }
        }
      }
      layer = nextLayer;
      if (layer.size === 0) break;
    }

    // Última cuerda (`endString`): consume hasta `M`.
    const openLast = openMidis[endString]!;
    for (const st of layer.values()) {
      const len = M - st.pos;
      if (len < 1 || len > maxChunk + 2) continue;
      const fStart = targets[st.pos]!.midi - openLast;
      const fEnd = targets[M - 1]!.midi - openLast;
      if (fStart < 0 || fEnd > maxFret) continue;
      let c = st.cost + chunkPenalty(len, fStart, fEnd, st.prevStartFret, true);
      if (fEnd <= startFret) c += 40;
      if (c < bestGlobalCost) {
        bestGlobalCost = c;
        bestStartString = startString;
        bestFinalState = {
          pos: M,
          prevStartFret: fStart,
          cost: c,
          chunkStart: st.pos,
          prev: st,
        };
      }
    }
  }

  if (!bestFinalState) {
    return buildNeckTourSequence(listScalePositions({ ...req, system: 'caged' }), fromRoot);
  }

  const slices: Array<{ stringIndex: number; from: number; to: number }> = [];
  let cursor: DpState | null = bestFinalState;
  let sIdx = endString;
  while (cursor) {
    slices.push({ stringIndex: sIdx, from: cursor.chunkStart, to: cursor.pos });
    cursor = cursor.prev;
    sIdx--;
  }
  slices.reverse();

  const out: FrettedScaleNote[] = [];
  for (let i = 0; i < slices.length; i++) {
    const sl = slices[i]!;
    const actualString = bestStartString + i;
    const openMidi = openMidis[actualString]!;
    for (let k = sl.from; k < sl.to; k++) {
      const t = targets[k]!;
      out.push({
        stringIndex: actualString,
        fret: t.midi - openMidi,
        midi: t.midi,
        pitch: t.pitch,
        degreeLabel: t.degreeLabel,
        role: t.role,
      });
    }
  }
  return out;
}

/**
 * Púa económica para sweep: al pasar a una cuerda más aguda, hacia abajo; a una más grave, hacia
 * arriba; en la misma cuerda, alterna.
 */
export function economyPickStrokes(sequence: readonly FrettedScaleNote[]): PickStroke[] {
  const out: PickStroke[] = [];
  sequence.forEach((n, i) => {
    const ref = i === 0 ? sequence[1] : sequence[i - 1];
    const delta = !ref ? 0 : i === 0 ? ref.stringIndex - n.stringIndex : n.stringIndex - ref.stringIndex;
    if (delta > 0) out.push('down');
    else if (delta < 0) out.push('up');
    else out.push(i === 0 || out[i - 1] === 'up' ? 'down' : 'up');
  });
  return out;
}

/**
 * Tónica de cierre: la última nota si ya es tónica; si no, la tónica digitada más cercana en
 * altura a la última nota (nunca un salto a la tónica del otro extremo del mástil).
 */
function closingRootFor(
  sequence: readonly FrettedScaleNote[],
  fretted: readonly FrettedScaleNote[]
): FrettedScaleNote | undefined {
  const last = sequence[sequence.length - 1];
  if (!last) return undefined;
  if (last.role === 'root') return last;
  let best: FrettedScaleNote | undefined;
  for (const n of [...sequence, ...fretted]) {
    if (n.role !== 'root') continue;
    if (!best || Math.abs(n.midi - last.midi) < Math.abs(best.midi - last.midi)) best = n;
  }
  return best;
}

function rhythmSpec(fig: ScaleRhythmFigure): {
  duration: BaseDuration;
  dots: DotCount;
  tuplet?: TupletRatio;
  ticks: number;
} {
  switch (fig) {
    case 'quarter':
      return { duration: 4, dots: 0, ticks: PPQ };
    case 'eighth':
      return { duration: 8, dots: 0, ticks: PPQ / 2 };
    case 'triplet-eighth':
      return { duration: 8, dots: 0, tuplet: { enter: 3, in: 2 }, ticks: 320 };
    case 'sixteenth':
      return { duration: 16, dots: 0, ticks: PPQ / 4 };
  }
}

function fillTrailingRestBeats(
  ticksRemaining: number,
  barPrefix: string,
  startBeatIndex: number,
  closingNote?: FrettedScaleNote,
  palmMute: boolean = false
): ScoreBeat[] {
  const beats: ScoreBeat[] = [];
  let rem = ticksRemaining;
  let beatIdx = startBeatIndex;

  // Cerrar primero con una nota final de tónica en el primer hueco grande si cabe una figura exacta
  const baseChoices: readonly BaseDuration[] = [1, 2, 4, 8, 16];
  if (closingNote && rem > 0) {
    for (const dur of baseChoices) {
      const t = WHOLE_TICKS / dur;
      if (t <= rem) {
        beats.push({
          id: `${barPrefix}-bt${beatIdx++}`,
          duration: dur,
          dots: 0,
          isRest: false,
          ...(palmMute ? { palmMute: true } : {}),
          notes: [makeNote(`${barPrefix}-bt${beatIdx - 1}-n1`, closingNote, palmMute)],
        });
        rem -= t;
        break;
      }
    }
  }

  while (rem > 0) {
    const dur = baseChoices.find((d) => WHOLE_TICKS / d <= rem);
    if (!dur) {
      throw new Error(`No se pudo descomponer residuo de compás: ${rem} ticks`);
    }
    beats.push({
      id: `${barPrefix}-bt${beatIdx++}`,
      duration: dur,
      dots: 0,
      isRest: true,
      notes: [],
    });
    rem -= WHOLE_TICKS / dur;
  }

  return beats;
}

/**
 * *Swing* que se escribe en los compases: con batería *shuffle* y figuras rectas, las corcheas (o
 * las semicorcheas) suenan en tresillo, así melodía y batería caen juntas. Con tresillos reales
 * no hace falta: la batería se escribe directamente en tresillos.
 */
export function swingFeelFor(
  drumStyle: DrumBackingStyle | undefined,
  rhythm: ScaleRhythmFigure
): TripletFeel | undefined {
  if (drumStyle !== 'shuffle' || rhythm === 'triplet-eighth') return undefined;
  return rhythm === 'sixteenth' ? 'triplet-16th' : 'triplet-8th';
}

function buildDrumBar(
  barIndex: number,
  style: Exclude<DrumBackingStyle, 'none'>,
  feel?: TripletFeel
): ScoreBar {
  const barId = `drums-b-${barIndex + 1}`;
  const drumNote = (beatId: string, idx: number, gm: number): ScoreNote => ({
    id: `${beatId}-n${idx}`,
    stringIndex: 0,
    fret: 0,
    midi: gm,
    percussionArticulation: gm,
    tieDestination: false,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none',
    palmMute: false,
    letRing: false,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none',
  });

  const beats: ScoreBeat[] = [];
  const straightPattern = (pattern: readonly (readonly number[])[], duration: BaseDuration) => {
    pattern.forEach((gms, i) => {
      const id = `${barId}-bt${i + 1}`;
      beats.push({
        id,
        duration,
        dots: 0,
        isRest: gms.length === 0,
        notes: gms.map((gm, ni) => drumNote(id, ni + 1, gm)),
      });
    });
  };
  if (style === 'shuffle' && feel === 'triplet-8th') {
    // Shuffle escrito en corcheas rectas (suena en tresillo por el swing del compás).
    straightPattern(
      [[36, 51], [51], [38, 51], [51], [36, 51], [51], [38, 51], [51]],
      8
    );
  } else if (style === 'shuffle' && feel === 'triplet-16th') {
    // Shuffle de semicorcheas (half-time shuffle): hi-hat en semicorcheas con swing.
    straightPattern(
      Array.from({ length: 16 }, (_, i) =>
        i === 0 || i === 8 ? [36, 42] : i === 4 || i === 12 ? [38, 42] : [42]
      ),
      16
    );
  } else if (style === 'hihat') {
    for (let i = 0; i < 4; i++) {
      const id = `${barId}-bt${i + 1}`;
      beats.push({
        id,
        duration: 4,
        dots: 0,
        isRest: false,
        notes: [drumNote(id, 1, 42)],
      });
    }
  } else if (style === 'shuffle') {
    // 4 grupos de tresillo de corchea (12 × 320 = 3840 ticks exactos)
    const tup: TupletRatio = { enter: 3, in: 2 };
    for (let beat = 0; beat < 4; beat++) {
      const hits = beat % 2 === 0 ? [36, 51] : [38, 51];
      const b1 = `${barId}-bt${beat * 3 + 1}`;
      beats.push({
        id: b1,
        duration: 8,
        dots: 0,
        tuplet: tup,
        isRest: false,
        notes: hits.map((gm, ni) => drumNote(b1, ni + 1, gm)),
      });
      beats.push({
        id: `${barId}-bt${beat * 3 + 2}`,
        duration: 8,
        dots: 0,
        tuplet: tup,
        isRest: true,
        notes: [],
      });
      const b3 = `${barId}-bt${beat * 3 + 3}`;
      beats.push({
        id: b3,
        duration: 8,
        dots: 0,
        tuplet: tup,
        isRest: false,
        notes: [drumNote(b3, 1, 51)],
      });
    }
  } else if (style === 'ballad') {
    // Half-time: bombo en 1 (y en el «y» del 4 como anticipo), redoble solo en el 3.
    straightPattern(
      [[36, 42], [42], [42], [42], [38, 42], [42], [42], [36, 42]],
      8
    );
  } else {
    // 'rock'
    const pattern: readonly (readonly number[])[] = [
      [36, 42],
      [42],
      [38, 42],
      [42],
      [36, 42],
      [42],
      [38, 42],
      [42],
    ];
    pattern.forEach((gms, i) => {
      const id = `${barId}-bt${i + 1}`;
      beats.push({
        id,
        duration: 8,
        dots: 0,
        isRest: false,
        notes: gms.map((gm, ni) => drumNote(id, ni + 1, gm)),
      });
    });
  }

  return {
    id: barId,
    voices: [{ id: `${barId}-v1`, beats }],
  };
}

interface PadChordSpec {
  readonly root: PitchName;
  readonly quality: ChordQuality;
  readonly tensions: readonly string[];
}

function buildPadTrackFromSpecs(
  specs: readonly PadChordSpec[],
  trackName: string = 'Acompañamiento Modal'
): ScoreTrack {
  const bars: ScoreBar[] = [];
  for (let b = 0; b < specs.length; b++) {
    const { root, quality, tensions: extraTensions } = specs[b]!;
    const rootPc = pitchClassOf(root);
    const chordPitches = spellChord(root, quality);
    const bass = { midi: 36 + rootPc, accidental: root.accidental }; // C2..B2
    const pad = chordPitches.map((p, idx) => ({
      midi: 48 + rootPc + quality.intervals[idx]!.semitones,
      accidental: p.accidental,
    }));
    // Bajo + todas las notas del acorde (extensiones 9, 11, 13 una octava arriba) y las
    // tensiones características adicionales del modo (p. ej. ♯11 en Lidio/Lidio Aumentado, ♭9 en Frigio Dominante).
    const tensions = extraTensions.map((tok) => {
      const p = transpose(root, interval(tok));
      return { midi: 60 + rootPc + mod12(pitchClassOf(p) - rootPc), accidental: p.accidental };
    });
    const allNotes: { midi: number; accidental: Accidental }[] = [bass, ...pad, ...tensions];
    const barId = `drone-b-${b + 1}`;
    const beatId = `${barId}-bt1`;
    bars.push({
      id: barId,
      voices: [
        {
          id: `${barId}-v1`,
          beats: [
            {
              id: beatId,
              duration: 1,
              dots: 0,
              isRest: false,
              dynamic: 'mp',
              notes: allNotes.map(({ midi, accidental }, idx) => ({
                id: `${beatId}-n${idx + 1}`,
                stringIndex: 0,
                fret: 0,
                midi,
                spelledAccidental: accidental,
                tieDestination: false,
                hammerOrPull: false,
                bendPoints: [],
                vibrato: 'none',
                palmMute: false,
                letRing: true,
                deadNote: false,
                ghostNote: false,
                leftHandTapped: false,
                slap: false,
                pop: false,
                staccato: false,
                accent: 'none',
              })),
            },
          ],
        },
      ],
    });
  }

  return {
    id: 'track-drone',
    name: trackName,
    shortName: 'Pad',
    family: 'keyboard',
    midiProgram: 89, // Pad 2 (warm)
    isPercussion: false,
    tuning: [],
    capo: 0,
    mix: { volume: 0.65, pan: 0, mute: false, solo: false },
    bars,
  };
}

function buildDroneTrack(
  barCount: number,
  root: PitchName,
  scale: ScaleDefinition
): ScoreTrack {
  return buildDroneTrackForBars(Array.from({ length: barCount }, () => ({ root, scale })));
}

export interface PadChordInput {
  readonly root: PitchName;
  readonly qualityId: string;
  readonly tensions?: readonly string[];
}

/** Genera la pista de acompañamiento modal o progresión a partir de cifrados explícitos por compás. */
export function buildPadTrackFromChords(
  chords: readonly PadChordInput[],
  trackName: string = 'Acompañamiento Modal'
): ScoreTrack {
  const specs: PadChordSpec[] = chords.map(({ root, qualityId, tensions }) => ({
    root,
    quality: findQuality(qualityId) ?? findQuality('maj')!,
    tensions: tensions ?? [],
  }));
  return buildPadTrackFromSpecs(specs, trackName);
}

/** Pista de acompañamiento con un acorde por compás (p. ej. una progresión II–V–I). */
export function buildDroneTrackForBars(
  chords: readonly { readonly root: PitchName; readonly scale: ScaleDefinition }[]
): ScoreTrack {
  return buildPadTrackFromChords(
    chords.map(({ root, scale }) => ({
      root,
      qualityId: scale.droneQualityId,
      tensions: scale.droneTensions,
    })),
    'Acompañamiento Modal'
  );
}

function buildProgressionTrack(
  barCount: number,
  root: PitchName,
  scale: ScaleDefinition
): ScoreTrack {
  const prog = modalProgression(root, scale);
  const specs: PadChordSpec[] = Array.from({ length: barCount }, (_, b) => {
    const entry = b === barCount - 1 ? prog[0]! : prog[b % prog.length]!;
    return {
      root: entry.root,
      quality: entry.quality,
      tensions: entry.tensions,
    };
  });
  return buildPadTrackFromSpecs(
    specs,
    prog.length > 1 ? 'Progresión del Modo' : 'Acompañamiento Modal'
  );
}

/**
 * Ortografía cromática direccional (Spec 020 §2.3): sostenidos al subir, bemoles al bajar,
 * preservando la tónica y las notas naturales.
 */
function applyChromaticSpelling(
  sequence: readonly FrettedScaleNote[],
  root: PitchName
): FrettedScaleNote[] {
  const rootPc = pitchClassOf(root);
  return sequence.map((note, idx) => {
    const pc = mod12(note.midi);
    if (pc === rootPc) {
      return { ...note, pitch: root };
    }
    const sharp = defaultSharpPitchName(pc);
    if (sharp.accidental === 0) {
      return { ...note, pitch: sharp };
    }
    const prev = idx > 0 ? sequence[idx - 1]! : undefined;
    const next = idx + 1 < sequence.length ? sequence[idx + 1]! : undefined;
    const descending = prev
      ? note.midi < prev.midi || (note.midi === prev.midi && next !== undefined && next.midi < note.midi)
      : next !== undefined && next.midi < note.midi;
    return {
      ...note,
      pitch: descending ? defaultFlatPitchName(pc) : sharp,
    };
  });
}

/** Genera un `ScoreDocument` rítmicamente exacto (`PPQ = 960`) listo para Práctica o Edición. */
export function generateScaleExercise(options: ScaleExerciseOptions): ScoreDocument {
  const family: TrackFamily =
    options.instrumentFamily ??
    (options.tuning.length > 0 && spelledToMidi(options.tuning[0]!) <= 31 ? 'bass' : 'guitar');

  const isTour = !options.sequence && options.pattern === 'neck-tour';
  const useDiagonal = isTour && Boolean(options.diagonal3nps) && isFingeringSystemAvailable('3nps', options.scale);
  // En sweep la forma (y su inversión) es la unidad: no se recorta de tónica a tónica.
  const fromRoot = options.system === 'sweep' ? false : (options.fromRoot ?? true);

  let fretted: FrettedScaleNote[];
  let sequence: FrettedScaleNote[];
  if (options.sequence) {
    fretted = [...options.sequence];
    sequence = [...options.sequence];
  } else if (useDiagonal) {
    sequence = buildDiagonal3npsSequence(
      {
        tuning: options.tuning,
        root: options.root,
        scale: options.scale,
        maxFret: options.maxFret,
      },
      fromRoot
    );
    fretted = sequence;
  } else if (isTour) {
    const positions = listScalePositions({
      tuning: options.tuning,
      root: options.root,
      scale: options.scale,
      system: options.system,
      maxFret: options.maxFret,
      stringIndex: options.stringIndex,
      sweepStrings: options.sweepStrings,
    });
    sequence = buildNeckTourSequence(positions, fromRoot);
    fretted = sequence;
  } else {
    fretted = computeScaleFingering({
      tuning: options.tuning,
      root: options.root,
      scale: options.scale,
      system: options.system,
      position: options.position,
      maxFret: options.maxFret,
      stringIndex: options.stringIndex,
      sweepStrings: options.sweepStrings,
    });
    sequence = applyMelodicPattern(fretted, options.pattern, fromRoot, options.repeatTurn ?? true);
  }
  if (options.scale.id === 'chromatic') {
    sequence = applyChromaticSpelling(sequence, options.root);
  }
  const rootAnchor = sequence.find((n) => n.role === 'root') ?? sequence[0];
  const isTriplet = options.rhythm === 'triplet-eighth';

  // Cierre: nota larga en la tónica. Si la secuencia ya termina en la tónica, esa misma nota se
  // alarga (no se repite). En tresillos solo se puede alargar si deja grupos completos de 3.
  let closingNote =
    options.closeOnRoot === false ? undefined : closingRootFor(sequence, fretted);
  const endsOnRoot = closingNote !== undefined && closingNote === sequence[sequence.length - 1];
  if (endsOnRoot && sequence.length > 1) {
    if (!isTriplet || (sequence.length - 1) % 3 === 0) {
      sequence.pop();
    } else {
      closingNote = undefined;
    }
  }

  // Sweep: púa económica (en el sentido del cambio de cuerda); si no, púa alterna estricta.
  const isSweep = options.system === 'sweep' || options.pattern === 'sweep';
  const strokes: PickStroke[] = isSweep
    ? economyPickStrokes(sequence)
    : sequence.map((_, i) => (i % 2 === 0 ? 'down' : 'up'));
  const feel = swingFeelFor(options.drumStyle, options.rhythm);
  const keySignature = keySignatureForScale(options.root, options.scale);

  const rSpec = rhythmSpec(options.rhythm);
  const barTicks = ticksToNumberFloor(barCapacityTicks(4, 4)); // 3840 exacto
  const bars: ScoreBar[] = [];
  let seqIdx = 0;

  let closingPending = closingNote !== undefined;
  while (seqIdx < sequence.length || bars.length === 0 || closingPending) {
    const barNumber = bars.length + 1;
    const barPrefix = `t1-b-${barNumber}`;
    const beats: ScoreBeat[] = [];
    let used = 0;

    while (seqIdx < sequence.length && used + rSpec.ticks <= barTicks) {
      const noteData = sequence[seqIdx]!;
      const beatId = `${barPrefix}-bt${beats.length + 1}`;
      const isPalm = options.articulation === 'palm-mute';
      const beat: ScoreBeat = {
        id: beatId,
        duration: rSpec.duration,
        dots: rSpec.dots,
        ...(rSpec.tuplet ? { tuplet: rSpec.tuplet } : {}),
        isRest: false,
        ...(options.articulation === 'alternate' ? { pickStroke: strokes[seqIdx]! } : {}),
        ...(isPalm ? { palmMute: true } : {}),
        notes: [makeNote(`${beatId}-n1`, noteData, isPalm)],
      };

      // Ligado automático en notas contiguas sobre la misma cuerda (también entre compases)
      if (options.articulation === 'legato') {
        const prevBar = bars[bars.length - 1];
        const prevBeats = beats.length > 0 ? beats : (prevBar?.voices[0]?.beats ?? []);
        const prevBeat = prevBeats[prevBeats.length - 1];
        const prevNote = prevBeat?.notes[0];
        if (
          prevBeat &&
          prevNote &&
          prevNote.stringIndex === noteData.stringIndex &&
          prevNote.fret !== noteData.fret
        ) {
          const linked: ScoreBeat = {
            ...prevBeat,
            notes: [{ ...prevNote, hammerOrPull: true }, ...prevBeat.notes.slice(1)],
          };
          if (beats.length > 0) {
            beats[beats.length - 1] = linked;
          } else if (prevBar) {
            bars[bars.length - 1] = {
              ...prevBar,
              voices: [
                { ...prevBar.voices[0]!, beats: [...prevBeats.slice(0, -1), linked] },
                ...prevBar.voices.slice(1),
              ],
            };
          }
        }
      }

      beats.push(beat);
      used += rSpec.ticks;
      seqIdx++;
    }

    // Completa el último grupo de tresillo con silencios del mismo valor.
    if (isTriplet && seqIdx >= sequence.length) {
      while (used % (rSpec.ticks * 3) !== 0) {
        beats.push({
          id: `${barPrefix}-bt${beats.length + 1}`,
          duration: rSpec.duration,
          dots: rSpec.dots,
          ...(rSpec.tuplet ? { tuplet: rSpec.tuplet } : {}),
          isRest: true,
          notes: [],
        });
        used += rSpec.ticks;
      }
    }

    if (seqIdx >= sequence.length && used < barTicks) {
      beats.push(
        ...fillTrailingRestBeats(
          barTicks - used,
          barPrefix,
          beats.length + 1,
          closingPending ? closingNote : undefined,
          options.articulation === 'palm-mute'
        )
      );
      closingPending = false;
    }

    bars.push({
      id: barPrefix,
      voices: [{ id: `${barPrefix}-v1`, beats }],
    });
  }

  const masterBars = bars.map((_, i) => ({
    id: `mb-${i + 1}`,
    timeSignature: { numerator: 4, denominator: 4 },
    tempoChanges: i === 0 ? [{ tickOffset: 0, bpm: options.bpm ?? 100 }] : [],
    keySignature,
    ...(feel ? { tripletFeel: feel } : {}),
    repeatStart: false,
    repeatEndCount: 0,
    alternateEndings: [] as readonly number[],
    ...(i === 0 ? { section: { text: options.scale.name } } : {}),
  }));

  const leadTrack: ScoreTrack = {
    id: 'track-1',
    name: family === 'bass' ? 'Bajo' : 'Guitarra',
    shortName: family === 'bass' ? 'Bajo' : 'Gtr',
    family,
    midiProgram: family === 'bass' ? 34 : 29, // Picked Bass / Overdriven Guitar
    isPercussion: false,
    tuning: options.tuning,
    capo: 0,
    mix: { volume: 1, pan: 0, mute: false, solo: false },
    bars,
  };

  const tracks: ScoreTrack[] = [leadTrack];

  const drumStyle = options.drumStyle;
  if (drumStyle && drumStyle !== 'none') {
    tracks.push(buildDrumTrack(bars.length, drumStyle, feel));
  }

  const backing: ScaleBackingMode = options.backing ?? (options.modalDrone ? 'pedal' : 'none');
  if (backing === 'progression') {
    tracks.push(buildProgressionTrack(bars.length, options.root, options.scale));
  } else if (backing === 'pedal') {
    tracks.push(buildDroneTrack(bars.length, options.root, options.scale));
  }

  const baseRootMidi = rootAnchor?.midi ?? 48 + mod12(pitchClassOf(options.root));

  return {
    schemaVersion: 1,
    id: options.id ?? `scale-${options.scale.id}-${options.system}`,
    title: options.title ?? `${options.scale.name} (${options.root.letter}${options.root.accidental === -1 ? '♭' : options.root.accidental === 1 ? '♯' : ''})`,
    artist: 'Gimnasio Endurend',
    album: 'Fábrica / Práctica',
    subtitle: options.subtitle ?? `${options.scale.degreeLabels.join(' - ')}`,
    copyright: '',
    license: 'GPL-3.0-or-later',
    ...(options.difficulty ? { difficulty: options.difficulty } : {}),
    tags: options.tags ?? ['escala', 'fábrica', options.scale.category],
    origin: options.origin ?? { kind: 'factory', sourceId: options.scale.id, sourceName: 'Fábrica' },
    masterBars,
    tracks,
    scaleContext: {
      rootMidi: baseRootMidi,
      intervals: options.scale.intervals,
      degreeLabels: options.scale.degreeLabels,
      characteristicDegrees: options.scale.characteristicDegrees,
    },
  };
}

export interface CustomNoteSpec {
  readonly stringIndex: number;
  readonly fret: number;
  readonly pitch?: PitchName;
  readonly accent?: AccentType;
  readonly palmMute?: boolean;
  readonly letRing?: boolean;
  readonly chromaticApproach?: boolean;
}

export interface CustomBeatSpec {
  readonly duration: BaseDuration;
  readonly dots?: DotCount;
  readonly tuplet?: TupletRatio;
  readonly isRest?: boolean;
  readonly pickStroke?: PickStroke;
  readonly brush?: BrushType;
  readonly dynamic?: DynamicLevel;
  readonly palmMute?: boolean;
  readonly letRing?: boolean;
  readonly chordSymbol?: string;
  readonly notes?: readonly CustomNoteSpec[];
}

export interface CustomBarSpec {
  readonly section?: string;
  readonly keySignature?: KeySignature;
  readonly tripletFeel?: TripletFeel;
  readonly beats: readonly CustomBeatSpec[];
}

export interface CustomExerciseOptions {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly bpm: number;
  readonly tuning: readonly SpelledNote[];
  readonly instrumentFamily?: TrackFamily;
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly keySignature?: KeySignature;
  readonly tripletFeel?: TripletFeel;
  readonly drumStyle?: DrumBackingStyle;
  readonly bars: readonly CustomBarSpec[];
  readonly accompanimentChords?: readonly PadChordInput[];
  readonly accompanimentName?: string;
  readonly difficulty?: 'beginner' | 'intermediate' | 'advanced';
  readonly tags?: readonly string[];
  readonly origin?: ScoreOrigin;
}

/** Construye un pulso completo de galope (corchea + 2 semicorcheas = 960 ticks). */
export function buildGallopBeatGroup(
  notes: readonly CustomNoteSpec[],
  options: {
    readonly palmMute?: boolean;
    readonly accent?: AccentType;
    readonly dynamic?: DynamicLevel;
  } = {}
): CustomBeatSpec[] {
  const { palmMute = false, accent, dynamic } = options;
  const beatNotes: CustomNoteSpec[] = accent
    ? notes.map((n) => ({ ...n, accent: n.accent ?? accent, palmMute: n.palmMute ?? palmMute }))
    : notes.map((n) => ({ ...n, palmMute: n.palmMute ?? palmMute }));

  const strokes: readonly PickStroke[] = ['down', 'down', 'up'];
  const durations: readonly BaseDuration[] = [8, 16, 16];
  return durations.map((duration, i) => ({
    duration,
    pickStroke: strokes[i]!,
    ...(palmMute ? { palmMute: true } : {}),
    ...(dynamic ? { dynamic } : {}),
    notes: beatNotes,
  }));
}

function resolveFamily(
  tuning: readonly SpelledNote[],
  explicit?: TrackFamily
): TrackFamily {
  return (
    explicit ??
    (tuning.length > 0 && spelledToMidi(tuning[0]!) <= 31 ? 'bass' : 'guitar')
  );
}

function buildDrumTrack(
  barCount: number,
  drumStyle: Exclude<DrumBackingStyle, 'none'>,
  feel?: TripletFeel
): ScoreTrack {
  return {
    id: 'track-drums',
    name: 'Batería',
    shortName: 'Bat',
    family: 'drums',
    midiProgram: 0,
    isPercussion: true,
    tuning: [],
    capo: 0,
    mix: { volume: 0.78, pan: 0, mute: false, solo: false },
    bars: Array.from({ length: barCount }, (_, bi) => buildDrumBar(bi, drumStyle, feel)),
  };
}

/** Genera un estudio curado o rítmico multipista en `PPQ = 960` (rasgueos, galopes, blues, walking). */
export function generateCustomExercise(options: CustomExerciseOptions): ScoreDocument {
  const family = resolveFamily(options.tuning, options.instrumentFamily);
  const baseKeySig = options.keySignature ?? keySignatureForScale(options.root, options.scale);
  const defaultFeel = options.tripletFeel;

  const bars: ScoreBar[] = options.bars.map((barSpec, bi) => {
    const barId = `t1-b-${bi + 1}`;
    const beats: ScoreBeat[] = barSpec.beats.map((bt, btIdx) => {
      const beatId = `${barId}-bt${btIdx + 1}`;
      const rawNotes = bt.isRest ? [] : (bt.notes ?? []);
      const notes: ScoreNote[] = rawNotes.map((n, nIdx) => {
        const openNote = options.tuning[n.stringIndex];
        if (!openNote) {
          throw new Error(`Índice de cuerda fuera de rango en ${options.id}: ${n.stringIndex}`);
        }
        const midi = spelledToMidi(openNote) + n.fret;
        const palmMute = Boolean(n.palmMute ?? bt.palmMute);
        const letRing = Boolean(n.letRing ?? bt.letRing);
        return {
          id: `${beatId}-n${nIdx + 1}`,
          stringIndex: n.stringIndex,
          fret: n.fret,
          midi,
          ...(n.pitch ? { spelledAccidental: n.pitch.accidental } : {}),
          ...(n.chromaticApproach ? { chromaticApproach: true } : {}),
          tieDestination: false,
          hammerOrPull: false,
          bendPoints: [],
          vibrato: 'none',
          palmMute,
          letRing,
          deadNote: false,
          ghostNote: false,
          leftHandTapped: false,
          slap: false,
          pop: false,
          staccato: false,
          accent: n.accent ?? 'none',
        };
      });

      return {
        id: beatId,
        duration: bt.duration,
        dots: bt.dots ?? 0,
        ...(bt.tuplet ? { tuplet: bt.tuplet } : {}),
        isRest: Boolean(bt.isRest || notes.length === 0),
        ...(bt.pickStroke ? { pickStroke: bt.pickStroke } : {}),
        ...(bt.brush ? { brush: bt.brush } : {}),
        ...(bt.dynamic ? { dynamic: bt.dynamic } : {}),
        ...(bt.palmMute ? { palmMute: true } : {}),
        ...(bt.letRing ? { letRing: true } : {}),
        ...(bt.chordSymbol ? { chordSymbol: bt.chordSymbol } : {}),
        notes,
      };
    });
    return {
      id: barId,
      voices: [{ id: `${barId}-v1`, beats }],
    };
  });

  const masterBars: MasterBar[] = options.bars.map((barSpec, bi) => {
    const feel = barSpec.tripletFeel ?? defaultFeel;
    return {
      id: `mb-${bi + 1}`,
      timeSignature: { numerator: 4, denominator: 4 },
      tempoChanges: bi === 0 ? [{ tickOffset: 0, bpm: options.bpm }] : [],
      keySignature: barSpec.keySignature ?? baseKeySig,
      ...(feel ? { tripletFeel: feel } : {}),
      repeatStart: false,
      repeatEndCount: 0,
      alternateEndings: [],
      ...(barSpec.section ? { section: { text: barSpec.section } } : {}),
    };
  });

  const leadTrack: ScoreTrack = {
    id: 'track-1',
    name: family === 'bass' ? 'Bajo' : 'Guitarra',
    shortName: family === 'bass' ? 'Bajo' : 'Gtr',
    family,
    midiProgram: family === 'bass' ? 34 : 29,
    isPercussion: false,
    tuning: options.tuning,
    capo: 0,
    mix: { volume: 1, pan: 0, mute: false, solo: false },
    bars,
  };

  const tracks: ScoreTrack[] = [leadTrack];
  if (options.drumStyle && options.drumStyle !== 'none') {
    tracks.push(buildDrumTrack(bars.length, options.drumStyle, defaultFeel));
  }
  if (options.accompanimentChords && options.accompanimentChords.length === bars.length) {
    tracks.push(
      buildPadTrackFromChords(
        options.accompanimentChords,
        options.accompanimentName ?? 'Acompañamiento Modal'
      )
    );
  }

  const rootPc = mod12(pitchClassOf(options.root));
  const openMidis = options.tuning.map(spelledToMidi);
  const firstRootFret = openMidis.length > 0 ? mod12(rootPc - mod12(openMidis[0]!)) : 0;
  const baseRootMidi =
    openMidis.length > 0 ? openMidis[0]! + firstRootFret : 48 + rootPc;

  return {
    schemaVersion: 1,
    id: options.id,
    title: options.title,
    artist: 'Gimnasio Endurend',
    album: 'Fábrica / Práctica',
    subtitle: options.subtitle,
    copyright: '',
    license: 'GPL-3.0-or-later',
    ...(options.difficulty ? { difficulty: options.difficulty } : {}),
    tags: options.tags ?? ['fábrica', options.scale.category],
    origin: options.origin ?? { kind: 'factory', sourceId: options.id, sourceName: 'Fábrica' },
    masterBars,
    tracks,
    scaleContext: {
      rootMidi: baseRootMidi,
      intervals: options.scale.intervals,
      degreeLabels: options.scale.degreeLabels,
      characteristicDegrees: options.scale.characteristicDegrees,
    },
  };
}

export { rational };
