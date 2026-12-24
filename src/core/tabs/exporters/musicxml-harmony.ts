// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Serialización de cifrados `<harmony>` en MusicXML 4.0 con soporte para acordes jazz,
 * alteraciones (`<degree>`) y bajos invertidos (`<bass>`), preservando sin cambios los
 * sufijos simples existentes (Spec 047). Núcleo 100 % puro.
 */

import { parseChordSymbol } from '../../music/capo';
import { interval, type Interval } from '../../music/intervals';

interface DegreeTag {
  readonly value: number;
  readonly alter: number;
  readonly type: 'add' | 'alter' | 'subtract';
}

const SIMPLE_SUFFIX_KIND: Readonly<Record<string, string>> = {
  '': 'major',
  m: 'minor',
  '-': 'minor',
  min: 'minor',
  '+': 'augmented',
  '°': 'diminished',
  dim: 'diminished',
  '7': 'dominant',
  maj7: 'major-seventh',
  '7M': 'major-seventh',
  Δ7: 'major-seventh',
  m7: 'minor-seventh',
  '-7': 'minor-seventh',
  '°7': 'diminished-seventh',
  dim7: 'diminished-seventh',
  m7b5: 'half-diminished',
  ø7: 'half-diminished',
  'm(maj7)': 'major-minor',
  mΔ7: 'major-minor',
  '6': 'major-sixth',
  m6: 'minor-sixth',
  '9': 'dominant-ninth',
  maj9: 'major-ninth',
  m9: 'minor-ninth',
  sus2: 'suspended-second',
  sus4: 'suspended-fourth',
  '5': 'power',
};

const PURE_EXTENDED_KIND: Readonly<Record<string, string>> = {
  m11: 'minor-11th',
  '13': 'dominant-13th',
  maj13: 'major-13th',
  m13: 'minor-13th',
};

/**
 * Base de `<degree-alter>` para un grado **agregado**: MusicXML 4.0 lo mide contra un acorde de
 * dominante, así que la 7.ª de referencia es la menor (`C7sus4` agrega 7 con alteración `0`).
 */
const ADDED_DEGREE_SEMITONES: Readonly<Record<number, number>> = {
  1: 0,
  2: 2,
  3: 4,
  4: 5,
  5: 7,
  6: 9,
  7: 10,
  9: 14,
  11: 17,
  13: 21,
};

function xmlEscape(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function accidentalTextToAlter(raw: string | undefined): number {
  switch (raw) {
    case 'bb':
    case '♭♭':
    case '𝄫':
      return -2;
    case 'b':
    case '♭':
      return -1;
    case '#':
    case '♯':
      return 1;
    case '##':
    case '♯♯':
    case 'x':
    case '𝄪':
      return 2;
    default:
      return 0;
  }
}

function chooseBaseHarmony(
  intervals: readonly Interval[],
  suffix: string
): { kindName: string; kindText: string; baseDegrees: readonly string[] } {
  const has = (deg: number, semis: number) =>
    intervals.some((iv) => iv.degree === deg && iv.semitones === semis);
  const hasDeg = (deg: number) => intervals.some((iv) => iv.degree === deg);
  const minorPrefix = suffix.trimStart().startsWith('-') || suffix.trimStart().startsWith('−');

  if (has(3, 3)) {
    if (has(5, 6) && has(7, 9)) {
      return { kindName: 'diminished-seventh', kindText: '°7', baseDegrees: ['1', 'b3', 'b5', 'bb7'] };
    }
    if (has(5, 6) && has(7, 10)) {
      return { kindName: 'half-diminished', kindText: 'm7♭5', baseDegrees: ['1', 'b3', 'b5', 'b7'] };
    }
    if (has(5, 6) && !hasDeg(7)) {
      return { kindName: 'diminished', kindText: '°', baseDegrees: ['1', 'b3', 'b5'] };
    }
    if (has(7, 11)) {
      return {
        kindName: 'major-minor',
        kindText: minorPrefix ? '-maj7' : 'm(maj7)',
        baseDegrees: ['1', 'b3', '5', '7'],
      };
    }
    if (has(7, 10)) {
      return {
        kindName: 'minor-seventh',
        kindText: minorPrefix ? '-7' : 'm7',
        baseDegrees: ['1', 'b3', '5', 'b7'],
      };
    }
    if (has(6, 9)) {
      return {
        kindName: 'minor-sixth',
        kindText: minorPrefix ? '-6' : 'm6',
        baseDegrees: ['1', 'b3', '5', '6'],
      };
    }
    return { kindName: 'minor', kindText: minorPrefix ? '-' : 'm', baseDegrees: ['1', 'b3', '5'] };
  }

  if (!hasDeg(3)) {
    if (has(4, 5)) {
      return { kindName: 'suspended-fourth', kindText: 'sus4', baseDegrees: ['1', '4', '5'] };
    }
    if (has(2, 2)) {
      return { kindName: 'suspended-second', kindText: 'sus2', baseDegrees: ['1', '2', '5'] };
    }
    if (!hasDeg(7) && !hasDeg(6) && !hasDeg(9) && !hasDeg(11) && !hasDeg(13)) {
      return { kindName: 'power', kindText: '5', baseDegrees: ['1', '5'] };
    }
  }

  if (has(5, 8) && !hasDeg(7) && !hasDeg(6)) {
    return { kindName: 'augmented', kindText: '+', baseDegrees: ['1', '3', '#5'] };
  }
  if (has(7, 11)) {
    return { kindName: 'major-seventh', kindText: 'maj7', baseDegrees: ['1', '3', '5', '7'] };
  }
  if (has(7, 10)) {
    return { kindName: 'dominant', kindText: '7', baseDegrees: ['1', '3', '5', 'b7'] };
  }
  if (has(6, 9)) {
    return { kindName: 'major-sixth', kindText: '6', baseDegrees: ['1', '3', '5', '6'] };
  }
  return { kindName: 'major', kindText: '', baseDegrees: ['1', '3', '5'] };
}

function buildKindAndDegrees(
  symbol: string,
  suffix: string
): { kindName: string; kindText: string; degrees: DegreeTag[] } {
  const simpleNorm = suffix.replace(/♯/g, '#').replace(/♭/g, 'b');
  const simpleKind = SIMPLE_SUFFIX_KIND[simpleNorm];
  if (simpleKind) {
    return { kindName: simpleKind, kindText: suffix, degrees: [] };
  }

  const pureExtKind = PURE_EXTENDED_KIND[simpleNorm];
  if (pureExtKind) {
    return { kindName: pureExtKind, kindText: suffix, degrees: [] };
  }

  const parsed = parseChordSymbol(symbol);
  if (!parsed?.quality) {
    return { kindName: 'other', kindText: suffix, degrees: [] };
  }

  const base = chooseBaseHarmony(parsed.quality.intervals, suffix);
  const baseList = base.baseDegrees.map(interval);
  const degrees: DegreeTag[] = [];
  const inBase = new Set<Interval>();

  for (const bIv of baseList) {
    const actual = parsed.quality.intervals.find((iv) => iv.degree === bIv.degree);
    if (actual) inBase.add(actual);
    if (!actual) {
      degrees.push({ value: bIv.degree, alter: 0, type: 'subtract' });
    } else if (actual.semitones !== bIv.semitones) {
      degrees.push({
        value: bIv.degree,
        alter: actual.semitones - bIv.semitones,
        type: 'alter',
      });
    }
  }

  for (const actual of parsed.quality.intervals) {
    if (inBase.has(actual)) continue;
    const natural = ADDED_DEGREE_SEMITONES[actual.degree];
    if (natural === undefined) continue;
    degrees.push({
      value: actual.degree,
      alter: actual.semitones - natural,
      type: 'add',
    });
  }

  return {
    kindName: base.kindName,
    kindText: degrees.length === 0 ? suffix : base.kindText,
    degrees,
  };
}

/** Construye el bloque `<harmony>` de MusicXML 4.0 a partir de un cifrado textual. */
export function buildHarmonyXml(symbol: string): string | null {
  const trimmed = symbol.trim();
  const match =
    /^([A-Ga-g])(𝄫|𝄪|♭♭|♯♯|bb|##|b|#|♭|♯|x)?(.*?)(?:\/([A-Ga-g])(𝄫|𝄪|♭♭|♯♯|bb|##|b|#|♭|♯|x)?)?$/.exec(
      trimmed
    );
  if (!match) return null;

  const rootStep = match[1]!.toUpperCase();
  const rootAlter = accidentalTextToAlter(match[2]);
  const suffix = match[3] ?? '';
  const bassStep = match[4]?.toUpperCase();
  const bassAlter = accidentalTextToAlter(match[5]);

  const { kindName, kindText, degrees } = buildKindAndDegrees(trimmed, suffix);
  const parts: string[] = ['      <harmony>', '        <root>', `          <root-step>${rootStep}</root-step>`];
  if (rootAlter !== 0) parts.push(`          <root-alter>${rootAlter}</root-alter>`);
  parts.push('        </root>');
  parts.push(`        <kind text="${xmlEscape(kindText)}">${kindName}</kind>`);
  if (bassStep) {
    parts.push('        <bass>');
    parts.push(`          <bass-step>${bassStep}</bass-step>`);
    if (bassAlter !== 0) parts.push(`          <bass-alter>${bassAlter}</bass-alter>`);
    parts.push('        </bass>');
  }
  for (const deg of degrees) {
    parts.push('        <degree>');
    parts.push(`          <degree-value>${deg.value}</degree-value>`);
    parts.push(`          <degree-alter>${deg.alter}</degree-alter>`);
    parts.push(`          <degree-type>${deg.type}</degree-type>`);
    parts.push('        </degree>');
  }
  parts.push('      </harmony>');
  return parts.join('\n');
}
