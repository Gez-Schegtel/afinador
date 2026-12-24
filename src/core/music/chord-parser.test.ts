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

describe('mayúsculas y cifrados que arma la app (auditoría T12 y T14)', () => {
  const idOf = (symbol: string) => parseChordSymbol(symbol)?.quality?.id;

  it('la M sola es mayor y la m sola, menor', () => {
    expect(notesOf('CM7')).toEqual(['C', 'E', 'G', 'B']);
    expect(notesOf('Cm7')).toEqual(['C', 'E♭', 'G', 'B♭']);
    expect(['CM', 'CM6', 'CM7', 'CM9', 'CM13', 'CM7(#11)', 'CM7#5', 'C7M'].map(idOf)).toEqual([
      'maj', '6', 'maj7', 'maj9', 'maj13', 'maj7#11', 'maj7#5', 'maj7',
    ]);
    expect(['Cm', 'Cm6', 'Cm7', 'Cm9', 'Cm13', 'Cm7b5'].map(idOf)).toEqual([
      'min', 'm6', 'm7', 'm9', 'm13', 'm7b5',
    ]);
    expect(['CmM7', 'Cm(M7)', 'CminMaj7', 'C-Δ7', 'CmM9'].map(idOf)).toEqual([
      'mMaj7', 'mMaj7', 'mMaj7', 'mMaj7', 'mMaj9',
    ]);
  });

  it('escribir maj, min, dim o sus con otras mayúsculas no cambia el acorde', () => {
    expect(['CMAJ7', 'CMaj7', 'Cma7', 'CMA7'].map(idOf)).toEqual(Array(4).fill('maj7'));
    expect(['CMIN7', 'CMin7', 'Cmi7', 'CMI7'].map(idOf)).toEqual(Array(4).fill('m7'));
    expect(['CDim7', 'CSUS4', 'CSus2', 'CAdd9', 'CMadd9', 'Cmadd9'].map(idOf)).toEqual([
      'dim7', 'sus4', 'sus2', 'add9', 'add9', 'madd9',
    ]);
  });

  it('las dos quintas alteradas quedan juntas en C7(b5,#5)', () => {
    for (const symbol of ['C7(b5,#5)', 'C7b5(#5)', 'C7#5(b5)']) {
      expect(notesOf(symbol), symbol).toEqual(['C', 'E', 'G♭', 'G♯', 'B♭']);
    }
  });

  it('todo acorde que se puede armar se vuelve a leer con las mismas notas', () => {
    const root = { letter: 'C', accidental: 0 } as const;
    const ids = BUILDER_ALTERATIONS.map((a) => a.id);
    const failures: string[] = [];
    let checked = 0;
    for (const base of CHORD_QUALITIES) {
      for (let mask = 0; mask < 2 ** ids.length; mask++) {
        const wanted = ids.filter((_, i) => mask & (1 << i));
        const chosen = wanted.reduce<ReturnType<typeof toggleBuilderAlteration>>(
          (list, alt) => toggleBuilderAlteration(list, alt),
          []
        );
        if (chosen.length !== wanted.length) continue; // combinación que el constructor no permite
        const built = buildChordFromPicker(root, base, chosen, null);
        const read = parseChordSymbol(built.symbol)?.quality;
        const semitones = (q: typeof read) => q?.intervals.map((iv) => iv.semitones).join(',');
        checked++;
        if (semitones(read) !== semitones(built.quality)) failures.push(built.symbol);
      }
    }
    expect(checked).toBeGreaterThan(6000);
    expect(failures).toEqual([]);
  });

  it('Cm(b6) suma la sexta menor y Cmaj11 lleva todas sus terceras', () => {
    const notes = (symbol: string) => {
      const parsed = parseChordSymbol(symbol)!;
      return safeSpellChord(parsed.root, parsed.quality!).map(formatPitchName).join(' ');
    };
    for (const symbol of ['Cm(b6)', 'Cmb6', 'C-(♭6)', 'Cm(addb6)']) {
      expect(notes(symbol)).toBe('C E♭ G A♭');
    }
    expect(notes('F#m(b6)')).toBe('F♯ A C♯ D');
    for (const symbol of ['Cmaj11', 'CM11', 'CΔ11']) expect(notes(symbol)).toBe('C E G B D F');
    expect(notes('Cmaj11(#11)')).toBe('C E G B D F♯');
    // Sin la 5.ª, Cm(♭6) sería un A♭ mayor: no se puede omitir.
    expect(parseChordSymbol('Cm(b6)')!.quality!.omittable).not.toContain(5);
  });

  it('C2, C4 y C7+ siguen sin leerse: significan cosas distintas según quién los escriba', () => {
    for (const symbol of ['C2', 'C4', 'C7+']) {
      expect(parseChordSymbol(symbol)?.quality ?? null, symbol).toBeNull();
    }
  });
});
