// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { changeScope, describeSelection, togglePosition, validSelection } from './scale-gym-selection';

const one = { scope: 'one' as const, position: 3, selectedPositions: [] };

describe('Elección de posiciones del Gimnasio (Spec 049 §2.1)', () => {
  it('«Varias» arranca con la posición actual y la siguiente (o la anterior si era la última)', () => {
    expect(changeScope(one, 'several', 9).selectedPositions).toEqual([3, 4]);
    expect(changeScope({ ...one, position: 9 }, 'several', 9).selectedPositions).toEqual([8, 9]);
  });

  it('al volver de «Todo el mástil», «Varias» conserva lo que estaba marcado', () => {
    const neck = { scope: 'neck' as const, position: 2, selectedPositions: [2, 5, 7] };
    expect(changeScope(neck, 'several', 9).selectedPositions).toEqual([2, 5, 7]);
  });

  it('al volver a «Una» queda la última posición tocada, si sigue marcada', () => {
    const several = { scope: 'several' as const, position: 5, selectedPositions: [2, 5, 7] };
    expect(changeScope(several, 'one', 9).position).toBe(5);
    expect(changeScope({ ...several, position: 4 }, 'one', 9).position).toBe(2);
  });

  it('marca y desmarca en orden, y siempre queda al menos una', () => {
    let sel = changeScope(one, 'several', 9);
    sel = togglePosition(sel, 1, 9);
    expect(sel.selectedPositions).toEqual([1, 3, 4]);
    expect(sel.position).toBe(1);
    sel = togglePosition(togglePosition(sel, 1, 9), 4, 9);
    expect(sel.selectedPositions).toEqual([3]);
    expect(togglePosition(sel, 3, 9)).toBe(sel);
  });

  it('al desmarcar, el mástil queda en la elegida más cercana', () => {
    const sel = { scope: 'several' as const, position: 1, selectedPositions: [1, 2, 5, 6] };
    expect(togglePosition(sel, 6, 9)).toMatchObject({ position: 5, selectedPositions: [1, 2, 5] });
    expect(togglePosition(sel, 1, 9)).toMatchObject({ position: 2, selectedPositions: [2, 5, 6] });
  });

  it('descarta las posiciones que ya no existen', () => {
    expect(validSelection([2, 8, 9, 2], 7, 1)).toEqual([2]);
    expect(validSelection([8, 9], 7, 12)).toEqual([7]);
  });

  it('nombra la selección', () => {
    expect(describeSelection([4])).toBe('Posición 4');
    expect(describeSelection([3, 4, 6])).toBe('Posiciones 3, 4 y 6');
  });
});
