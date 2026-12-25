// SPDX-License-Identifier: GPL-3.0-or-later
/** Dibujo vertical (90°) del mapa del diapasón (Spec 015 §2.4) con encabezado de cuerdas fijo. */

import type { KeyboardEvent, ReactNode } from 'react';
import { formatPitchName } from '../../core/music/spelling';
import { mod12, type SpelledNote } from '../../core/music/spelling';
import type { FrettedScaleNote, ScalePosition } from '../../core/tabs/scale-fingering';
import { FretboardNoteDot, noteLabelFontSize, resolveScaleDotColors } from './FretboardNoteDot';
import {
  DOUBLE_INLAY_FRETS,
  FRET_MARKERS,
  SINGLE_INLAY_FRETS,
  assignPositionLanes,
} from './fretboard-geometry';
import {
  formatNoteDotLabel,
  handlePositionBandKey,
  positionHitRanges,
  type NeckBandMode,
  type VerticalNeckGeometry,
} from './scale-neck-geometry';
import { ScaleNeckRootTargets } from './ScaleNeckRootTargets';
import type { NeckLabelMode } from './ScaleNeckToolbar';

interface Props {
  readonly geom: VerticalNeckGeometry;
  readonly tuning: readonly SpelledNote[];
  readonly maxFret: number;
  readonly leftHanded: boolean;
  readonly fullMap: readonly FrettedScaleNote[];
  readonly positions: readonly ScalePosition[];
  /** Franjas en orden de dibujo: las elegidas al final, para que su contorno quede arriba. */
  readonly orderedPositions: readonly ScalePosition[];
  /** Posiciones resaltadas (una, varias o ninguna). */
  readonly markedPositions: ReadonlySet<number>;
  readonly bandMode: NeckBandMode;
  readonly relativeRootPc?: number;
  readonly laneLayout: ReturnType<typeof assignPositionLanes>;
  readonly activeKeySet: ReadonlySet<string>;
  readonly chordPcs: ReadonlySet<number>;
  readonly labelMode: NeckLabelMode;
  readonly ariaLabel: string;
  readonly onSelectPosition: (position: number, origin?: { exact: boolean }) => void;
  /** Dibujo extra (SVG) encima de todo, en las medidas de `geom`. */
  readonly children?: ReactNode;
}

export function ScaleNeckVertical({
  geom,
  tuning,
  maxFret,
  leftHanded,
  fullMap,
  positions,
  orderedPositions,
  markedPositions,
  bandMode,
  relativeRootPc,
  laneLayout,
  activeKeySet,
  chordPcs,
  labelMode,
  ariaLabel,
  onSelectPosition,
  children,
}: Props) {
  const strCount = tuning.length;
  const hitRanges = bandMode === 'toggle' ? positionHitRanges(positions) : null;
  return (
        <>
          <svg
            viewBox={`0 0 ${geom.width} 24`}
            className="scale-fretboard-svg is-vertical neck-sticky-strings"
            style={{ maxWidth: `${geom.width}px` }}
            aria-hidden="true"
          >
            {tuning.map((note, stringIndex) => {
              const col = leftHanded ? strCount - 1 - stringIndex : stringIndex;
              const x = geom.neckLeft + col * geom.colW;
              return (
                <text
                  key={`vsh-${stringIndex}`}
                  data-string-header={stringIndex}
                  x={x}
                  y={16}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="var(--text-secondary)"
                >
                  {formatPitchName(note)}
                </text>
              );
            })}
          </svg>
          <svg
            viewBox={`0 0 ${geom.width} ${geom.height}`}
            className="scale-fretboard-svg is-vertical"
            style={{ maxWidth: `${geom.width}px` }}
            role="group"
            aria-label={ariaLabel}
          >
          <title>{ariaLabel}</title>
          {/* Cejuela horizontal arriba, trastes 0..maxFret hacia abajo */}
          {Array.from({ length: maxFret + 1 }, (_, fret) => {
            const cy = geom.padTop + fret * geom.fretH + geom.fretH * 0.5;
            const wireY = geom.padTop + (fret + 1) * geom.fretH;
            const spanX = geom.neckRight - geom.neckLeft;
            return (
              <g key={`vf-${fret}`}>
                {fret === 0 ? (
                  <line
                    x1={geom.neckLeft - 6}
                    y1={wireY}
                    x2={geom.neckRight + 6}
                    y2={wireY}
                    stroke="var(--text-primary)"
                    strokeWidth="3.5"
                  />
                ) : (
                  <line
                    x1={geom.neckLeft}
                    y1={wireY}
                    x2={geom.neckRight}
                    y2={wireY}
                    stroke="var(--border-chassis)"
                    strokeWidth="1"
                  />
                )}
                {SINGLE_INLAY_FRETS.has(fret) && (
                  <circle
                    data-fret-inlay={fret}
                    data-inlay-kind="single"
                    cx={(geom.neckLeft + geom.neckRight) / 2}
                    cy={cy}
                    r={4}
                    fill="var(--text-muted)"
                    opacity={0.28}
                  />
                )}
                {DOUBLE_INLAY_FRETS.has(fret) && (
                  <>
                    <circle
                      data-fret-inlay={fret}
                      data-inlay-kind="double"
                      cx={geom.neckLeft + spanX * 0.27}
                      cy={cy}
                      r={3.8}
                      fill="var(--text-muted)"
                      opacity={0.28}
                    />
                    <circle
                      data-fret-inlay={fret}
                      data-inlay-kind="double"
                      cx={geom.neckLeft + spanX * 0.73}
                      cy={cy}
                      r={3.8}
                      fill="var(--text-muted)"
                      opacity={0.28}
                    />
                  </>
                )}
                <text
                  data-fret-number={fret}
                  x={geom.padFretNum}
                  y={cy + 4}
                  textAnchor="end"
                  fontSize={FRET_MARKERS.has(fret) ? '10' : '8.5'}
                  fontWeight={FRET_MARKERS.has(fret) ? '800' : '600'}
                  fill={FRET_MARKERS.has(fret) ? 'var(--text-secondary)' : 'var(--text-muted)'}
                  opacity={FRET_MARKERS.has(fret) ? 1 : 0.72}
                >
                  {fret}
                </text>
              </g>
            );
          })}

          {/* Cuerdas como columnas */}
          {tuning.map((_, stringIndex) => {
            const col = leftHanded ? strCount - 1 - stringIndex : stringIndex;
            const x = geom.neckLeft + col * geom.colW;
            const nutY = geom.padTop + geom.fretH;
            const bridgeY = geom.padTop + (maxFret + 1) * geom.fretH;
            return (
              <line
                key={`vs-${stringIndex}`}
                x1={x}
                y1={nutY}
                x2={x}
                y2={bridgeY}
                stroke="var(--text-muted)"
                strokeWidth={1 + (strCount - stringIndex) * 0.14}
              />
            );
          })}

          {/* Franjas de posición verticales */}
          {orderedPositions.map((pos) => {
            const isSelected = markedPositions.has(pos.index);
            const hit = hitRanges?.get(pos.index);
            const lane = laneLayout.laneByIndex.get(pos.index) ?? 0;
            const bandY = geom.padTop + pos.minFret * geom.fretH + 1;
            const bandH = Math.max(geom.fretH - 2, (pos.maxFret - pos.minFret + 1) * geom.fretH - 2);
            const pillX = geom.bandRailX + lane * (geom.laneW + geom.laneGap);

            return (
              <g
                key={`vb-${pos.index}`}
                data-position-band={pos.index}
                className={isSelected ? 'neck-position-band is-active' : 'neck-position-band'}
                {...(bandMode === 'static'
                  ? { 'data-static': true }
                  : {
                      role: 'button',
                      tabIndex: 0,
                      'aria-label': pos.label,
                      'aria-pressed': isSelected,
                      onClick: () => onSelectPosition(pos.index),
                      onKeyDown: (e: KeyboardEvent<SVGGElement>) =>
                        handlePositionBandKey(e, pos.index, onSelectPosition),
                    })}
              >
                <rect
                  x={geom.neckLeft - 12}
                  y={bandY}
                  width={geom.neckRight - geom.neckLeft + 24}
                  height={bandH}
                  rx={6}
                  fill={isSelected ? 'rgba(201, 160, 234, 0.16)' : 'transparent'}
                  stroke={isSelected ? 'var(--select)' : 'rgba(201, 160, 234, 0.34)'}
                  strokeWidth={isSelected ? 2 : 1.1}
                  strokeDasharray={isSelected ? undefined : '4 3'}
                  pointerEvents={isSelected || bandMode !== 'select' ? 'none' : 'all'}
                />
                <rect
                  x={pillX}
                  y={bandY}
                  width={geom.laneW}
                  height={bandH}
                  rx={4}
                  fill={isSelected ? 'var(--select)' : 'var(--bg-panel)'}
                  stroke={isSelected ? 'var(--select)' : 'var(--border-chassis)'}
                  strokeWidth="1"
                />
                <text
                  x={pillX + geom.laneW / 2}
                  y={bandY + bandH / 2 + 3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="800"
                  fill={isSelected ? 'var(--bg-outer)' : 'var(--text-secondary)'}
                  pointerEvents="none"
                >
                  {pos.index}
                </text>
                {hit && (
                  <rect
                    data-position-hit={pos.index}
                    x={geom.neckLeft - 12}
                    y={geom.padTop + (hit[0] + 0.5) * geom.fretH}
                    width={geom.neckRight - geom.neckLeft + 24}
                    height={(hit[1] - hit[0]) * geom.fretH}
                    fill="transparent"
                    pointerEvents="all"
                  />
                )}
              </g>
            );
          })}

          {/* Puntos de escala en vertical */}
          {fullMap.map((n) => {
            const inPos = activeKeySet.has(`${n.stringIndex}:${n.fret}`);
            const col = leftHanded ? strCount - 1 - n.stringIndex : n.stringIndex;
            const cx = geom.neckLeft + col * geom.colW;
            const cy = geom.padTop + n.fret * geom.fretH + geom.fretH * 0.5;
            const { shapeRole, fill, textFill } = resolveScaleDotColors(
              n.role,
              chordPcs.has(mod12(n.midi)),
              mod12(n.midi) === relativeRootPc
            );
            const text = formatNoteDotLabel(n, labelMode);
            return (
              <FretboardNoteDot
                key={`vn-${n.stringIndex}-${n.fret}`}
                cx={cx}
                cy={cy}
                r={inPos ? 10 : 7.8}
                role={shapeRole}
                fill={fill}
                textFill={textFill}
                fontSize={noteLabelFontSize(text, inPos)}
                label={text}
                dimmed={!inPos}
                dataNoteDot={`${n.stringIndex}:${n.fret}`}
                dataNoteLabel={`${n.stringIndex}:${n.fret}`}
              />
            );
          })}
          {bandMode === 'select' && (
            <ScaleNeckRootTargets
              fullMap={fullMap}
              positions={positions}
              stringCount={strCount}
              hitSize={52}
              centerOf={(n) => ({
                cx: geom.neckLeft + (leftHanded ? strCount - 1 - n.stringIndex : n.stringIndex) * geom.colW,
                cy: geom.padTop + n.fret * geom.fretH + geom.fretH * 0.5,
              })}
              onSelectPosition={onSelectPosition}
            />
          )}
          {children}
          </svg>
        </>
  );
}
