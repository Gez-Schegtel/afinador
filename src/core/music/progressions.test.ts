// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DEFAULT_METRONOME_SETTINGS, type MetronomeSettings } from '../rhythm/meters';
import {
  MAX_TRANSPOSE,
  MIN_TRANSPOSE,
  TEMPLATE_IDS,
  barStrokes,
  capoShape,
  chipLabel,
  chordRoman,
  degreeButtons,
  eighthsPerPulse,
  firstHalfPulses,
  pulseBeats,
  halfBarChipIndices,
  modalTemplate,
  progressionBars,
  strumMidisForSymbol,
  templateProgression,
  transposeProgression,
  type ProgressionKey,
} from './progressions';
import { parsePitchName } from './spelling';

const key = (tonic: string, mode: 'major' | 'minor' = 'major'): ProgressionKey => ({
  tonic: parsePitchName(tonic),
  mode,
});

const meter = (numerator: number, denominator: 2 | 4 | 8 | 16, over: Partial<MetronomeSettings> = {}): MetronomeSettings => ({
  ...DEFAULT_METRONOME_SETTINGS,
  numerator,
  denominator,
  accents: [],
  ...over,
});

describe('grados ↔ cifrados (Spec 036 §2.2)', () => {
  it('mayor: tríadas y séptimas de C', () => {
    expect(degreeButtons(key('C'), 3).map((d) => `${d.roman}=${d.symbol}`)).toEqual([
      'I=C', 'ii=Dm', 'iii=Em', 'IV=F', 'V=G', 'vi=Am', 'vii°=B°',
    ]);
    expect(degreeButtons(key('C'), 4).map((d) => d.symbol)).toEqual([
      'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7♭5',
    ]);
  });

  it('menor: i ii° ♭III iv v V ♭VI ♭VII (con el V de la armónica) y sus séptimas', () => {
    expect(degreeButtons(key('A', 'minor'), 3).map((d) => `${d.roman}=${d.symbol}`)).toEqual([
      'i=Am', 'ii°=B°', '♭III=C', 'iv=Dm', 'v=Em', 'V=E', '♭VI=F', '♭VII=G',
    ]);
    expect(degreeButtons(key('A', 'minor'), 4).map((d) => d.roman)).toEqual([
      'i7', 'iiø7', '♭IIImaj7', 'iv7', 'v7', 'V7', '♭VImaj7', '♭VII7',
    ]);
  });

  it('chordRoman coincide con los botones y nombra acordes fuera de la tonalidad', () => {
    for (const k of [key('C'), key('E♭'), key('A', 'minor'), key('F♯', 'minor')]) {
      for (const size of [3, 4] as const) {
        for (const d of degreeButtons(k, size)) expect(chordRoman(d.symbol, k)).toBe(d.roman);
      }
    }
    expect(chordRoman('Bb', key('C'))).toBe('♭VII');
    expect(chordRoman('C7', key('C'))).toBe('I7');
    expect(chordRoman('D7', key('C'))).toBe('II7');
    expect(chordRoman('C/E', key('C'))).toBe('I/E');
    expect(chordRoman('Xyz', key('C'))).toBeNull();
    expect(chipLabel('Am', key('C'))).toBe('Am · vi');
  });
});

describe('plantillas', () => {
  it('en C', () => {
    const syms = (id: Parameters<typeof templateProgression>[0]) =>
      templateProgression(id, 0).chips.map((c) => `${c.symbol}${c.bars === 1 ? '' : `×${c.bars}`}`);
    expect(syms('pop')).toEqual(['C', 'G', 'Am', 'F']);
    expect(syms('canon')).toEqual(['C', 'G', 'Am', 'Em', 'F', 'C', 'F', 'G']);
    expect(syms('ii-v-i')).toEqual(['Dm7', 'G7', 'Cmaj7×2']);
    expect(syms('blues12')).toEqual(['C7×4', 'F7×2', 'C7×2', 'G7', 'F7', 'C7', 'G7']);
    expect(progressionBars(templateProgression('blues12', 0).chips)).toBe(12);
    const andaluza = templateProgression('andaluza', 9);
    expect(andaluza.key.mode).toBe('minor');
    expect(andaluza.chips.map((c) => c.symbol)).toEqual(['Am', 'G', 'F', 'E']);
  });

  it('en E♭ (y la andaluza en C menor, con la armadura más simple)', () => {
    const pop = templateProgression('pop', 3);
    expect(pop.key.tonic).toEqual(parsePitchName('E♭'));
    expect(pop.chips.map((c) => c.symbol)).toEqual(['E♭', 'B♭', 'Cm', 'A♭']);
    expect(templateProgression('blues12', 3).chips.map((c) => c.symbol).slice(0, 4)).toEqual([
      'E♭7', 'A♭7', 'E♭7', 'B♭7',
    ]);
    expect(templateProgression('ii-v-i', 3).chips.map((c) => c.symbol)).toEqual(['Fm7', 'B♭7', 'E♭maj7']);
    expect(templateProgression('andaluza', 0).chips.map((c) => c.symbol)).toEqual(['Cm', 'B♭', 'A♭', 'G']);
  });

  it('modo del Gimnasio (modalProgression)', () => {
    const dorian = modalTemplate(2, 'dorian')!;
    expect(dorian.key.mode).toBe('minor');
    expect(dorian.chips.map((c) => c.symbol)).toEqual(['Dm7', 'G7']);
    expect(modalTemplate(7, 'mixolydian')!.chips.map((c) => c.symbol)).toEqual(['G', 'F']);
    expect(modalTemplate(3, 'dorian')!.root).toEqual(parsePitchName('E♭'));
    expect(modalTemplate(9, 'pentatonic-minor')!.chips.map((c) => c.symbol)).toEqual(['Am7', 'Dm7']);
    expect(modalTemplate(0, 'no-existe')).toBeNull();
  });
});

describe('transposición y capo (Spec 036 §2.4)', () => {
  it('transponer mueve la tonalidad y los cifrados con la armadura de destino', () => {
    const up = transposeProgression(key('C'), ['C', 'G', 'Am', 'F'], 3);
    expect(up.key.tonic).toEqual(parsePitchName('E♭'));
    expect(up.symbols).toEqual(['E♭', 'B♭', 'Cm', 'A♭']);
    const down = transposeProgression(key('C'), ['C', 'G', 'Am', 'F'], -1);
    expect(down.key.tonic).toEqual(parsePitchName('B'));
    expect(down.symbols).toEqual(['B', 'F♯', 'G♯m', 'E']);
    expect(transposeProgression(key('C'), ['C'], 0).symbols).toEqual(['C']);
  });

  it('cada acorde transpuesto conserva su grado, también en G♭ mayor y E♭ menor (auditoría T13)', () => {
    const gFlat = transposeProgression(key('C'), ['C', 'G', 'Am', 'F', 'C/E'], 6);
    expect(gFlat.symbols).toEqual(['G♭', 'D♭', 'E♭m', 'C♭', 'G♭/B♭']);
    for (const id of TEMPLATE_IDS) {
      for (let pc = 0; pc < 12; pc++) {
        const { key: from, chips } = templateProgression(id, pc);
        const symbols = chips.map((c) => c.symbol);
        const romans = symbols.map((s) => chordRoman(s, from));
        for (let t = MIN_TRANSPOSE; t <= MAX_TRANSPOSE; t++) {
          const moved = transposeProgression(from, symbols, t);
          expect(moved.symbols.map((s) => chordRoman(s, moved.key)), `${id} ${pc} ${t}`).toEqual(romans);
        }
      }
    }
  });

  it('un acorde que pediría doble alteración usa el nombre simple', () => {
    expect(transposeProgression(key('C'), ['A♭'], 6).symbols).toEqual(['D']);
  });

  it('las formas con capo bajan los semitonos del capo', () => {
    expect(capoShape('G', 3, key('G'))).toBe('E');
    expect(capoShape('B♭', 3, key('B♭'))).toBe('G');
    expect(capoShape('E♭', 1, key('E♭'))).toBe('D');
    expect(capoShape('Am', 0, key('C'))).toBe('Am');
  });
});

describe('alturas y patrón de rasgueo (Spec 036 §2.3)', () => {
  it('alturas de chordStrumMidis, con el bajo abajo en los acordes con barra', () => {
    expect(strumMidisForSymbol('C')).toEqual([48, 52, 55]);
    expect(strumMidisForSymbol('Am7')).toEqual([45, 48, 52, 55]);
    expect(strumMidisForSymbol('C/E')).toEqual([40, 48, 55]);
    expect(strumMidisForSymbol('nada')).toBeNull();
  });

  it('corcheas por pulso en 4/4, 3/4, 6/8 y 7/8', () => {
    expect(eighthsPerPulse(meter(4, 4))).toEqual([2, 2, 2, 2]);
    expect(eighthsPerPulse(meter(3, 4))).toEqual([2, 2, 2]);
    expect(eighthsPerPulse(meter(6, 8))).toEqual([3, 3]);
    expect(eighthsPerPulse(meter(7, 8, { grouping: [2, 2, 3] }))).toEqual([2, 2, 3]);
    expect(eighthsPerPulse(meter(2, 2))).toEqual([4, 4]);
    expect(pulseBeats(meter(4, 4))).toEqual([1, 1, 1, 1]);
    expect(pulseBeats(meter(6, 8))).toEqual([1, 1]);
    expect(pulseBeats(meter(7, 8, { grouping: [2, 2, 3] }))).toEqual([2, 2, 3]);
  });

  it('golpes por compás, por pulso y en corcheas', () => {
    expect(barStrokes('bar', [2, 2, 2, 2], false)).toEqual([
      { pulseIndex: 0, fraction: 0, direction: 'down', half: 0, lengthPulses: 4 },
    ]);
    expect(barStrokes('bar', [2, 2, 2, 2], true).map((s) => [s.pulseIndex, s.half, s.lengthPulses])).toEqual([
      [0, 0, 2],
      [2, 1, 2],
    ]);
    expect(barStrokes('pulse', [2, 2, 2], false).map((s) => [s.pulseIndex, s.half])).toEqual([
      [0, 0], [1, 0], [2, 1],
    ]);
    const eighths44 = barStrokes('eighths', [2, 2, 2, 2], false);
    expect(eighths44).toHaveLength(8);
    expect(eighths44.map((s) => s.direction.charAt(0)).join('')).toBe('dudududu');
    expect(eighths44[1]).toMatchObject({ pulseIndex: 0, fraction: 0.5, lengthPulses: 0.5 });
    const eighths68 = barStrokes('eighths', [3, 3], false);
    expect(eighths68.map((s) => [s.pulseIndex, Number(s.fraction.toFixed(3)), s.direction.charAt(0)])).toEqual([
      [0, 0, 'd'], [0, 0.333, 'u'], [0, 0.667, 'd'], [1, 0, 'u'], [1, 0.333, 'd'], [1, 0.667, 'u'],
    ]);
  });

  it('acordes de ½ y 2 compases: qué ficha suena en cada mitad de compás', () => {
    const list = [
      { symbol: 'C', bars: 0.5 as const },
      { symbol: 'G', bars: 0.5 as const },
      { symbol: 'Am', bars: 2 as const },
    ];
    expect(progressionBars(list)).toBe(3);
    expect(halfBarChipIndices(list)).toEqual([0, 1, 2, 2, 2, 2]);
    expect(firstHalfPulses(4)).toBe(2);
    expect(firstHalfPulses(3)).toBe(2);
    expect(firstHalfPulses(2)).toBe(1);
    // 6/8 con ½ compás: un golpe por pulso cae uno en cada mitad.
    expect(barStrokes('pulse', [3, 3], true).map((s) => s.half)).toEqual([0, 1]);
  });
});
