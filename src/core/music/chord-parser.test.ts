// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { parseChordSymbol } from './capo';
import {
  BUILDER_ALTERATIONS,
  buildChordFromPicker,
  isAlterationInQuality,
  parseComplexChordQuality,
  safeSpellChord,
  toggleBuilderAlteration,
  tokenizeChordList,
} from './chord-parser';
import { CHORD_QUALITIES, DICTIONARY_ROOTS, findQuality } from './chords';
import { formatPitchName } from './spelling';

function notesOf(symbol: string): string[] {
  const parsed = parseChordSymbol(symbol);
  if (!parsed?.quality) throw new Error(`No reconoció «${symbol}»`);
  return safeSpellChord(parsed.root, parsed.quality).map(formatPitchName);
}

describe('chord-parser (Spec 045)', () => {
  it('reconoce los 16 acordes de What Was (Chick Corea) con sus notas exactas', () => {
    expect(notesOf('Amaj7(#11)')).toEqual(['A', 'C♯', 'E', 'G♯', 'D♯']);
    expect(notesOf('G#-')).toEqual(['G♯', 'B', 'D♯']);
    expect(notesOf('Bmaj7')).toEqual(['B', 'D♯', 'F♯', 'A♯']);
    expect(notesOf('Eb7')).toEqual(['E♭', 'G', 'B♭', 'D♭']);
    expect(notesOf('Emaj7')).toEqual(['E', 'G♯', 'B', 'D♯']);
    const bb7f = parseChordSymbol('Bb7/F');
    expect(bb7f?.quality?.id).toBe('7');
    expect(bb7f?.bass && formatPitchName(bb7f.bass)).toBe('F');
    expect(notesOf('Bb7b9')).toEqual(['B♭', 'D', 'F', 'A♭', 'C♭']);
    expect(notesOf('Eb7b9')).toEqual(['E♭', 'G', 'B♭', 'D♭', 'F♭']);
    expect(notesOf('Abmaj7')).toEqual(['A♭', 'C', 'E♭', 'G']);
    expect(notesOf('G7#5')).toEqual(['G', 'B', 'D♯', 'F']);
    expect(notesOf('F#-')).toEqual(['F♯', 'A', 'C♯']);
    expect(notesOf('Dmaj7')).toEqual(['D', 'F♯', 'A', 'C♯']);
    expect(notesOf('Dbmaj7')).toEqual(['D♭', 'F', 'A♭', 'C']);
    expect(notesOf('C7#9')).toEqual(['C', 'E', 'G', 'B♭', 'D♯']);
    expect(notesOf('Fmaj7')).toEqual(['F', 'A', 'C', 'E']);
    expect(notesOf('Bb7')).toEqual(['B♭', 'D', 'F', 'A♭']);
  });

  it('reconoce notación jazz, paréntesis y combinaciones libres de alteraciones', () => {
    expect(parseChordSymbol('Amaj7(#11)')?.quality?.id).toBe('maj7#11');
    expect(parseChordSymbol('Dm7(b5)')?.quality?.id).toBe('m7b5');
    expect(parseChordSymbol('B-7(b5)')?.quality?.id).toBe('m7b5');
    expect(parseChordSymbol('G7(b9,#5)')?.quality?.id).toBe('7#5b9');
    expect(parseChordSymbol('CΔ')?.quality?.id).toBe('maj7');
    expect(parseChordSymbol('Cø')?.quality?.id).toBe('m7b5');
    expect(parseChordSymbol('Co7')?.quality?.id).toBe('dim7');

    expect(notesOf('C7(b9,b13)')).toEqual(['C', 'E', 'G', 'B♭', 'D♭', 'A♭']);
    expect(notesOf('C7(b9, #5)')).toEqual(['C', 'E', 'G♯', 'B♭', 'D♭']);
    expect(notesOf('C7(#9,b13)')).toEqual(['C', 'E', 'G', 'B♭', 'D♯', 'A♭']);
    expect(notesOf('C7(b9,#9)')).toEqual(['C', 'E', 'G', 'B♭', 'D♭', 'D♯']);
    expect(notesOf('Cmaj9(#11)')).toEqual(['C', 'E', 'G', 'B', 'D', 'F♯']);
    expect(notesOf('C13(#11)')).toEqual(['C', 'E', 'G', 'B♭', 'D', 'F♯', 'A']);
    expect(notesOf('C7sus4(b9)')).toEqual(['C', 'F', 'G', 'B♭', 'D♭']);
    expect(notesOf('Cdim(maj7)')).toEqual(['C', 'E♭', 'G♭', 'B']);
    expect(notesOf('C6(#11)')).toEqual(['C', 'E', 'G', 'A', 'F♯']);
    expect(notesOf('Cadd#11')).toEqual(['C', 'E', 'G', 'F♯']);
    expect(notesOf('C7(no5)')).toEqual(['C', 'E', 'B♭']);
    expect(notesOf('C7b13')).toEqual(['C', 'E', 'G', 'B♭', 'A♭']);
  });

  it('mantiene el rechazo de sufijos ambiguos o mal formados', () => {
    expect(parseComplexChordQuality('2')).toBeNull();
    expect(parseComplexChordQuality('4')).toBeNull();
    expect(parseComplexChordQuality('foo')).toBeNull();
    expect(parseComplexChordQuality('7(b9')).toBeNull();
    expect(parseComplexChordQuality('7()')).toBeNull();
    expect(parseComplexChordQuality('7(xyz)')).toBeNull();
    expect(parseComplexChordQuality('7(b9,)')).toBeNull();
  });

  it('tokenizeChordList separa listas sin partir comas ni espacios dentro de paréntesis', () => {
    expect(tokenizeChordList('Amaj7(#11), C7(b9,b13) G7(b9, #5)  F#-')).toEqual([
      'Amaj7(#11)',
      'C7(b9,b13)',
      'G7(b9, #5)',
      'F#-',
    ]);
    expect(tokenizeChordList('C7(b9,b13)|Bb7/F', true)).toEqual(['C7(b9,b13)', 'Bb7/F']);
  });

  it('toggleBuilderAlteration aplica exclusiones mutuas y permite ♭9 + ♯9 juntas', () => {
    expect(toggleBuilderAlteration(['b5'], '#5')).toEqual(['#5']);
    expect(toggleBuilderAlteration(['b9'], '#9')).toEqual(['b9', '#9']);
    expect(toggleBuilderAlteration(['b9', '#9'], '9')).toEqual(['9']);
    expect(toggleBuilderAlteration(['9'], 'b9')).toEqual(['b9']);
    expect(toggleBuilderAlteration(['11'], '#11')).toEqual(['#11']);
    expect(toggleBuilderAlteration(['13'], 'b13')).toEqual(['b13']);
    expect(toggleBuilderAlteration(['b9', '#9'], 'b9')).toEqual(['#9']);
  });

  it('buildChordFromPicker genera cifrados válidos en round-trip y no lanza errores en ninguna raíz × alteración', () => {
    const maj7 = findQuality('maj7')!;
    const dom7 = findQuality('7')!;
    const maj7sharp11 = findQuality('maj7#11')!;

    expect(isAlterationInQuality(maj7sharp11, '#11')).toBe(true);
    expect(isAlterationInQuality(maj7, '#11')).toBe(false);

    const a = buildChordFromPicker(
      DICTIONARY_ROOTS.find((r) => formatPitchName(r) === 'A')!,
      maj7,
      ['#11'],
      null
    );
    expect(a.symbol).toBe('Amaj7(♯11)');
    expect(a.quality.id).toBe('maj7#11');
    expect(parseChordSymbol(a.symbol)?.quality?.id).toBe('maj7#11');

    const bb = buildChordFromPicker(
      DICTIONARY_ROOTS.find((r) => formatPitchName(r) === 'B♭')!,
      dom7,
      ['b9', 'b13'],
      DICTIONARY_ROOTS.find((r) => formatPitchName(r) === 'F')!
    );
    expect(bb.symbol).toBe('B♭7(♭9,♭13)/F');
    const reparsed = parseChordSymbol(bb.symbol)!;
    expect(reparsed.quality?.intervals).toEqual(bb.quality.intervals);
    expect(reparsed.bass && formatPitchName(reparsed.bass)).toBe('F');

    for (const root of DICTIONARY_ROOTS) {
      for (const alt of BUILDER_ALTERATIONS) {
        const built = buildChordFromPicker(root, CHORD_QUALITIES[0]!, [alt.id], null);
        expect(built.notes.length).toBeGreaterThanOrEqual(3);
        expect(parseChordSymbol(built.symbol)?.quality).not.toBeNull();
      }
    }
  });
});
