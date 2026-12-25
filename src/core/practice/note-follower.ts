// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Sigue a quien toca una lista de notas con el instrumento (Spec 050). Puro: recibe cada lectura sin
 * suavizar del detector (~47 por segundo) y avisa solo cuando cambia algo que se muestra.
 *
 * - Acierto: la nota pedida, en su octava, en `HIT_FRAMES` lecturas seguidas.
 * - Otra nota: la misma altura equivocada en `WRONG_FRAMES` lecturas seguidas. No frena: se sigue
 *   hasta acertar, y cuenta como un solo error por nota pedida.
 * - La nota anterior que sigue sonando se ignora.
 */

import { DEFAULT_A4_HZ, frequencyToMidiFloat } from '../music/notes';

/** Lecturas seguidas para dar por buena la nota (≈ 43 ms). */
export const HIT_FRAMES = 2;
/** Lecturas seguidas para dar por equivocada una nota (≈ 107 ms): el ataque solo no alcanza. */
export const WRONG_FRAMES = 5;
/** Sin oír ninguna nota durante este tiempo se avisa. */
export const SILENCE_HINT_MS = 8000;
/** Promedio de desafinación de las notas acertadas desde el que se avisa. */
export const OUT_OF_TUNE_CENTS = 25;
/** Notas acertadas necesarias para opinar sobre la afinación. */
export const OUT_OF_TUNE_MIN_NOTES = 5;

export type FollowFeedback =
  /** Sonó otra nota (`heardMidi`). */
  | { readonly kind: 'wrong'; readonly heardMidi: number }
  /** La nota pedida, pero en otra octava. */
  | { readonly kind: 'octave' }
  /** Hace rato que no se oye nada. */
  | { readonly kind: 'silent' };

export interface FollowedNote {
  /** Sonó otra nota antes de acertar. */
  readonly missed: boolean;
  readonly skipped: boolean;
  /** Tiempo desde la nota anterior hasta acertar (o saltar), en ms. */
  readonly ms: number;
}

export interface FollowProgress {
  /** Índice de la nota pedida; igual a la cantidad de notas al terminar. */
  readonly index: number;
  readonly finished: boolean;
  readonly feedback: FollowFeedback | null;
  readonly outOfTune: boolean;
}

export interface FollowSummary {
  readonly notes: number;
  readonly firstTry: number;
  readonly skipped: number;
  /** Desde la primera nota que se oyó hasta la última, en ms. */
  readonly ms: number;
  readonly results: readonly FollowedNote[];
}

const NO_NOTE = -1;

export class NoteFollower {
  private index = 0;
  private feedback: FollowFeedback | null = null;
  private results: FollowedNote[] = [];

  private hitFrames = 0;
  private hitCents = 0;
  private otherMidi = NO_NOTE;
  private otherFrames = 0;
  private missed = false;
  /** Notas que pueden seguir sonando desde antes de la pedida: no son un error. */
  private ringing: readonly [number, number] = [NO_NOTE, NO_NOTE];
  private lastWrong = NO_NOTE;

  private firstHeardMs: number | null = null;
  private noteStartMs: number | null = null;
  private lastHeardMs: number | null = null;
  private endMs = 0;
  private centsSum = 0;
  private centsCount = 0;

  private readonly targets: readonly number[];
  private readonly a4Hz: number;

  /** `targets`: notas MIDI en orden, sin repetidas seguidas. */
  constructor(targets: readonly number[], a4Hz: number = DEFAULT_A4_HZ) {
    this.targets = targets;
    this.a4Hz = a4Hz;
  }

  public getProgress(): FollowProgress {
    return {
      index: this.index,
      finished: this.finished,
      feedback: this.feedback,
      outOfTune:
        this.centsCount >= OUT_OF_TUNE_MIN_NOTES &&
        Math.abs(this.centsSum / this.centsCount) > OUT_OF_TUNE_CENTS,
    };
  }

  /** Lectura del detector (`null` = no se oye una nota). `true` si cambió lo que se muestra. */
  public push(frequency: number | null, nowMs: number): boolean {
    if (this.finished) return false;
    if (frequency === null || !(frequency > 0)) return this.pushSilence(nowMs);

    this.lastHeardMs = nowMs;
    this.firstHeardMs ??= nowMs;
    this.noteStartMs ??= nowMs;
    const wasSilent = this.feedback?.kind === 'silent';
    if (wasSilent) this.feedback = null;

    const target = this.targets[this.index]!;
    const exact = frequencyToMidiFloat(frequency, this.a4Hz);
    const midi = Math.round(exact);

    if (midi === target) {
      this.clearOther();
      this.hitCents += (exact - midi) * 100;
      if (++this.hitFrames < HIT_FRAMES) return wasSilent;
      this.centsSum += this.hitCents / HIT_FRAMES;
      this.centsCount++;
      this.advance(nowMs, false, target);
      return true;
    }

    this.clearHit();
    if (midi === this.ringing[0] || midi === this.ringing[1]) {
      this.clearOther();
      return wasSilent;
    }
    if (midi !== this.otherMidi) {
      this.otherMidi = midi;
      this.otherFrames = 0;
    }
    if (++this.otherFrames !== WRONG_FRAMES) return wasSilent;

    if ((midi - target) % 12 === 0) {
      this.feedback = { kind: 'octave' };
    } else {
      this.missed = true;
      this.lastWrong = midi;
      this.feedback = { kind: 'wrong', heardMidi: midi };
    }
    return true;
  }

  /** «Saltar nota»: pasa a la siguiente y la anota como salteada. */
  public skip(nowMs: number): void {
    if (this.finished) return;
    this.advance(nowMs, true, this.otherMidi);
  }

  public restart(): void {
    this.index = 0;
    this.feedback = null;
    this.results = [];
    this.missed = false;
    this.ringing = [NO_NOTE, NO_NOTE];
    this.lastWrong = NO_NOTE;
    this.firstHeardMs = null;
    this.noteStartMs = null;
    this.lastHeardMs = null;
    this.endMs = 0;
    this.centsSum = 0;
    this.centsCount = 0;
    this.clearHit();
    this.clearOther();
  }

  public getSummary(): FollowSummary {
    return {
      notes: this.targets.length,
      firstTry: this.results.filter((r) => !r.missed && !r.skipped).length,
      skipped: this.results.filter((r) => r.skipped).length,
      ms: this.firstHeardMs === null ? 0 : Math.max(0, this.endMs - this.firstHeardMs),
      results: this.results,
    };
  }

  private get finished(): boolean {
    return this.index >= this.targets.length;
  }

  private pushSilence(nowMs: number): boolean {
    this.clearHit();
    this.clearOther();
    this.lastHeardMs ??= nowMs;
    if (this.feedback?.kind === 'silent' || nowMs - this.lastHeardMs < SILENCE_HINT_MS) return false;
    this.feedback = { kind: 'silent' };
    return true;
  }

  private advance(nowMs: number, skipped: boolean, sounding: number): void {
    this.results.push({
      missed: this.missed,
      skipped,
      ms: this.noteStartMs === null ? 0 : nowMs - this.noteStartMs,
    });
    this.index++;
    this.endMs = nowMs;
    this.noteStartMs = nowMs;
    this.ringing = [sounding, this.lastWrong];
    this.lastWrong = NO_NOTE;
    this.missed = false;
    this.feedback = null;
    this.clearHit();
    this.clearOther();
  }

  private clearHit(): void {
    this.hitFrames = 0;
    this.hitCents = 0;
  }

  private clearOther(): void {
    this.otherMidi = NO_NOTE;
    this.otherFrames = 0;
  }
}
