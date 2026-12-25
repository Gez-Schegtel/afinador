// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useRef } from 'react';
import type { ListenNote } from '../../../core/practice/listen-notes';
import { formatPitchName, type SpelledNote } from '../../../core/music/spelling';
import type { FrettedScaleNote } from '../../../core/tabs/scale-fingering';
import { usePrefersReducedMotion } from '../../../shell/usePrefersReducedMotion';
import { assignPositionLanes, horizontalFretCenterX, stringVisualRow } from '../fretboard-geometry';
import { ScaleNeckHorizontal } from '../ScaleNeckHorizontal';
import { ScaleNeckVertical } from '../ScaleNeckVertical';
import type { NeckLabelMode } from '../ScaleNeckToolbar';
import { computeNeckGeometry, formatNoteDotLabel } from '../scale-neck-geometry';

export interface ScaleListenNeckProps {
  readonly tuning: readonly SpelledNote[];
  readonly maxFret: number;
  readonly fullMap: readonly FrettedScaleNote[];
  /** Notas del ejercicio: se ven opacas; el resto de la escala, atenuado. */
  readonly notes: readonly ListenNote[];
  readonly target: ListenNote;
  readonly chordPcs: ReadonlySet<number>;
  readonly relativeRootPc?: number;
  readonly labelMode: NeckLabelMode;
  readonly leftHanded: boolean;
  readonly verticalNeck: boolean;
  readonly ariaLabel: string;
}

const NO_LANES = assignPositionLanes([]);
const NO_POSITIONS = new Set<number>();
const noop = () => undefined;

/** Mástil de «Que me escuche» (Spec 050): la nota pedida resaltada y siempre a la vista. */
export function ScaleListenNeck({
  tuning,
  maxFret,
  fullMap,
  notes,
  target,
  chordPcs,
  relativeRootPc,
  labelMode,
  leftHanded,
  verticalNeck,
  ariaLabel,
}: ScaleListenNeckProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const strCount = tuning.length;
  const geom = useMemo(
    () => computeNeckGeometry(verticalNeck, leftHanded, maxFret, strCount, 0),
    [verticalNeck, leftHanded, maxFret, strCount]
  );
  const activeKeySet = useMemo(
    () => new Set(notes.map((n) => `${n.stringIndex}:${n.fret}`)),
    [notes]
  );

  const { stringIndex, fret } = target;
  const center =
    geom.mode === 'horizontal'
      ? {
          x: horizontalFretCenterX(fret, maxFret, geom.fretW, geom.padL, leftHanded),
          y: geom.neckTop + stringVisualRow(stringIndex, strCount, 'high-top') * geom.strH,
        }
      : {
          x: geom.neckLeft + (leftHanded ? strCount - 1 - stringIndex : stringIndex) * geom.colW,
          y: geom.padTop + (fret + 0.5) * geom.fretH,
        };

  // Sigue a la nota pedida; si ya está en la mitad central no se mueve, para no marear.
  const along = geom.mode === 'horizontal' ? center.x / geom.width : center.y / geom.height;
  useEffect(() => {
    const el = viewportRef.current;
    const svg = el?.querySelector('svg.scale-fretboard-svg:not(.neck-sticky-strings)');
    if (!el || !svg) return;
    const box = el.getBoundingClientRect();
    const rect = svg.getBoundingClientRect();
    const behavior = reducedMotion ? 'auto' : 'smooth';
    const move = (start: number, size: number, viewStart: number, viewSize: number) => {
      const offset = start + along * size - (viewStart + viewSize / 2);
      return Math.abs(offset) > viewSize / 4 ? offset : 0;
    };
    const left = verticalNeck ? 0 : move(rect.left, rect.width, box.left, box.width);
    const top = verticalNeck ? move(rect.top, rect.height, box.top, box.height) : 0;
    if (left !== 0 || top !== 0) el.scrollBy?.({ left, top, behavior });
  }, [along, verticalNeck, reducedMotion]);

  const mapNote = fullMap.find((n) => n.stringIndex === stringIndex && n.fret === fret);
  const label =
    labelMode === 'note' || !mapNote ? formatPitchName(target.pitch) : formatNoteDotLabel(mapNote, labelMode);
  const targetMark = (
    <g data-target-note={`${stringIndex}:${fret}`} pointerEvents="none">
      <circle cx={center.x} cy={center.y} r={14} fill="var(--bg-screen)" stroke="var(--text-primary)" strokeWidth={3} />
      <circle cx={center.x} cy={center.y} r={11} fill="var(--text-primary)" />
      <text
        x={center.x}
        y={center.y + 3.8}
        textAnchor="middle"
        fontSize={label.length > 2 ? 8.5 : 11}
        fontWeight="900"
        fill="var(--bg-outer)"
      >
        {label}
      </text>
    </g>
  );

  const shared = {
    tuning,
    maxFret,
    leftHanded,
    fullMap,
    positions: [],
    orderedPositions: [],
    markedPositions: NO_POSITIONS,
    bandMode: 'static',
    relativeRootPc,
    laneLayout: NO_LANES,
    activeKeySet,
    chordPcs,
    labelMode,
    ariaLabel,
    onSelectPosition: noop,
  } as const;

  return (
    <div
      ref={viewportRef}
      className={`neck-viewport listen-neck${verticalNeck ? ' is-vertical' : ''}`}
      tabIndex={0}
      role="region"
      aria-label="Mástil con la nota que va"
    >
      {geom.mode === 'horizontal' ? (
        <ScaleNeckHorizontal {...shared} geom={geom}>
          {targetMark}
        </ScaleNeckHorizontal>
      ) : (
        <ScaleNeckVertical {...shared} geom={geom}>
          {targetMark}
        </ScaleNeckVertical>
      )}
    </div>
  );
}
