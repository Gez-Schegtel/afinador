// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Marcador accesible de nota sobre diapasón SVG (Spec 024 §2.4).
 * Distingue el rol armónico por forma además de por color:
 * - `'root'`: círculo con doble anillo concéntrico
 * - `'relative-root'`: cuadrado con doble borde (tónica de la relativa, Spec 049 §2.3)
 * - `'chord'`: cuadrado redondeado
 * - `'characteristic'`: rombo
 * - `'scale'`: círculo simple
 * Cuando `dimmed` es `true`, atenúa únicamente el relleno (`fillOpacity`), manteniendo un
 * contorno opaco (`var(--border-chassis)`, contraste >= 3:1).
 */

export type FretboardDotShapeRole = 'root' | 'relative-root' | 'chord' | 'characteristic' | 'scale';

export interface FretboardNoteDotProps {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly role: FretboardDotShapeRole;
  readonly fill: string;
  readonly label: string;
  readonly textFill?: string;
  readonly fontSize?: number;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly dimmed?: boolean;
  readonly dataNoteDot?: string;
  readonly dataNoteLabel?: string;
}

export function resolveDotShapeRole(
  noteRole: 'root' | 'chord' | 'characteristic' | 'scale',
  isChordTone: boolean
): FretboardDotShapeRole {
  if (noteRole === 'root') return 'root';
  if (noteRole === 'characteristic') return 'characteristic';
  if (noteRole === 'chord' || isChordTone) return 'chord';
  return 'scale';
}

export function noteLabelFontSize(text: string, inPos: boolean): number {
  if (text.length >= 4) return inPos ? 6.2 : 5.3;
  if (text.length === 3) return inPos ? 7.4 : 6.2;
  return inPos ? 8.8 : 7.4;
}

export function resolveScaleDotColors(
  noteRole: 'root' | 'chord' | 'characteristic' | 'scale',
  isChordTone: boolean,
  isRelativeRoot: boolean = false
): { readonly shapeRole: FretboardDotShapeRole; readonly fill: string; readonly textFill: string } {
  if (isRelativeRoot) {
    return { shapeRole: 'relative-root', fill: 'var(--led-red)', textFill: 'var(--bg-outer)' };
  }
  const shapeRole = resolveDotShapeRole(noteRole, isChordTone);
  const fill =
    noteRole === 'root'
      ? 'var(--led-amber)'
      : noteRole === 'characteristic'
        ? 'var(--led-green)'
        : isChordTone || noteRole === 'chord'
          ? 'var(--select)'
          : 'var(--bg-elevated)';
  const textFill =
    noteRole === 'scale' && !isChordTone ? 'var(--text-primary)' : 'var(--bg-outer)';
  return { shapeRole, fill, textFill };
}

export function FretboardNoteDot({
  cx,
  cy,
  r,
  role,
  fill,
  label,
  textFill = 'var(--bg-outer)',
  fontSize = 8.5,
  stroke,
  strokeWidth,
  dimmed = false,
  dataNoteDot,
  dataNoteLabel,
}: FretboardNoteDotProps) {
  const fillOpacity = dimmed ? 0.28 : 1;
  const resolvedStroke = dimmed ? 'var(--border-chassis)' : (stroke ?? 'var(--bg-screen)');
  const resolvedStrokeWidth = strokeWidth ?? (dimmed ? 1.5 : 1.3);
  const resolvedTextFill = dimmed ? 'var(--text-secondary)' : textFill;
  const diamondHalf = r * 1.18;

  return (
    <g pointerEvents="none">
      {role === 'root' && (
        <>
          <circle
            cx={cx}
            cy={cy}
            r={r + 2.3}
            fill="none"
            stroke={dimmed ? 'var(--border-chassis)' : 'var(--led-amber)'}
            strokeWidth={1.3}
            strokeOpacity={1}
          />
          <circle
            data-note-dot={dataNoteDot}
            data-note-shape="root-ring"
            cx={cx}
            cy={cy}
            r={r}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={resolvedStroke}
            strokeWidth={resolvedStrokeWidth}
            strokeOpacity={1}
          />
        </>
      )}

      {role === 'relative-root' && (
        <>
          <rect
            x={cx - r - 2.3}
            y={cy - r - 2.3}
            width={(r + 2.3) * 2}
            height={(r + 2.3) * 2}
            rx={2}
            fill="none"
            stroke={dimmed ? 'var(--border-chassis)' : 'var(--led-red)'}
            strokeWidth={1.3}
          />
          <rect
            data-note-dot={dataNoteDot}
            data-note-shape="relative-root-square"
            x={cx - r}
            y={cy - r}
            width={r * 2}
            height={r * 2}
            rx={1}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={resolvedStroke}
            strokeWidth={resolvedStrokeWidth}
          />
        </>
      )}

      {role === 'chord' && (
        <rect
          data-note-dot={dataNoteDot}
          data-note-shape="chord-square"
          x={cx - r}
          y={cy - r}
          width={r * 2}
          height={r * 2}
          rx={3}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={resolvedStroke}
          strokeWidth={resolvedStrokeWidth}
          strokeOpacity={1}
        />
      )}

      {role === 'characteristic' && (
        <polygon
          data-note-dot={dataNoteDot}
          data-note-shape="characteristic-diamond"
          points={`${cx},${cy - diamondHalf} ${cx + diamondHalf},${cy} ${cx},${cy + diamondHalf} ${cx - diamondHalf},${cy}`}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={resolvedStroke}
          strokeWidth={resolvedStrokeWidth}
          strokeOpacity={1}
        />
      )}

      {role === 'scale' && (
        <circle
          data-note-dot={dataNoteDot}
          data-note-shape="scale-circle"
          cx={cx}
          cy={cy}
          r={r}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={resolvedStroke}
          strokeWidth={resolvedStrokeWidth}
          strokeOpacity={1}
        />
      )}

      <text
        data-note-label={dataNoteLabel}
        x={cx}
        y={cy + 3}
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="900"
        fill={resolvedTextFill}
      >
        {label}
      </text>
    </g>
  );
}
