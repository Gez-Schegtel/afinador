// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  chordStrumMidis,
  compatibleChords,
  harmonizeScale,
  modalProgression,
  relativeScales,
} from './harmony';
import { findQuality } from './chords';
import { SCALES_CATALOG, findScale, spellScale } from './scales';
import { formatPitchName, mod12, parsePitchName, pitchClassOf } from './spelling';

describe('Armonía de escalas, acordes compatibles, relativas y progresiones (Spec 016 §2.3–2.5)', () => {
  it('armoniza exactamente las 5 tablas de referencia de Spec 016 §2.3', () => {
    const tableCases = [
      {
        root: 'C',
        scaleId: 'ionian',
        expected: [
          'Imaj7 · Cmaj7',
          'ii7 · Dm7',
          'iii7 · Em7',
          'IVmaj7 · Fmaj7',
          'V7 · G7',
          'vi7 · Am7',
          'viiø7 · Bm7♭5',
        ],
        funcs: ['T', 'S', 'T', 'S', 'D', 'T', 'D'],
      },
      {
        root: 'A',
        scaleId: 'aeolian',
        expected: [
          'i7 · Am7',
          'iiø7 · Bm7♭5',
          '♭IIImaj7 · Cmaj7',
          'iv7 · Dm7',
          'v7 · Em7',
          '♭VImaj7 · Fmaj7',
          '♭VII7 · G7',
        ],
        funcs: ['T', 'S', 'T', 'S', 'D', 'S', 'D'],
      },
      {
        root: 'A',
        scaleId: 'harmonic-minor',
        expected: [
          'i(maj7) · Am(maj7)',
          'iiø7 · Bm7♭5',
          '♭III+maj7 · Cmaj7♯5',
          'iv7 · Dm7',
          'V7 · E7',
          '♭VImaj7 · Fmaj7',
          'vii°7 · G♯°7',
        ],
        funcs: ['T', 'S', 'T', 'S', 'D', 'S', 'D'],
      },
      {
        root: 'A',
        scaleId: 'melodic-minor',
        expected: [
          'i(maj7) · Am(maj7)',
          'ii7 · Bm7',
          '♭III+maj7 · Cmaj7♯5',
          'IV7 · D7',
          'V7 · E7',
          'viø7 · F♯m7♭5',
          'viiø7 · G♯m7♭5',
        ],
        funcs: ['T', 'S', 'T', 'S', 'D', 'S', 'D'],
      },
      {
        root: 'D',
        scaleId: 'dorian',
        expected: [
          'i7 · Dm7',
          'ii7 · Em7',
          '♭IIImaj7 · Fmaj7',
          'IV7 · G7',
          'v7 · Am7',
          'viø7 · Bm7♭5',
          '♭VIImaj7 · Cmaj7',
        ],
        funcs: undefined,
      },
    ];

    for (const tc of tableCases) {
      const chords = harmonizeScale(parsePitchName(tc.root), findScale(tc.scaleId)!, 4);
      expect(chords.map((c) => `${c.roman} · ${c.symbol}`), `${tc.root} ${tc.scaleId}`).toEqual(
        tc.expected
      );
      expect(chords.map((c) => c.harmonicFunction), `${tc.root} ${tc.scaleId} fn`).toEqual(
        tc.funcs ?? Array(7).fill(undefined)
      );
    }

    const triads = harmonizeScale(parsePitchName('C'), findScale('ionian')!, 3);
    expect(triads.map((c) => `${c.roman} · ${c.symbol}`)).toEqual([
      'I · C',
      'ii · Dm',
      'iii · Em',
      'IV · F',
      'V · G',
      'vi · Am',
      'vii° · B°',
    ]);
  });

  it('las 19 escalas de 7 notas × 12 tónicas producen 7 acordes nombrados y sin alteraciones triples', () => {
    const roots12 = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const sevenNoteScales = SCALES_CATALOG.filter(
      (s) => !s.isArpeggio && s.intervals.length === 7
    );
    expect(sevenNoteScales).toHaveLength(19);

    for (const scale of sevenNoteScales) {
      for (const r of roots12) {
        const root = parsePitchName(r);
        const rootPc = pitchClassOf(root);
        const scalePcs = new Set(scale.intervals.map((st) => mod12(rootPc + st)));

        for (const size of [3, 4] as const) {
          const chords = harmonizeScale(root, scale, size);
          const tag = `${scale.id} ${r} (${size})`;
          expect(chords, tag).toHaveLength(7);
          for (const ch of chords) {
            expect(ch.roman.length, tag).toBeGreaterThan(0);
            expect(ch.symbol.length, tag).toBeGreaterThan(0);
            expect(ch.notes, tag).toHaveLength(size);
            for (const n of ch.notes) {
              expect(Math.abs(n.accidental), `${tag} ${formatPitchName(n)}`).toBeLessThanOrEqual(2);
              expect(scalePcs.has(pitchClassOf(n)), tag).toBe(true);
            }
          }
        }
      }
    }
  });

  it('usa la ortografía de spellScale: C locrio da E♭m7 y C alterada D♭m(maj7)', () => {
    const c = parsePitchName('C');
    const locrian = harmonizeScale(c, findScale('locrian')!, 4);
    expect(locrian[2]!.symbol).toBe('E♭m7');
    expect(locrian[2]!.symbol).not.toBe('D♯m7');

    const altered = harmonizeScale(c, findScale('altered')!, 4);
    expect(altered[1]!.symbol).toBe('D♭m(maj7)');
    expect(altered[1]!.symbol).not.toBe('C♯m(maj7)');
  });

  it('encuentra los acordes compatibles de A menor pentatónica y deja cromática y arpegios vacíos', () => {
    const a = parsePitchName('A');
    const aMinPent = findScale('pentatonic-minor')!;
    const aMinPcs = new Set(aMinPent.intervals.map((st) => mod12(pitchClassOf(a) + st)));

    expect(compatibleChords(a, aMinPent, 0).map((c) => c.symbol)).toEqual(['Am7', 'A7sus4', 'Am']);
    expect(compatibleChords(a, aMinPent, 1).map((c) => c.symbol)).toEqual(['C6', 'C6/9', 'Cadd9']);
    expect(compatibleChords(a, aMinPent, 2).map((c) => c.symbol)).toContain('D7sus4');
    expect(compatibleChords(a, aMinPent, 3)).toEqual([]);
    expect(compatibleChords(a, aMinPent, 4).map((c) => c.symbol)).toEqual(['Gsus2', 'Gsus4', 'G5']);

    for (let deg = 0; deg < aMinPent.intervals.length; deg++) {
      for (const ch of compatibleChords(a, aMinPent, deg)) {
        for (const n of ch.notes) {
          expect(aMinPcs.has(pitchClassOf(n)), `${ch.symbol} ${formatPitchName(n)}`).toBe(true);
        }
      }
    }

    expect(compatibleChords(parsePitchName('C'), findScale('chromatic')!, 0)).toEqual([]);
    expect(compatibleChords(parsePitchName('C'), findScale('arp-maj7')!, 0)).toEqual([]);
  });

  it('calcula escalas relativas para modos griegos, menor armónica/melódica, pentatónicas, blues y simétricas', () => {
    const dDor = relativeScales(parsePitchName('D'), findScale('dorian')!)!;
    expect(dDor).not.toBeNull();
    expect(dDor.summary).toBe('D dórico = 2.º modo de C mayor');
    expect(dDor.entries).toHaveLength(7);
    expect(dDor.entries[0]!.label).toBe('C jónico');
    expect(dDor.entries[1]!.isCurrent).toBe(true);
    expect(dDor.entries[6]!.label).toBe('B locrio');

    const ePhrygDom = relativeScales(parsePitchName('E'), findScale('phrygian-dominant')!)!;
    expect(ePhrygDom.summary).toBe('E frigio dominante = 5.º modo de A menor armónica');
    expect(ePhrygDom.entries.some((e) => e.scaleId === 'harmonic-minor' && e.label === 'A menor armónica')).toBe(true);

    const fLydDom = relativeScales(parsePitchName('F'), findScale('lydian-dominant')!)!;
    expect(fLydDom.summary).toBe('F lidio dominante = 4.º modo de C menor melódica');
    expect(fLydDom.entries).toHaveLength(7);

    const aPent = relativeScales(parsePitchName('A'), findScale('pentatonic-minor')!)!;
    expect(aPent.summary).toBe('A menor pentatónica = C mayor pentatónica');
    expect(aPent.entries.some((e) => e.scaleId === 'pentatonic-major' && e.rootPc === 0)).toBe(true);

    const aBlues = relativeScales(parsePitchName('A'), findScale('blues-minor')!)!;
    expect(aBlues.summary).toBe('A blues menor = C blues mayor');

    const wt = relativeScales(parsePitchName('C'), findScale('whole-tone')!)!;
    expect(wt.summary).toContain('2 escalas distintas');
    expect(wt.entries).toHaveLength(6);

    const dim = relativeScales(parsePitchName('C'), findScale('diminished-wh')!)!;
    expect(dim.summary).toContain('3 transposiciones');
    expect(dim.entries).toHaveLength(4);

    expect(relativeScales(parsePitchName('C'), findScale('chromatic')!)).toBeNull();
  });

  it('chordStrumMidis deja la fundamental entre E2 y D♯3 (no baja de la 6.ª cuerda)', () => {
    for (const name of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
      const midis = chordStrumMidis(parsePitchName(name), findQuality('maj')!.intervals);
      expect(midis[0]).toBeGreaterThanOrEqual(40);
      expect(midis[0]).toBeLessThanOrEqual(51);
    }
  });

  it('arma las progresiones características de §2.5 con todas sus notas dentro de la escala', () => {
    const cases = [
      { scaleId: 'ionian', root: 'C', symbols: ['C', 'F', 'G', 'C'] },
      { scaleId: 'dorian', root: 'D', symbols: ['Dm7', 'G7'] },
      { scaleId: 'phrygian', root: 'E', symbols: ['Em', 'F'] },
      { scaleId: 'lydian', root: 'F', symbols: ['F', 'G'] },
      { scaleId: 'mixolydian', root: 'G', symbols: ['G', 'F'] },
      { scaleId: 'aeolian', root: 'A', symbols: ['Am', 'F', 'G'] },
      { scaleId: 'locrian', root: 'B', symbols: ['Bm7♭5', 'Cmaj7'] },
      { scaleId: 'harmonic-minor', root: 'A', symbols: ['Am', 'Dm', 'E7'] },
      { scaleId: 'melodic-minor', root: 'A', symbols: ['Am(maj7)', 'D7'] },
      { scaleId: 'phrygian-dominant', root: 'E', symbols: ['E', 'F'] },
      { scaleId: 'pentatonic-minor', root: 'A', symbols: ['Am7', 'Dm7'] },
      { scaleId: 'blues-minor', root: 'A', symbols: ['Am7', 'Dm7'] },
      { scaleId: 'pentatonic-major', root: 'C', symbols: ['C', 'F'] },
      { scaleId: 'blues-major', root: 'C', symbols: ['C', 'F'] },
    ];

    for (const c of cases) {
      const root = parsePitchName(c.root);
      const scale = findScale(c.scaleId)!;
      const prog = modalProgression(root, scale);
      expect(prog.map((p) => p.symbol), `${c.scaleId} ${c.root}`).toEqual(c.symbols);
    }

    // Resto de escalas: devuelve el acorde pedal (1 elemento)
    const hirajoshi = modalProgression(parsePitchName('A'), findScale('hirajoshi')!);
    expect(hirajoshi).toHaveLength(1);
    expect(hirajoshi[0]!.symbol).toBe('Am');

    const cMaj7 = harmonizeScale(parsePitchName('C'), findScale('ionian')!, 4)[0]!;
    const midis = chordStrumMidis(cMaj7.root, cMaj7.quality!.intervals, cMaj7.notes);
    expect(midis[0]! % 12).toBe(0);
    for (let i = 1; i < midis.length; i++) {
      expect(midis[i]!).toBeGreaterThan(midis[i - 1]!);
    }
    expect(spellScale(parsePitchName('C'), findScale('locrian')!).map(formatPitchName)).toContain('E♭');
  });
});

describe('Correcciones de teoría de Spec 033 (T10–T11)', () => {
  it('armoniza la alterada de C desde sus notas escritas (§2.2)', () => {
    const altered = harmonizeScale(parsePitchName('C'), findScale('altered')!, 4);
    expect(altered.map((ch) => `${ch.roman} · ${ch.symbol} [${ch.notes.map(formatPitchName).join(' ')}]`)).toEqual([
      'iø7 · Cm7♭5 [C E♭ G♭ B♭]',
      '♭ii(maj7) · D♭m(maj7) [D♭ F♭ A♭ C]',
      '♭iii7 · E♭m7 [E♭ G♭ B♭ D♭]',
      '♭IV+maj7 · F♭maj7♯5 [F♭ A♭ C E♭]',
      '♭V7 · G♭7 [G♭ B♭ D♭ F♭]',
      '♭VI7 · A♭7 [A♭ C E♭ G♭]',
      '♭viiø7 · B♭m7♭5 [B♭ D♭ F♭ A♭]',
    ]);
  });

  it('en A♯ alterada ningún acorde repite letra', () => {
    for (const size of [3, 4] as const) {
      for (const ch of harmonizeScale(parsePitchName('A♯'), findScale('altered')!, size)) {
        expect(new Set(ch.notes.map((n) => n.letter)).size).toBe(ch.notes.length);
      }
    }
  });

  it('muestra la enarmonía cuando la nota escrita no coincide con el cifrado (Em6 con D♭)', () => {
    const iii = harmonizeScale(parsePitchName('C'), findScale('double-harmonic')!, 4)[2]!;
    expect(iii.symbol).toBe('Em6');
    expect(iii.noteLabels).toEqual(['E', 'G', 'B', 'D♭ (= C♯)']);
    // Sin diferencias, las etiquetas son las notas escritas.
    const cMaj = harmonizeScale(parsePitchName('C'), findScale('ionian')!, 4)[0]!;
    expect(cMaj.noteLabels).toEqual(['C', 'E', 'G', 'B']);
  });

  it('las dos disminuidas simétricas listan las mismas raíces equivalentes (C, E♭, G♭, A)', () => {
    for (const id of ['diminished-wh', 'diminished-hw']) {
      const info = relativeScales(parsePitchName('C'), findScale(id)!)!;
      expect(info.entries.map((e) => e.label)).toEqual(['C', 'E♭', 'G♭', 'A']);
    }
  });
});
