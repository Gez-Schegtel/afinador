// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Notas, acordes y secuencias audibles por Web Audio API (Specs 012 y 048). Con la voz `'synth'`
 * calcula los parciales exactos desde `midiToFrequency(midi, a4Hz)` (tono de referencia del afinador y
 * bajo); con `'guitar'` usa la guitarra grabada. Se coordina con `AudioArbitrator` ('tone') para
 * detener el micrófono del afinador al sonar.
 */

import { DEFAULT_A4_HZ, clampA4 } from '../core/music/notes';
import { GUITAR_RELEASE_SEC, preloadGuitar, scheduleGuitarNote, waitForGuitar } from './guitar-sampler';
import { schedulePluck } from './pluck-synth';
import { audioArbitrator, type AudioArbitrator } from '../shell/audio-arbitrator';

export const STORAGE_A4_KEY = 'afinador_a4_hz';

/** Lee la calibración `A4` vigente en `localStorage` (`415–466 Hz`, por defecto `440`). */
export function loadConfiguredA4Hz(): number {
  try {
    const raw = localStorage.getItem(STORAGE_A4_KEY);
    if (!raw) return DEFAULT_A4_HZ;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? clampA4(n) : DEFAULT_A4_HZ;
  } catch {
    return DEFAULT_A4_HZ;
  }
}

export { computePluckedStringHarmonics, type HarmonicPartial } from './pluck-synth';

/** `'synth'`: tono calculado y exacto. `'guitar'`: guitarra eléctrica limpia grabada (Spec 048). */
export type ToneVoice = 'synth' | 'guitar';

/** El bajo sigue con la síntesis: la guitarra grabada llega hasta C2 y el bajo baja hasta B0. */
export function voiceForInstrument(instrument: string): ToneVoice {
  return instrument.startsWith('bass') ? 'synth' : 'guitar';
}

/** Espera máxima al banco de guitarra en el primer «Escuchar»; pasado ese tiempo suena la síntesis. */
const GUITAR_WAIT_MS = 1500;
/** Un acorde grabado necesita más tiempo que el sintetizado para apagarse solo. */
const GUITAR_CHORD_SEC = 2.4;
/** Última nota de una secuencia: queda sonando en vez de cortarse como las anteriores. */
const GUITAR_LAST_NOTE_SEC = 1;

export class ReferenceToneEngine {
  private ctx: AudioContext | null = null;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private playRequest = 0;
  private activeNodes: { stop?: () => void; disconnect: () => void }[] = [];
  private cueTimer: ReturnType<typeof setTimeout> | null = null;
  private cueNodes: { stop?: () => void; disconnect: () => void }[] = [];
  private readonly arbitrator: AudioArbitrator;
  private readonly unregister: () => void;
  private disposed = false;
  private readonly voice: ToneVoice;

  constructor(
    arbitrator: AudioArbitrator = audioArbitrator,
    options: { readonly voice?: ToneVoice } = {}
  ) {
    this.arbitrator = arbitrator;
    this.voice = options.voice ?? 'synth';
    if (this.voice === 'guitar') void preloadGuitar();
    this.unregister = this.arbitrator.register('tone', {
      stop: () => this.stop(),
    });
  }

  private async ensureContext(): Promise<AudioContext | null> {
    if (this.disposed || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (typeof AudioCtx !== 'function') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return null;
      }
    }
    if (this.disposed || this.ctx !== ctx || ctx.state === 'closed') {
      return null;
    }
    return ctx;
  }

  /** Toca una nota. `voice` reemplaza la voz del motor (p. ej. una pista de bajo en el editor). */
  public async play(
    midi: number,
    a4Hz: number,
    durationSec = 1.65,
    voice: ToneVoice = this.voice
  ): Promise<void> {
    await this.playEvents([{ midi, atSec: 0, durationSec }], a4Hz, 0.28, false, voice);
  }

  /**
   * Rasguea un acorde (Spec 016 §2.3) con escalonado `strumMs` entre notas. Si el micrófono del
   * afinador está escuchando y `yieldToTuner` está activo, no suena para no cortarlo.
   */
  public async playChord(
    midis: readonly number[],
    a4Hz: number,
    options: {
      readonly strumMs?: number;
      readonly durationSec?: number;
      readonly yieldToTuner?: boolean;
      readonly voice?: ToneVoice;
    } = {}
  ): Promise<void> {
    const { strumMs = 30, yieldToTuner = true, voice = this.voice } = options;
    const durationSec = options.durationSec ?? (voice === 'guitar' ? GUITAR_CHORD_SEC : 1.65);
    const events = midis.map((midi, idx) => ({ midi, atSec: (idx * strumMs) / 1000, durationSec }));
    await this.playEvents(events, a4Hz, 0.28 / Math.max(1, Math.sqrt(midis.length)), yieldToTuner, voice);
  }

  /**
   * Toca las notas una tras otra (p. ej. una escala que sube y baja, Spec 040 §2.2). Devuelve
   * `false` sin sonar si el micrófono del afinador está escuchando y `yieldToTuner` está activo.
   */
  public async playSequence(
    midis: readonly number[],
    a4Hz: number,
    options: { readonly noteMs?: number; readonly durationSec?: number; readonly yieldToTuner?: boolean } = {}
  ): Promise<boolean> {
    const { noteMs = 280, yieldToTuner = true } = options;
    const lastIdx = midis.length - 1;
    // La guitarra grabada no decae sola tan rápido: cada nota se apaga al llegar la siguiente.
    const lengthOf = (idx: number) =>
      this.voice === 'synth' ? 0.5 : idx === lastIdx ? GUITAR_LAST_NOTE_SEC : noteMs / 1000;
    const events = midis.map((midi, idx) => ({
      midi,
      atSec: (idx * noteMs) / 1000,
      durationSec: options.durationSec ?? lengthOf(idx),
    }));
    return this.playEvents(events, a4Hz, 0.24, yieldToTuner);
  }

  /**
   * Toca una línea de tiempo de notas (`atSec` relativo al inicio), toda programada sobre
   * `AudioContext.currentTime`: escalas, intervalos y el acorde de la tónica de un modo (Spec 034).
   * El volumen de cada nota baja con la cantidad de notas que suenan a la vez.
   */
  public async playTimeline(
    events: readonly { readonly midi: number; readonly atSec: number; readonly durationSec: number }[],
    a4Hz: number,
    options: { readonly yieldToTuner?: boolean } = {}
  ): Promise<boolean> {
    let maxConcurrent = 1;
    for (const e of events) {
      const sounding = events.filter((o) => o.atSec <= e.atSec && e.atSec < o.atSec + o.durationSec).length;
      maxConcurrent = Math.max(maxConcurrent, sounding);
    }
    return this.playEvents(events, a4Hz, 0.28 / Math.sqrt(maxConcurrent), options.yieldToTuner ?? true);
  }

  private async playEvents(
    events: readonly { readonly midi: number; readonly atSec: number; readonly durationSec: number }[],
    a4Hz: number,
    peakGain: number,
    yieldToTuner: boolean,
    voice: ToneVoice = this.voice
  ): Promise<boolean> {
    if (events.length === 0) return false;
    if (yieldToTuner && this.arbitrator.isActive('tuner')) return false;

    this.stop();
    const request = ++this.playRequest;
    const ctx = await this.ensureContext();
    if (!ctx) return false;
    if (voice === 'guitar') {
      await waitForGuitar(GUITAR_WAIT_MS);
      // Mientras cargaba, se pidió otro sonido, se detuvo o el afinador tomó el micrófono.
      if (request !== this.playRequest || (yieldToTuner && this.arbitrator.isActive('tuner'))) return false;
    }
    await this.arbitrator.acquire('tone');
    if (this.disposed || this.ctx !== ctx || ctx.state === 'closed') return false;

    const now = ctx.currentTime;
    const schedule = voice === 'guitar' ? scheduleGuitarNote : schedulePluck;
    const nodes: { stop?: () => void; disconnect: () => void }[] = [];
    let endSec = 0;
    for (const e of events) {
      nodes.push(...schedule(ctx, ctx.destination, e.midi, a4Hz, now + e.atSec, e.durationSec, peakGain));
      endSec = Math.max(endSec, e.atSec + e.durationSec);
    }

    this.activeNodes = nodes;
    this.arbitrator.setActive('tone', true);
    this.activeTimer = setTimeout(() => {
      this.stop();
    }, Math.round((endSec + 0.05 + (voice === 'guitar' ? GUITAR_RELEASE_SEC : 0)) * 1000));
    return true;
  }

  /**
   * Reproduce un pitido discreto de accesibilidad (~880 Hz al clavar la nota, ~440 Hz al
   * alejarse) sin tomar control del árbitro para no cerrar el micrófono activo (Spec 024 §2.3).
   */
  public async playCue(kind: 'in-tune' | 'out-of-tune'): Promise<void> {
    this.stopCue();
    const ctx = await this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqHz = kind === 'in-tune' ? 880 : 440;
    const durationSec = kind === 'in-tune' ? 0.09 : 0.08;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);

    this.cueNodes = [osc, gain];
    this.cueTimer = setTimeout(() => {
      this.stopCue();
    }, Math.round((durationSec + 0.04) * 1000));
  }

  private stopCue(): void {
    if (this.cueTimer !== null) {
      clearTimeout(this.cueTimer);
      this.cueTimer = null;
    }
    for (const n of this.cueNodes) {
      try {
        n.stop?.();
      } catch {
        // Ignorar nodos ya detenidos
      }
      try {
        n.disconnect();
      } catch {
        // Ignorar desconexión
      }
    }
    this.cueNodes = [];
  }

  public stop(): void {
    this.playRequest++;
    if (this.activeTimer !== null) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    for (const n of this.activeNodes) {
      try {
        n.stop?.();
      } catch {
        // Ignorar nodos ya detenidos
      }
      try {
        n.disconnect();
      } catch {
        // Ignorar desconexión
      }
    }
    this.activeNodes = [];
    this.arbitrator.setActive('tone', false);
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
    this.stopCue();
    this.unregister();
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => undefined);
    }
  }
}
