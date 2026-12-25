// SPDX-License-Identifier: GPL-3.0-or-later
/** Dibujo horizontal del mapa del diapasón (Spec 015 §2.4): aguda arriba, cejuela según lateralidad. */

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
  horizontalFretCenterX,
  horizontalFretWireX,
  stringVisualRow,
} from './fretboard-geometry';
import {
  formatNoteDotLabel,
  handlePositionBandKey,
  positionHitRanges,
  type HorizontalNeckGeometry,
  type NeckBandMode,
} from './scale-neck-geometry';
import { ScaleNeckRootTargets } from './ScaleNeckRootTargets';
import type { NeckLabelMode } from './ScaleNeckToolbar';

interface Props {
  readonly geom: HorizontalNeckGeometry;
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

export function ScaleNeckHorizontal({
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
        <svg
          viewBox={`0 0 ${geom.width} ${geom.height}`}
          className="scale-fretboard-svg"
          role="group"
          aria-label={ariaLabel}
        >
          <title>{ariaLabel}</title>
          {/* Cejuela, trastes y números siempre visibles */}
          {Array.from({ length: maxFret + 1 }, (_, fret) => {
            const cx = horizontalFretCenterX(fret, maxFret, geom.fretW, geom.padL, leftHanded);
            const wireX = horizontalFretWireX(
              fret + 1,
              maxFret,
              geom.fretW,
              geom.padL,
              leftHanded
            );
            const span = geom.neckBottom - geom.neckTop;
            return (
              <g key={`hf-${fret}`}>
                {fret === 0 ? (
                  <line
                    x1={wireX}
                    y1={geom.neckTop - 4}
                    x2={wireX}
                    y2={geom.neckBottom + 4}
                    stroke="var(--text-primary)"
                    strokeWidth="3.5"
                  />
                ) : (
                  <line
                    x1={wireX}
                    y1={geom.neckTop}
                    x2={wireX}
                    y2={geom.neckBottom}
                    stroke="var(--border-chassis)"
                    strokeWidth="1"
                  />
                )}
                {SINGLE_INLAY_FRETS.has(fret) && (
                  <circle
                    data-fret-inlay={fret}
                    data-inlay-kind="single"
                    cx={cx}
                    cy={(geom.neckTop + geom.neckBottom) / 2}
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
                      cx={cx}
                      cy={geom.neckTop + span * 0.27}
                      r={3.8}
                      fill="var(--text-muted)"
                      opacity={0.28}
                    />
                    <circle
                      data-fret-inlay={fret}
                      data-inlay-kind="double"
                      cx={cx}
                      cy={geom.neckTop + span * 0.73}
                      r={3.8}
                      fill="var(--text-muted)"
                      opacity={0.28}
                    />
                  </>
                )}
                <text
                  data-fret-number={fret}
                  x={cx}
                  y={geom.height - 7}
                  textAnchor="middle"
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

          {/* Cuerdas (aguda arriba, grave abajo) */}
          {tuning.map((note, stringIndex) => {
            const visualRow = stringVisualRow(stringIndex, strCount, 'high-top');
            const y = geom.neckTop + visualRow * geom.strH;
            const nutX = horizontalFretWireX(1, maxFret, geom.fretW, geom.padL, leftHanded);
            const bridgeX = horizontalFretWireX(
              maxFret + 1,
              maxFret,
              geom.fretW,
              geom.padL,
              leftHanded
            );
            const x1 = Math.min(nutX, bridgeX);
            const x2 = Math.max(nutX, bridgeX);
            return (
              <g key={`hs-${stringIndex}`}>
                <text
                  data-string-header={stringIndex}
                  x={leftHanded ? geom.width - 17 : 17}
                  y={y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="var(--text-secondary)"
                >
                  {formatPitchName(note)}
                </text>
                <line
                  x1={x1}
                  y1={y}
                  x2={x2}
                  y2={y}
                  stroke="var(--text-muted)"
                  strokeWidth={1 + (strCount - visualRow) * 0.14}
                />
              </g>
            );
          })}

          {/* Franjas de posición tocables */}
          {orderedPositions.map((pos) => {
            const isSelected = markedPositions.has(pos.index);
            const hit = hitRanges?.get(pos.index);
            const lane = laneLayout.laneByIndex.get(pos.index) ?? 0;
            const xA = horizontalFretCenterX(
              pos.minFret,
              maxFret,
              geom.fretW,
              geom.padL,
              leftHanded
            );
            const xB = horizontalFretCenterX(
              pos.maxFret,
              maxFret,
              geom.fretW,
              geom.padL,
              leftHanded
            );
            const bandX = Math.min(xA, xB) - geom.fretW * 0.5 + 1;
            const bandW = Math.max(geom.fretW - 2, Math.abs(xB - xA) + geom.fretW - 2);
            const pillY = 4 + lane * (geom.laneH + geom.laneGap);
            const pillText =
              pos.shapeName && bandW >= 78 ? `${pos.index} · ${pos.shapeName}` : String(pos.index);

            return (
              <g
                key={`hb-${pos.index}`}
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
                  x={bandX}
                  y={geom.neckTop - 11}
                  width={bandW}
                  height={geom.neckBottom - geom.neckTop + 22}
                  rx={6}
                  fill={isSelected ? 'rgba(201, 160, 234, 0.16)' : 'transparent'}
                  stroke={isSelected ? 'var(--select)' : 'rgba(201, 160, 234, 0.34)'}
                  strokeWidth={isSelected ? 2 : 1.1}
                  strokeDasharray={isSelected ? undefined : '4 3'}
                  pointerEvents={isSelected || bandMode !== 'select' ? 'none' : 'all'}
                />
                <rect
                  x={bandX}
                  y={pillY}
                  width={bandW}
                  height={geom.laneH}
                  rx={4}
                  fill={isSelected ? 'var(--select)' : 'var(--bg-panel)'}
                  stroke={isSelected ? 'var(--select)' : 'var(--border-chassis)'}
                  strokeWidth="1"
                />
                <text
                  x={bandX + bandW / 2}
                  y={pillY + geom.laneH * 0.72}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="800"
                  fill={isSelected ? 'var(--bg-outer)' : 'var(--text-secondary)'}
                  pointerEvents="none"
                >
                  {pillText}
                </text>
                {hit && (
                  <rect
                    data-position-hit={pos.index}
                    x={Math.min(
                      horizontalFretCenterX(hit[0], maxFret, geom.fretW, geom.padL, leftHanded),
                      horizontalFretCenterX(hit[1], maxFret, geom.fretW, geom.padL, leftHanded)
                    )}
                    y={geom.neckTop - 11}
                    width={(hit[1] - hit[0]) * geom.fretW}
                    height={geom.neckBottom - geom.neckTop + 22}
                    fill="transparent"
                    pointerEvents="all"
                  />
                )}
              </g>
            );
          })}

          {/* Puntos de escala (posición elegida opaca; resto atenuado; sin bloquear clics a franjas) */}
          {fullMap.map((n) => {
            const inPos = activeKeySet.has(`${n.stringIndex}:${n.fret}`);
            const visualRow = stringVisualRow(n.stringIndex, strCount, 'high-top');
            const cy = geom.neckTop + visualRow * geom.strH;
            const cx = horizontalFretCenterX(n.fret, maxFret, geom.fretW, geom.padL, leftHanded);
            const { shapeRole, fill, textFill } = resolveScaleDotColors(
              n.role,
              chordPcs.has(mod12(n.midi)),
              mod12(n.midi) === relativeRootPc
            );
            const text = formatNoteDotLabel(n, labelMode);
            return (
              <FretboardNoteDot
                key={`hn-${n.stringIndex}-${n.fret}`}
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
              hitSize={Math.max(48, Math.ceil((44 * geom.width) / 780))}
              centerOf={(n) => ({
                cx: horizontalFretCenterX(n.fret, maxFret, geom.fretW, geom.padL, leftHanded),
                cy: geom.neckTop + stringVisualRow(n.stringIndex, strCount, 'high-top') * geom.strH,
              })}
              onSelectPosition={onSelectPosition}
            />
          )}
          {children}
        </svg>
  );
}
