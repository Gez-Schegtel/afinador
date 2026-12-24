// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { parseChordSymbol, type ParsedChordSymbol } from './capo';
import { CHORD_QUALITIES, DICTIONARY_ROOTS, chordSymbol } from './chords';
import { findKeys, findModes, parseChordList, type KeyCandidate } from './key-finder';

function chords(text: string): ParsedChordSymbol[] {
  return text.split(' ').map((s) => {
    const p = parseChordSymbol(s);
    if (!p || !p.quality) throw new Error(`cifrado inválido en el test: ${s}`);
    return p;
  });
}

function romans(c: KeyCandidate): string {
  return c.chords.map((x) => x.roman ?? (x.status === 'outside' ? 'fuera' : `grado ${x.degreeLabel}`)).join(' ');
}

describe('findKeys (Spec 035 §2.3)', () => {
  it('Am F C G → A menor primero y C mayor segundo, con sus números romanos', () => {
    const keys = findKeys(chords('Am F C G'));
    expect(keys[0]!.name).toBe('A menor');
    expect(keys[0]!.containedCount).toBe(4);
    expect(romans(keys[0]!)).toBe('i ♭VI ♭III ♭VII');
    expect(keys[1]!.name).toBe('C mayor');
    expect(romans(keys[1]!)).toBe('vi IV I V');
    expect(keys[0]!.relative.name).toBe('C mayor');
    expect(keys[0]!.scaleId).toBe('aeolian');
  });

  it('C F G C → C mayor (tónica al principio y al final, cadencia V → I)', () => {
    const [best] = findKeys(chords('C F G C'));
    expect(best!.name).toBe('C mayor');
    expect(best!.tonicAtEdge).toBe(true);
    expect(best!.hasCadence).toBe(true);
    expect(best!.chords.map((c) => c.harmonicFunction)).toEqual(['T', 'S', 'D', 'T']);
  });

  it('Dm7 G7 Cmaj7 → C mayor (ii7 V7 Imaj7) y modos D dórico', () => {
    const list = chords('Dm7 G7 Cmaj7');
    const [best] = findKeys(list);
    expect(best!.name).toBe('C mayor');
    expect(romans(best!)).toBe('ii7 V7 Imaj7');
    expect(findModes(list).map((m) => m.name)).toEqual(['D dórico']);
  });

  it('Am Dm E7 Am → A menor con E7 = V7 de la armónica', () => {
    const [best, second] = findKeys(chords('Am Dm E7 Am'));
    expect(best!.name).toBe('A menor');
    expect(best!.containedCount).toBe(4);
    expect(romans(best!)).toBe('i iv V7 i');
    expect(best!.chords[2]!.status).toBe('harmonic');
    expect(best!.hasCadence).toBe(true);
    expect(second!.containedCount).toBeLessThan(4);
  });

  it('C Bb F C → F mayor y D menor contienen los 3 acordes sin tónica en C; modos: C mixolidio', () => {
    const list = chords('C Bb F C');
    const keys = findKeys(list);
    expect(keys.slice(0, 2).map((k) => k.name)).toEqual(['F mayor', 'D menor']);
    expect(romans(keys[0]!)).toBe('V IV I V');
    expect(keys[0]!.tonicAtEdge).toBe(false);
    expect(keys[1]!.tonicAtEdge).toBe(false);
    expect(findModes(list).map((m) => m.name)).toEqual(['C mixolidio']);
  });

  it('C E7 Am: en C mayor E7 queda fuera de la tonalidad y A menor lo contiene como V7', () => {
    const keys = findKeys(chords('C E7 Am'));
    const c = keys.find((k) => k.name === 'C mayor')!;
    expect(c.chords[1]!.status).toBe('outside');
    expect(c.chords[1]!.roman).toBeNull();
    const a = keys.find((k) => k.name === 'A menor')!;
    expect(a.chords[1]!.roman).toBe('V7');
    expect(keys[0]!.name).toBe('A menor');
  });

  it('ortografía de la tónica con la armadura más simple (E♭ y no D♯)', () => {
    const names = findKeys(chords('Eb Ab Bb Eb')).map((k) => k.name);
    expect(names[0]).toBe('E♭ mayor');
    expect(names.join()).not.toMatch(/D♯ mayor/);
    expect(findKeys(chords('Bbm Ebm F7 Bbm'))[0]!.name).toBe('B♭ menor');
  });

  it('un acorde que pertenece pero no es diatónico exacto se muestra como grado de su fundamental', () => {
    const [best] = findKeys(chords('Cadd9 F G C'));
    expect(best!.name).toBe('C mayor');
    expect(best!.chords[0]!.status).toBe('diatonic');
    expect(best!.chords[0]!.roman).toBeNull();
    expect(best!.chords[0]!.degreeLabel).toBe('1');
  });

  it('el bajo de un acorde con barra también tiene que estar en la tonalidad', () => {
    const keys = findKeys(chords('C/E F G'));
    expect(keys[0]!.name).toBe('C mayor');
    expect(keys[0]!.chords[0]!.roman).toBe('I');
    const g = findKeys(chords('C/F# G D'))[0]!;
    expect(g.name).toBe('G mayor');
  });

  it('el vii°7 vale desde cualquiera de sus cuatro notas (auditoría T14)', () => {
    for (const [symbol, sameNotesAs] of [
      ['B°7', undefined],
      ['D°7', 'B°7'],
      ['F°7', 'B°7'],
      ['Ab°7', 'B°7'],
    ] as const) {
      const [best] = findKeys(chords(`Cm ${symbol} Cm`));
      expect(best!.name).toBe('C menor');
      expect(best!.chords[1]).toMatchObject({ status: 'harmonic', roman: 'vii°7', degreeLabel: '7' });
      expect(best!.chords[1]!.sameNotesAs).toBe(sameNotesAs);
    }
    // Los otros dos °7 que existen no tienen esas notas.
    for (const symbol of ['C°7', 'C#°7']) {
      const minor = findKeys(chords(`Cm ${symbol} Cm`)).find((k) => k.name === 'C menor')!;
      expect(minor.chords[1]!.status).toBe('outside');
    }
  });

  it('un °7 de paso no cambia la tonalidad de una progresión mayor', () => {
    for (const [text, key] of [
      ['C C#°7 Dm7 G7 C', 'C mayor'],
      ['C C#°7 Dm7 D#°7 Em7 G7 C', 'C mayor'],
      ['F F#°7 C A7 Dm7 G7 C', 'C mayor'],
      ['G Bb°7 Am7 D7 G', 'G mayor'],
      ['Bb B°7 F D7 Gm7 C7 F', 'F mayor'],
    ] as const) {
      expect(findKeys(chords(text))[0]!.name).toBe(key);
    }
  });

  it('con menos de 2 acordes no hay candidatas', () => {
    expect(findKeys(chords('Am'))).toEqual([]);
    expect(findKeys([])).toEqual([]);
  });

  it('devuelve solo candidatas que contienen al menos un acorde, sin repetir tonalidad', () => {
    const keys = findKeys(chords('C G'));
    expect(keys.every((k) => k.containedCount > 0)).toBe(true);
    expect(new Set(keys.map((k) => k.name)).size).toBe(keys.length);
  });
});

describe('parseChordList', () => {
  it('separa por espacios o comas y marca los cifrados que no reconoce', () => {
    const r = parseChordList('Am, F  C,G Xyz H7 Cfoo');
    expect(r.valid.map((c) => c.raw)).toEqual(['Am', 'F', 'C', 'G']);
    expect(r.invalid).toEqual(['Xyz', 'H7', 'Cfoo']);
  });

  it('lee el cifrado de todos los acordes del catálogo en las 17 raíces', () => {
    for (const q of CHORD_QUALITIES) {
      for (const root of DICTIONARY_ROOTS) {
        const symbol = chordSymbol(root, q);
        const r = parseChordList(symbol);
        expect(r.invalid, symbol).toEqual([]);
        expect(r.valid[0]!.quality?.id, symbol).toBe(q.id);
      }
    }
  });

  it('lee los 16 acordes de What Was y cifrados con coma dentro de paréntesis (Spec 045)', () => {
    const whatWas =
      'Amaj7(#11) G#- Bmaj7 Eb7 Emaj7 Bb7/F Bb7b9 Eb7b9 Abmaj7 G7#5 F#- Dmaj7 Dbmaj7 C7#9 Fmaj7 Bb7';
    const r = parseChordList(whatWas);
    expect(r.invalid).toEqual([]);
    expect(r.valid).toHaveLength(16);
    expect(r.valid[0]!.quality?.id).toBe('maj7#11');
    expect(r.valid[1]!.quality?.id).toBe('min');

    const combo = parseChordList('C7(b9,b13), Amaj7(#11) G#-');
    expect(combo.invalid).toEqual([]);
    expect(combo.valid.map((c) => c.raw)).toEqual(['C7(b9,b13)', 'Amaj7(#11)', 'G#-']);
  });
});
