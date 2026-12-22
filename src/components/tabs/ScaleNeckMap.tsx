// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Mapa completo e interactivo del diapasón para el Gimnasio de Escalas (Spec 015 §2.4):
 * - Mástil completo desde el traste 0 hasta `maxFret` (20 / 21 / 22 / 24),
 * - Franjas de posición superpuestas con carriles numerados tocables/clicables,
 * - Conmutador de etiqueta por Grado, Nota (ortografía de escala) o Intervalo,
 * - Marcas simples (3, 5, 7, 9, 15, 17, 19, 21) y dobles (12, 24) + números siempre visibles,
 * - Modo para zurdos compartido con Spec 012 y opción de mástil vertical (Spec 015 §2.4),
 * - Auto-centrado horizontal/vertical, botones ◀ / ▶ y navegación por teclado ← / →,
 * - Tónicas tocables para empezar la escala desde ahí (Spec 029 §2.2),
 * - Varias posiciones elegidas a la vez, que se marcan y desmarcan tocando su franja (Spec 049 §2.1).
 */

import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { describeScalePosition } from '../../core/music/a11y-descriptions';
import type { SpelledNote } from '../../core/music/spelling';
import type { FrettedScaleNote, ScalePosition } from '../../core/tabs/scale-fingering';
import { assignPositionLanes, horizontalFretCenterX } from './fretboard-geometry';
import { ScaleNeckHorizontal } from './ScaleNeckHorizontal';
import { ScaleNeckVertical } from './ScaleNeckVertical';
import { computeNeckGeometry } from './scale-neck-geometry';
import { ScaleNeckToolbar, type NeckLabelMode } from './ScaleNeckToolbar';

export type { NeckLabelMode };

/** Varias posiciones elegidas a la vez (Spec 049). */
export interface NeckSelection {
  readonly positions: readonly number[];
  /** Texto debajo del mástil: posiciones y trastes que abarcan. */
  readonly summary: string;
  /** Marca o desmarca una posición. Sin él, las franjas solo informan («Todo el mástil»). */
  readonly onToggle?: (position: number) => void;
}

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
  /** Reemplaza a `activePosition`, que queda solo para centrar el diagrama. */
  readonly selection?: NeckSelection;
  /** Tónica de la escala relativa, con su propio color y forma (Spec 049 §2.3). */
  readonly relativeRootPc?: number;
  /** `origin` llega solo al tocar una tónica: `exact` indica si alguna posición empieza en ella. */
  readonly onSelectPosition: (position: number, origin?: { exact: boolean }) => void;
  readonly onChangeLabelMode: (mode: NeckLabelMode) => void;
  readonly onToggleLeftHanded: (leftHanded: boolean) => void;
  readonly onToggleVerticalNeck: (vertical: boolean) => void;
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
  selection,
  relativeRootPc,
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
    const source =
      highlightNotes && highlightNotes.length > 0
        ? highlightNotes
        : selection
          ? positions.filter((p) => selection.positions.includes(p.index)).flatMap((p) => p.notes)
          : activePos?.notes;
    source?.forEach((n) => s.add(`${n.stringIndex}:${n.fret}`));
    return s;
  }, [highlightNotes, selection, positions, activePos]);

  // Con una trayectoria explícita (diagonal) no se marca ninguna franja.
  const markedPositions = useMemo(
    () => new Set(hasHighlight ? [] : (selection?.positions ?? [activePosition])),
    [hasHighlight, selection, activePosition]
  );

  const laneLayout = useMemo(() => assignPositionLanes(positions), [positions]);

  // Se dibujan primero las franjas inactivas y al final las elegidas, así el contorno activo queda arriba.
  const orderedPositions = useMemo(
    () => [
      ...positions.filter((p) => !markedPositions.has(p.index)),
      ...positions.filter((p) => markedPositions.has(p.index)),
    ],
    [positions, markedPositions]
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
  const geom = useMemo(
    () => computeNeckGeometry(verticalNeck, leftHanded, maxFret, strCount, laneLayout.laneCount),
    [verticalNeck, leftHanded, maxFret, strCount, laneLayout]
  );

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
    if (selection) return; // Las flechas cambian de posición solo con «Una».
    if (e.key === 'ArrowLeft' && activePosition > 1) {
      e.preventDefault();
      onSelectPosition(activePosition - 1);
    } else if (e.key === 'ArrowRight' && activePosition < positions.length) {
      e.preventDefault();
      onSelectPosition(activePosition + 1);
    }
  };

  const neckDescription = useMemo(() => {
    if (selection) return selection.summary;
    const source =
      highlightNotes && highlightNotes.length > 0 ? highlightNotes : (activePos?.notes ?? []);
    return describeScalePosition(source, tuning);
  }, [selection, highlightNotes, activePos, tuning]);

  if (strCount === 0) return null;

  const horizontalAriaLabel = `Mapa completo de ${scaleName} en ${rootLabel} (trastes 0 a ${maxFret})${
    neckDescription ? `: ${neckDescription}` : ''
  }`;
  const verticalAriaLabel = `Mapa vertical de ${scaleName} en ${rootLabel} (trastes 0 a ${maxFret})${
    neckDescription ? `: ${neckDescription}` : ''
  }`;

  const regionLabel = `Diapasón completo de ${scaleName} en ${rootLabel}${
    selection ? '' : ' (usá las flechas izquierda y derecha para cambiar de posición)'
  }`;
  const bandMode = !selection ? 'select' : selection.onToggle ? 'toggle' : 'static';
  const handleBand = selection?.onToggle ?? onSelectPosition;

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
        aria-label={regionLabel}
        onKeyDown={handleViewportKeyDown}
      >
        {geom.mode === 'horizontal' ? (
          <ScaleNeckHorizontal
            ariaLabel={horizontalAriaLabel}
            geom={geom}
            tuning={tuning}
            maxFret={maxFret}
            leftHanded={leftHanded}
            fullMap={fullMap}
            positions={positions}
            orderedPositions={orderedPositions}
            markedPositions={markedPositions}
            bandMode={bandMode}
            relativeRootPc={relativeRootPc}
            laneLayout={laneLayout}
            activeKeySet={activeKeySet}
            chordPcs={chordPcs}
            labelMode={labelMode}
            onSelectPosition={handleBand}
          />
        ) : (
          <ScaleNeckVertical
            ariaLabel={verticalAriaLabel}
            geom={geom}
            tuning={tuning}
            maxFret={maxFret}
            leftHanded={leftHanded}
            fullMap={fullMap}
            positions={positions}
            orderedPositions={orderedPositions}
            markedPositions={markedPositions}
            bandMode={bandMode}
            relativeRootPc={relativeRootPc}
            laneLayout={laneLayout}
            activeKeySet={activeKeySet}
            chordPcs={chordPcs}
            labelMode={labelMode}
            onSelectPosition={handleBand}
          />
        )}
      </div>

      <div className="neck-nav-bar">
        <span className="tuning-changes neck-nav-summary">
          {selection?.summary ?? activePos?.label ?? 'Sin posiciones disponibles'}
        </span>
        {!selection && (
          <>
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
          </>
        )}
      </div>
      {!selection && (
        <span className="tuning-changes desktop-shortcut-hint">
          En escritorio, enfocá el mástil y usá ← / → para recorrer las posiciones.
        </span>
      )}
    </div>
  );
}
