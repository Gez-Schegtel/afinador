// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Compases configurables, acentos por pulso, subdivisiones, herramientas de práctica y línea de
 * tiempo sin deriva (Spec 017, amplía Spec 004). Núcleo 100% puro.
 *
 * Teoría (§2.1):
 * - Denominador 2: simple en blanca (𝅗𝅥).
 * - Denominador 4: simple en negra (♩).
 * - Denominador 8, numerador múltiplo de 3: compuesto en negra con puntillo (♩.), o corchea (♪)
 *   si `countSmallUnit` está activo.
 * - Denominador 8, resto: irregular / amalgama en corchea (♪).
 * - Denominador 16, numerador múltiplo de 3: compuesto en corchea con puntillo (♪.), o semicorchea
 *   si `countSmallUnit` está activo.
 * - Denominador 16, resto: irregular en semicorchea (𝅘𝅥𝅯).
 */

export const MIN_BPM = 30;
export const MAX_BPM = 300;
export const MIN_NUMERATOR = 1;
export const MAX_NUMERATOR = 32;
export const VALID_DENOMINATORS = [2, 4, 8, 16] as const;

export const MIN_VOLUME = 0;
export const MAX_VOLUME = 100;
export const DEFAULT_VOLUME = 80;

export const MIN_TRAINER_STEP = 1;
export const MAX_TRAINER_STEP = 20;
export const MIN_TRAINER_BARS = 1;
export const MAX_TRAINER_BARS = 16;

export const MIN_GAP_BARS = 1;
export const MAX_GAP_BARS = 8;

const MAX_SIMPLE_GROUPINGS = 64;

export type MeterDenominator = (typeof VALID_DENOMINATORS)[number];
export type MeterKind = 'simple' | 'compound' | 'irregular';
export type BeatUnit =
  | 'half'
  | 'quarter'
  | 'dotted-quarter'
  | 'eighth'
  | 'dotted-eighth'
  | 'sixteenth';

/** Acento configurable de cada pulso del compás (Spec 017 §2.3). */
export type PulseAccent = 'strong' | 'group' | 'normal' | 'mute';

/** Cuatro niveles sonoros del motor (Spec 017 §2.5). */
export type ClickKind = 'accent' | 'group' | 'beat' | 'subdivision';

export type SubdivisionMode = 'none' | 'eighths' | 'triplets' | 'sixteenths' | 'sextuplets';
export type MetronomeSound = 'classic' | 'wood' | 'cowbell' | 'beep';

export interface MeterSpec {
  readonly numerator: number;
  readonly denominator: MeterDenominator;
  readonly grouping: readonly number[];
  readonly countSmallUnit: boolean;
}

export interface MeterClassification {
  readonly kind: MeterKind;
  readonly beatUnit: BeatUnit;
  readonly description: string;
}

export type CustomGroupingResult =
  | { readonly ok: true; readonly grouping: number[] }
  | { readonly ok: false; readonly error: string };

export interface TrainerConfig {
  readonly enabled: boolean;
  readonly from: number;
  readonly to: number;
  readonly step: number;
  readonly everyBars: number;
}

export interface GapConfig {
  readonly enabled: boolean;
  readonly playBars: number;
  readonly muteBars: number;
}

export interface MetronomeSettings {
  readonly v: 2;
  readonly bpm: number;
  readonly numerator: number;
  readonly denominator: MeterDenominator;
  readonly grouping: readonly number[];
  readonly accents: readonly PulseAccent[];
  readonly countSmallUnit: boolean;
  readonly subdivision: SubdivisionMode;
  readonly sound: MetronomeSound;
  readonly volume: number;
  readonly trainer: TrainerConfig;
  readonly gap: GapConfig;
}

export const BEAT_UNIT_SYMBOLS: Readonly<Record<BeatUnit, string>> = {
  half: '𝅗𝅥',
  quarter: '♩',
  'dotted-quarter': '♩.',
  eighth: '♪',
  'dotted-eighth': '♪.',
  sixteenth: '𝅘𝅥𝅯',
};

export const BEAT_UNIT_NAMES: Readonly<Record<BeatUnit, string>> = {
  half: 'blanca',
  quarter: 'negra',
  'dotted-quarter': 'negra con puntillo',
  eighth: 'corchea',
  'dotted-eighth': 'corchea con puntillo',
  sixteenth: 'semicorchea',
};

/** Plural correcto para «N … por minuto» (la alteración del plural va en el sustantivo). */
export const BEAT_UNIT_PLURALS: Readonly<Record<BeatUnit, string>> = {
  half: 'blancas',
  quarter: 'negras',
  'dotted-quarter': 'negras con puntillo',
  eighth: 'corcheas',
  'dotted-eighth': 'corcheas con puntillo',
  sixteenth: 'semicorcheas',
};

export const PULSE_ACCENT_LABELS: Readonly<Record<PulseAccent, string>> = {
  strong: 'fuerte',
  group: 'fuerte suave',
  normal: 'normal',
  mute: 'silencio',
};

export const SOUND_LABELS: Readonly<Record<MetronomeSound, string>> = {
  classic: 'Clásico',
  wood: 'Madera',
  cowbell: 'Cencerro',
  beep: 'Pitido',
};

export const TAP_TEMPO_RESET_MS = 2000;
export const TAP_TEMPO_MAX_INTERVALS = 4;

export interface TapTempoState {
  readonly timestamps: readonly number[];
  readonly bpm: number | null;
}

export const INITIAL_TAP_TEMPO: TapTempoState = {
  timestamps: [],
  bpm: null,
};

/** Accesos rápidos de compás (Spec 017 §2.7). */
export const QUICK_METERS: readonly {
  readonly numerator: number;
  readonly denominator: MeterDenominator;
}[] = [
  { numerator: 2, denominator: 4 },
  { numerator: 3, denominator: 4 },
  { numerator: 4, denominator: 4 },
  { numerator: 5, denominator: 4 },
  { numerator: 6, denominator: 4 },
  { numerator: 7, denominator: 4 },
  { numerator: 3, denominator: 8 },
  { numerator: 6, denominator: 8 },
  { numerator: 7, denominator: 8 },
  { numerator: 9, denominator: 8 },
  { numerator: 12, denominator: 8 },
];

export type LegacyMeterId = '2/4' | '3/4' | '4/4' | '5/4' | '6/8' | '9/8' | '12/8' | '5/8' | '7/8';

export interface LegacyV1Meter {
  readonly id: LegacyMeterId;
  readonly numerator: number;
  readonly denominator: MeterDenominator;
  readonly kind: MeterKind;
  readonly beatUnit: BeatUnit;
  readonly description: string;
  readonly groupings: readonly (readonly number[])[];
}

/** Los 9 compases históricos de Spec 004, usados para migración v1 → v2 sin pérdida. */
export const LEGACY_V1_METERS: readonly LegacyV1Meter[] = [
  { id: '2/4', numerator: 2, denominator: 4, kind: 'simple', beatUnit: 'quarter', description: 'Simple binario', groupings: [[1, 1]] },
  { id: '3/4', numerator: 3, denominator: 4, kind: 'simple', beatUnit: 'quarter', description: 'Simple ternario', groupings: [[1, 1, 1]] },
  { id: '4/4', numerator: 4, denominator: 4, kind: 'simple', beatUnit: 'quarter', description: 'Simple cuaternario', groupings: [[1, 1, 1, 1]] },
  { id: '5/4', numerator: 5, denominator: 4, kind: 'simple', beatUnit: 'quarter', description: 'Simple de 5 tiempos', groupings: [[1, 1, 1, 1, 1]] },
  { id: '6/8', numerator: 6, denominator: 8, kind: 'compound', beatUnit: 'dotted-quarter', description: 'Compuesto binario', groupings: [[3, 3]] },
  { id: '9/8', numerator: 9, denominator: 8, kind: 'compound', beatUnit: 'dotted-quarter', description: 'Compuesto ternario', groupings: [[3, 3, 3]] },
  { id: '12/8', numerator: 12, denominator: 8, kind: 'compound', beatUnit: 'dotted-quarter', description: 'Compuesto cuaternario', groupings: [[3, 3, 3, 3]] },
  { id: '5/8', numerator: 5, denominator: 8, kind: 'irregular', beatUnit: 'eighth', description: 'Irregular (amalgama)', groupings: [[2, 3], [3, 2]] },
  { id: '7/8', numerator: 7, denominator: 8, kind: 'irregular', beatUnit: 'eighth', description: 'Irregular (amalgama)', groupings: [[2, 2, 3], [2, 3, 2], [3, 2, 2]] },
];

export const DEFAULT_TRAINER_CONFIG: TrainerConfig = {
  enabled: false,
  from: 80,
  to: 120,
  step: 5,
  everyBars: 4,
};

export const DEFAULT_GAP_CONFIG: GapConfig = {
  enabled: false,
  playBars: 2,
  muteBars: 1,
};

export const DEFAULT_METRONOME_SETTINGS: MetronomeSettings = {
  v: 2,
  bpm: 100,
  numerator: 4,
  denominator: 4,
  grouping: [],
  accents: ['strong', 'normal', 'normal', 'normal'],
  countSmallUnit: false,
  subdivision: 'none',
  sound: 'classic',
  volume: DEFAULT_VOLUME,
  trainer: DEFAULT_TRAINER_CONFIG,
  gap: DEFAULT_GAP_CONFIG,
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampBpm(bpm: number): number {
  return clampInt(bpm, MIN_BPM, MAX_BPM, 100);
}

export function clampNumerator(numerator: number): number {
  return clampInt(numerator, MIN_NUMERATOR, MAX_NUMERATOR, 4);
}

export function clampVolume(volume: number): number {
  return clampInt(volume, MIN_VOLUME, MAX_VOLUME, DEFAULT_VOLUME);
}

export function isValidDenominator(value: unknown): value is MeterDenominator {
  return value === 2 || value === 4 || value === 8 || value === 16;
}

export function formatGrouping(grouping: readonly number[]): string {
  return grouping.join('+');
}

export function formatMeterId(numerator: number, denominator: MeterDenominator): string {
  return `${numerator}/${denominator}`;
}

function simpleDescription(numerator: number): string {
  if (numerator === 1) return 'Simple unitario';
  if (numerator === 2) return 'Simple binario';
  if (numerator === 3) return 'Simple ternario';
  if (numerator === 4) return 'Simple cuaternario';
  return `Simple de ${numerator} tiempos`;
}

function compoundDescription(pulses: number): string {
  if (pulses === 1) return 'Compuesto unitario';
  if (pulses === 2) return 'Compuesto binario';
  if (pulses === 3) return 'Compuesto ternario';
  if (pulses === 4) return 'Compuesto cuaternario';
  return `Compuesto de ${pulses} pulsos`;
}

/** Deduce tipo, figura del pulso y descripción a partir de numerador y denominador (Spec 017 §2.1). */
export function classifyMeter(
  numerator: number,
  denominator: MeterDenominator,
  countSmallUnit = false
): MeterClassification {
  const n = clampNumerator(numerator);
  if (denominator === 2) {
    return { kind: 'simple', beatUnit: 'half', description: simpleDescription(n) };
  }
  if (denominator === 4) {
    return { kind: 'simple', beatUnit: 'quarter', description: simpleDescription(n) };
  }
  if (denominator === 8) {
    if (n % 3 === 0) {
      return {
        kind: 'compound',
        beatUnit: countSmallUnit ? 'eighth' : 'dotted-quarter',
        description: compoundDescription(n / 3),
      };
    }
    return {
      kind: 'irregular',
      beatUnit: 'eighth',
      description: 'Irregular (amalgama)',
    };
  }
  // Denominador 16
  if (n % 3 === 0) {
    return {
      kind: 'compound',
      beatUnit: countSmallUnit ? 'sixteenth' : 'dotted-eighth',
      description: compoundDescription(n / 3),
    };
  }
  return {
    kind: 'irregular',
    beatUnit: 'sixteenth',
    description: 'Irregular (amalgama)',
  };
}

/**
 * Genera particiones ordenadas de `total` con exactamente `groupCount` sumandos en `parts`,
 * en orden lexicográfico ascendente, respetando el tope `limit`.
 */
function orderedPartitions(
  total: number,
  groupCount: number,
  parts: readonly number[],
  minPart: number,
  maxPart: number,
  out: number[][],
  current: number[],
  limit = Infinity
): void {
  if (out.length >= limit) return;
  const remainingGroups = groupCount - current.length;
  if (remainingGroups === 0) {
    if (total === 0) out.push([...current]);
    return;
  }
  for (const part of parts) {
    const nextTotal = total - part;
    const nextGroups = remainingGroups - 1;
    if (nextTotal < minPart * nextGroups || nextTotal > maxPart * nextGroups) {
      continue;
    }
    current.push(part);
    orderedPartitions(nextTotal, groupCount, parts, minPart, maxPart, out, current, limit);
    current.pop();
    if (out.length >= limit) return;
  }
}

/**
 * Genera las agrupaciones válidas de un compás (Spec 017 §2.2):
 * - Irregulares: todas las particiones ordenadas en 2 y 3, por cantidad de grupos y lexicográficamente.
 * - Simples: preajustes en 2, 3 y 4 que suman el numerador (vacío para 1–3).
 * - Compuestos: única agrupación fija de pulsos de 3.
 */
export function groupingsFor(
  numerator: number,
  denominator: MeterDenominator
): readonly (readonly number[])[] {
  if (!Number.isFinite(numerator) || numerator < MIN_NUMERATOR || numerator > MAX_NUMERATOR) {
    return [];
  }
  const n = Math.round(numerator);
  const { kind } = classifyMeter(n, denominator);

  if (kind === 'compound') {
    return [Array.from({ length: n / 3 }, () => 3)];
  }

  if (kind === 'irregular') {
    if (n === 1) return [[1]];
    if (n === 2) return [[2]];
    if (n === 4) return [[2, 2]];
    const out: number[][] = [];
    const minK = Math.ceil(n / 3);
    const maxK = Math.floor(n / 2);
    for (let k = minK; k <= maxK; k++) {
      orderedPartitions(n, k, [2, 3], 2, 3, out, []);
    }
    return out;
  }

  // Simple: agrupaciones en {2, 3, 4} con al menos 2 grupos.
  if (n < 4) return [];
  const out: number[][] = [];
  const minK = Math.max(2, Math.ceil(n / 4));
  const maxK = Math.floor(n / 2);
  for (let k = minK; k <= maxK; k++) {
    orderedPartitions(n, k, [2, 3, 4], 2, 4, out, [], MAX_SIMPLE_GROUPINGS);
    if (out.length >= MAX_SIMPLE_GROUPINGS) break;
  }
  return out;
}

/** Valida una agrupación escrita manualmente, p. ej. «3+3+2+3» (grupos de 1 a 4 sumando `numerator`). */
export function validateCustomGrouping(
  text: string,
  numerator: number
): CustomGroupingResult {
  const n = clampNumerator(numerator);
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'Ingresá al menos un grupo separado por + (p. ej. 3+3+2+3).' };
  }
  const tokens = trimmed.split('+').map((part) => part.trim());
  const grouping: number[] = [];
  for (const token of tokens) {
    if (!/^\d+$/.test(token)) {
      return { ok: false, error: 'Usá números enteros del 1 al 4 separados por +.' };
    }
    const val = Number.parseInt(token, 10);
    if (val < 1 || val > 4) {
      return { ok: false, error: 'Cada grupo debe valer entre 1 y 4.' };
    }
    grouping.push(val);
  }
  const sum = grouping.reduce((acc, v) => acc + v, 0);
  if (sum !== n) {
    return {
      ok: false,
      error: `La suma (${sum}) debe coincidir con el numerador (${n}).`,
    };
  }
  return { ok: true, grouping };
}

/** Cantidad de pulsos visibles/configurables de un compás según su modo. */
export function pulseCountFor(spec: MeterSpec): number {
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);
  if (kind === 'simple') return clampNumerator(spec.numerator);
  if (spec.countSmallUnit) return clampNumerator(spec.numerator);
  if (kind === 'compound') return Math.max(1, Math.round(spec.numerator / 3));
  return Math.max(1, spec.grouping.length);
}

/**
 * Acentos por defecto para una especificación de compás (Spec 017 §2.3):
 * - Primer pulso siempre `'strong'`.
 * - En simples con agrupación elegida (o modo `countSmallUnit`), el inicio de cada grupo posterior
 *   recibe `'group'` (fuerte suave) para hacer audible la estructura interna (p. ej. 7/4 = 4+3).
 * - En irregulares estándar, cada número de `grouping` ya es un pulso propio: primero `'strong'`, resto `'normal'`.
 */
export function defaultAccentsFor(spec: MeterSpec): PulseAccent[] {
  const count = pulseCountFor(spec);
  const accents: PulseAccent[] = Array.from({ length: count }, (_, idx) =>
    idx === 0 ? 'strong' : 'normal'
  );
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);

  if (kind === 'simple' && spec.grouping.length > 0) {
    let cursor = 0;
    spec.grouping.forEach((len, gIdx) => {
      if (gIdx > 0 && cursor < count) {
        accents[cursor] = 'group';
      }
      cursor += len;
    });
  } else if (spec.countSmallUnit && spec.grouping.length > 0) {
    let cursor = 0;
    spec.grouping.forEach((len, gIdx) => {
      if (gIdx > 0 && cursor < count) {
        accents[cursor] = 'group';
      }
      cursor += len;
    });
  }

  return accents;
}

/** Modos de subdivisión disponibles según tipo de compás y conteo en unidad pequeña (§2.4). */
export function subdivisionOptionsFor(spec: MeterSpec): readonly SubdivisionMode[] {
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);
  if (kind === 'simple') {
    return ['none', 'eighths', 'triplets', 'sixteenths', 'sextuplets'];
  }
  if (spec.countSmallUnit) {
    return ['none', 'sixteenths'];
  }
  return ['none', 'eighths'];
}

export function subdivisionLabel(
  mode: SubdivisionMode,
  denominator: MeterDenominator
): string {
  switch (mode) {
    case 'none':
      return 'Ninguna';
    case 'eighths':
      return denominator === 16 ? 'Semicorcheas' : 'Corcheas';
    case 'triplets':
      return 'Tresillos';
    case 'sixteenths':
      return 'Semicorcheas';
    case 'sextuplets':
      return 'Seisillos';
  }
}

/** Rotación al tocar un LED-botón: fuerte → normal → silencio → fuerte (Spec 017 §2.3). */
export function cyclePulseAccent(current: PulseAccent): PulseAccent {
  if (current === 'strong' || current === 'group') return 'normal';
  if (current === 'normal') return 'mute';
  return 'strong';
}

/**
 * Registra un toque de Tap tempo en milisegundos (Spec 017 §2.5):
 * promedia los últimos 4 intervalos, reinicia si pasaron más de 2 s y recorta a 30–300 BPM.
 */
export function recordTap(state: TapTempoState, nowMs: number): TapTempoState {
  if (!Number.isFinite(nowMs)) return state;
  const last = state.timestamps[state.timestamps.length - 1];
  if (last === undefined || nowMs - last > TAP_TEMPO_RESET_MS || nowMs <= last) {
    return { timestamps: [nowMs], bpm: null };
  }
  const timestamps = [...state.timestamps, nowMs].slice(-(TAP_TEMPO_MAX_INTERVALS + 1));
  const avgIntervalMs =
    (timestamps[timestamps.length - 1]! - timestamps[0]!) / (timestamps.length - 1);
  return {
    timestamps,
    bpm: clampBpm(60000 / avgIntervalMs),
  };
}

export function meterSpecFromSettings(settings: MetronomeSettings): MeterSpec {
  return {
    numerator: settings.numerator,
    denominator: settings.denominator,
    grouping: settings.grouping,
    countSmallUnit: settings.countSmallUnit,
  };
}

const SIMPLE_SUBDIVISION_FACTOR: Readonly<Record<SubdivisionMode, number>> = {
  none: 1,
  eighths: 2,
  triplets: 3,
  sixteenths: 4,
  sextuplets: 6,
};

/**
 * Duración en segundos de la UNIDAD mínima de la línea de tiempo:
 * - Simple sin subdivisión: negra o blanca (`60 / bpm`). Con subdivisión de N por pulso: `60 / (N · bpm)`.
 * - Compuesto estándar: negra/corchea con puntillo dividida en 3 (`60 / (3 · bpm)`).
 * - Irregular estándar: la unidad pequeña del denominador (`60 / bpm`).
 * - Compuesto o irregular en `countSmallUnit`: `60 / bpm` (o `/ (2 · bpm)` con semicorcheas).
 */
export function unitSeconds(
  spec: MeterSpec,
  bpm: number,
  subdivision: SubdivisionMode = 'none'
): number {
  const b = clampBpm(bpm);
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);
  if (kind === 'simple') {
    const factor = SIMPLE_SUBDIVISION_FACTOR[subdivision] ?? 1;
    return 60 / (factor * b);
  }
  if (spec.countSmallUnit) {
    const factor = subdivision === 'sixteenths' ? 2 : 1;
    return 60 / (factor * b);
  }
  if (kind === 'compound') {
    return 60 / (3 * b);
  }
  return 60 / b;
}

function isValidSound(value: unknown): value is MetronomeSound {
  return value === 'classic' || value === 'wood' || value === 'cowbell' || value === 'beep';
}

function isValidPulseAccent(value: unknown): value is PulseAccent {
  return value === 'strong' || value === 'group' || value === 'normal' || value === 'mute';
}

function isValidSubdivision(value: unknown): value is SubdivisionMode {
  return (
    value === 'none' ||
    value === 'eighths' ||
    value === 'triplets' ||
    value === 'sixteenths' ||
    value === 'sextuplets'
  );
}

function normalizeGroupingForSpec(
  rawGrouping: unknown,
  numerator: number,
  denominator: MeterDenominator
): readonly number[] {
  const { kind } = classifyMeter(numerator, denominator);
  if (kind === 'compound') {
    return Array.from({ length: numerator / 3 }, () => 3);
  }
  const isValidCustom =
    Array.isArray(rawGrouping) &&
    rawGrouping.length > 0 &&
    rawGrouping.every((g) => typeof g === 'number' && Number.isInteger(g) && g >= 1 && g <= 4) &&
    rawGrouping.reduce((a: number, b: number) => a + b, 0) === numerator;

  if (kind === 'simple') {
    if (
      isValidCustom &&
      rawGrouping.length >= 2 &&
      !rawGrouping.every((g) => g === 1)
    ) {
      return [...rawGrouping];
    }
    return [];
  }

  // Irregular: debe cubrir todo el numerador en grupos válidos (si no, toma la 1ª agrupación estándar)
  if (isValidCustom) {
    return [...rawGrouping];
  }
  return [...(groupingsFor(numerator, denominator)[0] ?? [numerator])];
}

function normalizeTrainer(raw: unknown): TrainerConfig {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const from = clampBpm(typeof obj.from === 'number' ? obj.from : DEFAULT_TRAINER_CONFIG.from);
  const rawTo = clampBpm(typeof obj.to === 'number' ? obj.to : DEFAULT_TRAINER_CONFIG.to);
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_TRAINER_CONFIG.enabled,
    from,
    to: Math.max(from, rawTo),
    step: clampInt(obj.step, MIN_TRAINER_STEP, MAX_TRAINER_STEP, DEFAULT_TRAINER_CONFIG.step),
    everyBars: clampInt(
      obj.everyBars,
      MIN_TRAINER_BARS,
      MAX_TRAINER_BARS,
      DEFAULT_TRAINER_CONFIG.everyBars
    ),
  };
}

function normalizeGap(raw: unknown): GapConfig {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_GAP_CONFIG.enabled,
    playBars: clampInt(obj.playBars, MIN_GAP_BARS, MAX_GAP_BARS, DEFAULT_GAP_CONFIG.playBars),
    muteBars: clampInt(obj.muteBars, MIN_GAP_BARS, MAX_GAP_BARS, DEFAULT_GAP_CONFIG.muteBars),
  };
}

function migrateV1Settings(obj: Record<string, unknown>): MetronomeSettings {
  const legacy = LEGACY_V1_METERS.find((m) => m.id === obj.meterId) ?? LEGACY_V1_METERS[2]!; // 4/4 fallback
  const groupingIndex =
    typeof obj.groupingIndex === 'number' &&
    Number.isInteger(obj.groupingIndex) &&
    obj.groupingIndex >= 0 &&
    obj.groupingIndex < legacy.groupings.length
      ? obj.groupingIndex
      : 0;

  const numerator = legacy.numerator;
  const denominator = legacy.denominator;
  const grouping =
    legacy.kind === 'simple' ? [] : [...legacy.groupings[groupingIndex]!];
  const pulseCount = legacy.kind === 'simple' ? numerator : grouping.length;
  const accentFirst = typeof obj.accentFirst === 'boolean' ? obj.accentFirst : true;
  const accents: PulseAccent[] = Array.from({ length: pulseCount }, (_, idx) =>
    idx === 0 && accentFirst ? 'strong' : 'normal'
  );
  // En v1 los simples ignoraban `subdivision`; migrarlo a `'none'` preserva el sonido exacto.
  const v1Sub = typeof obj.subdivision === 'boolean' ? obj.subdivision : true;
  const subdivision: SubdivisionMode =
    legacy.kind !== 'simple' && v1Sub ? 'eighths' : 'none';

  return {
    ...DEFAULT_METRONOME_SETTINGS,
    bpm: typeof obj.bpm === 'number' ? clampBpm(obj.bpm) : DEFAULT_METRONOME_SETTINGS.bpm,
    numerator,
    denominator,
    grouping,
    accents,
    subdivision,
  };
}

/** Valida preferencias persistidas v2 y migra automáticamente el formato v1 sin pérdida de sonido. */
export function resolveMetronomeSettings(raw: unknown): MetronomeSettings {
  if (typeof raw !== 'object' || raw === null) {
    return DEFAULT_METRONOME_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  if (obj.v !== 2 && 'meterId' in obj) {
    return migrateV1Settings(obj);
  }

  const numerator = clampNumerator(
    typeof obj.numerator === 'number' ? obj.numerator : DEFAULT_METRONOME_SETTINGS.numerator
  );
  const denominator: MeterDenominator = isValidDenominator(obj.denominator)
    ? obj.denominator
    : DEFAULT_METRONOME_SETTINGS.denominator;
  const { kind } = classifyMeter(numerator, denominator);
  const countSmallUnit =
    kind !== 'simple' && typeof obj.countSmallUnit === 'boolean' ? obj.countSmallUnit : false;
  const grouping = normalizeGroupingForSpec(obj.grouping, numerator, denominator);

  const spec: MeterSpec = { numerator, denominator, grouping, countSmallUnit };
  const expectedPulses = pulseCountFor(spec);
  const fallbackAccents = defaultAccentsFor(spec);
  const accents: readonly PulseAccent[] =
    Array.isArray(obj.accents) &&
    obj.accents.length === expectedPulses &&
    obj.accents.every(isValidPulseAccent)
      ? [...obj.accents]
      : fallbackAccents;

  const allowedSubs = subdivisionOptionsFor(spec);
  const subdivision: SubdivisionMode =
    isValidSubdivision(obj.subdivision) && allowedSubs.includes(obj.subdivision)
      ? obj.subdivision
      : allowedSubs[0]!;

  return {
    v: 2,
    bpm: typeof obj.bpm === 'number' ? clampBpm(obj.bpm) : DEFAULT_METRONOME_SETTINGS.bpm,
    numerator,
    denominator,
    grouping,
    accents,
    countSmallUnit,
    subdivision,
    sound: isValidSound(obj.sound) ? obj.sound : DEFAULT_METRONOME_SETTINGS.sound,
    volume: typeof obj.volume === 'number' ? clampVolume(obj.volume) : DEFAULT_VOLUME,
    trainer: normalizeTrainer(obj.trainer),
    gap: normalizeGap(obj.gap),
  };
}

/** Construye una configuración coherente al elegir un compás nuevo (acceso rápido o entrada libre). */
export function applyMeterSelection(
  current: MetronomeSettings,
  numerator: number,
  denominator: MeterDenominator,
  options: { readonly countSmallUnit?: boolean; readonly keepSubdivision?: boolean } = {}
): MetronomeSettings {
  const num = clampNumerator(numerator);
  const countSmallUnit = options.countSmallUnit ?? false;
  const grouping = normalizeGroupingForSpec(undefined, num, denominator);
  const spec: MeterSpec = { numerator: num, denominator, grouping, countSmallUnit };
  const accents = defaultAccentsFor(spec);
  const allowedSubs = subdivisionOptionsFor(spec);
  const subdivision =
    options.keepSubdivision && allowedSubs.includes(current.subdivision)
      ? current.subdivision
      : 'none';

  return {
    ...current,
    numerator: num,
    denominator,
    grouping,
    countSmallUnit,
    accents,
    subdivision,
  };
}

export interface BarSlot {
  /** Posición dentro del compás, en unidades. */
  readonly unit: number;
  /** Índice del pulso al que pertenece. */
  readonly pulseIndex: number;
  /** True en la primera unidad de cada pulso. */
  readonly isPulseStart: boolean;
  /** null = no suena (pulso en silencio o subdivisión desactivada). */
  readonly kind: ClickKind | null;
  /** True si genera evento visual para los LEDs (incluye pulsos en silencio). */
  readonly visual: boolean;
}

export interface BarPattern {
  readonly unitsPerBar: number;
  readonly pulseLengths: readonly number[];
  readonly slots: readonly BarSlot[];
}

function accentToClickKind(accent: PulseAccent): ClickKind | null {
  if (accent === 'strong') return 'accent';
  if (accent === 'group') return 'group';
  if (accent === 'normal') return 'beat';
  return null;
}

/** Construye el patrón rítmico y visual de un compás según la configuración v2 (Spec 017 §2.3–2.4). */
export function buildBarPattern(settings: MetronomeSettings): BarPattern {
  const spec = meterSpecFromSettings(settings);
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);
  const pulseCount = pulseCountFor(spec);

  let pulseLengths: number[];
  if (kind === 'simple') {
    const subLen = SIMPLE_SUBDIVISION_FACTOR[settings.subdivision] ?? 1;
    pulseLengths = Array.from({ length: pulseCount }, () => subLen);
  } else if (spec.countSmallUnit) {
    const subLen = settings.subdivision === 'sixteenths' ? 2 : 1;
    pulseLengths = Array.from({ length: pulseCount }, () => subLen);
  } else if (kind === 'compound') {
    pulseLengths = Array.from({ length: pulseCount }, () => 3);
  } else {
    pulseLengths = [...spec.grouping];
  }

  const subdivide = settings.subdivision !== 'none';
  const slots: BarSlot[] = [];
  let unit = 0;

  pulseLengths.forEach((length, pulseIndex) => {
    const accent = settings.accents[pulseIndex] ?? (pulseIndex === 0 ? 'strong' : 'normal');
    const pulseKind = accentToClickKind(accent);
    const pulseMuted = accent === 'mute';

    for (let i = 0; i < length; i++) {
      if (i === 0) {
        slots.push({
          unit,
          pulseIndex,
          isPulseStart: true,
          kind: pulseKind,
          visual: true,
        });
      } else {
        const subAudible = !pulseMuted && subdivide;
        slots.push({
          unit,
          pulseIndex,
          isPulseStart: false,
          kind: subAudible ? 'subdivision' : null,
          visual: subAudible,
        });
      }
      unit++;
    }
  });

  return { unitsPerBar: unit, pulseLengths, slots };
}

/** Devuelve el BPM efectivo para el compás `barIndex` (0-indexado) considerando el entrenador. */
export function bpmForBar(settings: MetronomeSettings, barIndex: number): number {
  if (!settings.trainer.enabled) return clampBpm(settings.bpm);
  const { from, to, step, everyBars } = settings.trainer;
  const stage = Math.floor(Math.max(0, barIndex) / Math.max(1, everyBars));
  const raw = Math.min(to, from + stage * step);
  return clampBpm(raw);
}

/** Indica si el compás `barIndex` (0-indexado) es mudo según `gap` («suena N, calla M»). */
export function isBarMuted(gap: GapConfig, barIndex: number): boolean {
  if (!gap.enabled) return false;
  const playBars = Math.max(1, gap.playBars);
  const muteBars = Math.max(1, gap.muteBars);
  const cycle = playBars + muteBars;
  return (Math.max(0, barIndex) % cycle) >= playBars;
}

export interface ScheduledClick {
  readonly time: number;
  readonly kind: ClickKind | null;
  readonly audible: boolean;
  readonly barIndex: number;
  readonly unitInBar: number;
  readonly pulseIndex: number;
  readonly isPulseStart: boolean;
  readonly bpm: number;
  readonly barMuted: boolean;
}

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameTrainer(a: TrainerConfig, b: TrainerConfig): boolean {
  return (
    a.enabled === b.enabled &&
    a.from === b.from &&
    a.to === b.to &&
    a.step === b.step &&
    a.everyBars === b.everyBars
  );
}

function sameGap(a: GapConfig, b: GapConfig): boolean {
  return a.enabled === b.enabled && a.playBars === b.playBars && a.muteBars === b.muteBars;
}

/**
 * Línea de tiempo sin deriva (Spec 004 + Spec 017):
 * El instante de la unidad `u` es `segmentStart + (u − segmentUnit) · unitDuration`.
 * Los cambios de subida progresiva de tempo y de compases mudos ocurren exactos en el límite
 * de compás; cambiar timbre, volumen o acentos no interrumpe el compás en curso.
 */
export class MetronomeTimeline {
  private settings: MetronomeSettings;
  private spec: MeterSpec;
  private pattern: BarPattern;
  private currentBpm: number;
  private unitDuration: number;
  private segmentStart: number;
  private segmentUnit = 0;
  private barStartUnit = 0;
  private nextUnit = 0;

  constructor(settings: MetronomeSettings, startTime: number) {
    this.settings = settings;
    this.spec = meterSpecFromSettings(settings);
    this.pattern = buildBarPattern(settings);
    this.currentBpm = bpmForBar(settings, 0);
    this.unitDuration = unitSeconds(this.spec, this.currentBpm, settings.subdivision);
    this.segmentStart = startTime;
  }

  public getPattern(): BarPattern {
    return this.pattern;
  }

  public getCurrentBpm(): number {
    return this.currentBpm;
  }

  public timeOfUnit(unit: number): number {
    return this.segmentStart + (unit - this.segmentUnit) * this.unitDuration;
  }

  /** Devuelve (y consume) los eventos visuales/sonoros cuyo instante es menor que `horizon`. */
  public collectUntil(horizon: number): ScheduledClick[] {
    const out: ScheduledClick[] = [];
    while (true) {
      const clickTime = this.timeOfUnit(this.nextUnit);
      if (clickTime >= horizon) break;

      const offset = this.nextUnit - this.barStartUnit;
      const unitInBar = offset % this.pattern.unitsPerBar;
      const barIndex = Math.floor(offset / this.pattern.unitsPerBar);

      if (unitInBar === 0) {
        const targetBpm = bpmForBar(this.settings, barIndex);
        if (targetBpm !== this.currentBpm) {
          this.segmentStart = clickTime;
          this.segmentUnit = this.nextUnit;
          this.currentBpm = targetBpm;
          this.unitDuration = unitSeconds(this.spec, targetBpm, this.settings.subdivision);
        }
      }

      const slot = this.pattern.slots[unitInBar]!;
      if (slot.visual) {
        const barMuted = isBarMuted(this.settings.gap, barIndex);
        const audible = !barMuted && slot.kind !== null;
        out.push({
          time: clickTime,
          kind: audible ? slot.kind : null,
          audible,
          barIndex,
          unitInBar,
          pulseIndex: slot.pulseIndex,
          isPulseStart: slot.isPulseStart,
          bpm: this.currentBpm,
          barMuted,
        });
      }

      this.nextUnit++;
    }
    return out;
  }

  /**
   * Aplica preferencias nuevas. `earliest` es el primer instante en que puede sonar un compás
   * reiniciado por cambio estructural (p. ej. `currentTime + 0.05`).
   */
  public update(settings: MetronomeSettings, earliest: number): void {
    const previous = this.settings;
    const nextTime = this.timeOfUnit(this.nextUnit);
    this.settings = settings;
    this.spec = meterSpecFromSettings(settings);

    const sameStructure =
      previous.numerator === settings.numerator &&
      previous.denominator === settings.denominator &&
      sameNumbers(previous.grouping, settings.grouping) &&
      previous.countSmallUnit === settings.countSmallUnit &&
      previous.subdivision === settings.subdivision &&
      sameTrainer(previous.trainer, settings.trainer) &&
      sameGap(previous.gap, settings.gap);

    this.pattern = buildBarPattern(settings);

    if (!sameStructure) {
      this.currentBpm = bpmForBar(settings, 0);
      this.unitDuration = unitSeconds(this.spec, this.currentBpm, settings.subdivision);
      this.segmentUnit = this.nextUnit;
      this.barStartUnit = this.nextUnit;
      this.segmentStart = Math.max(nextTime, earliest);
      return;
    }

    if (!settings.trainer.enabled && settings.bpm !== this.currentBpm) {
      this.currentBpm = clampBpm(settings.bpm);
      this.unitDuration = unitSeconds(this.spec, this.currentBpm, settings.subdivision);
      this.segmentUnit = this.nextUnit;
      this.segmentStart = nextTime;
    }
  }
}
