// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Teoría de compases del metrónomo: clasificación (simple, compuesto, irregular), agrupaciones,
 * acentos, subdivisiones, tap tempo y duración de cada unidad (Spec 017).
 */

import {
  MIN_BPM,
  MAX_BPM,
  MIN_NUMERATOR,
  MAX_NUMERATOR,
  MIN_VOLUME,
  MAX_VOLUME,
  DEFAULT_VOLUME,
  MAX_SIMPLE_GROUPINGS,
  TAP_TEMPO_RESET_MS,
  TAP_TEMPO_MAX_INTERVALS,
  type MeterDenominator,
  type PulseAccent,
  type SubdivisionMode,
  type MeterSpec,
  type MeterClassification,
  type CustomGroupingResult,
  type MetronomeSettings,
  type TapTempoState,
} from './meter-types';

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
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

export const SIMPLE_SUBDIVISION_FACTOR: Readonly<Record<SubdivisionMode, number>> = {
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
