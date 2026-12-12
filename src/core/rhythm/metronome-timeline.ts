// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Patrón de clics de un compás y línea de tiempo que los agenda con entrenador de velocidad y
 * compases en silencio (Spec 017).
 */

import type { PulseAccent, ClickKind, MeterSpec, TrainerConfig, GapConfig, MetronomeSettings } from './meter-types';
import {
  clampBpm,
  classifyMeter,
  pulseCountFor,
  meterSpecFromSettings,
  SIMPLE_SUBDIVISION_FACTOR,
  unitSeconds,
} from './meter-theory';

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
