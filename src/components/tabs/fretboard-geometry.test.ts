// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  fretInlayKind,
  orderedFretNumbers,
  orderedStringIndices,
  stringVisualRow,
} from './fretboard-geometry';

describe('fretboard-geometry', () => {
  it('mapea stringVisualRow según high-top o low-top', () => {
    expect(stringVisualRow(0, 6)).toBe(5);
    expect(stringVisualRow(5, 6)).toBe(0);
    expect(stringVisualRow(0, 6, 'high-top')).toBe(5);
    expect(stringVisualRow(5, 6, 'high-top')).toBe(0);

    expect(stringVisualRow(0, 6, 'low-top')).toBe(0);
    expect(stringVisualRow(5, 6, 'low-top')).toBe(5);
  });

  it('devuelve los índices de cuerda ordenados según stringOrder', () => {
    expect(orderedStringIndices(6, 'high-top')).toEqual([5, 4, 3, 2, 1, 0]);
    expect(orderedStringIndices(6, 'low-top')).toEqual([0, 1, 2, 3, 4, 5]);
    expect(orderedStringIndices(4, 'low-top')).toEqual([0, 1, 2, 3]);
  });

  it('ordena los trastes en derecho y los invierte en modo zurdo', () => {
    expect(orderedFretNumbers(15, false)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    expect(orderedFretNumbers(15, true)).toEqual([
      15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1,
    ]);
    expect(orderedFretNumbers(5, false, 0)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(orderedFretNumbers(5, true, 0)).toEqual([5, 4, 3, 2, 1, 0]);
  });

  it('identifica marcas simples y dobles de traste hasta el traste 24', () => {
    for (const fret of [3, 5, 7, 9, 15, 17, 19, 21]) {
      expect(fretInlayKind(fret)).toBe('single');
    }
    for (const fret of [12, 24]) {
      expect(fretInlayKind(fret)).toBe('double');
    }
    for (const fret of [0, 1, 2, 4, 6, 8, 10, 11, 13, 14, 16, 18, 20, 22, 23]) {
      expect(fretInlayKind(fret)).toBeNull();
    }
  });
});
