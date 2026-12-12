// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tipos, límites, nombres en pantalla y valores por omisión del metrónomo (Spec 017).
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

export const MAX_SIMPLE_GROUPINGS = 64;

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
