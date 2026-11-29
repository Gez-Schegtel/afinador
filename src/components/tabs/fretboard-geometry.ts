// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Geometría compartida del diapasón para `LiveFretboard`, `ScaleNeckMap` y `Fretboard`
 * (Specs 012, 015 y 018): marcas estándar de trastes, orden de cuerdas, proyección
 * izquierda/derecha para zurdos y asignación de carriles sin superposición.
 */

export type StringOrder = 'high-top' | 'low-top';
export type FretInlayKind = 'single' | 'double' | null;

export const SINGLE_INLAY_FRETS: ReadonlySet<number> = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
export const DOUBLE_INLAY_FRETS: ReadonlySet<number> = new Set([12, 24]);
export const FRET_MARKERS: ReadonlySet<number> = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);

export function fretInlayKind(fret: number): FretInlayKind {
  if (DOUBLE_INLAY_FRETS.has(fret)) return 'double';
  if (SINGLE_INLAY_FRETS.has(fret)) return 'single';
  return null;
}

/** Fila visual (0 = arriba) correspondiente al índice real de cuerda `stringIndex` (0 = grave). */
export function stringVisualRow(
  stringIndex: number,
  stringCount: number,
  stringOrder: StringOrder = 'high-top'
): number {
  return stringOrder === 'low-top' ? stringIndex : stringCount - 1 - stringIndex;
}

/** Índices reales de cuerda ordenados de arriba a abajo según `stringOrder`. */
export function orderedStringIndices(
  stringCount: number,
  stringOrder: StringOrder = 'high-top'
): number[] {
  return Array.from({ length: stringCount }, (_, row) =>
    stringVisualRow(row, stringCount, stringOrder)
  );
}

/** Números de traste de izquierda a derecha según modo diestro o zurdo. */
export function orderedFretNumbers(
  maxFret: number,
  leftHanded: boolean,
  minFret = 1
): number[] {
  const count = Math.max(0, maxFret - minFret + 1);
  return Array.from({ length: count }, (_, i) => (leftHanded ? maxFret - i : minFret + i));
}

export function horizontalFretCenterX(
  fret: number,
  maxFret: number,
  fretW: number,
  padLeft: number,
  leftHanded: boolean
): number {
  const visualFret = leftHanded ? maxFret - fret : fret;
  return padLeft + visualFret * fretW + fretW * 0.5;
}

export function horizontalFretWireX(
  wireIdx: number,
  maxFret: number,
  fretW: number,
  padLeft: number,
  leftHanded: boolean
): number {
  const visualIdx = leftHanded ? maxFret + 1 - wireIdx : wireIdx;
  return padLeft + visualIdx * fretW;
}

export interface PositionRange {
  readonly index: number;
  readonly minFret: number;
  readonly maxFret: number;
}

/**
 * Reparte rangos de trastes solapados en carriles paralelos para que las barras numeradas
 * de cada posición nunca se tapen entre sí al tocar o hacer clic.
 */
export function assignPositionLanes(positions: readonly PositionRange[]): {
  laneByIndex: ReadonlyMap<number, number>;
  laneCount: number;
} {
  const laneByIndex = new Map<number, number>();
  const laneEndFret: number[] = [];
  const sorted = [...positions].sort(
    (a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret || a.index - b.index
  );

  for (const pos of sorted) {
    let assigned = -1;
    for (let i = 0; i < laneEndFret.length; i++) {
      if (laneEndFret[i]! < pos.minFret) {
        assigned = i;
        laneEndFret[i] = pos.maxFret;
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneEndFret.length;
      laneEndFret.push(pos.maxFret);
    }
    laneByIndex.set(pos.index, assigned);
  }

  return {
    laneByIndex,
    laneCount: Math.max(1, laneEndFret.length),
  };
}
