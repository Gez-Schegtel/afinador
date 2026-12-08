// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Catálogo de tipos de acorde y ortografía (Specs 003 y 016). Núcleo 100% puro.
 * Fórmulas en grados respecto de la raíz; las notas se derivan por intervalos (intervals.ts).
 */

import { interval, intervalLabel, transpose, type Interval } from './intervals';
import {
  formatPitchName,
  mod12,
  parsePitchName,
  pitchClassOf,
  samePitchName,
  totalAccidentals,
  type PitchName,
} from './spelling';

export type ChordGroup =
  | 'triads'
  | 'suspended'
  | 'sixths'
  | 'sevenths'
  | 'ninths'
  | 'extended'
  | 'altered';

export const CHORD_GROUP_LABELS: Readonly<Record<ChordGroup, string>> = {
  triads: 'Tríadas',
  suspended: 'Suspendidos y quinta',
  sixths: 'Sextas',
  sevenths: 'Séptimas',
  ninths: 'Novenas',
  extended: 'Oncenas y trecenas',
  altered: 'Dominantes alterados',
};

export const CHORD_GROUP_ORDER: readonly ChordGroup[] = [
  'triads',
  'suspended',
  'sixths',
  'sevenths',
  'ninths',
  'extended',
  'altered',
];

export interface ChordQuality {
  readonly id: string;
  /** Sufijo del cifrado (se escribe después de la raíz): '' (mayor), 'm', 'maj7'… */
  readonly symbol: string;
  /** Cifrados alternativos usuales (sufijos). */
  readonly altSymbols: readonly string[];
  /** Nombre en español (después del nombre latino de la raíz): «menor séptima». */
  readonly nameEs: string;
  readonly group: ChordGroup;
  readonly intervals: readonly Interval[];
  /** Grados genéricos omitibles al digitar o identificar (p. ej. `[5]` o `[5, 9]`). */
  readonly omittable: readonly number[];
}

function quality(
  id: string,
  symbol: string,
  altSymbols: readonly string[],
  nameEs: string,
  group: ChordGroup,
  formula: string,
  omittable: readonly number[] = []
): ChordQuality {
  return {
    id,
    symbol,
    altSymbols,
    nameEs,
    group,
    intervals: formula.split(' ').map(interval),
    omittable,
  };
}

export const CHORD_QUALITIES: readonly ChordQuality[] = [
  // Tríadas
  quality('maj', '', [], 'mayor', 'triads', '1 3 5'),
  quality('min', 'm', ['−', 'min'], 'menor', 'triads', '1 b3 5'),
  quality('dim', '°', ['dim'], 'disminuido', 'triads', '1 b3 b5'),
  quality('aug', '+', ['aug'], 'aumentado', 'triads', '1 3 #5'),
  // Suspendidos y quinta
  quality('sus2', 'sus2', [], 'suspendido segunda', 'suspended', '1 2 5'),
  quality('sus4', 'sus4', [], 'suspendido cuarta', 'suspended', '1 4 5'),
  quality('5', '5', [], 'quinta (power chord)', 'suspended', '1 5'),
  // Sextas
  quality('6', '6', [], 'sexta', 'sixths', '1 3 5 6', [5]),
  quality('m6', 'm6', [], 'menor sexta', 'sixths', '1 b3 5 6', [5]),
  quality('6/9', '6/9', ['69'], 'sexta novena', 'sixths', '1 3 5 6 9', [5]),
  quality('m6/9', 'm6/9', ['m69'], 'menor sexta novena', 'sixths', '1 b3 5 6 9', [5]),
  // Séptimas
  quality('7', '7', [], 'séptima', 'sevenths', '1 3 5 b7', [5]),
  quality('maj7', 'maj7', ['Δ7', '7M'], 'séptima mayor', 'sevenths', '1 3 5 7', [5]),
  quality('m7', 'm7', ['−7'], 'menor séptima', 'sevenths', '1 b3 5 b7', [5]),
  quality('mMaj7', 'm(maj7)', ['mΔ7'], 'menor con séptima mayor', 'sevenths', '1 b3 5 7', [5]),
  quality('m7b5', 'm7♭5', ['ø7'], 'semidisminuido', 'sevenths', '1 b3 b5 b7'),
  quality('dim7', '°7', ['dim7'], 'séptima disminuida', 'sevenths', '1 b3 b5 bb7'),
  quality('maj7#5', 'maj7♯5', ['+maj7', 'Δ7♯5'], 'séptima mayor quinta aumentada', 'sevenths', '1 3 #5 7'),
  quality('7sus4', '7sus4', [], 'séptima sus4', 'sevenths', '1 4 5 b7', [5]),
  quality('7sus2', '7sus2', [], 'séptima sus2', 'sevenths', '1 2 5 b7'),
  // Novenas
  quality('add9', 'add9', ['add2'], 'con novena añadida', 'ninths', '1 3 5 9', [5]),
  quality('madd9', 'm(add9)', [], 'menor con novena añadida', 'ninths', '1 b3 5 9'),
  quality('9', '9', [], 'novena', 'ninths', '1 3 5 b7 9', [5]),
  quality('maj9', 'maj9', [], 'séptima mayor con novena', 'ninths', '1 3 5 7 9', [5]),
  quality('m9', 'm9', [], 'menor novena', 'ninths', '1 b3 5 b7 9', [5]),
  quality('mMaj9', 'm(maj9)', ['mΔ9'], 'menor novena con séptima mayor', 'ninths', '1 b3 5 7 9', [5]),
  quality('9sus4', '9sus4', ['11'], 'novena sus4', 'ninths', '1 4 5 b7 9', [5]),
  quality('m7b9', 'm7♭9', [], 'menor séptima novena menor', 'ninths', '1 b3 5 b7 b9', [5]),
  // Oncenas y trecenas
  quality('add11', 'add11', [], 'con oncena añadida', 'extended', '1 3 5 11'),
  quality('madd11', 'm(add11)', [], 'menor con oncena añadida', 'extended', '1 b3 5 11'),
  quality('m11', 'm11', [], 'menor oncena', 'extended', '1 b3 5 b7 9 11', [5, 9]),
  quality('maj7#11', 'maj7♯11', ['Δ7♯11'], 'séptima mayor oncena aumentada', 'extended', '1 3 5 7 #11', [5]),
  quality('13', '13', [], 'trecena', 'extended', '1 3 5 b7 9 13', [5, 9]),
  quality('maj13', 'maj13', ['Δ13'], 'séptima mayor trecena', 'extended', '1 3 5 7 9 13', [5, 9]),
  quality('m13', 'm13', [], 'menor trecena', 'extended', '1 b3 5 b7 9 13', [5, 9]),
  quality('13sus4', '13sus4', [], 'trecena sus4', 'extended', '1 4 5 b7 9 13', [5, 9]),
  // Dominantes alterados
  quality('7b5', '7♭5', [], 'séptima quinta disminuida', 'altered', '1 3 b5 b7'),
  quality('7#5', '7♯5', ['+7', 'aug7'], 'séptima quinta aumentada', 'altered', '1 3 #5 b7'),
  quality('7b9', '7♭9', [], 'séptima novena menor', 'altered', '1 3 5 b7 b9', [5]),
  quality('7#9', '7♯9', [], 'séptima novena aumentada («acorde Hendrix»)', 'altered', '1 3 5 b7 #9', [5]),
  quality('7#11', '7♯11', ['7(♯11)'], 'séptima oncena aumentada', 'altered', '1 3 5 b7 #11', [5]),
  quality('9#11', '9♯11', [], 'novena oncena aumentada', 'altered', '1 3 5 b7 9 #11', [5]),
  quality('13b9', '13♭9', [], 'trecena novena menor', 'altered', '1 3 5 b7 b9 13', [5]),
  quality('7#5#9', '7♯5♯9', ['7alt', '+7♯9'], 'séptima quinta aumentada novena aumentada', 'altered', '1 3 #5 b7 #9'),
  quality('7#5b9', '7♯5♭9', ['+7♭9'], 'séptima quinta aumentada novena menor', 'altered', '1 3 #5 b7 b9'),
];

/** Las 17 raíces del diccionario (sin E♯, F♭, B♯ ni C♭). */
export const DICTIONARY_ROOTS: readonly PitchName[] = [
  'C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B',
].map(parsePitchName);

export function findQuality(id: string | null | undefined): ChordQuality | undefined {
  return CHORD_QUALITIES.find((q) => q.id === id);
}

export function findRootIndex(root: PitchName): number {
  return DICTIONARY_ROOTS.findIndex((r) => samePitchName(r, root));
}

export function spellChord(root: PitchName, q: ChordQuality): PitchName[] {
  return q.intervals.map((iv) => transpose(root, iv));
}

export function chordSymbol(root: PitchName, q: ChordQuality): string {
  return `${formatPitchName(root)}${q.symbol}`;
}

/** Cómo nombrar una nota en los textos: visible (`formatPitchName`) o hablada (`spokenPitchName`). */
export type PitchNamer = (pitch: PitchName) => string;

/** Nombre completo del acorde con letras inglesas: «A menor séptima» (Spec 039). */
export function chordNameEs(root: PitchName, q: ChordQuality, name: PitchNamer = formatPitchName): string {
  return `${name(root)} ${q.nameEs}`;
}

export function chordInversionLabel(
  degree: number | null,
  bass: PitchName,
  name: PitchNamer = formatPitchName
): string {
  switch (degree) {
    case 3:
      return '1ª inversión';
    case 5:
      return '2ª inversión';
    case 7:
      return '3ª inversión';
    default:
      return `con bajo en ${name(bass)}`;
  }
}

export function chordNameWithBassEs(
  root: PitchName,
  q: ChordQuality,
  bass: PitchName,
  bassDegree: number | null,
  name: PitchNamer = formatPitchName
): string {
  if (bassDegree === 1 || pitchClassOf(bass) === pitchClassOf(root)) {
    return chordNameEs(root, q, name);
  }
  const inv = chordInversionLabel(bassDegree, bass, name);
  return inv.startsWith('con bajo')
    ? `${chordNameEs(root, q, name)}, ${inv}`
    : `${chordNameEs(root, q, name)}, con bajo en ${name(bass)} (${inv})`;
}

export function formulaLabels(q: ChordQuality): string[] {
  return q.intervals.map(intervalLabel);
}

export function chordPitchClasses(root: PitchName, q: ChordQuality): number[] {
  return q.intervals.map((iv) => mod12(pitchClassOf(root) + iv.semitones));
}

/** Indica si el tipo admite omitir la quinta justa al digitar o identificar. */
export function canOmitFifth(q: ChordQuality): boolean {
  return q.omittable.includes(5);
}

export interface OmittablePitchClass {
  readonly degree: number;
  readonly pc: number;
}

/** Grados omitibles y sus clases de altura sobre `root`. */
export function omittablePitchClasses(root: PitchName, q: ChordQuality): OmittablePitchClass[] {
  if (q.omittable.length === 0) return [];
  const rootPc = pitchClassOf(root);
  return q.intervals
    .filter((iv) => q.omittable.includes(iv.degree))
    .map((iv) => ({ degree: iv.degree, pc: mod12(rootPc + iv.semitones) }));
}

/** Clases de altura imprescindibles (todas salvo los grados en `q.omittable`). */
export function requiredPitchClasses(root: PitchName, q: ChordQuality): number[] {
  const rootPc = pitchClassOf(root);
  return q.intervals
    .filter((iv) => !q.omittable.includes(iv.degree))
    .map((iv) => mod12(rootPc + iv.semitones));
}

/** Clase de altura de la quinta justa, o null si el tipo no la tiene. */
export function perfectFifthPitchClass(root: PitchName, q: ChordQuality): number | null {
  const fifth = q.intervals.find((iv) => iv.degree === 5 && iv.semitones === 7);
  return fifth ? mod12(pitchClassOf(root) + fifth.semitones) : null;
}

const DEGREE_NAMES_ES: Readonly<Record<number, string>> = {
  5: 'quinta',
  9: 'novena',
};

/** Etiqueta legible en español de los grados omitidos (`'short'` o `'long'`). */
export function formatOmittedDegrees(
  degrees: readonly number[],
  style: 'short' | 'long' = 'short'
): string {
  if (degrees.length === 0) return '';
  if (style === 'short') {
    return `sin ${degrees.map((d) => `${d}ª`).join(' y ')}`;
  }
  if (degrees.length === 1) {
    const name = DEGREE_NAMES_ES[degrees[0]!] ?? `${degrees[0]}ª`;
    return `Sin la ${name} (omisión habitual).`;
  }
  const names = degrees.map((d) => DEGREE_NAMES_ES[d] ?? `${d}ª`);
  return `Sin ${names.join(' ni ')} (omisión habitual).`;
}

/**
 * Entre las raíces del diccionario con la misma clase de altura, la que escribe el acorde con
 * menos alteraciones (una doble cuenta 2). Devuelve todas las empatadas, en el orden del catálogo
 * (los sostenidos aparecen antes que los bemoles).
 */
export function simplestSpellings(rootPc: number, q: ChordQuality): PitchName[] {
  const candidates = DICTIONARY_ROOTS.filter((r) => pitchClassOf(r) === mod12(rootPc));
  let best = Infinity;
  let result: PitchName[] = [];
  for (const r of candidates) {
    const cost = totalAccidentals(spellChord(r, q));
    if (cost < best) {
      best = cost;
      result = [r];
    } else if (cost === best) {
      result.push(r);
    }
  }
  return result;
}

/**
 * Si la raíz elegida obliga a escribir el acorde con más alteraciones que su enarmónica (p. ej.
 * D♯ mayor = D♯ F𝄪 A♯ frente a E♭ mayor = E♭ G B♭), devuelve la raíz más usual; si no, null.
 */
export function moreCommonEnharmonic(root: PitchName, q: ChordQuality): PitchName | null {
  const simplest = simplestSpellings(pitchClassOf(root), q);
  if (simplest.some((r) => samePitchName(r, root))) return null;
  return simplest[0] ?? null;
}
