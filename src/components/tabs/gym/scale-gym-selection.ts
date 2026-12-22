// SPDX-License-Identifier: GPL-3.0-or-later
/** Elección de posiciones del Gimnasio de Escalas: una, varias o todo el mástil (Spec 049 §2.1). */

export type PositionScope = 'one' | 'several' | 'neck';

export const POSITION_SCOPE_LABELS: Readonly<Record<PositionScope, string>> = {
  one: 'Una',
  several: 'Varias',
  neck: 'Todo el mástil',
};

export interface PositionSelection {
  readonly scope: PositionScope;
  /** Posición de «Una»; en «Varias», la última que se tocó. */
  readonly position: number;
  /** Posiciones marcadas en «Varias». */
  readonly selectedPositions: readonly number[];
}

/** Marcadas que existen en el mástil actual, en orden; si no queda ninguna, la posición de «Una». */
export function validSelection(selected: readonly number[], count: number, position: number): number[] {
  const valid = [...new Set(selected)].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  return valid.length > 0 ? valid : [Math.max(1, Math.min(count, position))];
}

/** Cambia entre «Una», «Varias» y «Todo el mástil». Desde «Una», «Varias» arranca con la actual y la siguiente. */
export function changeScope(sel: PositionSelection, scope: PositionScope, count: number): PositionSelection {
  if (scope === sel.scope) return sel;
  if (scope === 'several' && (sel.scope === 'one' || sel.selectedPositions.length === 0)) {
    const position = Math.max(1, Math.min(count, sel.position));
    const neighbour = position < count ? position + 1 : position - 1;
    return { scope, position, selectedPositions: validSelection([position, neighbour], count, position) };
  }
  if (scope === 'one' && sel.scope === 'several') {
    const valid = validSelection(sel.selectedPositions, count, sel.position);
    return { ...sel, scope, position: valid.includes(sel.position) ? sel.position : valid[0]! };
  }
  return { ...sel, scope };
}

/** Marca o desmarca una posición de «Varias»; siempre queda al menos una. */
export function togglePosition(sel: PositionSelection, target: number, count: number): PositionSelection {
  const current = validSelection(sel.selectedPositions, count, sel.position);
  if (!current.includes(target)) {
    return { ...sel, position: target, selectedPositions: validSelection([...current, target], count, target) };
  }
  if (current.length === 1) return sel;
  const rest = current.filter((p) => p !== target);
  // El mástil se centra en `position`: al desmarcar, queda en la elegida más cercana y no salta a la otra punta.
  const nearest = rest.reduce((best, p) => (Math.abs(p - target) < Math.abs(best - target) ? p : best));
  return { ...sel, position: nearest, selectedPositions: rest };
}

/** `[3, 4, 6]` → «Posiciones 3, 4 y 6». */
export function describeSelection(selected: readonly number[]): string {
  if (selected.length === 1) return `Posición ${selected[0]}`;
  return `Posiciones ${selected.slice(0, -1).join(', ')} y ${selected[selected.length - 1]}`;
}
