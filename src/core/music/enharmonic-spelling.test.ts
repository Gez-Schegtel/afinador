// SPDX-License-Identifier: GPL-3.0-or-later
/** Spec 041: disminuidas sin dobles alteraciones y empate de tonalidades enarmónicas. */
import { describe, expect, it } from 'vitest';
import { parseChordSymbol, type ParsedChordSymbol } from './capo';
import { DICTIONARY_ROOTS } from './chords';
import { scalesForChords, scalesForProgression } from './improv-scales';
import { appKeyEnharmonicNote, findKeys, keyEnharmonicNote, simplestKeyTonic } from './key-finder';
import { modalTemplate, modalTemplateEnharmonicNote, templateProgression, transposeProgression } from './progressions';
import { SCALES_CATALOG, enharmonicScaleAlternative, findScale, spellScale } from './scales';
import { formatPitchName, parsePitchName, pitchClassOf, simplifyDoubleAccidental } from './spelling';

const p = parsePitchName;
const names = (notes: readonly { letter: string; accidental: number }[]) =>
  notes.map((n) => formatPitchName(n as never)).join(' ');
const spell = (root: string, id: string) => names(spellScale(p(root), findScale(id)!));
function chords(text: string): ParsedChordSymbol[] {
  return text.split(' ').map((s) => parseChordSymbol(s)!);
}

describe('simplifyDoubleAccidental (Spec 041 §2.1)', () => {
  it('tecla blanca → natural; tecla negra → bemol o sostenido según la preferencia', () => {
    expect(formatPitchName(simplifyDoubleAccidental(p('F##'), false))).toBe('G');
    expect(formatPitchName(simplifyDoubleAccidental(p('Bbb'), true))).toBe('A');
    expect(formatPitchName(simplifyDoubleAccidental(p('E##'), false))).toBe('F♯');
    expect(formatPitchName(simplifyDoubleAccidental(p('E##'), true))).toBe('G♭');
    expect(formatPitchName(simplifyDoubleAccidental(p('Fbb'), true))).toBe('E♭');
    expect(formatPitchName(simplifyDoubleAccidental(p('E#'), true))).toBe('E♯');
    expect(formatPitchName(simplifyDoubleAccidental(p('C'), true))).toBe('C');
  });
});

describe('escalas disminuidas sin 𝄪 ni 𝄫 (Spec 041 §2.1)', () => {
  it('ejemplos de la spec; donde la fórmula no da dobles, queda igual', () => {
    expect(spell('E', 'diminished-hw')).toBe('E F G G♯ A♯ B C♯ D');
    expect(spell('G#', 'diminished-wh')).toBe('G♯ A♯ B C♯ D E E♯ G');
    expect(spell('Gb', 'diminished-wh')).toBe('G♭ A♭ A C♭ C D E♭ F');
    expect(spell('D#', 'diminished-hw')).toBe('D♯ E F♯ G A A♯ B♯ C♯');
    expect(spell('C', 'diminished-hw')).toBe('C D♭ D♯ E F♯ G A B♭');
    expect(spell('C', 'diminished-wh')).toBe('C D E♭ F G♭ A♭ A B');
  });

  it('ninguna tónica del diccionario da dobles alteraciones y las alturas no cambian', () => {
    for (const id of ['diminished-wh', 'diminished-hw']) {
      const scale = findScale(id)!;
      for (const root of DICTIONARY_ROOTS) {
        const notes = spellScale(root, scale);
        expect(notes.every((n) => Math.abs(n.accidental) < 2), `${id} ${formatPitchName(root)}`).toBe(true);
        const pcs = notes.map((n) => pitchClassOf(n) - pitchClassOf(root)).map((x) => (x + 12) % 12);
        expect(pcs).toEqual([...scale.intervals]);
      }
    }
  });

  it('las demás escalas no cambian de criterio (control: la armónica de D♯ sigue con C𝄪)', () => {
    expect(spell('D#', 'harmonic-minor')).toBe('D♯ E♯ F♯ G♯ A♯ B C𝄪');
    expect(SCALES_CATALOG.filter((s) => s.id.startsWith('diminished'))).toHaveLength(2);
  });
});

describe('empate de tonalidades (Spec 041 §2.2)', () => {
  it('en la Tonalidad sigue los nombres escritos; si no deciden, bemoles', () => {
    const flats = findKeys(chords('Ebm Abm Bb7'))[0]!;
    expect(flats.name).toBe('E♭ menor');
    expect(flats.relative.name).toBe('G♭ mayor');
    expect(flats.enharmonic).toMatchObject({ alternativeName: 'D♯ menor', basis: 'written' });

    const sharps = findKeys(chords('D#m G#m A#7'))[0]!;
    expect(sharps.name).toBe('D♯ menor');
    expect(sharps.relative.name).toBe('F♯ mayor');
    expect(sharps.enharmonic).toMatchObject({ alternativeName: 'E♭ menor', basis: 'written' });

    const fSharp = findKeys(chords('B E')).find((k) => k.name.endsWith('mayor') && pitchClassOf(k.tonic) === 6)!;
    expect(fSharp.name).toBe('F♯ mayor');

    const gFlat = findKeys(chords('F#m7b5 Ebm7')).find((k) => pitchClassOf(k.tonic) === 6 && k.mode === 'major')!;
    expect(gFlat.enharmonic?.basis).toBeDefined();
  });

  it('solo empatan F♯/G♭ mayor y D♯/E♭ menor; las demás tonalidades no tienen mensaje', () => {
    const tied: string[] = [];
    for (const k of findKeys(chords('C Db D Eb E F Gb G Ab A Bb B'))) if (k.enharmonic) tied.push(k.name);
    for (const k of findKeys(chords('Cm Dbm Dm Ebm Em Fm Gbm Gm Abm Am Bbm Bm'))) if (k.enharmonic) tied.push(k.name);
    expect(new Set(tied)).toEqual(new Set(['G♭ mayor', 'E♭ menor']));
    expect(findKeys(chords('C F G'))[0]!.enharmonic).toBeNull();
  });

  it('mensaje del empate en la Tonalidad', () => {
    expect(keyEnharmonicNote(findKeys(chords('Ebm Abm Bb7'))[0]!)).toBe(
      'E♭ menor también se escribe D♯ menor: es la misma tonalidad con 6 bemoles en vez de 6 sostenidos, y suena igual. Se usa E♭ menor porque coincide con cómo escribiste los acordes.'
    );
    expect(keyEnharmonicNote(findKeys(chords('D#m G#m A#7'))[0]!)).toBe(
      'D♯ menor también se escribe E♭ menor: es la misma tonalidad con 6 sostenidos en vez de 6 bemoles, y suena igual. Se usa D♯ menor porque coincide con cómo escribiste los acordes.'
    );
    expect(keyEnharmonicNote(findKeys(chords('C F G'))[0]!)).toBeNull();
  });

  it('las escalas para improvisar de Ebm Abm Bb7 salen en bemoles (sin C𝄪)', () => {
    const key = findKeys(chords('Ebm Abm Bb7'))[0]!;
    const list = chords('Ebm Abm Bb7');
    const all = [
      ...scalesForProgression(key, list),
      ...scalesForChords(key, list).flatMap((r) => (r.main ? [r.main] : [])),
    ];
    const text = all.map((s) => `${s.name}: ${names(s.notes)}`).join(' | ');
    expect(text).not.toMatch(/♯|𝄪/u);
    expect(text).toContain('E♭');
  });

  it('Progresiones: la app elige bemoles en el empate, con su mensaje', () => {
    expect(formatPitchName(simplestKeyTonic(6, 'major'))).toBe('G♭');
    expect(formatPitchName(simplestKeyTonic(3, 'minor'))).toBe('E♭');
    expect(formatPitchName(simplestKeyTonic(1, 'major'))).toBe('D♭');
    expect(formatPitchName(simplestKeyTonic(8, 'minor'))).toBe('G♯');
    expect(templateProgression('pop', 6).chips.map((c) => c.symbol)).toEqual(['G♭', 'D♭', 'E♭m', 'C♭']);
    const up = transposeProgression({ tonic: p('E'), mode: 'major' }, ['E', 'B'], 2);
    expect(formatPitchName(up.key.tonic)).toBe('G♭');
    expect(appKeyEnharmonicNote(p('Gb'), 'major')).toBe(
      'G♭ mayor también se escribe F♯ mayor: es la misma tonalidad con 6 bemoles en vez de 6 sostenidos, y suena igual. Cuando no hay acordes escritos que la definan, la app usa la escritura con bemoles.'
    );
    expect(appKeyEnharmonicNote(p('F#'), 'major')).toBe(
      'F♯ mayor también se escribe G♭ mayor: es la misma tonalidad con 6 sostenidos en vez de 6 bemoles, y suena igual.'
    );
    expect(appKeyEnharmonicNote(p('C'), 'major')).toBeNull();
    expect(appKeyEnharmonicNote(p('Ab'), 'minor')).toBeNull();
  });

  it('plantilla del modo del Gimnasio: solo raíces del diccionario, bemol en el empate y su mensaje', () => {
    const root = (pc: number, id: string) => formatPitchName(modalTemplate(pc, id)!.root);
    expect(root(5, 'locrian')).toBe('F'); // antes E♯
    expect(root(11, 'lydian')).toBe('B'); // antes C♭
    expect(root(5, 'diminished-hw')).toBe('F'); // antes E♯
    expect(root(6, 'ionian')).toBe('G♭');
    expect(root(8, 'dorian')).toBe('A♭');
    expect(root(10, 'phrygian')).toBe('B♭');
    expect(root(1, 'mixolydian')).toBe('D♭');
    expect(root(3, 'aeolian')).toBe('E♭');
    expect(root(1, 'dorian')).toBe('C♯');
    expect(modalTemplateEnharmonicNote(p('Ab'), 'dorian', 'Dórico')).toBe(
      'A♭ Dórico también se escribe G♯ Dórico: es la misma escala con 6 bemoles en vez de 6 sostenidos, y suena igual. Cuando no hay acordes escritos que la definan, la app usa la escritura con bemoles.'
    );
    expect(modalTemplateEnharmonicNote(p('C#'), 'dorian', 'Dórico')).toBeNull();
    expect(enharmonicScaleAlternative(p('F#'), findScale('ionian')!)).toEqual(p('Gb'));
  });
});
