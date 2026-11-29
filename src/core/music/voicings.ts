// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generador de digitaciones (voicings) para instrumentos de cuerda (Specs 003 y 018). Núcleo 100% puro.
 *
 * Reglas (todas verificadas por tests):
 * 1. Toda nota que suena sobre la más grave pertenece al acorde.
 * 2. Están todas las notas imprescindibles del acorde (salvo las omitibles por tipo).
 * 3. Nota más grave = fundamental por defecto, o el bajo indicado en `options.bass`.
 * 4. Tocabilidad: trastes pisados dentro de una ventana de `span` trastes; cuerdas al aire solo
 *    en la primera ventana (trastes 1–4); ≤ 4 dedos contando una cejilla; ≤ 1 cuerda muda entre
 *    la más grave y la más aguda que suenan; al menos `minStrings` cuerdas sonando.
 * 5. Orden (Spec 018 §2.4): primero las formas abiertas reales (con cuerdas al aire, trastes
 *    pisados en 1–3 y sin cuerdas agudas apagadas), luego por posición y puntaje.
 */

import {
  chordPitchClasses,
  omittablePitchClasses,
  requiredPitchClasses,
  type ChordQuality,
} from './chords';
import { mod12, pitchClassOf, type PitchName } from './spelling';
import { tuningMidis as midisForTuning, type TuningDefinition } from './tunings';

export interface Barre {
  readonly fret: number;
  /** Índices de cuerda (0 = la más grave). */
  readonly fromString: number;
  readonly toString: number;
}

export type VoicingZone = 'all' | 'open' | '1-5' | '5-9' | '9-12' | '12+';

export const VOICING_ZONE_ORDER: readonly VoicingZone[] = [
  'all',
  'open',
  '1-5',
  '5-9',
  '9-12',
  '12+',
];

export const VOICING_ZONE_LABELS: Readonly<Record<VoicingZone, string>> = {
  all: 'Todas',
  open: 'Abiertas',
  '1-5': 'Trastes 1–5',
  '5-9': '5–9',
  '9-12': '9–12',
  '12+': '12 y más',
};

export interface Voicing {
  /** Traste por cuerda, de la más grave a la más aguda; null = cuerda muda, 0 = al aire. */
  readonly frets: readonly (number | null)[];
  /** MIDI de cada cuerda que suena (null si está muda). */
  readonly midis: readonly (number | null)[];
  /** 0 = forma abierta real (cuerdas al aire, trastes 1–3, sin agudas apagadas); si no, traste pisado más bajo. */
  readonly position: number;
  readonly barre: Barre | null;
  readonly fingers: number;
  readonly omittedDegrees: readonly number[];
  readonly omitsFifth: boolean;
  readonly score: number;
}

export interface VoicingOptions {
  readonly maxFret?: number;
  readonly span?: number;
  readonly minStrings?: number;
  readonly perPosition?: number;
  readonly maxResults?: number;
  readonly bass?: PitchName | number;
  readonly zone?: VoicingZone;
}

export function matchesVoicingZone(v: Voicing, zone: VoicingZone): boolean {
  switch (zone) {
    case 'open':
      return v.position === 0;
    case '1-5':
      return v.position >= 1 && v.position <= 5;
    case '5-9':
      return v.position >= 5 && v.position <= 9;
    case '9-12':
      return v.position >= 9 && v.position <= 12;
    case '12+':
      return v.position >= 12;
    default:
      return true;
  }
}

const STANDARD_GUITAR6_DIFFS: readonly number[] = [5, 5, 5, 4, 5];

function isStandardGuitar6Midis(midis: readonly number[]): boolean {
  if (midis.length !== 6) return false;
  return STANDARD_GUITAR6_DIFFS.every((diff, i) => midis[i + 1]! - midis[i]! === diff);
}

/**
 * Etiqueta de forma movible («forma de Mi», «forma de La», etc.) para formas sin cuerdas al aire
 * en guitarra de 6 cuerdas estándar o estándar transportada (Spec 018 §2.6).
 */
export function movableShapeName(
  voicing: Voicing,
  tuning: readonly number[] | TuningDefinition,
  root?: PitchName | number
): string | null {
  const midis = Array.isArray(tuning) ? tuning : midisForTuning(tuning as TuningDefinition);
  if (!isStandardGuitar6Midis(midis)) return null;
  if (voicing.frets.some((f) => f === 0)) return null;

  const fretted = voicing.frets.filter((f): f is number => f !== null && f > 0);
  if (fretted.length === 0) return null;
  const minFret = Math.min(...fretted);

  const rootPc =
    root === undefined ? null : typeof root === 'number' ? mod12(root) : pitchClassOf(root);

  let rootString = -1;
  if (rootPc !== null) {
    for (let i = 0; i < voicing.midis.length; i++) {
      const m = voicing.midis[i];
      if (m !== null && m !== undefined && mod12(m) === rootPc) {
        rootString = i;
        break;
      }
    }
  }
  if (rootString < 0) {
    rootString = voicing.frets.findIndex((f) => f !== null && f > 0);
  }
  if (rootString < 0) return null;

  const rootFret = voicing.frets[rootString];
  if (rootFret === null || rootFret === undefined || rootFret <= 0) return null;
  const diff = rootFret - minFret;

  if (rootString === 0) return diff === 0 ? 'forma de Mi' : 'forma de Sol';
  if (rootString === 1) return diff === 0 ? 'forma de La' : 'forma de Do';
  if (rootString === 2) return diff <= 1 ? 'forma de Re' : 'forma de Mi';
  return null;
}

const DEFAULTS = {
  maxFret: 15,
  span: 4,
  perPosition: 2,
  maxResults: 12,
} as const;

export const MAX_FINGERS = 4;

/** Dedos necesarios y cejilla (si la hay) para una combinación de trastes. */
export function fingering(frets: readonly (number | null)[]): {
  fingers: number;
  barre: Barre | null;
} {
  const fretted = frets
    .map((f, i) => ({ f, i }))
    .filter((x): x is { f: number; i: number } => x.f !== null && x.f > 0);
  if (fretted.length === 0) return { fingers: 0, barre: null };

  const minFret = Math.min(...fretted.map((x) => x.f));
  const atMin = fretted.filter((x) => x.f === minFret).map((x) => x.i);
  if (atMin.length >= 2) {
    const from = atMin[0]!;
    const to = atMin[atMin.length - 1]!;
    let valid = true;
    for (let i = from; i <= to; i++) {
      const f = frets[i];
      // Bajo la cejilla no puede haber cuerdas al aire ni mudas.
      if (f === null || f === undefined || f < minFret) {
        valid = false;
        break;
      }
    }
    if (valid) {
      const above = fretted.filter((x) => x.f > minFret).length;
      return {
        fingers: 1 + above,
        barre: { fret: minFret, fromString: from, toString: to },
      };
    }
  }
  return { fingers: fretted.length, barre: null };
}

/** Cifrado tipo tablatura de grave a agudo: 'x32010' o, con trastes ≥ 10, 'x-10-12-12-11-10'. */
export function voicingTab(frets: readonly (number | null)[]): string {
  const tokens = frets.map((f) => (f === null ? 'x' : String(f)));
  return frets.some((f) => f !== null && f >= 10)
    ? tokens.join('-')
    : tokens.join('');
}

function minStringsFor(q: ChordQuality, stringCount: number): number {
  if (q.intervals.length <= 2) return 2;
  return Math.min(4, stringCount);
}

/**
 * Genera digitaciones del acorde en la afinación dada (`tuningMidis` de grave a agudo),
 * ordenadas por forma abierta real primero y luego por posición y puntaje (Spec 018 §2.4–§2.6).
 */
export function generateVoicings(
  tuningMidis: readonly number[],
  root: PitchName,
  q: ChordQuality,
  options: VoicingOptions = {}
): Voicing[] {
  const maxFret = options.maxFret ?? DEFAULTS.maxFret;
  const span = options.span ?? DEFAULTS.span;
  const perPosition = options.perPosition ?? DEFAULTS.perPosition;
  const maxResults = options.maxResults ?? DEFAULTS.maxResults;
  const minStrings = options.minStrings ?? minStringsFor(q, tuningMidis.length);
  const zone = options.zone ?? 'all';

  const chordPcs = new Set(chordPitchClasses(root, q));
  const required = requiredPitchClasses(root, q);
  const rootPc = pitchClassOf(root);
  const bassPc =
    options.bass === undefined
      ? rootPc
      : typeof options.bass === 'number'
        ? mod12(options.bass)
        : pitchClassOf(options.bass);
  const hasAlternateBass = bassPc !== rootPc;
  const omittable = omittablePitchClasses(root, q);
  const n = tuningMidis.length;

  const found = new Map<string, Voicing>();
  const frets: (number | null)[] = Array.from({ length: n }, () => null);

  const evaluate = () => {
    let sounding = 0;
    let first = -1;
    let last = -1;
    const pcs = new Set<number>();
    for (let i = 0; i < n; i++) {
      const f = frets[i];
      if (f === null || f === undefined) continue;
      const pc = mod12(tuningMidis[i]! + f);
      if (first < 0) {
        if (pc !== bassPc) return;
        first = i;
      } else if (!chordPcs.has(pc)) {
        return;
      }
      sounding++;
      last = i;
      pcs.add(pc);
    }
    if (sounding < minStrings) return;
    for (const pc of required) {
      if (!pcs.has(pc)) return;
    }
    let gaps = 0;
    let gapIndex = -1;
    for (let i = first; i <= last; i++) {
      if (frets[i] === null) {
        gaps++;
        gapIndex = i;
      }
    }
    if (gaps > 1) return;

    const { fingers, barre } = fingering(frets);
    if (fingers > MAX_FINGERS) return;

    const key = frets.map((f) => (f === null ? 'x' : f)).join(',');
    if (found.has(key)) return;

    const hasOpen = frets.some((f) => f === 0);
    const frettedValues = frets.filter((f): f is number => f !== null && f > 0);
    const minFret = frettedValues.length > 0 ? Math.min(...frettedValues) : 0;
    const maxFretUsed = frettedValues.length > 0 ? Math.max(...frettedValues) : 0;

    // Forma abierta con los trastes mínimos divididos por 3+ cuerdas al aire/mudas (p. ej. Bb x10331):
    // en posición fundamental se trata como cejilla desplazada/incómoda antes que verdadera abierta.
    let minFretFirst = n;
    let minFretLast = -1;
    let minFretCount = 0;
    if (minFret > 0) {
      for (let i = 0; i < n; i++) {
        if (frets[i] === minFret) {
          minFretCount++;
          if (i < minFretFirst) minFretFirst = i;
          if (i > minFretLast) minFretLast = i;
        }
      }
    }
    const splitMinBarre =
      minFret > 0 && minFretCount >= 2 && barre === null && minFretLast - minFretFirst >= 3;
    const mutedTreble = n - 1 - last;
    const isTrueOpen =
      hasOpen && maxFretUsed <= 3 && mutedTreble === 0 && !(splitMinBarre && !hasAlternateBass);
    const position = isTrueOpen ? 0 : minFret;

    const muted = n - sounding;
    const omittedDegrees = omittable.filter((o) => !pcs.has(o.pc)).map((o) => o.degree);
    const omitsFifth = omittedDegrees.includes(5);
    const fretSum = frettedValues.reduce((a, b) => a + b, 0);
    const gapPenalty = gaps === 0 ? 0 : gapIndex === first + 1 ? 2.5 : 4.5;
    const treblePenalty = mutedTreble > 0 ? mutedTreble * (hasAlternateBass ? 1.5 : 1.0) : 0;
    const splitPenalty = splitMinBarre && !hasAlternateBass ? 1.5 : 0;
    const score =
      muted * 2 +
      gapPenalty +
      omittedDegrees.length * 3 +
      fingers * 0.5 +
      fretSum * 0.01 +
      treblePenalty +
      splitPenalty;

    found.set(key, {
      frets: [...frets],
      midis: frets.map((f, i) => (f === null ? null : tuningMidis[i]! + f)),
      position,
      barre,
      fingers,
      omittedDegrees,
      omitsFifth,
      score,
    });
  };

  for (let start = 1; start + span - 1 <= maxFret; start++) {
    const allowOpen = start === 1;
    const optionsPerString: (number | null)[][] = tuningMidis.map((open) => {
      const opts: (number | null)[] = [null];
      const openPc = mod12(open);
      if (allowOpen && (chordPcs.has(openPc) || (hasAlternateBass && openPc === bassPc))) {
        opts.push(0);
      }
      for (let f = start; f < start + span; f++) {
        const pc = mod12(open + f);
        if (chordPcs.has(pc) || (hasAlternateBass && pc === bassPc)) opts.push(f);
      }
      return opts;
    });

    const dfs = (stringIndex: number) => {
      if (stringIndex === n) {
        evaluate();
        return;
      }
      for (const option of optionsPerString[stringIndex]!) {
        frets[stringIndex] = option;
        dfs(stringIndex + 1);
      }
      frets[stringIndex] = null;
    };
    dfs(0);
  }

  const byPosition = new Map<number, Voicing[]>();
  for (const v of found.values()) {
    if (!matchesVoicingZone(v, zone)) continue;
    const list = byPosition.get(v.position) ?? [];
    list.push(v);
    byPosition.set(v.position, list);
  }

  const result: Voicing[] = [];
  for (const position of [...byPosition.keys()].sort((a, b) => a - b)) {
    const list = byPosition.get(position)!.sort((a, b) => a.score - b.score);
    result.push(...list.slice(0, perPosition));
  }
  return result.slice(0, maxResults);
}

/** Todas las digitaciones válidas sin recortar (para tests y análisis). */
export function generateAllVoicings(
  tuningMidis: readonly number[],
  root: PitchName,
  q: ChordQuality,
  options: Omit<VoicingOptions, 'perPosition' | 'maxResults'> = {}
): Voicing[] {
  return generateVoicings(tuningMidis, root, q, {
    ...options,
    perPosition: Number.POSITIVE_INFINITY,
    maxResults: Number.POSITIVE_INFINITY,
  });
}
