// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Mapa completo e interactivo del diapasón para el Gimnasio de Escalas (Spec 015 §2.4):
 * - Mástil completo desde el traste 0 hasta `maxFret` (20 / 21 / 22 / 24),
 * - Franjas de posición superpuestas con carriles numerados tocables/clicables,
 * - Conmutador de etiqueta por Grado, Nota (ortografía de escala) o Intervalo,
 * - Marcas simples (3, 5, 7, 9, 15, 17, 19, 21) y dobles (12, 24) + números siempre visibles,
 * - Modo para zurdos compartido con Spec 012 y opción de mástil vertical (Spec 015 §2.4),
 * - Auto-centrado horizontal/vertical, botones ◀ / ▶ y navegación por teclado ← / →,
 * - Tónicas tocables para empezar la escala desde ahí (Spec 029 §2.2).
 */

import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { describeScalePosition } from '../../core/music/a11y-descriptions';
import { degreeLabelToIntervalShort } from '../../core/music/intervals';
import {
  formatPitchName,
  latinPitchName,
  mod12,
  type SpelledNote,
} from '../../core/music/spelling';
import type { FrettedScaleNote, ScalePosition } from '../../core/tabs/scale-fingering';
import {
  FretboardNoteDot,
  noteLabelFontSize,
  resolveScaleDotColors,
} from './FretboardNoteDot';
import {
  DOUBLE_INLAY_FRETS,
  FRET_MARKERS,
  SINGLE_INLAY_FRETS,
  assignPositionLanes,
  horizontalFretCenterX,
  horizontalFretWireX,
  stringVisualRow,
} from './fretboard-geometry';
import { ScaleNeckRootTargets } from './ScaleNeckRootTargets';
import { ScaleNeckToolbar, type NeckLabelMode } from './ScaleNeckToolbar';

export type { NeckLabelMode };

export interface ScaleNeckMapProps {
  readonly tuning: readonly SpelledNote[];
  readonly maxFret: number;
  readonly fullMap: readonly FrettedScaleNote[];
  readonly positions: readonly ScalePosition[];
  readonly activePosition: number;
  readonly chordPcs: ReadonlySet<number>;
  readonly scaleName: string;
  readonly rootLabel: string;
  readonly labelMode: NeckLabelMode;
  readonly leftHanded: boolean;
  readonly verticalNeck: boolean;
  /** Trayectoria explícita a resaltar sobre el mástil completo (p. ej. Escala diagonal 3NPS). */
  readonly highlightNotes?: readonly FrettedScaleNote[];
  readonly highlightSummary?: string;
  /** `origin` llega solo al tocar una tónica: `exact` indica si alguna posición empieza en ella. */
  readonly onSelectPosition: (position: number, origin?: { exact: boolean }) => void;
  readonly onChangeLabelMode: (mode: NeckLabelMode) => void;
  readonly onToggleLeftHanded: (leftHanded: boolean) => void;
  readonly onToggleVerticalNeck: (vertical: boolean) => void;
}

function formatNoteDotLabel(n: FrettedScaleNote, labelMode: NeckLabelMode): string {
  if (labelMode === 'note') return latinPitchName(n.pitch);
  if (labelMode === 'interval') return degreeLabelToIntervalShort(n.degreeLabel);
  return n.degreeLabel;
}

export function ScaleNeckMap({
  tuning,
  maxFret,
  fullMap,
  positions,
  activePosition,
  chordPcs,
  scaleName,
  rootLabel,
  labelMode,
  leftHanded,
  verticalNeck,
  highlightNotes,
  highlightSummary,
  onSelectPosition,
  onChangeLabelMode,
  onToggleLeftHanded,
  onToggleVerticalNeck,
}: ScaleNeckMapProps) {
  const viewportRef = useRef<HTMLDivElement>(null);

  const hasHighlight = Boolean(highlightNotes && highlightNotes.length > 0);
  const activePos = useMemo(
    () => positions.find((p) => p.index === activePosition) ?? positions[0],
    [positions, activePosition]
  );

  const activeKeySet = useMemo(() => {
    const s = new Set<string>();
    const source = highlightNotes && highlightNotes.length > 0 ? highlightNotes : activePos?.notes;
    source?.forEach((n) => s.add(`${n.stringIndex}:${n.fret}`));
    return s;
  }, [highlightNotes, activePos]);

  const laneLayout = useMemo(() => assignPositionLanes(positions), [positions]);

  // Se dibujan primero las franjas inactivas y al final la elegida, así el contorno activo queda arriba.
  const orderedPositions = useMemo(
    () =>
      [...positions].sort((a, b) => {
        if (!hasHighlight && a.index === activePosition) return 1;
        if (!hasHighlight && b.index === activePosition) return -1;
        return a.index - b.index;
      }),
    [positions, activePosition, hasHighlight]
  );

  const highlightBounds = useMemo(() => {
    if (!highlightNotes || highlightNotes.length === 0) return null;
    let min = Infinity;
    let max = -Infinity;
    for (const n of highlightNotes) {
      if (n.fret < min) min = n.fret;
      if (n.fret > max) max = n.fret;
    }
    return { min, max };
  }, [highlightNotes]);

  const minActive = highlightBounds ? highlightBounds.min : activePos ? activePos.minFret : 0;
  const maxActive = highlightBounds ? highlightBounds.max : activePos ? activePos.maxFret : 0;
  const strCount = tuning.length;

  // Geometría compartida según orientación (horizontal o vertical 90°) y lateralidad (derecho o zurdo).
  const geom = useMemo(() => {
    const { laneCount } = laneLayout;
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
  }, [verticalNeck, leftHanded, maxFret, strCount, laneLayout]);

  // Auto-centrado en la posición activa cuando el mástil excede el viewport (celular o ventanas angostas).
  useEffect(() => {
    const el = viewportRef.current;
    const svg = el?.querySelector('svg.scale-fretboard-svg:not(.neck-sticky-strings)');
    if (!el || !svg) return;
    const rect = svg.getBoundingClientRect();

    if (geom.mode === 'horizontal') {
      if (el.scrollWidth <= el.clientWidth) return;
      const xMin = horizontalFretCenterX(minActive, maxFret, geom.fretW, geom.padL, leftHanded);
      const xMax = horizontalFretCenterX(maxActive, maxFret, geom.fretW, geom.padL, leftHanded);
      const scale = rect.width > 0 ? rect.width / geom.width : 1;
      const center = ((xMin + xMax) / 2) * scale;
      el.scrollLeft = Math.max(0, center - el.clientWidth / 2);
      return;
    }

    if (el.scrollHeight <= el.clientHeight) return;
    const midFret = (minActive + maxActive) / 2;
    const yMid = geom.padTop + midFret * geom.fretH + geom.fretH * 0.5;
    const scale = rect.height > 0 ? rect.height / geom.height : 1;
    const visibleBodyH = Math.max(120, el.clientHeight - 24);
    el.scrollTop = Math.max(0, yMid * scale - visibleBodyH / 2);
  }, [geom, minActive, maxActive, maxFret, leftHanded]);

  const handleViewportKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' && activePosition > 1) {
      e.preventDefault();
      onSelectPosition(activePosition - 1);
    } else if (e.key === 'ArrowRight' && activePosition < positions.length) {
      e.preventDefault();
      onSelectPosition(activePosition + 1);
    }
  };

  const neckDescription = useMemo(() => {
    const source =
      highlightNotes && highlightNotes.length > 0 ? highlightNotes : (activePos?.notes ?? []);
    return describeScalePosition(source, tuning);
  }, [highlightNotes, activePos, tuning]);

  const handlePositionBandKeyDown = (e: KeyboardEvent<SVGGElement>, positionIndex: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onSelectPosition(positionIndex);
    }
  };

  if (strCount === 0) return null;

  const horizontalAriaLabel = `Mapa completo de ${scaleName} en ${rootLabel} (trastes 0 a ${maxFret})${
    neckDescription ? `: ${neckDescription}` : ''
  }`;
  const verticalAriaLabel = `Mapa vertical de ${scaleName} en ${rootLabel} (trastes 0 a ${maxFret})${
    neckDescription ? `: ${neckDescription}` : ''
  }`;

  return (
    <div className="scale-neck-box">
      <ScaleNeckToolbar
        labelMode={labelMode}
        leftHanded={leftHanded}
        verticalNeck={verticalNeck}
        onChangeLabelMode={onChangeLabelMode}
        onToggleLeftHanded={onToggleLeftHanded}
        onToggleVerticalNeck={onToggleVerticalNeck}
      />

      <div
        className={verticalNeck ? 'neck-viewport is-vertical' : 'neck-viewport'}
        ref={viewportRef}
        tabIndex={0}
        role="region"
        aria-label={`Diapasón completo de ${scaleName} en ${rootLabel} (usá las flechas izquierda y derecha para cambiar de posición)`}
        onKeyDown={handleViewportKeyDown}
      >
        {geom.mode === 'horizontal' ? (
          <svg
            viewBox={`0 0 ${geom.width} ${geom.height}`}
            className="scale-fretboard-svg"
            role="group"
            aria-label={horizontalAriaLabel}
          >
            <title>{horizontalAriaLabel}</title>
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
              const isSelected = !hasHighlight && pos.index === activePosition;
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
                  role="button"
                  tabIndex={0}
                  aria-label={pos.label}
                  aria-pressed={isSelected}
                  className={isSelected ? 'neck-position-band is-active' : 'neck-position-band'}
                  onClick={() => onSelectPosition(pos.index)}
                  onKeyDown={(e) => handlePositionBandKeyDown(e, pos.index)}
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
                    pointerEvents={isSelected ? 'none' : 'all'}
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
                chordPcs.has(mod12(n.midi))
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
          </svg>
        ) : (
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
              aria-label={verticalAriaLabel}
            >
            <title>{verticalAriaLabel}</title>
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
              const isSelected = !hasHighlight && pos.index === activePosition;
              const lane = laneLayout.laneByIndex.get(pos.index) ?? 0;
              const bandY = geom.padTop + pos.minFret * geom.fretH + 1;
              const bandH = Math.max(geom.fretH - 2, (pos.maxFret - pos.minFret + 1) * geom.fretH - 2);
              const pillX = geom.bandRailX + lane * (geom.laneW + geom.laneGap);

              return (
                <g
                  key={`vb-${pos.index}`}
                  data-position-band={pos.index}
                  role="button"
                  tabIndex={0}
                  aria-label={pos.label}
                  aria-pressed={isSelected}
                  className={isSelected ? 'neck-position-band is-active' : 'neck-position-band'}
                  onClick={() => onSelectPosition(pos.index)}
                  onKeyDown={(e) => handlePositionBandKeyDown(e, pos.index)}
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
                    pointerEvents={isSelected ? 'none' : 'all'}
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
                chordPcs.has(mod12(n.midi))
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
            </svg>
          </>
        )}
      </div>

      <div className="neck-nav-bar">
        <span className="tuning-changes neck-nav-summary">
          {highlightSummary ?? activePos?.label ?? 'Sin posiciones disponibles'}
        </span>
        <button
          type="button"
          className="chip-btn neck-nav-prev"
          disabled={activePosition <= 1}
          onClick={() => onSelectPosition(activePosition - 1)}
        >
          ◀ Posición anterior
        </button>
        <button
          type="button"
          className="chip-btn neck-nav-next"
          disabled={activePosition >= positions.length}
          onClick={() => onSelectPosition(activePosition + 1)}
        >
          Posición siguiente ▶
        </button>
      </div>
      <span className="tuning-changes desktop-shortcut-hint">
        En escritorio, enfocá el mástil y usá ← / → para recorrer las posiciones.
      </span>
    </div>
  );
}
