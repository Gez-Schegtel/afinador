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

export {
  MIN_BPM,
  MAX_BPM,
  MIN_NUMERATOR,
  MAX_NUMERATOR,
  VALID_DENOMINATORS,
  MIN_VOLUME,
  MAX_VOLUME,
  DEFAULT_VOLUME,
  MIN_TRAINER_STEP,
  MAX_TRAINER_STEP,
  MIN_TRAINER_BARS,
  MAX_TRAINER_BARS,
  MIN_GAP_BARS,
  MAX_GAP_BARS,
  BEAT_UNIT_SYMBOLS,
  BEAT_UNIT_NAMES,
  BEAT_UNIT_PLURALS,
  PULSE_ACCENT_LABELS,
  SOUND_LABELS,
  TAP_TEMPO_RESET_MS,
  TAP_TEMPO_MAX_INTERVALS,
  INITIAL_TAP_TEMPO,
  QUICK_METERS,
  LEGACY_V1_METERS,
  DEFAULT_TRAINER_CONFIG,
  DEFAULT_GAP_CONFIG,
  DEFAULT_METRONOME_SETTINGS,
} from './meter-types';
export type {
  MeterDenominator,
  MeterKind,
  BeatUnit,
  PulseAccent,
  ClickKind,
  SubdivisionMode,
  MetronomeSound,
  MeterSpec,
  MeterClassification,
  CustomGroupingResult,
  TrainerConfig,
  GapConfig,
  MetronomeSettings,
  TapTempoState,
  LegacyMeterId,
  LegacyV1Meter,
} from './meter-types';
export {
  clampBpm,
  clampNumerator,
  clampVolume,
  isValidDenominator,
  formatGrouping,
  formatMeterId,
  classifyMeter,
  groupingsFor,
  validateCustomGrouping,
  pulseCountFor,
  defaultAccentsFor,
  subdivisionOptionsFor,
  subdivisionLabel,
  cyclePulseAccent,
  recordTap,
  meterSpecFromSettings,
  unitSeconds,
} from './meter-theory';
export { resolveMetronomeSettings, applyMeterSelection } from './metronome-settings';
export { buildBarPattern, bpmForBar, isBarMuted, MetronomeTimeline } from './metronome-timeline';
export type { BarSlot, BarPattern, ScheduledClick } from './metronome-timeline';

