// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Armonía de escalas, acordes compatibles, escalas relativas y progresiones modales
 * (Spec 016 §2.3–§2.5). Núcleo 100% puro: cero React, DOM o APIs del navegador.
 */

import {
  DICTIONARY_ROOTS,
  CHORD_QUALITIES,
  chordPitchClasses,
  chordSymbol,
  findQuality,
  findRootIndex,
  simplestSpellings,
  type ChordGroup,
  type ChordQuality,
} from './chords';
import { interval, transpose, type Interval } from './intervals';
import { findScale, spellScale, type ScaleDefinition } from './scales';
import {
  defaultSharpPitchName,
  formatPitchName,
  latinPitchName,
  mod12,
  pitchClassOf,
  spelledToMidi,
  type PitchName,
} from './spelling';

export type HarmonicFunction = 'T' | 'S' | 'D';

export interface HarmonizedChord {
  readonly degreeIndex: number;
  readonly degreeLabel: string;
  readonly root: PitchName;
  /** Raíz más próxima del catálogo del diccionario cuando `root` usa doble alteración. */
  readonly dictionaryRoot: PitchName;
  readonly quality: ChordQuality | null;
  readonly roman: string;
  readonly symbol: string;
  readonly notes: readonly PitchName[];
  readonly harmonicFunction?: HarmonicFunction;
}

export interface CompatibleChord {
  readonly degreeIndex: number;
  readonly degreeLabel: string;
  readonly root: PitchName;
  readonly dictionaryRoot: PitchName;
  readonly quality: ChordQuality;
  readonly symbol: string;
  readonly notes: readonly PitchName[];
}

export interface RelativeScaleEntry {
  readonly scaleId: string;
  readonly root: PitchName;
  readonly rootPc: number;
  readonly label: string;
  readonly isCurrent: boolean;
}

export interface RelativeScalesInfo {
  readonly kind: 'modes' | 'pair' | 'symmetric';
  readonly summary: string;
  readonly entries: readonly RelativeScaleEntry[];
}

export interface ProgressionChord {
  readonly root: PitchName;
  readonly quality: ChordQuality;
  readonly tensions: readonly string[];
  readonly symbol: string;
  readonly roman: string;
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'] as const;
const ORDINALS_ES = ['1.er', '2.º', '3.er', '4.º', '5.º', '6.º', '7.º'] as const;

const TONAL_FUNCTIONS: Readonly<Record<string, readonly HarmonicFunction[]>> = {
  ionian: ['T', 'S', 'T', 'S', 'D', 'T', 'D'],
  aeolian: ['T', 'S', 'T', 'S', 'D', 'S', 'D'],
  'harmonic-minor': ['T', 'S', 'T', 'S', 'D', 'S', 'D'],
  'melodic-minor': ['T', 'S', 'T', 'S', 'D', 'S', 'D'],
};

const COMPATIBLE_GROUP_RANK: Readonly<Record<ChordGroup, number>> = {
  sevenths: 0,
  sixths: 1,
  ninths: 2,
  triads: 3,
  suspended: 4,
  extended: 5,
  altered: 6,
};

function resolveDictionaryRoot(chordRoot: PitchName, quality: ChordQuality | null): PitchName {
  if (findRootIndex(chordRoot) >= 0) return chordRoot;
  const pc = pitchClassOf(chordRoot);
  if (quality) {
    const simplest = simplestSpellings(pc, quality)[0];
    if (simplest) return simplest;
  }
  return DICTIONARY_ROOTS.find((r) => pitchClassOf(r) === pc) ?? defaultSharpPitchName(pc);
}

interface ChordClassification {
  readonly qualityId: string | null;
  readonly roman: string;
  readonly symbol: string;
}

function classifyTriad(
  accPrefix: string,
  degreeIndex: number,
  rootText: string,
  i3: number,
  i5: number
): ChordClassification {
  const upper = ROMAN_UPPER[degreeIndex]!;
  const lower = ROMAN_LOWER[degreeIndex]!;
  const key = `${i3},${i5}`;
  switch (key) {
    case '4,7':
      return { qualityId: 'maj', roman: `${accPrefix}${upper}`, symbol: rootText };
    case '3,7':
      return { qualityId: 'min', roman: `${accPrefix}${lower}`, symbol: `${rootText}m` };
    case '3,6':
      return { qualityId: 'dim', roman: `${accPrefix}${lower}°`, symbol: `${rootText}°` };
    case '4,8':
      return { qualityId: 'aug', roman: `${accPrefix}${upper}+`, symbol: `${rootText}+` };
    case '4,6':
      return { qualityId: null, roman: `${accPrefix}${upper}(♭5)`, symbol: `${rootText}(♭5)` };
    case '2,6':
      return { qualityId: null, roman: `${accPrefix}${lower}°(𝄫3)`, symbol: `${rootText}°(𝄫3)` };
    default:
      return { qualityId: null, roman: `${accPrefix}${upper}`, symbol: rootText };
  }
}

function classifyTetrad(
  accPrefix: string,
  degreeIndex: number,
  rootText: string,
  i3: number,
  i5: number,
  i7: number
): ChordClassification {
  const upper = ROMAN_UPPER[degreeIndex]!;
  const lower = ROMAN_LOWER[degreeIndex]!;
  const key = `${i3},${i5},${i7}`;
  switch (key) {
    case '4,7,11':
      return { qualityId: 'maj7', roman: `${accPrefix}${upper}maj7`, symbol: `${rootText}maj7` };
    case '3,7,10':
      return { qualityId: 'm7', roman: `${accPrefix}${lower}7`, symbol: `${rootText}m7` };
    case '4,7,10':
      return { qualityId: '7', roman: `${accPrefix}${upper}7`, symbol: `${rootText}7` };
    case '3,6,10':
      return { qualityId: 'm7b5', roman: `${accPrefix}${lower}ø7`, symbol: `${rootText}m7♭5` };
    case '3,7,11':
      return {
        qualityId: 'mMaj7',
        roman: `${accPrefix}${lower}(maj7)`,
        symbol: `${rootText}m(maj7)`,
      };
    case '4,8,11':
      return {
        qualityId: 'maj7#5',
        roman: `${accPrefix}${upper}+maj7`,
        symbol: `${rootText}maj7♯5`,
      };
    case '3,6,9':
      return { qualityId: 'dim7', roman: `${accPrefix}${lower}°7`, symbol: `${rootText}°7` };
    case '3,7,9':
      return { qualityId: 'm6', roman: `${accPrefix}${lower}6`, symbol: `${rootText}m6` };
    case '4,6,10':
      return { qualityId: '7b5', roman: `${accPrefix}${upper}7♭5`, symbol: `${rootText}7♭5` };
    case '2,6,9':
      return { qualityId: null, roman: `${accPrefix}${lower}°7(𝄫3)`, symbol: `${rootText}°7(𝄫3)` };
    default:
      return { qualityId: null, roman: `${accPrefix}${upper}7`, symbol: `${rootText}7` };
  }
}

/**
 * Armoniza una escala heptatónica apilando terceras (`d, d+2, d+4[, d+6]`) sobre sus notas
 * escritas por `spellScale` para garantizar ortografía tonal exacta (p. ej. Do locrio → E♭m7).
 */
export function harmonizeScale(
  root: PitchName,
  scale: ScaleDefinition,
  size: 3 | 4
): HarmonizedChord[] {
  if (scale.isArpeggio || scale.intervals.length !== 7) return [];
  const spelled = spellScale(root, scale);
  const fns = TONAL_FUNCTIONS[scale.id];
  const out: HarmonizedChord[] = [];

  for (let d = 0; d < 7; d++) {
    const chordRoot = spelled[d]!;
    const rootText = formatPitchName(chordRoot);
    const notes: PitchName[] =
      size === 3
        ? [chordRoot, spelled[(d + 2) % 7]!, spelled[(d + 4) % 7]!]
        : [chordRoot, spelled[(d + 2) % 7]!, spelled[(d + 4) % 7]!, spelled[(d + 6) % 7]!];

    const i3 = mod12(scale.intervals[(d + 2) % 7]! - scale.intervals[d]!);
    const i5 = mod12(scale.intervals[(d + 4) % 7]! - scale.intervals[d]!);
    const i7 = mod12(scale.intervals[(d + 6) % 7]! - scale.intervals[d]!);
    const accPrefix = scale.degreeLabels[d]!.replace(/\d+$/, '');

    const classified =
      size === 3
        ? classifyTriad(accPrefix, d, rootText, i3, i5)
        : classifyTetrad(accPrefix, d, rootText, i3, i5, i7);

    const quality = classified.qualityId ? (findQuality(classified.qualityId) ?? null) : null;
    out.push({
      degreeIndex: d,
      degreeLabel: scale.degreeLabels[d]!,
      root: chordRoot,
      dictionaryRoot: resolveDictionaryRoot(chordRoot, quality),
      quality,
      roman: classified.roman,
      symbol: classified.symbol,
      notes,
      ...(fns ? { harmonicFunction: fns[d] } : {}),
    });
  }

  return out;
}

/**
 * Acordes del catálogo que tienen fundamental en `degreeIndex` y todas sus notas dentro de la
 * escala, ordenados por preferencia de grupo (séptimas, sextas, novenas, tríadas, sus/quinta…).
 */
export function compatibleChords(
  root: PitchName,
  scale: ScaleDefinition,
  degreeIndex: number,
  limit = 3
): CompatibleChord[] {
  if (
    scale.isArpeggio ||
    scale.id === 'chromatic' ||
    degreeIndex < 0 ||
    degreeIndex >= scale.intervals.length
  ) {
    return [];
  }

  const spelled = spellScale(root, scale);
  const chordRoot = spelled[degreeIndex]!;
  const rootPc = pitchClassOf(chordRoot);
  const scalePcs = new Set(scale.intervals.map((st) => mod12(pitchClassOf(root) + st)));
  const pitchByPc = new Map<number, PitchName>();
  spelled.forEach((p) => {
    const pc = pitchClassOf(p);
    if (!pitchByPc.has(pc)) pitchByPc.set(pc, p);
  });

  const matching = CHORD_QUALITIES.filter((q) =>
    chordPitchClasses(chordRoot, q).every((pc) => scalePcs.has(pc))
  );
  matching.sort((a, b) => COMPATIBLE_GROUP_RANK[a.group] - COMPATIBLE_GROUP_RANK[b.group]);

  return matching.slice(0, limit).map((quality) => ({
    degreeIndex,
    degreeLabel: scale.degreeLabels[degreeIndex]!,
    root: chordRoot,
    dictionaryRoot: resolveDictionaryRoot(chordRoot, quality),
    quality,
    symbol: chordSymbol(chordRoot, quality),
    notes: quality.intervals.map(
      (iv) => pitchByPc.get(mod12(rootPc + iv.semitones)) ?? chordRoot
    ),
  }));
}

interface ModeFamilySpec {
  readonly parentScaleId: string;
  readonly parentTitle: string;
  readonly modes: readonly {
    readonly scaleId: string;
    readonly degree: number;
    readonly shortName: string;
  }[];
}

const MODE_FAMILIES: readonly ModeFamilySpec[] = [
  {
    parentScaleId: 'ionian',
    parentTitle: 'mayor',
    modes: [
      { scaleId: 'ionian', degree: 0, shortName: 'jónico' },
      { scaleId: 'dorian', degree: 1, shortName: 'dórico' },
      { scaleId: 'phrygian', degree: 2, shortName: 'frigio' },
      { scaleId: 'lydian', degree: 3, shortName: 'lidio' },
      { scaleId: 'mixolydian', degree: 4, shortName: 'mixolidio' },
      { scaleId: 'aeolian', degree: 5, shortName: 'eólico' },
      { scaleId: 'locrian', degree: 6, shortName: 'locrio' },
    ],
  },
  {
    parentScaleId: 'harmonic-minor',
    parentTitle: 'menor armónica',
    modes: [
      { scaleId: 'harmonic-minor', degree: 0, shortName: 'menor armónica' },
      { scaleId: 'phrygian-dominant', degree: 4, shortName: 'frigio dominante' },
      { scaleId: 'lydian-sharp2', degree: 5, shortName: 'lidio ♯2' },
      { scaleId: 'ultralocrian-bb7', degree: 6, shortName: 'superlocrio 𝄫7' },
    ],
  },
  {
    parentScaleId: 'melodic-minor',
    parentTitle: 'menor melódica',
    modes: [
      { scaleId: 'melodic-minor', degree: 0, shortName: 'menor melódica' },
      { scaleId: 'dorian-b2', degree: 1, shortName: 'dórico ♭2' },
      { scaleId: 'lydian-augmented', degree: 2, shortName: 'lidio aumentado' },
      { scaleId: 'lydian-dominant', degree: 3, shortName: 'lidio dominante' },
      { scaleId: 'mixolydian-b6', degree: 4, shortName: 'mixolidio ♭6' },
      { scaleId: 'locrian-nat2', degree: 5, shortName: 'locrio ♮2' },
      { scaleId: 'altered', degree: 6, shortName: 'superlocrio / alterada' },
    ],
  },
];

const RELATIVE_PAIRS: Readonly<
  Record<string, { readonly partnerId: string; readonly partnerDegreeIdx: number; readonly selfLabel: string; readonly partnerLabel: string }>
> = {
  'pentatonic-minor': {
    partnerId: 'pentatonic-major',
    partnerDegreeIdx: 1,
    selfLabel: 'menor pentatónica',
    partnerLabel: 'mayor pentatónica',
  },
  'pentatonic-major': {
    partnerId: 'pentatonic-minor',
    partnerDegreeIdx: 4,
    selfLabel: 'mayor pentatónica',
    partnerLabel: 'menor pentatónica',
  },
  'blues-minor': {
    partnerId: 'blues-major',
    partnerDegreeIdx: 1,
    selfLabel: 'blues menor',
    partnerLabel: 'blues mayor',
  },
  'blues-major': {
    partnerId: 'blues-minor',
    partnerDegreeIdx: 5,
    selfLabel: 'blues mayor',
    partnerLabel: 'blues menor',
  },
};

/** Escalas y modos relativos que comparten exactamente las mismas alturas (Spec 016 §2.4). */
export function relativeScales(
  root: PitchName,
  scale: ScaleDefinition
): RelativeScalesInfo | null {
  if (scale.isArpeggio || scale.id === 'chromatic') return null;
  const spelled = spellScale(root, scale);

  for (const family of MODE_FAMILIES) {
    const current = family.modes.find((m) => m.scaleId === scale.id);
    if (!current) continue;
    const parentScale = findScale(family.parentScaleId);
    if (!parentScale) continue;

    const parentRootRaw = spelled[(7 - current.degree) % 7]!;
    const parentSpelled = spellScale(parentRootRaw, parentScale);
    const parentRoot = parentSpelled[0]!;
    const currentRoot = parentSpelled[current.degree]!;

    return {
      kind: 'modes',
      summary: `${latinPitchName(currentRoot)} ${current.shortName} = ${ORDINALS_ES[current.degree]} modo de ${latinPitchName(parentRoot)} ${family.parentTitle}`,
      entries: family.modes.map((m) => {
        const entryRoot = parentSpelled[m.degree]!;
        return {
          scaleId: m.scaleId,
          root: entryRoot,
          rootPc: pitchClassOf(entryRoot),
          label: `${latinPitchName(entryRoot)} ${m.shortName}`,
          isCurrent: m.scaleId === scale.id,
        };
      }),
    };
  }

  const pair = RELATIVE_PAIRS[scale.id];
  if (pair) {
    const partnerRoot = spelled[pair.partnerDegreeIdx]!;
    const selfName = `${latinPitchName(root)} ${pair.selfLabel}`;
    const partnerName = `${latinPitchName(partnerRoot)} ${pair.partnerLabel}`;
    return {
      kind: 'pair',
      summary: `${selfName} = ${partnerName}`,
      entries: [
        {
          scaleId: scale.id,
          root,
          rootPc: pitchClassOf(root),
          label: selfName,
          isCurrent: true,
        },
        {
          scaleId: pair.partnerId,
          root: partnerRoot,
          rootPc: pitchClassOf(partnerRoot),
          label: partnerName,
          isCurrent: false,
        },
      ],
    };
  }

  if (scale.id === 'whole-tone') {
    return {
      kind: 'symmetric',
      summary: 'Tonos enteros: 2 escalas distintas en total; esta es la misma desde cualquiera de sus 6 notas',
      entries: spelled.map((p, i) => ({
        scaleId: scale.id,
        root: p,
        rootPc: pitchClassOf(p),
        label: latinPitchName(p),
        isCurrent: i === 0,
      })),
    };
  }

  if (scale.id === 'diminished-wh' || scale.id === 'diminished-hw') {
    const dimIndices = [0, 2, 4, 6];
    return {
      kind: 'symmetric',
      summary: 'Disminuida: 3 transposiciones distintas en total; esta es la misma desde cualquiera de sus 4 notas equivalentes',
      entries: dimIndices.map((idx, k) => {
        const p = spelled[idx]!;
        return {
          scaleId: scale.id,
          root: p,
          rootPc: pitchClassOf(p),
          label: latinPitchName(p),
          isCurrent: k === 0,
        };
      }),
    };
  }

  return null;
}

function chordAtDegree(
  root: PitchName,
  scale: ScaleDefinition,
  degreeIndex: number,
  size: 3 | 4
): ProgressionChord {
  const list = harmonizeScale(root, scale, size);
  const item = list[degreeIndex]!;
  return {
    root: item.root,
    quality: item.quality ?? findQuality(scale.droneQualityId) ?? findQuality('maj')!,
    tensions: [],
    symbol: item.symbol,
    roman: item.roman,
  };
}

/**
 * Progresión característica del modo para el acompañamiento (Spec 016 §2.5).
 * Siempre comienza en el acorde de la tónica (`index 0`); en las escalas sin progresión fija
 * devuelve un único elemento equivalente al acorde pedal.
 */
export function modalProgression(
  root: PitchName,
  scale: ScaleDefinition
): ProgressionChord[] {
  switch (scale.id) {
    case 'ionian':
      return [0, 3, 4, 0].map((d) => chordAtDegree(root, scale, d, 3));
    case 'dorian':
      return [0, 3].map((d) => chordAtDegree(root, scale, d, 4));
    case 'phrygian':
      return [0, 1].map((d) => chordAtDegree(root, scale, d, 3));
    case 'lydian':
      return [0, 1].map((d) => chordAtDegree(root, scale, d, 3));
    case 'mixolydian':
      return [0, 6].map((d) => chordAtDegree(root, scale, d, 3));
    case 'aeolian':
      return [0, 5, 6].map((d) => chordAtDegree(root, scale, d, 3));
    case 'locrian':
      return [0, 1].map((d) => chordAtDegree(root, scale, d, 4));
    case 'harmonic-minor':
      return [
        chordAtDegree(root, scale, 0, 3),
        chordAtDegree(root, scale, 3, 3),
        chordAtDegree(root, scale, 4, 4),
      ];
    case 'melodic-minor':
      return [0, 3].map((d) => chordAtDegree(root, scale, d, 4));
    case 'phrygian-dominant':
      return [0, 1].map((d) => chordAtDegree(root, scale, d, 3));
    case 'pentatonic-minor':
    case 'blues-minor': {
      const m7 = findQuality('m7')!;
      const ivRoot = transpose(root, interval('4'));
      return [
        { root, quality: m7, tensions: [], symbol: chordSymbol(root, m7), roman: 'i7' },
        { root: ivRoot, quality: m7, tensions: [], symbol: chordSymbol(ivRoot, m7), roman: 'iv7' },
      ];
    }
    case 'pentatonic-major':
    case 'blues-major': {
      const maj = findQuality('maj')!;
      const ivRoot = transpose(root, interval('4'));
      return [
        { root, quality: maj, tensions: [], symbol: chordSymbol(root, maj), roman: 'I' },
        { root: ivRoot, quality: maj, tensions: [], symbol: chordSymbol(ivRoot, maj), roman: 'IV' },
      ];
    }
    default: {
      const q = findQuality(scale.droneQualityId) ?? findQuality('maj')!;
      return [
        {
          root,
          quality: q,
          tensions: scale.droneTensions,
          symbol: chordSymbol(root, q),
          roman: scale.degreeLabels[0] ?? 'I',
        },
      ];
    }
  }
}

/**
 * Alturas MIDI ascendentes en registro medio de guitarra para rasguear un acorde con el motor de
 * tonos de referencia (fundamental grave en octava 2–3 y notas restantes ordenadas hacia arriba).
 */
export function chordStrumMidis(
  root: PitchName,
  intervals: readonly Interval[],
  fallbackPitches?: readonly PitchName[]
): number[] {
  const bass = spelledToMidi({ ...root, octave: 3 });
  const baseMidi = bass >= 48 ? bass - 12 : bass; // E2..D♯3
  if (intervals.length > 0) {
    const raw = intervals.map((iv) => baseMidi + iv.semitones);
    const out: number[] = [];
    for (let i = 0; i < raw.length; i++) {
      let m = raw[i]!;
      while (i > 0 && m <= out[i - 1]!) m += 12;
      out.push(m);
    }
    return out;
  }

  const out: number[] = [baseMidi];
  const rest = fallbackPitches?.slice(1) ?? [];
  for (const p of rest) {
    let m = 48 + pitchClassOf(p);
    while (m <= out[out.length - 1]!) m += 12;
    out.push(m);
  }
  return out;
}
