// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Cálculos puros de octavación (traste 12 vs. cuerda al aire/armónico), monitor de estabilidad
 * ataque → sustain y buffers circulares sin asignaciones en tiempo real (Spec 026).
 * 100 % puro sin dependencias de React ni del DOM.
 */

import { IN_TUNE_TOLERANCE_CENTS, centsBetween } from './notes';

export const INTONATION_TOLERANCE_CENTS = 2;
export const INTONATION_ATTACK_DISCARD_MS = 150;
export const INTONATION_MIN_WINDOW_MS = 1000;
export const INTONATION_MIN_CLARITY = 0.72;

export const STABILITY_WINDOW_MS = 4000;
export const STABILITY_MIN_CENTS = -25;
export const STABILITY_MAX_CENTS = 25;
export const STABILITY_BUFFER_CAPACITY = 256;
export const STABILITY_NOTE_GAP_MS = 260;

export type IntonationReference = 'open' | 'harmonic';
export type IntonationDirection = 'ok' | 'sharp' | 'flat';
export type SaddleMoveDirection = 'none' | 'back' | 'forward';

export interface PitchSample {
  readonly timeMs: number;
  readonly frequency: number | null;
  readonly clarity: number;
}

export interface StabilityPoint {
  readonly timeMs: number;
  readonly cents: number;
}

export interface StableReadingOptions {
  readonly attackDiscardMs?: number;
  readonly minWindowMs?: number;
  readonly minClarity?: number;
  readonly minSamples?: number;
}

export interface StableReadingResult {
  readonly frequencyHz: number;
  readonly sampleCount: number;
  readonly windowMs: number;
}

export interface IntonationAdvice {
  readonly cents: number;
  readonly roundedCents: number;
  readonly formattedCents: string;
  readonly direction: IntonationDirection;
  readonly saddleMove: SaddleMoveDirection;
  readonly symbol: '✓' | '↑' | '↓';
  readonly headline: string;
  readonly detail: string;
  readonly reminder: string;
}

export interface AttackSustainSummary {
  readonly attackCents: number;
  readonly sustainCents: number;
  readonly dropCents: number;
  readonly text: string;
}

function normalizeSignedZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function formatSignedCentsLabel(roundedCents: number): string {
  const n = normalizeSignedZero(roundedCents);
  if (n > 0) return `+${n} cents`;
  if (n < 0) return `−${Math.abs(n)} cents`;
  return '0 cents';
}

function formatSummarySignedCents(roundedCents: number): string {
  const n = normalizeSignedZero(roundedCents);
  if (n > 0) return `+${n} cents`;
  if (n < 0) return `−${Math.abs(n)} cents`;
  return '0 cents';
}

function medianOfSlice(scratch: Float64Array, length: number): number {
  if (length <= 0) return 0;
  const view = scratch.subarray(0, length);
  view.sort();
  const mid = length >>> 1;
  if (length % 2 === 1) return view[mid]!;
  return 0.5 * (view[mid - 1]! + view[mid]!);
}

/**
 * Desviación de octavación en cents entre la referencia (`open` u octava `harmonic` en traste 12)
 * y la nota pisada en el traste 12. Positivo = traste 12 agudo; negativo = traste 12 grave.
 */
export function octaveDeviationCents(
  referenceHz: number,
  fret12Hz: number,
  referenceMode: IntonationReference = 'open'
): number {
  if (
    !Number.isFinite(referenceHz) ||
    !Number.isFinite(fret12Hz) ||
    referenceHz <= 0 ||
    fret12Hz <= 0
  ) {
    return 0;
  }
  const targetOctaveHz = referenceMode === 'open' ? referenceHz * 2 : referenceHz;
  return centsBetween(fret12Hz, targetOctaveHz);
}

/** Traduce una desviación en cents al consejo práctico sobre la silleta del puente. */
export function intonationAdvice(
  cents: number,
  toleranceCents: number = INTONATION_TOLERANCE_CENTS
): IntonationAdvice {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  const roundedCents = normalizeSignedZero(Math.round(safeCents));
  const formattedCents = formatSignedCentsLabel(roundedCents);
  const reminder = 'Aflojá la cuerda antes de mover la silleta y repetí la medición después.';

  if (Math.abs(safeCents) <= toleranceCents) {
    return {
      cents: safeCents,
      roundedCents,
      formattedCents,
      direction: 'ok',
      saddleMove: 'none',
      symbol: '✓',
      headline: 'Octavación correcta',
      detail: `Dentro de ±${toleranceCents} cents: no hace falta mover la silleta.`,
      reminder,
    };
  }

  if (safeCents > 0) {
    return {
      cents: safeCents,
      roundedCents,
      formattedCents,
      direction: 'sharp',
      saddleMove: 'back',
      symbol: '↑',
      headline: `Traste 12 agudo (${formattedCents})`,
      detail:
        'El traste 12 suena agudo: alargá la cuerda moviendo la silleta del puente hacia atrás, lejos del mástil.',
      reminder,
    };
  }

  return {
    cents: safeCents,
    roundedCents,
    formattedCents,
    direction: 'flat',
    saddleMove: 'forward',
    symbol: '↓',
    headline: `Traste 12 grave (${formattedCents})`,
    detail:
      'El traste 12 suena grave: acortá la cuerda moviendo la silleta hacia adelante, hacia el mástil.',
    reminder,
  };
}

/**
 * Calcula una lectura estable descartando los primeros `attackDiscardMs` (150 ms por defecto) y
 * cuadros con baja claridad, y devolviendo la mediana en una ventana sostenida mínima de `minWindowMs`
 * (1000 ms por defecto). Devuelve `null` si aún no hay muestra suficiente.
 */
export function stableReading(
  samples: readonly PitchSample[],
  options: StableReadingOptions = {}
): StableReadingResult | null {
  const attackDiscardMs = options.attackDiscardMs ?? INTONATION_ATTACK_DISCARD_MS;
  const minWindowMs = options.minWindowMs ?? INTONATION_MIN_WINDOW_MS;
  const minClarity = options.minClarity ?? INTONATION_MIN_CLARITY;
  const minSamples = options.minSamples ?? 8;

  let t0: number | null = null;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (
      s.frequency !== null &&
      s.frequency > 0 &&
      Number.isFinite(s.frequency) &&
      s.clarity >= minClarity
    ) {
      t0 = s.timeMs;
      break;
    }
  }
  if (t0 === null) return null;

  const kept: number[] = [];
  let firstKeptTime = 0;
  let lastKeptTime = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (
      s.frequency === null ||
      s.frequency <= 0 ||
      !Number.isFinite(s.frequency) ||
      s.clarity < minClarity
    ) {
      continue;
    }
    if (s.timeMs - t0 < attackDiscardMs) continue;
    if (kept.length === 0) firstKeptTime = s.timeMs;
    lastKeptTime = s.timeMs;
    kept.push(s.frequency);
  }

  const windowMs = lastKeptTime - firstKeptTime;
  if (kept.length < minSamples || windowMs < minWindowMs) {
    return null;
  }

  kept.sort((a, b) => a - b);
  const coarseMedian =
    kept.length % 2 === 1
      ? kept[kept.length >>> 1]!
      : 0.5 * (kept[(kept.length >>> 1) - 1]! + kept[kept.length >>> 1]!);

  // Segundo filtro para excluir valores muy aislados (> ±100 cents de la mediana bruta)
  const clean: number[] = [];
  for (let i = 0; i < kept.length; i++) {
    const f = kept[i]!;
    if (Math.abs(centsBetween(f, coarseMedian)) <= 100) {
      clean.push(f);
    }
  }
  if (clean.length < minSamples) return null;

  const mid = clean.length >>> 1;
  const medianHz =
    clean.length % 2 === 1 ? clean[mid]! : 0.5 * (clean[mid - 1]! + clean[mid]!);

  return {
    frequencyHz: medianHz,
    sampleCount: clean.length,
    windowMs,
  };
}

/** Versión sin asignaciones reutilizable sobre buffers tipados ya existentes. */
export function stableReadingFromBuffers(
  times: Float64Array,
  frequencies: Float64Array,
  clarities: Float64Array,
  count: number,
  scratch: Float64Array,
  options: StableReadingOptions = {}
): StableReadingResult | null {
  if (count <= 0) return null;
  const attackDiscardMs = options.attackDiscardMs ?? INTONATION_ATTACK_DISCARD_MS;
  const minWindowMs = options.minWindowMs ?? INTONATION_MIN_WINDOW_MS;
  const minClarity = options.minClarity ?? INTONATION_MIN_CLARITY;
  const minSamples = options.minSamples ?? 8;

  const t0 = times[0]!;
  let firstKeptTime = 0;
  let lastKeptTime = 0;
  let keptCount = 0;

  for (let i = 0; i < count; i++) {
    const t = times[i]!;
    const f = frequencies[i]!;
    const c = clarities[i]!;
    if (!(f > 0 && Number.isFinite(f) && c >= minClarity)) continue;
    if (t - t0 < attackDiscardMs) continue;
    if (keptCount === 0) firstKeptTime = t;
    lastKeptTime = t;
    scratch[keptCount++] = f;
  }

  const windowMs = lastKeptTime - firstKeptTime;
  if (keptCount < minSamples || windowMs < minWindowMs) return null;

  const medianHz = medianOfSlice(scratch, keptCount);
  return {
    frequencyHz: medianHz,
    sampleCount: keptCount,
    windowMs,
  };
}

function summarizeNoteBuffers(
  times: Float64Array,
  centsArr: Float64Array,
  length: number,
  scratchAttack: Float64Array,
  scratchSustain: Float64Array
): AttackSustainSummary | null {
  if (length < 4) return null;
  const t0 = times[0]!;

  let attackCount = 0;
  let sustainCount = 0;

  for (let i = 0; i < length; i++) {
    const dt = times[i]! - t0;
    if (dt <= INTONATION_ATTACK_DISCARD_MS) {
      scratchAttack[attackCount++] = centsArr[i]!;
    } else if (dt >= 400) {
      scratchSustain[sustainCount++] = centsArr[i]!;
    }
  }

  if (attackCount === 0) {
    const fallbackAttack = Math.min(3, length);
    for (let i = 0; i < fallbackAttack; i++) {
      scratchAttack[attackCount++] = centsArr[i]!;
    }
  }
  if (sustainCount === 0) {
    const startIdx = Math.max(1, Math.floor((length * 2) / 3));
    for (let i = startIdx; i < length; i++) {
      scratchSustain[sustainCount++] = centsArr[i]!;
    }
  }

  if (attackCount === 0 || sustainCount === 0) return null;

  const attackMed = medianOfSlice(scratchAttack, attackCount);
  const sustainMed = medianOfSlice(scratchSustain, sustainCount);
  const attackCents = normalizeSignedZero(Math.round(attackMed));
  const sustainCents = normalizeSignedZero(Math.round(sustainMed));
  const dropCents = normalizeSignedZero(Math.round(attackMed - sustainMed));

  const deltaLabel =
    dropCents >= 0 ? `caída de ${dropCents} cents` : `subida de ${Math.abs(dropCents)} cents`;
  return {
    attackCents,
    sustainCents,
    dropCents,
    text: `Ataque ${formatSummarySignedCents(attackCents)} → sustain ${formatSummarySignedCents(sustainCents)} (${deltaLabel})`,
  };
}

/** Resume la caída ataque → sustain de una nota a partir de una serie temporal de cents. */
export function attackSustainSummary(
  series: readonly StabilityPoint[]
): AttackSustainSummary | null {
  if (series.length < 4) return null;
  const times = new Float64Array(series.length);
  const cents = new Float64Array(series.length);
  const scratchA = new Float64Array(series.length);
  const scratchS = new Float64Array(series.length);
  for (let i = 0; i < series.length; i++) {
    times[i] = series[i]!.timeMs;
    cents[i] = series[i]!.cents;
  }
  return summarizeNoteBuffers(times, cents, series.length, scratchA, scratchS);
}

/** Buffer circular de capacidad fija sin asignaciones por cuadro para `TunerEngine`. */
export class PitchFrameRing {
  public readonly capacity: number;
  public readonly times: Float64Array;
  public readonly frequencies: Float64Array;
  public readonly clarities: Float64Array;
  public readonly rms: Float64Array;
  public readonly holding: Uint8Array;
  private writeIndex = 0;
  private count = 0;

  constructor(capacity: number = STABILITY_BUFFER_CAPACITY) {
    this.capacity = capacity;
    this.times = new Float64Array(capacity);
    this.frequencies = new Float64Array(capacity);
    this.clarities = new Float64Array(capacity);
    this.rms = new Float64Array(capacity);
    this.holding = new Uint8Array(capacity);
  }

  public get length(): number {
    return this.count;
  }

  public clear(): void {
    this.writeIndex = 0;
    this.count = 0;
  }

  public push(
    timeMs: number,
    frequencyHz: number | null,
    clarity: number,
    rms: number,
    isHolding: boolean
  ): void {
    const idx = this.writeIndex;
    this.times[idx] = timeMs;
    this.frequencies[idx] = frequencyHz !== null && Number.isFinite(frequencyHz) ? frequencyHz : NaN;
    this.clarities[idx] = clarity;
    this.rms[idx] = rms;
    this.holding[idx] = isHolding ? 1 : 0;

    this.writeIndex = idx + 1 >= this.capacity ? 0 : idx + 1;
    if (this.count < this.capacity) {
      this.count++;
    }
  }

  public getAt(logicalIndex: number): {
    timeMs: number;
    frequencyHz: number | null;
    clarity: number;
    rms: number;
    isHolding: boolean;
  } | null {
    if (logicalIndex < 0 || logicalIndex >= this.count) return null;
    const start = this.count < this.capacity ? 0 : this.writeIndex;
    const idx = (start + logicalIndex) % this.capacity;
    const rawFreq = this.frequencies[idx]!;
    return {
      timeMs: this.times[idx]!,
      frequencyHz: Number.isNaN(rawFreq) ? null : rawFreq,
      clarity: this.clarities[idx]!,
      rms: this.rms[idx]!,
      isHolding: this.holding[idx] === 1,
    };
  }
}

/**
 * Buffer circular preasignado para el monitor de estabilidad (4 s a ~47 Hz) y la generación de
 * resúmenes ataque → sustain cuando finaliza una nota.
 */
export class StabilityRingBuffer {
  public readonly capacity: number;
  public readonly times: Float64Array;
  public readonly cents: Float64Array;
  public readonly midis: Int32Array;
  /** Bit 0 (= 1): primer punto de una nota (marca de ataque). */
  public readonly flags: Uint8Array;
  public readonly toleranceCents: number = IN_TUNE_TOLERANCE_CENTS;

  private writeIndex = 0;
  private count = 0;

  // Buffers preasignados para el resumen de la nota activa (cero asignaciones por cuadro)
  private readonly noteTimes: Float64Array;
  private readonly noteCents: Float64Array;
  private readonly scratchAttack: Float64Array;
  private readonly scratchSustain: Float64Array;
  private noteLength = 0;
  private activeMidi = -1;
  private lastPointTimeMs = -Infinity;

  constructor(capacity: number = STABILITY_BUFFER_CAPACITY) {
    this.capacity = capacity;
    this.times = new Float64Array(capacity);
    this.cents = new Float64Array(capacity);
    this.midis = new Int32Array(capacity);
    this.flags = new Uint8Array(capacity);

    this.noteTimes = new Float64Array(capacity);
    this.noteCents = new Float64Array(capacity);
    this.scratchAttack = new Float64Array(capacity);
    this.scratchSustain = new Float64Array(capacity);
  }

  public get length(): number {
    return this.count;
  }

  public startIndex(): number {
    return this.count < this.capacity ? 0 : this.writeIndex;
  }

  public clear(): void {
    this.writeIndex = 0;
    this.count = 0;
    this.noteLength = 0;
    this.activeMidi = -1;
    this.lastPointTimeMs = -Infinity;
  }

  /**
   * Registra un cuadro de afinación. Si detecta cambio de nota o una pausa previa, devuelve el
   * resumen de la nota que acaba de terminar (o `null` en caso contrario).
   */
  public push(timeMs: number, midi: number, centsValue: number): AttackSustainSummary | null {
    const isNewNote =
      this.activeMidi !== midi ||
      this.lastPointTimeMs === -Infinity ||
      timeMs - this.lastPointTimeMs > STABILITY_NOTE_GAP_MS;

    let completed: AttackSustainSummary | null = null;
    if (isNewNote && this.noteLength > 0) {
      completed = summarizeNoteBuffers(
        this.noteTimes,
        this.noteCents,
        this.noteLength,
        this.scratchAttack,
        this.scratchSustain
      );
      this.noteLength = 0;
    }

    this.activeMidi = midi;
    this.lastPointTimeMs = timeMs;

    const idx = this.writeIndex;
    this.times[idx] = timeMs;
    this.cents[idx] = centsValue;
    this.midis[idx] = midi;
    this.flags[idx] = isNewNote ? 1 : 0;

    this.writeIndex = idx + 1 >= this.capacity ? 0 : idx + 1;
    if (this.count < this.capacity) {
      this.count++;
    }

    if (this.noteLength < this.capacity) {
      this.noteTimes[this.noteLength] = timeMs;
      this.noteCents[this.noteLength] = centsValue;
      this.noteLength++;
    }

    return completed;
  }

  /** Cierra la nota activa (por silencio o detención) y devuelve su resumen si tuvo >= 4 puntos. */
  public finishNote(): AttackSustainSummary | null {
    if (this.noteLength === 0) {
      this.activeMidi = -1;
      return null;
    }
    const summary = summarizeNoteBuffers(
      this.noteTimes,
      this.noteCents,
      this.noteLength,
      this.scratchAttack,
      this.scratchSustain
    );
    this.noteLength = 0;
    this.activeMidi = -1;
    this.lastPointTimeMs = -Infinity;
    return summary;
  }
}
