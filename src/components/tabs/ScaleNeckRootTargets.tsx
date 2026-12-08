// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tónicas tocables del diapasón completo del gimnasio (Spec 029 §2.2): cada tónica es un botón
 * transparente de al menos 44 × 44 px en pantalla (Spec 024) que elige la posición que empieza en
 * esa nota, o la de número más bajo que la contiene.
 */
import type { KeyboardEvent } from 'react';
import { spokenPitchName } from '../../core/music/spelling';
import {
  findPositionStartingAt,
  formatStartRoot,
  type FrettedScaleNote,
  type ScalePosition,
} from '../../core/tabs/scale-fingering';

export interface ScaleNeckRootTargetsProps {
  readonly fullMap: readonly FrettedScaleNote[];
  readonly positions: readonly ScalePosition[];
  readonly stringCount: number;
  /** Lado del área táctil en unidades del `viewBox`. */
  readonly hitSize: number;
  readonly centerOf: (note: FrettedScaleNote) => { readonly cx: number; readonly cy: number };
  readonly onSelectPosition: (position: number, origin: { exact: boolean }) => void;
}

export function ScaleNeckRootTargets({
  fullMap,
  positions,
  stringCount,
  hitSize,
  centerOf,
  onSelectPosition,
}: ScaleNeckRootTargetsProps) {
  // Solo los sistemas con tónica de partida (CAGED, 3NPS y 2 octavas) ofrecen tónicas tocables.
  if (!positions.some((p) => p.startRoot)) return null;

  return (
    <g className="neck-root-targets">
      {fullMap.map((n) => {
        if (n.role !== 'root') return null;
        const pos = findPositionStartingAt(positions, n.stringIndex, n.fret);
        if (!pos) return null;
        const exact =
          pos.startRoot?.stringIndex === n.stringIndex && pos.startRoot.fret === n.fret;
        const select = () => onSelectPosition(pos.index, { exact });
        const onKeyDown = (e: KeyboardEvent<SVGRectElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            select();
          }
        };
        const { cx, cy } = centerOf(n);
        const where = formatStartRoot(n, stringCount);
        return (
          <rect
            key={`rt-${n.stringIndex}-${n.fret}`}
            data-root-target={`${n.stringIndex}:${n.fret}`}
            className="neck-root-target"
            role="button"
            tabIndex={0}
            aria-label={`Tónica ${spokenPitchName(n.pitch)}, ${where}. Empezar desde aquí`}
            x={cx - hitSize / 2}
            y={cy - hitSize / 2}
            width={hitSize}
            height={hitSize}
            rx={hitSize / 2}
            fill="transparent"
            onClick={select}
            onKeyDown={onKeyDown}
          />
        );
      })}
    </g>
  );
}
