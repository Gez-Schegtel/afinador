// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Geometría compartida del diapasón para `LiveFretboard` y `ScaleNeckMap` (Specs 012 y 015):
 * marcas estándar de trastes, proyección izquierda/derecha para zurdos y asignación de carriles
 * sin superposición para las franjas de posición.
 */

export const SINGLE_INLAY_FRETS: ReadonlySet<number> = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
export const DOUBLE_INLAY_FRETS: ReadonlySet<number> = new Set([12, 24]);
export const FRET_MARKERS: ReadonlySet<number> = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);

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
