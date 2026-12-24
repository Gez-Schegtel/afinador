// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Parser de cifrados complejos, notación jazz/Real Book y constructor de acordes (Spec 045).
 * Núcleo 100 % puro: separa listas sin romper paréntesis, interpreta guion menor (`G#-`),
 * símbolos (`Δ`, `ø`, `o`), paréntesis (`Amaj7(#11)`, `C7(b9,b13)`) y compone intervalos sobre
 * las 45 calidades base de `CHORD_QUALITIES`.
 */

import {
  CHORD_QUALITIES,
  chordPitchClasses,
  findQuality,
  spellChord,
  type ChordQuality,
} from './chords';
import { interval, type Interval } from './intervals';
import {
  defaultSharpPitchName,
  formatPitchName,
  pitchClassOf,
  type PitchName,
} from './spelling';

export type BuilderAlteration = 'b5' | '#5' | 'b9' | '9' | '#9' | '11' | '#11' | 'b13' | '13';
export type ChordModifier = BuilderAlteration | 'b6' | 'maj7' | 'no3' | 'no5';

export interface BuilderAlterationSpec {
  readonly id: BuilderAlteration;
  readonly label: string;
  readonly nameEs: string;
}

export const BUILDER_ALTERATIONS: readonly BuilderAlterationSpec[] = [
  { id: 'b5', label: '♭5', nameEs: 'quinta disminuida' },
  { id: '#5', label: '♯5', nameEs: 'quinta aumentada' },
  { id: 'b9', label: '♭9', nameEs: 'novena menor' },
  { id: '9', label: '9', nameEs: 'novena' },
  { id: '#9', label: '♯9', nameEs: 'novena aumentada' },
  { id: '11', label: '11', nameEs: 'oncena' },
  { id: '#11', label: '♯11', nameEs: 'oncena aumentada' },
  { id: 'b13', label: '♭13', nameEs: 'trecena menor' },
  { id: '13', label: '13', nameEs: 'trecena' },
];

const ALTERATION_ORDER = new Map<BuilderAlteration, number>(
  BUILDER_ALTERATIONS.map((a, i) => [a.id, i])
);

const INCOMPATIBLE_ALTERATIONS: Readonly<Record<BuilderAlteration, readonly BuilderAlteration[]>> = {
  b5: ['#5'],
  '#5': ['b5'],
  b9: ['9'],
  '9': ['b9', '#9'],
  '#9': ['9'],
  '11': ['#11'],
  '#11': ['11'],
  b13: ['13'],
  '13': ['b13'],
};

const MODIFIER_META: Readonly<
  Record<ChordModifier, { readonly pretty: string; readonly nameEs: string; readonly altered: boolean }>
> = {
  b5: { pretty: '♭5', nameEs: 'quinta disminuida', altered: true },
  '#5': { pretty: '♯5', nameEs: 'quinta aumentada', altered: true },
  b6: { pretty: '♭6', nameEs: 'sexta menor', altered: true },
  b9: { pretty: '♭9', nameEs: 'novena menor', altered: true },
  '9': { pretty: '9', nameEs: 'novena', altered: false },
  '#9': { pretty: '♯9', nameEs: 'novena aumentada', altered: true },
  '11': { pretty: '11', nameEs: 'oncena', altered: false },
  '#11': { pretty: '♯11', nameEs: 'oncena aumentada', altered: true },
  b13: { pretty: '♭13', nameEs: 'trecena menor', altered: true },
  '13': { pretty: '13', nameEs: 'trecena', altered: false },
  maj7: { pretty: 'maj7', nameEs: 'séptima mayor', altered: false },
  no3: { pretty: 'no3', nameEs: 'sin tercera', altered: false },
  no5: { pretty: 'no5', nameEs: 'sin quinta', altered: false },
};

const MODIFIER_ORDER = new Map<ChordModifier, number>([
  ['maj7', 0],
  ['b5', 1],
  ['#5', 2],
  ['no3', 3],
  ['no5', 4],
  ['b6', 5],
  ['b9', 6],
  ['9', 7],
  ['#9', 8],
  ['11', 9],
  ['#11', 10],
  ['b13', 11],
  ['13', 12],
]);

/**
 * Separa una lista de cifrados por espacios, comas (y `|` opcional) ignorando separadores
 * dentro de paréntesis, para no partir cifrados como `C7(b9,b13)` o `G7(b9, #11)`.
 */
export function tokenizeChordList(text: string, allowPipe = false): string[] {
  const tokens: string[] = [];
  let current = '';
  let depth = 0;

  for (const ch of text) {
    if (ch === '(') {
      depth++;
      current += ch;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      current += ch;
      continue;
    }
    const isSeparator = depth === 0 && (/\s/.test(ch) || ch === ',' || (allowPipe && ch === '|'));
    if (isSeparator) {
      const trimmed = current.trim();
      if (trimmed) tokens.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }

  const tail = current.trim();
  if (tail) tokens.push(tail);
  return tokens;
}

/** Alterna una alteración del constructor resolviendo incompatibilidades (p. ej. `♭5` vs `♯5`). */
export function toggleBuilderAlteration(
  current: readonly BuilderAlteration[],
  next: BuilderAlteration
): BuilderAlteration[] {
  if (current.includes(next)) {
    return current.filter((a) => a !== next);
  }
  const blocked = new Set(INCOMPATIBLE_ALTERATIONS[next]);
  const updated = current.filter((a) => !blocked.has(a));
  updated.push(next);
  return updated.sort((a, b) => (ALTERATION_ORDER.get(a) ?? 99) - (ALTERATION_ORDER.get(b) ?? 99));
}

/** Indica si una alteración del constructor ya está incluida en la calidad base elegida. */
export function isAlterationInQuality(q: ChordQuality, alt: BuilderAlteration): boolean {
  const target = interval(alt);
  return q.intervals.some((iv) => iv.degree === target.degree && iv.semitones === target.semitones);
}

function intervalKey(intervals: readonly Interval[]): string {
  return [...intervals]
    .sort((a, b) => a.semitones - b.semitones || a.degree - b.degree)
    .map((iv) => `${iv.degree}:${iv.semitones}`)
    .join(',');
}

const CANONICAL_BY_INTERVALS: ReadonlyMap<string, ChordQuality> = (() => {
  const map = new Map<string, ChordQuality>();
  for (const q of CHORD_QUALITIES) {
    const key = intervalKey(q.intervals);
    if (!map.has(key)) map.set(key, q);
  }
  return map;
})();

function dedupeAndSortIntervals(list: readonly Interval[]): Interval[] {
  const seen = new Set<string>();
  const out: Interval[] = [];
  for (const iv of list) {
    const k = `${iv.degree}:${iv.semitones}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(iv);
    }
  }
  return out.sort((a, b) => a.semitones - b.semitones || a.degree - b.degree);
}

/** Aplica modificadores sobre una calidad base, devolviendo calidad canónica o compuesta. */
export function applyChordModifiers(
  base: ChordQuality,
  mods: readonly ChordModifier[]
): ChordQuality {
  if (mods.length === 0) return base;

  let list = [...base.intervals];
  const replaceOrPush = (target: Interval) => {
    const idx = list.findIndex((iv) => iv.degree === target.degree);
    if (idx >= 0) list[idx] = target;
    else list.push(target);
  };

  // Solo se reemplaza la quinta justa: `7(b5,#5)` y `7b5(#5)` llevan las dos quintas alteradas.
  let fifthAltered = base.intervals.some((iv) => iv.degree === 5 && iv.semitones !== 7);
  for (const mod of mods) {
    switch (mod) {
      case 'b5':
      case '#5':
        if (fifthAltered) list.push(interval(mod));
        else replaceOrPush(interval(mod));
        fifthAltered = true;
        break;
      case 'b6':
      case '11':
      case '#11':
      case 'b13':
      case '13':
        replaceOrPush(interval(mod));
        break;
      case 'maj7':
        replaceOrPush(interval('7'));
        break;
      case 'b9':
      case '#9':
        list = list.filter((iv) => !(iv.degree === 9 && iv.semitones === 14));
        list.push(interval(mod));
        break;
      case '9':
        list = list.filter((iv) => iv.degree !== 9);
        list.push(interval('9'));
        break;
      case 'no3':
        list = list.filter((iv) => iv.degree !== 3);
        break;
      case 'no5':
        list = list.filter((iv) => iv.degree !== 5);
        break;
    }
  }

  const intervals = dedupeAndSortIntervals(list);
  const canonical = CANONICAL_BY_INTERVALS.get(intervalKey(intervals));
  if (canonical) return canonical;

  const uniqueMods = [...new Set(mods)].sort(
    (a, b) => (MODIFIER_ORDER.get(a) ?? 99) - (MODIFIER_ORDER.get(b) ?? 99)
  );
  const prettyMods = uniqueMods.map((m) => MODIFIER_META[m].pretty);
  const nameParts = uniqueMods.map((m) => MODIFIER_META[m].nameEs);
  const hasAltered = uniqueMods.some((m) => MODIFIER_META[m].altered);
  const hasPerfectFifth = intervals.some((iv) => iv.degree === 5 && iv.semitones === 7);
  const hasNaturalNinth = intervals.some((iv) => iv.degree === 9 && iv.semitones === 14);
  const hasUpperTension = intervals.some((iv) => iv.degree === 11 || iv.degree === 13);
  const omittable: number[] = [];
  // Sin su 5.ª, `Cm(♭6)` pasaría a ser un A♭ mayor.
  const hasFlatSixth = intervals.some((iv) => iv.degree === 6 && iv.semitones === 8);
  if (hasPerfectFifth && !hasFlatSixth && intervals.length >= 4) omittable.push(5);
  if (hasNaturalNinth && hasUpperTension) omittable.push(9);

  return {
    id: `custom:${base.id}:${uniqueMods.join(',')}`,
    symbol: `${base.symbol}(${prettyMods.join(',')})`,
    altSymbols: [],
    nameEs: `${base.nameEs} (${nameParts.join(', ')})`,
    group: hasAltered ? 'altered' : 'extended',
    intervals,
    omittable,
  };
}

/**
 * Deja una sola forma de escribir mayor y menor: la `M` sola es **mayor** (`CM7` = `Cmaj7`) y la `m`
 * sola, menor. `Maj`/`MAJ`/`ma` y `Min`/`MIN`/`mi` valen igual con cualquier mayúscula, y el resto
 * (`SUS4`, `Dim7`, `ADD9`) se pasa a minúscula. Después de esto, `m` siempre es menor.
 */
function canonicalizeCase(suffix: string): string {
  return suffix
    .replace(/maj|min|dim|omit|ma(?![a-z])|mi(?![a-z])|m/gi, (t) => {
      if (t === 'M') return 'maj';
      const lower = t.toLowerCase();
      if (lower === 'ma') return 'maj';
      return lower === 'mi' ? 'min' : lower;
    })
    .replace(/[A-Z]/g, (c) => c.toLowerCase());
}

function normalizeSymbolAlias(q: string): string {
  return canonicalizeCase(q)
    .trim()
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/−/g, '-')
    .replace(/Δ/g, 'maj')
    .replace(/°/g, 'dim')
    .replace(/ø/g, 'm7b5');
}

function matchExactCatalogQuality(rawSuffix: string): ChordQuality | null {
  const norm = normalizeSymbolAlias(rawSuffix);
  for (const q of CHORD_QUALITIES) {
    if (normalizeSymbolAlias(q.symbol) === norm) return q;
    if (q.altSymbols.some((alt) => normalizeSymbolAlias(alt) === norm)) return q;
  }
  return null;
}

/** Prefijos sobre el sufijo ya normalizado por `canonicalizeCase` (`m` = menor, `maj` = mayor). */
const BASE_PREFIX_RULES: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly qualityId: string;
  /** Notas que el cifrado suma a esa base cuando no hay un tipo del catálogo que las lleve. */
  readonly implied?: readonly ChordModifier[];
}> = [
  { pattern: /^(?:m|min|-)(?:\(maj9\)|Δ9|maj9)/, qualityId: 'mMaj9' },
  { pattern: /^(?:m|min|-)(?:\(maj7\)|Δ7?|maj7)/, qualityId: 'mMaj7' },
  // El paréntesis se come solo si cierra ahí: en `m7(b5,b9)` las dos alteraciones van juntas.
  { pattern: /^(?:m|min|-)7(?:b5|\(b5\))|^ø7?/, qualityId: 'm7b5' },
  { pattern: /^(?:dim|°)7|^o7/, qualityId: 'dim7' },
  { pattern: /^(?:dim|°)|^o(?!mit)/, qualityId: 'dim' },
  { pattern: /^(?:\+|aug)maj7|^(?:maj7|Δ7?)#5/, qualityId: 'maj7#5' },
  { pattern: /^(?:\+|aug)7|^7#5/, qualityId: '7#5' },
  { pattern: /^(?:aug|\+)/, qualityId: 'aug' },
  { pattern: /^13sus4?/, qualityId: '13sus4' },
  { pattern: /^9sus4?/, qualityId: '9sus4' },
  { pattern: /^7sus2/, qualityId: '7sus2' },
  { pattern: /^7sus4?/, qualityId: '7sus4' },
  { pattern: /^sus2/, qualityId: 'sus2' },
  { pattern: /^sus4?/, qualityId: 'sus4' },
  { pattern: /^(?:m|min|-)6\/?9/, qualityId: 'm6/9' },
  { pattern: /^(?:maj)?6\/?9/, qualityId: '6/9' },
  { pattern: /^(?:m|min|-)13/, qualityId: 'm13' },
  { pattern: /^(?:m|min|-)11/, qualityId: 'm11' },
  { pattern: /^(?:m|min|-)9/, qualityId: 'm9' },
  { pattern: /^(?:m|min|-)7/, qualityId: 'm7' },
  { pattern: /^(?:m|min|-)6/, qualityId: 'm6' },
  { pattern: /^(?:maj|Δ)13/, qualityId: 'maj13' },
  { pattern: /^(?:maj|Δ)11/, qualityId: 'maj9', implied: ['11'] },
  { pattern: /^(?:maj|Δ)9/, qualityId: 'maj9' },
  { pattern: /^(?:maj7|Δ7?|7maj)/, qualityId: 'maj7' },
  { pattern: /^13/, qualityId: '13' },
  { pattern: /^11/, qualityId: '9sus4' },
  { pattern: /^9/, qualityId: '9' },
  { pattern: /^7alt/, qualityId: '7#5#9' },
  { pattern: /^7/, qualityId: '7' },
  { pattern: /^(?:maj)?6/, qualityId: '6' },
  { pattern: /^min|^m(?!aj)|^-/, qualityId: 'min' },
  { pattern: /^5/, qualityId: '5' },
  { pattern: /^maj/, qualityId: 'maj' },
];

const PAREN_MOD_PATTERN =
  /^(?:add(?<add>b6|b9|#9|#11|b13|9|11|13|2|4)|(?:no|omit)(?<omit>3|5)|(?<maj7>maj7|Δ7|Δ)|(?<alt>b5|#5|b6|b9|#9|#11|b13|9|11|13))/i;
const BARE_MOD_PATTERN =
  /^(?:add(?<add>b6|b9|#9|#11|b13|9|11|13|2|4)|(?:no|omit)(?<omit>3|5)|(?<alt>b5|#5|b6|b9|#9|#11|b13))/i;

function mapTokenToModifier(m: RegExpExecArray): ChordModifier {
  const g = m.groups!;
  if (g.add) {
    const raw = g.add.toLowerCase();
    if (raw === '2') return '9';
    if (raw === '4') return '11';
    return raw as ChordModifier;
  }
  if (g.omit) {
    return g.omit === '3' ? 'no3' : 'no5';
  }
  if (g.maj7) return 'maj7';
  return g.alt!.toLowerCase() as ChordModifier;
}

function parseModifierStream(chunk: string, insideParens: boolean): ChordModifier[] | null {
  const pattern = insideParens ? PAREN_MOD_PATTERN : BARE_MOD_PATTERN;
  const out: ChordModifier[] = [];
  let rest = chunk.trim();
  while (rest.length > 0) {
    const match = pattern.exec(rest);
    if (!match) return null;
    out.push(mapTokenToModifier(match));
    rest = rest.slice(match[0].length).trim();
  }
  return out;
}

function parseModifiersRemainder(remainder: string): ChordModifier[] | null {
  const out: ChordModifier[] = [];
  let i = 0;
  while (i < remainder.length) {
    if (remainder[i] === '(') {
      const closeIdx = remainder.indexOf(')', i + 1);
      if (closeIdx < 0) return null;
      const inner = remainder.slice(i + 1, closeIdx).trim();
      if (!inner) return null;
      const parts = inner.split(/[,/]/);
      for (const rawPart of parts) {
        const part = rawPart.trim();
        if (!part) return null;
        for (const sub of part.split(/\s+/)) {
          const mods = parseModifierStream(sub, true);
          if (!mods || mods.length === 0) return null;
          out.push(...mods);
        }
      }
      i = closeIdx + 1;
      continue;
    }

    const nextParen = remainder.indexOf('(', i);
    const slice = (nextParen >= 0 ? remainder.slice(i, nextParen) : remainder.slice(i)).trim();
    if (slice.length > 0) {
      const mods = parseModifierStream(slice, false);
      if (!mods || mods.length === 0) return null;
      out.push(...mods);
    }
    i = nextParen >= 0 ? nextParen : remainder.length;
  }
  return out;
}

function hasBalancedParens(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

/**
 * Interpreta el sufijo de un cifrado: primero contra los 45 tipos canónicos, y luego mediante
 * normalización jazz (`-`, `Δ`, `ø`, `o`, paréntesis) y composición libre de alteraciones.
 */
export function parseComplexChordQuality(rawSuffix: string): ChordQuality | null {
  const exact = matchExactCatalogQuality(rawSuffix);
  if (exact) return exact;

  const trimmed = rawSuffix.trim();
  if (!trimmed) return null;
  if (!hasBalancedParens(trimmed)) return null;
  if (!/^[A-Za-z0-9#b+\-/,()\s°øΔ♯♭−]*$/.test(trimmed)) return null;

  const normalized = canonicalizeCase(trimmed)
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/−/g, '-');

  let baseQualityId = 'maj';
  let remainder = normalized;
  let matchedPrefix = false;
  let implied: readonly ChordModifier[] = [];

  for (const rule of BASE_PREFIX_RULES) {
    const m = rule.pattern.exec(normalized);
    if (m) {
      baseQualityId = rule.qualityId;
      remainder = normalized.slice(m[0].length).trim();
      matchedPrefix = true;
      implied = rule.implied ?? [];
      break;
    }
  }

  const base = findQuality(baseQualityId);
  if (!base) return null;

  if (remainder.length === 0) {
    return matchedPrefix ? applyChordModifiers(base, implied) : null;
  }

  const mods = parseModifiersRemainder(remainder);
  if (!mods || mods.length === 0) return null;

  return applyChordModifiers(base, [...implied, ...mods]);
}

/** Deletrea las notas de un acorde sin lanzar error ante combinaciones extremas de alteraciones. */
export function safeSpellChord(root: PitchName, q: ChordQuality): PitchName[] {
  try {
    return spellChord(root, q);
  } catch {
    return chordPitchClasses(root, q).map((pc) => defaultSharpPitchName(pc));
  }
}

export interface BuiltChord {
  readonly symbol: string;
  readonly quality: ChordQuality;
  readonly notes: readonly PitchName[];
}

/**
 * Construye el cifrado final y sus notas a partir de los controles del constructor de acordes,
 * garantizando un cifrado limpio que `parseChordSymbol` vuelve a reconocer.
 */
export function buildChordFromPicker(
  root: PitchName,
  base: ChordQuality,
  alterations: readonly BuilderAlteration[],
  bass: PitchName | null
): BuiltChord {
  const extra = alterations.filter((alt) => !isAlterationInQuality(base, alt));
  const quality = applyChordModifiers(base, extra);
  const baseText = `${formatPitchName(root)}${base.symbol}`;
  const altText = extra.length > 0 ? `(${extra.map((a) => MODIFIER_META[a].pretty).join(',')})` : '';
  const bassText =
    bass && pitchClassOf(bass) !== pitchClassOf(root) ? `/${formatPitchName(bass)}` : '';
  return {
    symbol: `${baseText}${altText}${bassText}`,
    quality,
    notes: safeSpellChord(root, quality),
  };
}
