// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { identifyChord, type IdentifyResult } from './chord-identify';
import { CHORD_QUALITIES, DICTIONARY_ROOTS } from './chords';
import { generateAllVoicings } from './voicings';
import { formatPitchName } from './spelling';
import { findTuning, standardTuningFor, tuningMidis } from './tunings';

const GUITAR = tuningMidis(standardTuningFor('guitar6'));
const BASS = tuningMidis(findTuning('bass4-standard')!);

/** Convierte un cifrado tipo 'x32010' en notas MIDI para la afinación dada. */
function shape(tab: string, tuning: readonly number[]): number[] {
  return [...tab].flatMap((c, i) => (c === 'x' ? [] : [tuning[i]! + Number(c)]));
}

function symbols(result: IdentifyResult): string[] {
  return result.kind === 'chord' ? result.readings.map((r) => r.symbol) : [];
}

describe('Identificador de acordes (Spec 005)', () => {
  it('reconoce formas abiertas comunes', () => {
    expect(symbols(identifyChord(shape('x32010', GUITAR)))[0]).toBe('C');
    expect(symbols(identifyChord(shape('022000', GUITAR)))[0]).toBe('Em');
    expect(symbols(identifyChord(shape('xx0232', GUITAR)))[0]).toBe('D');
    expect(symbols(identifyChord(shape('xx0212', GUITAR)))[0]).toBe('D7');
    expect(symbols(identifyChord(shape('x24432', GUITAR)))[0]).toBe('Bm');
    expect(symbols(identifyChord(shape('320003', GUITAR)))[0]).toBe('G');
  });

  it('muestra todas las lecturas válidas en orden (Am7 vs C6/A)', () => {
    const am7 = symbols(identifyChord(shape('x02010', GUITAR)));
    expect(am7[0]).toBe('Am7');
    expect(am7).toContain('C6/A');

    // Spec 033 §2.1 enmienda Spec 016 §2.1: una tríada completa invertida (Am/C) gana a la lectura
    // con fundamental en el bajo que omite grados (C6 sin 5.ª), que queda 2.ª.
    const amOverC = identifyChord(shape('x32210', GUITAR));
    expect(symbols(amOverC)[0]).toBe('Am/C');
    expect(symbols(amOverC)[1]).toBe('C6');
    if (amOverC.kind === 'chord') {
      expect(amOverC.readings[0]!.inversion).toBe('1ª inversión');
      expect(amOverC.readings[0]!.nameEs).toBe('La menor, con bajo en Do (1ª inversión)');
      expect(amOverC.readings[0]!.omittedDegrees).toEqual([]);
      expect(amOverC.readings[1]!.omitsFifth).toBe(true);
      expect(amOverC.readings[1]!.omittedDegrees).toEqual([5]);
    }
  });

  it('acorde de quinta y acordes simétricos', () => {
    expect(symbols(identifyChord(shape('x355xx', GUITAR)))).toEqual(['C5']);
    expect(symbols(identifyChord(shape('x3424x', GUITAR)))).toEqual([
      'C°7',
      'D♯°7/C',
      'F♯°7/C',
      'A°7/C',
    ]);
    // C E G♯ con Do en el bajo. En E+ (E G♯ B♯) el bajo es una nota del acorde: se escribe B♯.
    expect(symbols(identifyChord([48, 52, 56]))).toEqual(['C+', 'E+/B♯', 'A♭+/C']);
  });

  it('elige la ortografía con menos alteraciones', () => {
    const dFlat = identifyChord([49, 53, 56]); // C♯/D♭ mayor
    expect(symbols(dFlat)[0]).toBe('D♭');
    const eFlat = identifyChord([51, 55, 58]);
    expect(symbols(eFlat)[0]).toBe('E♭');
    const cSharpMinor = identifyChord([49, 52, 56]);
    expect(symbols(cSharpMinor)[0]).toBe('C♯m');
    // Empate F♯ / G♭: sostenidos primero e indicación del equivalente.
    const fSharp = identifyChord([54, 58, 61]);
    expect(symbols(fSharp)[0]).toBe('F♯');
    if (fSharp.kind === 'chord') {
      expect(formatPitchName(fSharp.readings[0]!.enharmonicRoot!)).toBe('G♭');
    }
  });

  it('nombra intervalos de dos notas y conjuntos sin lectura', () => {
    const third = identifyChord([48, 52]);
    expect(third.kind).toBe('interval');
    if (third.kind === 'interval') {
      expect(third.interval.name).toBe('3ª mayor');
      expect(formatPitchName(third.interval.upper)).toBe('E');
    }
    const tritone = identifyChord([48, 54]);
    if (tritone.kind === 'interval') {
      expect(tritone.interval.name).toContain('tritono');
      expect(formatPitchName(tritone.interval.upper)).toBe('F♯');
    }
    const cluster = identifyChord([48, 49, 50]);
    expect(cluster.kind).toBe('unknown');
    expect(identifyChord([]).kind).toBe('empty');
    expect(identifyChord([40, 52]).kind).toBe('single');
  });

  it('funciona en el bajo de 4 cuerdas', () => {
    expect(symbols(identifyChord(shape('x35x', BASS)))).toEqual(['C5']);
    expect(symbols(identifyChord(shape('875x', BASS)))[0]).toBe('C');
  });

  it('identifica como primera lectura los 25 tipos nuevos con fundamental en el bajo (Spec 016)', () => {
    // Acorde «Hendrix»: 0-7-6-7-8-x → E7♯9 con ♯9 escrita F𝄪.
    const hendrix = identifyChord([40, 52, 56, 62, 67]);
    expect(symbols(hendrix)[0]).toBe('E7♯9');
    if (hendrix.kind === 'chord') {
      expect(hendrix.readings[0]!.omitsFifth).toBe(true);
      expect(hendrix.readings[0]!.notes.map(formatPitchName)).toContain('F𝄪');
    }

    expect(symbols(identifyChord(shape('x02323', GUITAR)))[0]).toBe('A7♭9');

    const g13 = identifyChord([43, 53, 59, 64]); // 3x345x
    expect(symbols(g13)[0]).toBe('G13');
    if (g13.kind === 'chord') {
      expect(g13.readings[0]!.omittedDegrees).toEqual([5, 9]);
    }

    const am11 = identifyChord([45, 55, 60, 62]); // 5x553x
    expect(symbols(am11)[0]).toBe('Am11');
    if (am11.kind === 'chord') {
      expect(am11.readings[0]!.omittedDegrees).toEqual([5, 9]);
      expect(symbols(am11)).toContain('D7sus4/A');
    }

    expect(symbols(identifyChord(shape('x32233', GUITAR)))[0]).toBe('C6/9');
    expect(symbols(identifyChord(shape('x3223x', GUITAR)))[0]).toBe('C6/9');
    expect(symbols(identifyChord(shape('x32002', GUITAR)))[0]).toBe('Cmaj7♯11');
    expect(symbols(identifyChord(shape('x32402', GUITAR)))[0]).toBe('Cmaj7♯11');
    expect(symbols(identifyChord(shape('x32011', GUITAR)))[0]).toBe('Cadd11');
    expect(symbols(identifyChord([48, 52, 56, 58]))[0]).toBe('C7♯5');
    expect(symbols(identifyChord(shape('x3103x', GUITAR)))[0]).toBe('Cm(add9)');
    expect(symbols(identifyChord(shape('x31233', GUITAR)))[0]).toBe('Cm6/9');
    expect(symbols(identifyChord(shape('x30313', GUITAR)))[0]).toBe('C7sus2');
    expect(symbols(identifyChord(shape('x3143x', GUITAR)))[0]).toBe('Cm(maj9)');

    const c9sus4 = identifyChord(shape('x33333', GUITAR));
    expect(symbols(c9sus4)[0]).toBe('C9sus4');
    if (c9sus4.kind === 'chord') {
      expect(c9sus4.readings[0]!.quality.altSymbols).toContain('11');
    }

    expect(symbols(identifyChord([40, 47, 50, 55, 59, 65]))[0]).toBe('Em7♭9');
    expect(symbols(identifyChord([45, 52, 57, 60, 62]))[0]).toBe('Am(add11)');
    expect(symbols(identifyChord([48, 52, 59, 62, 69]))[0]).toBe('Cmaj13');
    expect(symbols(identifyChord([45, 55, 60, 66]))[0]).toBe('Am13');
    expect(symbols(identifyChord([43, 53, 60, 64, 69]))[0]).toBe('G13sus4');
    expect(symbols(identifyChord([48, 52, 55, 58, 66]))[0]).toBe('C7♯11');
    expect(symbols(identifyChord([48, 52, 54, 58])).slice(0, 2)).toEqual(['C7♭5', 'C7♯11']);
    expect(symbols(identifyChord([48, 52, 58, 62, 66]))[0]).toBe('C9♯11');
    expect(symbols(identifyChord([48, 52, 58, 61, 69]))[0]).toBe('C13♭9');

    const c7alt = identifyChord([48, 52, 56, 58, 63]);
    expect(symbols(c7alt)[0]).toBe('C7♯5♯9');
    if (c7alt.kind === 'chord') {
      expect(c7alt.readings[0]!.quality.altSymbols).toContain('7alt');
    }

    expect(symbols(identifyChord([48, 52, 56, 58, 61]))[0]).toBe('C7♯5♭9');
    expect(symbols(identifyChord([48, 52, 56, 59]))[0]).toBe('Cmaj7♯5');
    expect(symbols(identifyChord([48, 52, 54, 58]))[0]).toBe('C7♭5');
  });
});

describe('Tríadas completas invertidas antes que lecturas incompletas (Spec 033 §2.1)', () => {
  const C4 = 60;
  const midis = (...semis: number[]) => semis.map((x) => C4 + x);
  const first2 = (m: number[]) => symbols(identifyChord(m)).slice(0, 2);

  it('aplica los 7 casos de la tabla de §2.1', () => {
    expect(first2(shape('x32210', GUITAR))).toEqual(['Am/C', 'C6']);
    // F A D → Dm/F antes que F6 (sin 5.ª)
    expect(first2(midis(5, 9, 14))).toEqual(['Dm/F', 'F6']);
    // E♭ G♭ C → C°/E♭ antes que E♭m6 (sin 5.ª)
    expect(first2(midis(3, 6, 12))).toEqual(['C°/E♭', 'E♭m6']);
    // C E G A: las dos completas, sin cambios
    expect(first2(midis(0, 4, 7, 9))).toEqual(['C6', 'Am7/C']);
    expect(first2(shape('x02010', GUITAR))).toEqual(['Am7', 'C6/A']);
    // C F B♭ (C7sus4 sin 5.ª): B♭sus2 no es tríada terciana
    expect(symbols(identifyChord(midis(0, 5, 10)))[0]).toBe('C7sus4');
    // C E B♭ (C7 sin 5.ª): no hay tríada completa
    expect(symbols(identifyChord(midis(0, 4, 10)))[0]).toBe('C7');
  });

  it('barrido sobre generateAllVoicings: solo cambian X6/Xm6 sin 5.ª (428 de 11357 el 07/12/2026)', () => {
    const seen = new Set<string>();
    let changed = 0;
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        for (const v of generateAllVoicings(GUITAR, root, q)) {
          // Digitaciones distintas = conjuntos distintos de notas que suenan (como en la medición).
          const sounding = v.midis.filter((m): m is number => m !== null);
          const key = [...sounding].sort((a, b) => a - b).join(',');
          if (seen.has(key)) continue;
          seen.add(key);
          const res = identifyChord(sounding);
          if (res.kind !== 'chord') continue;
          const [best, second] = res.readings;
          // Con la regla vieja la 1.ª era siempre una lectura con fundamental en el bajo si había.
          if (best!.inversion === null || !res.readings.some((r) => r.inversion === null)) continue;
          changed++;
          expect(['min', 'dim']).toContain(best!.quality.id);
          expect(['6', 'm6']).toContain(second!.quality.id);
          expect(second!.omittedDegrees).toEqual([5]);
        }
      }
    }
    expect(seen.size).toBe(11357);
    expect(changed).toBe(428);
  });
});
