// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Medidas del mapa del diapasón del Gimnasio de Escalas (Spec 015 §2.4) según orientación
 * (horizontal o vertical 90°), lateralidad (derecho o zurdo), trastes, cuerdas y carriles de posición.
 */

import type { KeyboardEvent } from 'react';
import { degreeLabelToIntervalShort } from '../../core/music/intervals';
import { formatPitchName } from '../../core/music/spelling';
import type { FrettedScaleNote, ScalePosition } from '../../core/tabs/scale-fingering';
import type { NeckLabelMode } from './ScaleNeckToolbar';

export function computeNeckGeometry(
  verticalNeck: boolean,
  leftHanded: boolean,
  maxFret: number,
  strCount: number,
  laneCount: number
) {
  if (!verticalNeck) {
    const fretW = 34;
    const strH = 26;
    const padNut = 34;
    const padBridge = 14;
    const padL = leftHanded ? padBridge : padNut;
    const padR = leftHanded ? padNut : padBridge;
    const laneH = 17;
    const laneGap = 3;
    const railH = laneCount * (laneH + laneGap) + 8;
    const neckTop = railH + 10;
    const neckBottom = neckTop + Math.max(0, strCount - 1) * strH;
    const width = padL + (maxFret + 1) * fretW + padR;
    const height = neckBottom + 28;
    return {
      mode: 'horizontal' as const,
      width,
      height,
      fretW,
      strH,
      padL,
      padR,
      laneH,
      laneGap,
      neckTop,
      neckBottom,
    };
  }

  const colW = 34;
  const fretH = 30;
  const padFretNum = 28;
  const neckLeft = padFretNum + 18;
  const neckRight = neckLeft + Math.max(0, strCount - 1) * colW;
  const padTop = 10;
  const bandRailX = neckRight + 22;
  const laneW = 20;
  const laneGap = 4;
  const bandRailW = laneCount * (laneW + laneGap) + 8;
  const width = bandRailX + bandRailW;
  const height = padTop + (maxFret + 1) * fretH + 16;
  return {
    mode: 'vertical' as const,
    width,
    height,
    colW,
    fretH,
    padFretNum,
    neckLeft,
    neckRight,
    padTop,
    bandRailX,
    laneW,
    laneGap,
  };
}

export type NeckGeometry = ReturnType<typeof computeNeckGeometry>;
export type HorizontalNeckGeometry = Extract<NeckGeometry, { mode: 'horizontal' }>;
export type VerticalNeckGeometry = Extract<NeckGeometry, { mode: 'vertical' }>;

export function formatNoteDotLabel(n: FrettedScaleNote, labelMode: NeckLabelMode): string {
  if (labelMode === 'note') return formatPitchName(n.pitch);
  if (labelMode === 'interval') return degreeLabelToIntervalShort(n.degreeLabel);
  return n.degreeLabel;
}

/** Qué hace tocar una franja: elegirla, marcarla y desmarcarla, o nada (Spec 049 §2.1). */
export type NeckBandMode = 'select' | 'toggle' | 'static';

/**
 * Trastes donde tocar el mástil marca cada posición. Las franjas vecinas se superponen, así que cada
 * una se queda con los trastes más cercanos a su centro.
 */
export function positionHitRanges(
  positions: readonly ScalePosition[]
): ReadonlyMap<number, readonly [from: number, to: number]> {
  const center = (p: ScalePosition) => (p.minFret + p.maxFret) / 2;
  return new Map(
    positions.map((p, i) => {
      const prev = positions[i - 1];
      const next = positions[i + 1];
      const from = Math.max(p.minFret - 0.5, prev ? (center(prev) + center(p)) / 2 : -Infinity);
      const to = Math.min(p.maxFret + 0.5, next ? (center(p) + center(next)) / 2 : Infinity);
      return [p.index, [from, to] as const] as const;
    })
  );
}

/** Enter o Espacio sobre una franja de posición la elige (sin llegar al teclado del mástil). */
export function handlePositionBandKey(
  e: KeyboardEvent<SVGGElement>,
  positionIndex: number,
  onSelectPosition: (position: number) => void
): void {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.stopPropagation();
    onSelectPosition(positionIndex);
  }
}
