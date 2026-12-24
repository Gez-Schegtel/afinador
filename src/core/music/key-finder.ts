// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * «¿En qué tonalidad estoy?» (Spec 035). Núcleo 100% puro: a partir de una lista de cifrados,
 * ordena las 24 tonalidades mayores y menores por cuántos acordes contienen y explica la función
 * de cada acorde con los números romanos de `harmonizeScale`.
 */

import { parseChordSymbol, type ParsedChordSymbol } from './capo';
import { tokenizeChordList } from './chord-parser';
import { DICTIONARY_ROOTS, chordPitchClasses } from './chords';
import { harmonizeScale, type HarmonicFunction, type HarmonizedChord } from './harmony';
import { majorKeyFifths } from './key-signature';
import { enharmonicScaleAlternative, findScale, spellScale } from './scales';
import { formatPitchName, mod12, pitchClassOf, samePitchName, totalAccidentals, type PitchName } from './spelling';

export type KeyMode = 'major' | 'minor';

/** Cómo entra un acorde de la lista en una tonalidad candidata. */
export type ChordInKeyStatus = 'diatonic' | 'harmonic' | 'outside';

export interface ChordInKey {
  readonly symbol: string;
  readonly status: ChordInKeyStatus;
  /** Número romano si coincide con un acorde diatónico (o V, V7, vii°7 de la armónica). */
  readonly roman: string | null;
  /** Grado de la fundamental en la escala (`'1'`, `'♭3'`…) si el acorde pertenece. */
  readonly degreeLabel: string | null;
  readonly harmonicFunction?: HarmonicFunction;
  /** Si es el vii°7 escrito desde otra de sus notas (`D°7` en C menor), el nombre del vii°7: `B°7`. */
  readonly sameNotesAs?: string;
}

export interface KeyRef {
  readonly tonic: PitchName;
  readonly mode: KeyMode;
  readonly name: string;
}

export interface KeyCandidate extends KeyRef {
  /** Escala del Gimnasio para abrir la tonalidad (`ionian` / `aeolian`). */
  readonly scaleId: 'ionian' | 'aeolian';
  readonly fifths: number;
  readonly chords: readonly ChordInKey[];
  readonly containedCount: number;
  /** El primer o el último acorde es el de tónica. */
  readonly tonicAtEdge: boolean;
  /** Hay una cadencia V → I (o V7 → i) entre dos acordes seguidos. */
  readonly hasCadence: boolean;
  readonly relative: KeyRef;
  /**
   * Si la tonalidad empata con su otro nombre (D♯/E♭ menor, F♯/G♭ mayor: 6 y 6), ese nombre y por
   * qué se eligió este (Spec 041 §2.2); `null` si no hay empate.
   */
  readonly enharmonic: EnharmonicChoice | null;
}

/** Por qué se eligió una escritura en un empate: los acordes escritos o, si no lo definen, bemoles. */
export type EnharmonicBasis = 'written' | 'default';

export interface EnharmonicChoice {
  readonly alternative: PitchName;
  readonly alternativeName: string;
  readonly basis: EnharmonicBasis;
}

export interface ModeSuggestion {
  readonly scaleId: string;
  readonly root: PitchName;
  readonly name: string;
}

export const KEY_FINDER_MIN_CHORDS = 2;
export const KEY_FINDER_MAX_CHORDS = 32;

const MODE_NAMES: readonly (readonly [string, string])[] = [
  ['ionian', 'jónico'],
  ['dorian', 'dórico'],
  ['phrygian', 'frigio'],
  ['lydian', 'lidio'],
  ['mixolydian', 'mixolidio'],
  ['aeolian', 'eólico'],
  ['locrian', 'locrio'],
];

/** Separa el texto por espacios o comas (sin partir paréntesis) y lee cada cifrado. */
export function parseChordList(text: string): {
  valid: ParsedChordSymbol[];
  invalid: string[];
} {
  const valid: ParsedChordSymbol[] = [];
  const invalid: string[] = [];
  for (const token of tokenizeChordList(text)) {
    const parsed = parseChordSymbol(token);
    if (parsed && parsed.quality) valid.push(parsed);
    else invalid.push(token);
  }
  return { valid, invalid };
}

function keyName(tonic: PitchName, mode: KeyMode): string {
  return `${formatPitchName(tonic)} ${mode === 'major' ? 'mayor' : 'menor'}`;
}

function keyFifths(tonic: PitchName, mode: KeyMode): number {
  return majorKeyFifths(tonic) - (mode === 'minor' ? 3 : 0);
}

/**
 * Nombre de la tónica con la armadura más simple (E♭ mayor y no D♯ mayor). En el empate de 6 y 6
 * alteraciones (F♯/G♭ mayor, D♯/E♭ menor) gana el bemol (Spec 041 §2.2).
 */
export function simplestKeyTonic(pc: number, mode: KeyMode): PitchName {
  return keyTonicSpellings(pc, mode)[0]!;
}

/** Nombres de la tónica con la armadura más simple: uno, o dos en el empate (el bemol primero). */
function keyTonicSpellings(pc: number, mode: KeyMode): PitchName[] {
  let best: PitchName[] = [];
  let bestAbs = Infinity;
  for (const r of DICTIONARY_ROOTS) {
    if (pitchClassOf(r) !== pc) continue;
    const abs = Math.abs(keyFifths(r, mode));
    if (abs < bestAbs) {
      best = [r];
      bestAbs = abs;
    } else if (abs === bestAbs) {
      best.push(r);
    }
  }
  return best.sort((a, b) => keyFifths(a, mode) - keyFifths(b, mode));
}

/** Cuántas raíces y bajos escritos aparecen con ese mismo nombre en la escala de la tonalidad. */
function writtenMatches(chords: readonly ParsedChordSymbol[], tonic: PitchName, mode: KeyMode): number {
  const spelled = spellScale(tonic, findScale(mode === 'major' ? 'ionian' : 'aeolian')!);
  const inScale = (p: PitchName) => spelled.some((n) => samePitchName(n, p));
  let count = 0;
  for (const c of chords) {
    if (inScale(c.root)) count++;
    if (c.bass && inScale(c.bass)) count++;
  }
  return count;
}

/**
 * Tónica para la lista escrita (Spec 041 §2.2): en el empate gana el nombre con el que más raíces
 * y bajos escritos coinciden en la escala (`Ebm Abm Bb7` → E♭ menor; `D#m G#m A#7` → D♯ menor;
 * `B E` → F♯ mayor); si eso no decide, el bemol.
 */
function tonicForWritten(
  chords: readonly ParsedChordSymbol[],
  pc: number,
  mode: KeyMode
): { tonic: PitchName; enharmonic: EnharmonicChoice | null } {
  const options = keyTonicSpellings(pc, mode);
  if (options.length < 2) return { tonic: options[0]!, enharmonic: null };
  const [flat, sharp] = options as [PitchName, PitchName];
  const flatScore = writtenMatches(chords, flat, mode);
  const sharpScore = writtenMatches(chords, sharp, mode);
  const tonic = sharpScore > flatScore ? sharp : flat;
  const alternative = tonic === flat ? sharp : flat;
  return {
    tonic,
    enharmonic: {
      alternative,
      alternativeName: keyName(alternative, mode),
      basis: flatScore === sharpScore ? 'default' : 'written',
    },
  };
}

/**
 * Mensaje del empate para una tonalidad o escala (Spec 041 §2.2): ambos nombres, cuántas
 * alteraciones lleva cada uno y por qué se usa este. `basis` `null` = sin explicación del motivo.
 */
export function enharmonicSpellingNote(opts: {
  readonly chosenName: string;
  readonly alternativeName: string;
  readonly chosenNotes: readonly PitchName[];
  readonly alternativeNotes: readonly PitchName[];
  readonly kind: 'tonalidad' | 'escala';
  readonly basis: EnharmonicBasis | 'app' | null;
}): string {
  const count = (notes: readonly PitchName[]) => {
    const n = totalAccidentals(notes);
    const flats = notes.some((p) => p.accidental < 0);
    return `${n} ${flats ? (n === 1 ? 'bemol' : 'bemoles') : n === 1 ? 'sostenido' : 'sostenidos'}`;
  };
  const head =
    `${opts.chosenName} también se escribe ${opts.alternativeName}: es la misma ${opts.kind} ` +
    `con ${count(opts.chosenNotes)} en vez de ${count(opts.alternativeNotes)}, y suena igual.`;
  const chosenFlats = opts.chosenNotes.some((p) => p.accidental < 0);
  switch (opts.basis) {
    case 'written':
      return `${head} Se usa ${opts.chosenName} porque coincide con cómo escribiste los acordes.`;
    case 'default':
      return `${head} Los acordes que escribiste no definen la escritura, así que se usa la de bemoles.`;
    case 'app':
      return chosenFlats
        ? `${head} Cuando no hay acordes escritos que la definan, la app usa la escritura con bemoles.`
        : head;
    default:
      return head;
  }
}

/** Mensaje del empate de una tonalidad candidata, o `null` si no empata. */
export function keyEnharmonicNote(key: KeyCandidate): string | null {
  if (!key.enharmonic) return null;
  const scale = findScale(key.scaleId)!;
  return enharmonicSpellingNote({
    chosenName: key.name,
    alternativeName: key.enharmonic.alternativeName,
    chosenNotes: spellScale(key.tonic, scale),
    alternativeNotes: spellScale(key.enharmonic.alternative, scale),
    kind: 'tonalidad',
    basis: key.enharmonic.basis,
  });
}

/** Mensaje del empate de una tonalidad elegida por la app (Progresiones), o `null` si no empata. */
export function appKeyEnharmonicNote(tonic: PitchName, mode: KeyMode): string | null {
  const scale = findScale(mode === 'major' ? 'ionian' : 'aeolian')!;
  const alternative = enharmonicScaleAlternative(tonic, scale);
  if (!alternative) return null;
  return enharmonicSpellingNote({
    chosenName: keyName(tonic, mode),
    alternativeName: keyName(alternative, mode),
    chosenNotes: spellScale(tonic, scale),
    alternativeNotes: spellScale(alternative, scale),
    kind: 'tonalidad',
    basis: 'app',
  });
}

function chordPcs(chord: ParsedChordSymbol): number[] {
  const pcs = chordPitchClasses(chord.root, chord.quality!);
  return chord.bass ? [...pcs, pitchClassOf(chord.bass)] : pcs;
}

function samePcSet(a: readonly number[], b: readonly number[]): boolean {
  const sa = new Set(a.map(mod12));
  const sb = new Set(b.map(mod12));
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}

interface KeyContext {
  readonly tonic: PitchName;
  readonly spelled: readonly PitchName[];
  readonly mode: KeyMode;
  readonly scalePcs: ReadonlySet<number>;
  readonly degreeLabelByPc: ReadonlyMap<number, string>;
  readonly diatonic: readonly HarmonizedChord[];
  /** V, V7 y vii°7 de la menor armónica (solo en menor). */
  readonly harmonicExtra: readonly HarmonizedChord[];
}

function buildContext(tonic: PitchName, mode: KeyMode): KeyContext {
  const scale = findScale(mode === 'major' ? 'ionian' : 'aeolian')!;
  const spelled = spellScale(tonic, scale);
  const degreeLabelByPc = new Map<number, string>();
  spelled.forEach((p, i) => degreeLabelByPc.set(pitchClassOf(p), scale.degreeLabels[i]!));
  const diatonic = [...harmonizeScale(tonic, scale, 3), ...harmonizeScale(tonic, scale, 4)];
  let harmonicExtra: HarmonizedChord[] = [];
  if (mode === 'minor') {
    const harmonic = findScale('harmonic-minor')!;
    const triads = harmonizeScale(tonic, harmonic, 3);
    const tetrads = harmonizeScale(tonic, harmonic, 4);
    harmonicExtra = [triads[4]!, tetrads[4]!, tetrads[6]!];
  }
  return {
    tonic,
    spelled,
    mode,
    scalePcs: new Set(spelled.map(pitchClassOf)),
    degreeLabelByPc,
    diatonic,
    harmonicExtra,
  };
}

function matches(chord: ParsedChordSymbol, h: HarmonizedChord): boolean {
  return (
    h.quality !== null &&
    pitchClassOf(h.root) === pitchClassOf(chord.root) &&
    samePcSet(chordPitchClasses(h.root, h.quality), chordPitchClasses(chord.root, chord.quality!))
  );
}

function classify(chord: ParsedChordSymbol, ctx: KeyContext): ChordInKey {
  const pcs = chordPcs(chord);
  const symbol = chord.raw;
  if (pcs.every((pc) => ctx.scalePcs.has(pc))) {
    const h = ctx.diatonic.find((d) => matches(chord, d));
    return {
      symbol,
      status: 'diatonic',
      roman: h ? h.roman : null,
      degreeLabel: ctx.degreeLabelByPc.get(pitchClassOf(chord.root)) ?? null,
      ...(h?.harmonicFunction ? { harmonicFunction: h.harmonicFunction } : {}),
    };
  }
  const bassOk = !chord.bass || ctx.scalePcs.has(pitchClassOf(chord.bass)) ||
    ctx.harmonicExtra.some((h) => h.notes.some((n) => pitchClassOf(n) === pitchClassOf(chord.bass!)));
  // El °7 divide la octava en partes iguales: desde cualquiera de sus notas es el mismo acorde, así
  // que en C menor `D°7`, `F°7` y `A♭°7` son el vii°7 (B°7) invertido (auditoría T14).
  const respelled =
    chord.quality!.id === 'dim7'
      ? ctx.harmonicExtra.find(
          (h) =>
            h.quality?.id === 'dim7' &&
            samePcSet(chordPitchClasses(h.root, h.quality), chordPitchClasses(chord.root, chord.quality!))
        )
      : undefined;
  const extra = bassOk
    ? (ctx.harmonicExtra.find((h) => matches(chord, h)) ?? respelled)
    : undefined;
  if (extra) {
    return {
      symbol,
      status: 'harmonic',
      roman: extra.roman,
      degreeLabel: extra.degreeLabel,
      harmonicFunction: 'D',
      ...(matches(chord, extra) ? {} : { sameNotesAs: extra.symbol }),
    };
  }
  return { symbol, status: 'outside', roman: null, degreeLabel: null };
}

function isTonicChord(c: ChordInKey): boolean {
  return c.status !== 'outside' && c.degreeLabel === '1';
}

function isDominantChord(c: ChordInKey): boolean {
  return c.status !== 'outside' && c.roman !== null && /^V(?![I])/.test(c.roman);
}

function evaluate(
  chords: readonly ParsedChordSymbol[],
  tonic: PitchName,
  mode: KeyMode,
  enharmonic: EnharmonicChoice | null = null
): KeyCandidate {
  const ctx = buildContext(tonic, mode);
  const classified = chords.map((c) => classify(c, ctx));
  const first = classified[0]!;
  const last = classified[classified.length - 1]!;
  let hasCadence = false;
  for (let i = 0; i + 1 < classified.length; i++) {
    if (isDominantChord(classified[i]!) && isTonicChord(classified[i + 1]!)) hasCadence = true;
  }
  const relativeMode: KeyMode = mode === 'major' ? 'minor' : 'major';
  // La relativa sale de la misma escala (E♭ menor → G♭ mayor; D♯ menor → F♯ mayor).
  const relativeTonic = ctx.spelled[mode === 'major' ? 5 : 2]!;
  return {
    tonic,
    mode,
    name: keyName(tonic, mode),
    scaleId: mode === 'major' ? 'ionian' : 'aeolian',
    fifths: keyFifths(tonic, mode),
    chords: classified,
    containedCount: classified.filter((c) => c.status !== 'outside').length,
    tonicAtEdge: isTonicChord(first) || isTonicChord(last),
    hasCadence,
    relative: { tonic: relativeTonic, mode: relativeMode, name: keyName(relativeTonic, relativeMode) },
    enharmonic,
  };
}

/**
 * Tonalidades candidatas para la lista de acordes, la mejor primero (Spec 035 §2.3): más acordes
 * contenidos, tónica en el primer o el último acorde, cadencia V → I, menos alteraciones y, a
 * igualdad, la mayor antes que su relativa menor. Vacío con menos de 2 acordes.
 */
export function findKeys(chords: readonly ParsedChordSymbol[]): KeyCandidate[] {
  const usable = chords.filter((c) => c.quality);
  if (usable.length < KEY_FINDER_MIN_CHORDS) return [];
  const out: KeyCandidate[] = [];
  for (const mode of ['major', 'minor'] as const) {
    for (let pc = 0; pc < 12; pc++) {
      const { tonic, enharmonic } = tonicForWritten(usable, pc, mode);
      const candidate = evaluate(usable, tonic, mode, enharmonic);
      if (candidate.containedCount > 0) out.push(candidate);
    }
  }
  const rank = (c: KeyCandidate): number[] => [
    -c.containedCount,
    c.tonicAtEdge ? 0 : 1,
    c.hasCadence ? 0 : 1,
    Math.abs(c.fifths),
    c.mode === 'major' ? 0 : 1,
    pitchClassOf(c.tonic),
  ];
  return out.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i]! - rb[i]!;
    return 0;
  });
}

/**
 * Modos griegos con tónica en la fundamental del primer acorde que contienen todos los acordes
 * de la lista (`Dm7 G7` → D dórico). Vacío con menos de 2 acordes.
 */
export function findModes(chords: readonly ParsedChordSymbol[]): ModeSuggestion[] {
  const usable = chords.filter((c) => c.quality);
  if (usable.length < KEY_FINDER_MIN_CHORDS) return [];
  const root = usable[0]!.root;
  const out: ModeSuggestion[] = [];
  for (const [scaleId, label] of MODE_NAMES) {
    const scale = findScale(scaleId)!;
    const spelled = spellScale(root, scale);
    const pcs = new Set(spelled.map(pitchClassOf));
    if (usable.every((c) => chordPcs(c).every((pc) => pcs.has(pc)))) {
      out.push({ scaleId, root: spelled[0]!, name: `${formatPitchName(spelled[0]!)} ${label}` });
    }
  }
  return out;
}
