// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lectura de los ajustes guardados del metrónomo (con migración de la versión 1) y cambio de compás
 * conservando lo que sigue valiendo (Spec 017).
 */

import {
  DEFAULT_VOLUME,
  MIN_TRAINER_STEP,
  MAX_TRAINER_STEP,
  MIN_TRAINER_BARS,
  MAX_TRAINER_BARS,
  MIN_GAP_BARS,
  MAX_GAP_BARS,
  LEGACY_V1_METERS,
  DEFAULT_TRAINER_CONFIG,
  DEFAULT_GAP_CONFIG,
  DEFAULT_METRONOME_SETTINGS,
  type MeterDenominator,
  type PulseAccent,
  type SubdivisionMode,
  type MetronomeSound,
  type MeterSpec,
  type TrainerConfig,
  type GapConfig,
  type MetronomeSettings,
} from './meter-types';
import {
  clampInt,
  clampBpm,
  clampNumerator,
  clampVolume,
  isValidDenominator,
  classifyMeter,
  groupingsFor,
  pulseCountFor,
  defaultAccentsFor,
  subdivisionOptionsFor,
} from './meter-theory';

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
