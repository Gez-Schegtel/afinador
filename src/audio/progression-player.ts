// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Acompañamiento de progresiones (Spec 036 §2.3 y §3): toca los acordes sobre el reloj del
 * metrónomo compartido, como oyente de `MetronomeEngine` (mismo `AudioContext`, mismo
 * *look-ahead*). Un cambio de lista se aplica desde el compás siguiente.
 */

import {
  barStrokes,
  eighthsPerPulse,
  firstHalfPulses,
  pulseBeats,
  type ChipBars,
  type Stroke,
  type StrumPattern,
} from '../core/music/progressions';
import type { MetronomeSettings, ScheduledClick } from '../core/rhythm/meters';
import type { MetronomeClickListener } from './metronome-engine';
import { preloadGuitar, scheduleGuitarNote } from './guitar-sampler';

/** Separación entre cuerdas de un golpe de rasgueo. */
export const STRUM_STEP_S = 0.03;
const UP_STROKE_GAIN = 0.8;

export interface PlayerChip {
  /** Alturas MIDI graves → agudas (preparadas al editar la lista); `null` = no suena. */
  readonly midis: readonly number[] | null;
  readonly bars: ChipBars;
}

export interface PlayerProgram {
  readonly chips: readonly PlayerChip[];
  readonly strum: StrumPattern;
}

export interface ProgressionPosition {
  readonly chipIndex: number;
  /** Compás dentro del bucle, desde 1. */
  readonly bar: number;
  readonly totalBars: number;
}

interface VisualEvent extends ProgressionPosition {
  readonly time: number;
}

function halvesOf(chips: readonly PlayerChip[]): number[] {
  const out: number[] = [];
  chips.forEach((c, i) => {
    for (let k = 0; k < c.bars * 2; k++) out.push(i);
  });
  return out;
}

export class ProgressionPlayer implements MetronomeClickListener {
  private program: PlayerProgram = { chips: [], strum: 'bar' };
  private halves: number[] = [];
  private pending: PlayerProgram | null = null;
  private volume = 0.7;
  private a4Hz = 440;
  private active = false;
  private started = false;
  private halfPos = 0;
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private barChips: [number, number] = [0, 0];
  private barStrokeList: Stroke[] = [];
  private barPulseSec: number[] = [];
  private meterCache: { settings: MetronomeSettings; eighths: number[]; beats: number[] } | null = null;
  private readonly visualQueue: VisualEvent[] = [];
  private lastVisual: VisualEvent | null = null;
  private readonly subscribers = new Set<() => void>();

  public subscribe = (cb: () => void): (() => void) => {
    this.subscribers.add(cb);
    return () => this.subscribers.delete(cb);
  };

  public isActive = (): boolean => this.active;

  private emit(): void {
    for (const cb of this.subscribers) cb();
  }

  /** Lista nueva: al instante si no suena; si suena, desde el compás siguiente. */
  public setProgram(program: PlayerProgram): void {
    if (this.active && this.started) {
      this.pending = program;
    } else {
      this.applyProgram(program);
    }
  }

  private applyProgram(program: PlayerProgram): void {
    this.program = program;
    this.halves = halvesOf(program.chips);
    this.pending = null;
  }

  /** Volumen de los acordes `0..100`, independiente del volumen del metrónomo. */
  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(100, volume)) / 100;
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public setA4(a4Hz: number): void {
    this.a4Hz = a4Hz;
  }

  /** Descarga la guitarra grabada (Spec 048) para que ya esté lista en el primer rasgueo. */
  public prepare(): void {
    void preloadGuitar();
  }

  /** Empieza a acompañar en el próximo comienzo de compás del metrónomo. */
  public activate(): void {
    this.prepare();
    this.active = true;
    this.started = false;
    this.halfPos = 0;
    this.visualQueue.length = 0;
    this.lastVisual = null;
    if (this.pending) this.applyProgram(this.pending);
    this.emit();
  }

  public onStop(): void {
    const was = this.active;
    this.active = false;
    this.started = false;
    this.ctx = null;
    this.gain = null;
    this.visualQueue.length = 0;
    this.lastVisual = null;
    if (this.pending) this.applyProgram(this.pending);
    if (was) this.emit();
  }

  private meter(settings: MetronomeSettings): { eighths: number[]; beats: number[] } {
    if (this.meterCache?.settings !== settings) {
      this.meterCache = { settings, eighths: eighthsPerPulse(settings), beats: pulseBeats(settings) };
    }
    return this.meterCache;
  }

  public onClickScheduled(
    click: ScheduledClick,
    ctx: AudioContext,
    destination: AudioNode,
    settings: MetronomeSettings
  ): void {
    if (!this.active || !click.isPulseStart) return;
    if (ctx !== this.ctx) {
      this.ctx = ctx;
      this.gain = ctx.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(destination);
    }

    if (click.unitInBar === 0) this.startBar(click, settings);
    if (!this.started || this.halves.length === 0) return;

    const { eighths } = this.meter(settings);
    const pulseSec = this.barPulseSec[click.pulseIndex] ?? 60 / click.bpm;
    if (this.barChips[0] !== this.barChips[1] && click.pulseIndex === firstHalfPulses(eighths.length) && eighths.length > 1) {
      this.pushVisual(click.time, this.barChips[1]);
    }
    if (click.barMuted) return;

    for (const stroke of this.barStrokeList) {
      if (stroke.pulseIndex !== click.pulseIndex) continue;
      const chip = this.program.chips[this.barChips[stroke.half]];
      if (!chip?.midis || chip.midis.length === 0) continue;
      this.strum(
        ctx,
        chip.midis,
        click.time + stroke.fraction * pulseSec,
        stroke.direction === 'up',
        Math.min(3, Math.max(0.3, stroke.lengthPulses * pulseSec + 0.15))
      );
    }
  }

  private startBar(click: ScheduledClick, settings: MetronomeSettings): void {
    if (this.started) {
      this.halfPos += 2;
      if (this.pending) this.applyProgram(this.pending);
    } else {
      this.started = true;
      this.halfPos = 0;
    }
    const total = this.halves.length;
    if (total === 0) return;
    this.halfPos %= total;
    this.barChips = [this.halves[this.halfPos]!, this.halves[(this.halfPos + 1) % total]!];
    const { eighths, beats } = this.meter(settings);
    this.barPulseSec = beats.map((b) => (b * 60) / click.bpm);
    this.barStrokeList = barStrokes(this.program.strum, eighths, this.barChips[0] !== this.barChips[1]);
    this.pushVisual(click.time, this.barChips[0]);
  }

  private pushVisual(time: number, chipIndex: number): void {
    this.visualQueue.push({
      time,
      chipIndex,
      bar: Math.floor(this.halfPos / 2) + 1,
      totalBars: Math.ceil(this.halves.length / 2),
    });
  }

  private strum(ctx: AudioContext, midis: readonly number[], when: number, up: boolean, durationSec: number): void {
    const gain = this.gain;
    if (!gain) return;
    const peak = (0.28 / Math.sqrt(midis.length)) * (up ? UP_STROKE_GAIN : 1);
    const n = midis.length;
    for (let i = 0; i < n; i++) {
      const midi = up ? midis[n - 1 - i]! : midis[i]!;
      scheduleGuitarNote(ctx, gain, midi, this.a4Hz, when + i * STRUM_STEP_S, durationSec, peak);
    }
  }

  /** Ficha que suena ahora (compensando la latencia de salida), para resaltarla. */
  public getPosition(): ProgressionPosition | null {
    const ctx = this.ctx;
    if (!ctx || !this.active) return null;
    const latency = ctx.outputLatency || ctx.baseLatency || 0;
    const heard = ctx.currentTime - latency;
    while (this.visualQueue.length > 0 && this.visualQueue[0]!.time <= heard) {
      this.lastVisual = this.visualQueue.shift()!;
    }
    return this.lastVisual;
  }
}

/** Reproductor único de la app: sigue sonando al cambiar de pestaña, hasta detener el metrónomo. */
export const progressionPlayer = new ProgressionPlayer();
