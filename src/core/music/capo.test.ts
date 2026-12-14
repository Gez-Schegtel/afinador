// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  computeShapeChordForCapo,
  describeCapoEffect,
  parseChordSymbol,
  transposeChordSymbol,
} from './capo';
import { mod12, pitchClassOf } from './spelling';

describe('Cejilla matemática Capo 0–12 y transposición de cifrados (Spec 012)', () => {
  it('transpone acordes y conserva bajos invertidos sin perder la calidad', () => {
    expect(transposeChordSymbol('Am7/G', 2)).toBe('Bm7/A');
    expect(transposeChordSymbol('C/E', -1)).toBe('B/E♭');
    expect(transposeChordSymbol('F♯m7', 1)).toBe('Gm7');
  });

  it('calcula posturas equivalentes para Capo 0..12 conservando la altura real MIDI', () => {
    const sounding = 'B♭';
    for (let capo = 0; capo <= 12; capo++) {
      const shape = computeShapeChordForCapo(sounding, capo);
      const parsedSounding = parseChordSymbol(sounding)!;
      const parsedShape = parseChordSymbol(shape)!;
      expect(mod12(pitchClassOf(parsedShape.root) + capo)).toBe(
        mod12(pitchClassOf(parsedSounding.root))
      );
    }
    expect(computeShapeChordForCapo('B♭m7/D♭', 1)).toBe('Am7/C');
    expect(describeCapoEffect('B♭', 1)).toContain('Capo 1');
  });

  it('reconoce los nuevos cifrados y alias del catálogo ampliado (Spec 016)', () => {
    expect(parseChordSymbol('Cadd2')?.quality?.id).toBe('add9');
    expect(parseChordSymbol('C2')?.quality).toBeNull();
    expect(parseChordSymbol('C11')?.quality?.id).toBe('9sus4');
    expect(parseChordSymbol('E7♯9')?.quality?.id).toBe('7#9');
    expect(parseChordSymbol('E7#9')?.quality?.id).toBe('7#9');
    expect(parseChordSymbol('C6/9')?.quality?.id).toBe('6/9');
    expect(parseChordSymbol('C69')?.quality?.id).toBe('6/9');
    expect(parseChordSymbol('C7alt')?.quality?.id).toBe('7#5#9');
    expect(parseChordSymbol('Cmaj7♯11')?.quality?.id).toBe('maj7#11');
    expect(parseChordSymbol('G13')?.quality?.id).toBe('13');
  });

  it('transpone y aplica capo también a cifrados jazz y alteraciones compuestas (Spec 045)', () => {
    expect(parseChordSymbol('Amaj7(#11)')?.quality?.id).toBe('maj7#11');
    expect(parseChordSymbol('G#-')?.quality?.id).toBe('min');
    expect(transposeChordSymbol('Amaj7(#11)', 2, false)).toBe('Bmaj7(#11)');
    expect(transposeChordSymbol('G#-', -1, false)).toBe('G-');
    expect(computeShapeChordForCapo('B♭7(♭9,♭13)/F', 1)).toBe('A7(♭9,♭13)/E');
  });
});
