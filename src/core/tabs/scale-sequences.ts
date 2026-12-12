// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Orden de las notas de un ejercicio de escala: patrones melódicos, recorrido por el mástil, diagonal
 * 3NPS, púa económica y nota de cierre (Specs 010, 015 y 020).
 */

import { spelledToMidi } from '../music/spelling';
import type { PickStroke } from './model';
import {
  buildFretboardScaleMap,
  firstRootIndex,
  listScalePositions,
  type FingeringRequest,
  type FrettedScaleNote,
  type ScalePosition,
} from './scale-fingering';
import type { MelodicPatternId } from './scale-exercise-options';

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

  const firstRoot = fromRoot ? firstRootIndex(notes) : -1;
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

  const firstRoot = Math.max(0, fromRoot ? firstRootIndex(pos0.notes) : 0);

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
export function closingRootFor(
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
