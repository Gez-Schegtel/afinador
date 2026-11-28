// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  CHORD_GROUP_LABELS,
  CHORD_GROUP_ORDER,
  CHORD_QUALITIES,
  DICTIONARY_ROOTS,
  canOmitFifth,
  chordNameEs,
  chordSymbol,
  findQuality,
  formulaLabels,
  moreCommonEnharmonic,
  requiredPitchClasses,
  simplestSpellings,
  spellChord,
} from './chords';
import { interval, intervalLabel, transpose } from './intervals';
import {
  LETTERS,
  formatPitchName,
  letterIndex,
  mod12,
  parsePitchName,
  pitchClassOf,
} from './spelling';

const spell = (root: string, qualityId: string) =>
  spellChord(parsePitchName(root), findQuality(qualityId)!)
    .map(formatPitchName)
    .join(' ');

describe('Intervalos con ortografía', () => {
  it('etiqueta y transpone avanzando letras', () => {
    expect(intervalLabel(interval('b3'))).toBe('♭3');
    expect(intervalLabel(interval('#5'))).toBe('♯5');
    expect(intervalLabel(interval('bb7'))).toBe('𝄫7');
    expect(interval('9').semitones).toBe(14);
    expect(formatPitchName(transpose(parsePitchName('C'), interval('b3')))).toBe('E♭');
    expect(formatPitchName(transpose(parsePitchName('C'), interval('bb7')))).toBe('B𝄫');
    expect(formatPitchName(transpose(parsePitchName('E'), interval('#5')))).toBe('B♯');
  });
});

describe('Ortografía de acordes (Spec 003)', () => {
  it('escribe correctamente los acordes de referencia', () => {
    expect(spell('C', 'dim7')).toBe('C E♭ G♭ B𝄫');
    expect(spell('Db', 'maj')).toBe('D♭ F A♭');
    expect(spell('F#', 'maj')).toBe('F♯ A♯ C♯');
    expect(spell('B', 'dim')).toBe('B D F');
    expect(spell('E', 'aug')).toBe('E G♯ B♯');
    expect(spell('G', '7')).toBe('G B D F');
    expect(spell('B', 'm7b5')).toBe('B D F A');
    expect(spell('Ab', 'maj7')).toBe('A♭ C E♭ G');
    expect(spell('Eb', 'min')).toBe('E♭ G♭ B♭');
    expect(spell('G', 'sus4')).toBe('G C D');
    expect(spell('D', '6')).toBe('D F♯ A B');
    expect(spell('D#', 'maj')).toBe('D♯ F𝄪 A♯');
    expect(spell('Gb', 'min')).toBe('G♭ B𝄫 D♭');
    expect(spell('C#', 'dim7')).toBe('C♯ E G B♭');
    expect(spell('F', 'm9')).toBe('F A♭ C E♭ G');
    expect(spell('A', 'add9')).toBe('A C♯ E B');
    expect(spell('Bb', '7sus4')).toBe('B♭ E♭ F A♭');
    expect(spell('E', 'mMaj7')).toBe('E G B D♯');
    expect(spell('C', '5')).toBe('C G');
  });

  it('barrido 17 raíces × 45 tipos: letras por número de intervalo y clases de altura exactas', () => {
    let doubleAccidentals = 0;
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        const notes = spellChord(root, q);
        q.intervals.forEach((iv, i) => {
          const note = notes[i]!;
          // La letra avanza (número − 1) pasos desde la raíz.
          expect(letterIndex(note.letter)).toBe(
            (letterIndex(root.letter) + iv.degree - 1) % LETTERS.length
          );
          // La clase de altura coincide con los semitonos.
          expect(pitchClassOf(note)).toBe(mod12(pitchClassOf(root) + iv.semitones));
          expect(Math.abs(note.accidental)).toBeLessThanOrEqual(2);
        });
        if (notes.some((n) => Math.abs(n.accidental) === 2)) doubleAccidentals++;
      }
    }
    expect(DICTIONARY_ROOTS).toHaveLength(17);
    expect(CHORD_QUALITIES).toHaveLength(45);
    expect(doubleAccidentals).toBe(133);
  });

  it('catálogo ampliado (Spec 016 §2.1): grupos, 25 tipos nuevos, alias add2 y omisiones por tipo', () => {
    expect(CHORD_GROUP_ORDER).toEqual([
      'triads',
      'suspended',
      'sixths',
      'sevenths',
      'ninths',
      'extended',
      'altered',
    ]);
    expect(CHORD_GROUP_LABELS).toEqual({
      triads: 'Tríadas',
      suspended: 'Suspendidos y quinta',
      sixths: 'Sextas',
      sevenths: 'Séptimas',
      ninths: 'Novenas',
      extended: 'Oncenas y trecenas',
      altered: 'Dominantes alterados',
    });

    const newTypes: ReadonlyArray<{
      id: string;
      group: string;
      symbol: string;
      altSymbols: readonly string[];
      formula: string;
      semitones: readonly number[];
      onC: string;
      omittable: readonly number[];
    }> = [
      { id: '6/9', group: 'sixths', symbol: '6/9', altSymbols: ['69'], formula: '1 3 5 6 9', semitones: [0, 4, 7, 9, 14], onC: 'C E G A D', omittable: [5] },
      { id: 'm6/9', group: 'sixths', symbol: 'm6/9', altSymbols: ['m69'], formula: '1 ♭3 5 6 9', semitones: [0, 3, 7, 9, 14], onC: 'C E♭ G A D', omittable: [5] },
      { id: 'maj7#5', group: 'sevenths', symbol: 'maj7♯5', altSymbols: ['+maj7', 'Δ7♯5'], formula: '1 3 ♯5 7', semitones: [0, 4, 8, 11], onC: 'C E G♯ B', omittable: [] },
      { id: '7sus2', group: 'sevenths', symbol: '7sus2', altSymbols: [], formula: '1 2 5 ♭7', semitones: [0, 2, 7, 10], onC: 'C D G B♭', omittable: [] },
      { id: 'madd9', group: 'ninths', symbol: 'm(add9)', altSymbols: [], formula: '1 ♭3 5 9', semitones: [0, 3, 7, 14], onC: 'C E♭ G D', omittable: [] },
      { id: 'mMaj9', group: 'ninths', symbol: 'm(maj9)', altSymbols: ['mΔ9'], formula: '1 ♭3 5 7 9', semitones: [0, 3, 7, 11, 14], onC: 'C E♭ G B D', omittable: [5] },
      { id: '9sus4', group: 'ninths', symbol: '9sus4', altSymbols: ['11'], formula: '1 4 5 ♭7 9', semitones: [0, 5, 7, 10, 14], onC: 'C F G B♭ D', omittable: [5] },
      { id: 'm7b9', group: 'ninths', symbol: 'm7♭9', altSymbols: [], formula: '1 ♭3 5 ♭7 ♭9', semitones: [0, 3, 7, 10, 13], onC: 'C E♭ G B♭ D♭', omittable: [5] },
      { id: 'add11', group: 'extended', symbol: 'add11', altSymbols: [], formula: '1 3 5 11', semitones: [0, 4, 7, 17], onC: 'C E G F', omittable: [] },
      { id: 'madd11', group: 'extended', symbol: 'm(add11)', altSymbols: [], formula: '1 ♭3 5 11', semitones: [0, 3, 7, 17], onC: 'C E♭ G F', omittable: [] },
      { id: 'm11', group: 'extended', symbol: 'm11', altSymbols: [], formula: '1 ♭3 5 ♭7 9 11', semitones: [0, 3, 7, 10, 14, 17], onC: 'C E♭ G B♭ D F', omittable: [5, 9] },
      { id: 'maj7#11', group: 'extended', symbol: 'maj7♯11', altSymbols: ['Δ7♯11'], formula: '1 3 5 7 ♯11', semitones: [0, 4, 7, 11, 18], onC: 'C E G B F♯', omittable: [5] },
      { id: '13', group: 'extended', symbol: '13', altSymbols: [], formula: '1 3 5 ♭7 9 13', semitones: [0, 4, 7, 10, 14, 21], onC: 'C E G B♭ D A', omittable: [5, 9] },
      { id: 'maj13', group: 'extended', symbol: 'maj13', altSymbols: ['Δ13'], formula: '1 3 5 7 9 13', semitones: [0, 4, 7, 11, 14, 21], onC: 'C E G B D A', omittable: [5, 9] },
      { id: 'm13', group: 'extended', symbol: 'm13', altSymbols: [], formula: '1 ♭3 5 ♭7 9 13', semitones: [0, 3, 7, 10, 14, 21], onC: 'C E♭ G B♭ D A', omittable: [5, 9] },
      { id: '13sus4', group: 'extended', symbol: '13sus4', altSymbols: [], formula: '1 4 5 ♭7 9 13', semitones: [0, 5, 7, 10, 14, 21], onC: 'C F G B♭ D A', omittable: [5, 9] },
      { id: '7b5', group: 'altered', symbol: '7♭5', altSymbols: [], formula: '1 3 ♭5 ♭7', semitones: [0, 4, 6, 10], onC: 'C E G♭ B♭', omittable: [] },
      { id: '7#5', group: 'altered', symbol: '7♯5', altSymbols: ['+7', 'aug7'], formula: '1 3 ♯5 ♭7', semitones: [0, 4, 8, 10], onC: 'C E G♯ B♭', omittable: [] },
      { id: '7b9', group: 'altered', symbol: '7♭9', altSymbols: [], formula: '1 3 5 ♭7 ♭9', semitones: [0, 4, 7, 10, 13], onC: 'C E G B♭ D♭', omittable: [5] },
      { id: '7#9', group: 'altered', symbol: '7♯9', altSymbols: [], formula: '1 3 5 ♭7 ♯9', semitones: [0, 4, 7, 10, 15], onC: 'C E G B♭ D♯', omittable: [5] },
      { id: '7#11', group: 'altered', symbol: '7♯11', altSymbols: ['7(♯11)'], formula: '1 3 5 ♭7 ♯11', semitones: [0, 4, 7, 10, 18], onC: 'C E G B♭ F♯', omittable: [5] },
      { id: '9#11', group: 'altered', symbol: '9♯11', altSymbols: [], formula: '1 3 5 ♭7 9 ♯11', semitones: [0, 4, 7, 10, 14, 18], onC: 'C E G B♭ D F♯', omittable: [5] },
      { id: '13b9', group: 'altered', symbol: '13♭9', altSymbols: [], formula: '1 3 5 ♭7 ♭9 13', semitones: [0, 4, 7, 10, 13, 21], onC: 'C E G B♭ D♭ A', omittable: [5] },
      { id: '7#5#9', group: 'altered', symbol: '7♯5♯9', altSymbols: ['7alt', '+7♯9'], formula: '1 3 ♯5 ♭7 ♯9', semitones: [0, 4, 8, 10, 15], onC: 'C E G♯ B♭ D♯', omittable: [] },
      { id: '7#5b9', group: 'altered', symbol: '7♯5♭9', altSymbols: ['+7♭9'], formula: '1 3 ♯5 ♭7 ♭9', semitones: [0, 4, 8, 10, 13], onC: 'C E G♯ B♭ D♭', omittable: [] },
    ];

    for (const spec of newTypes) {
      const q = findQuality(spec.id);
      expect(q, spec.id).toBeDefined();
      expect(q!.group, spec.id).toBe(spec.group);
      expect(q!.symbol, spec.id).toBe(spec.symbol);
      expect(q!.altSymbols, spec.id).toEqual(spec.altSymbols);
      expect(formulaLabels(q!).join(' '), spec.id).toBe(spec.formula);
      expect(q!.intervals.map((iv) => iv.semitones), spec.id).toEqual(spec.semitones);
      expect(spell('C', spec.id), spec.id).toBe(spec.onC);
      expect(q!.omittable, spec.id).toEqual(spec.omittable);
      expect(canOmitFifth(q!), spec.id).toBe(spec.omittable.includes(5));
      const reqCount = q!.intervals.filter((iv) => !spec.omittable.includes(iv.degree)).length;
      expect(requiredPitchClasses(parsePitchName('C'), q!), spec.id).toHaveLength(reqCount);
    }

    expect(spell('E', '7#9')).toBe('E G♯ B D F𝄪');
    expect(spell('C', '7#9')).toBe('C E G B♭ D♯');
    expect(formatPitchName(moreCommonEnharmonic(parsePitchName('D#'), findQuality('maj7#5')!)!)).toBe('E♭');
    expect(findQuality('add9')!.altSymbols).toContain('add2');
    expect(CHORD_QUALITIES.some((q) => q.symbol === '2' || q.altSymbols.includes('2'))).toBe(false);
  });

  it('cifrado, nombre en español y fórmula', () => {
    const cm7 = findQuality('m7')!;
    expect(chordSymbol(parsePitchName('C'), cm7)).toBe('Cm7');
    expect(chordNameEs(parsePitchName('C'), cm7)).toBe('Do menor séptima');
    expect(formulaLabels(cm7).join(' ')).toBe('1 ♭3 5 ♭7');
    expect(formulaLabels(findQuality('dim7')!).join(' ')).toBe('1 ♭3 ♭5 𝄫7');
    expect(chordNameEs(parsePitchName('F#'), findQuality('maj')!)).toBe('Fa♯ mayor');
    expect(chordSymbol(parsePitchName('Bb'), findQuality('m7b5')!)).toBe('B♭m7♭5');
  });

  it('elige la ortografía con menos alteraciones y sugiere el enarmónico usual', () => {
    const maj = findQuality('maj')!;
    const min = findQuality('min')!;
    expect(simplestSpellings(1, maj).map(formatPitchName)).toEqual(['D♭']);
    expect(simplestSpellings(3, maj).map(formatPitchName)).toEqual(['E♭']);
    expect(simplestSpellings(1, min).map(formatPitchName)).toEqual(['C♯']);
    expect(simplestSpellings(6, maj).map(formatPitchName)).toEqual(['F♯', 'G♭']);
    expect(simplestSpellings(3, min).map(formatPitchName)).toEqual(['D♯', 'E♭']);
    expect(formatPitchName(moreCommonEnharmonic(parsePitchName('D#'), maj)!)).toBe('E♭');
    expect(moreCommonEnharmonic(parsePitchName('Eb'), maj)).toBeNull();
    expect(moreCommonEnharmonic(parsePitchName('F#'), maj)).toBeNull();
  });
});
