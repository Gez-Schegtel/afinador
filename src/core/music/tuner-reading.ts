// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * De una frecuencia estabilizada a lo que muestra el afinador (Spec 044): nota o cuerda, cents,
 * histéresis de nota y de cuerda, y la permanencia de 0,3 s antes de confirmar AFINADO. Puro:
 * sin React ni APIs del navegador.
 */

import {
  IN_TUNE_DWELL_MS,
  frequencyToMidiFloat,
  resolveChromaticNote,
  type ChromaticMatch,
  type HysteresisContext,
} from './notes';
import type { PitchName } from './spelling';
import { nearestStringIndex } from './string-detection';
import { stringNumber, tuningMidis, type TuningDefinition } from './tunings';

/** Cuerdas (reconoce la cuerda de la afinación), Cromático (cualquier nota) o Manual (nota fija). */
export type TunerMode = 'strings' | 'chromatic' | 'manual';

export const TUNER_MODES: readonly TunerMode[] = ['strings', 'chromatic', 'manual'];

export function isTunerMode(value: unknown): value is TunerMode {
  return value === 'strings' || value === 'chromatic' || value === 'manual';
}

export interface TunerReadingConfig {
  readonly mode: TunerMode;
  /** Nota objetivo del modo Manual. */
  readonly targetMidi: number;
  /** Ortografía de la nota objetivo del modo Manual (p. ej. la de la cuerda), si la hay. */
  readonly targetSpelling: PitchName | null;
  /** Afinación que usa el modo Cuerdas. */
  readonly tuning: TuningDefinition;
}

export interface TunerReading {
  readonly match: ChromaticMatch;
  /** Tiempo que lleva la lectura dentro de la tolerancia de la misma nota (0 si no lo está). */
  readonly inToleranceForMs: number;
}

export class TunerReadingResolver {
  private hysteresis: HysteresisContext = { previousMidi: null, previousDirection: null };
  private stringIndex: number | null = null;
  private toleranceSinceMs: number | null = null;

  /** Olvida la nota, la cuerda y la permanencia (sin señal, cambio de modo o de objetivo). */
  public reset(): void {
    this.hysteresis = { previousMidi: null, previousDirection: null };
    this.stringIndex = null;
    this.toleranceSinceMs = null;
  }

  public resolve(
    detectedHz: number,
    a4Hz: number,
    config: TunerReadingConfig,
    nowMs: number,
    isHolding: boolean
  ): TunerReading {
    let forcedMidi: number | null = null;
    let spelling: PitchName | null = null;
    let detectedString: number | null = null;

    if (config.mode === 'manual') {
      forcedMidi = config.targetMidi;
      spelling = config.targetSpelling;
    } else if (config.mode === 'strings') {
      const midis = tuningMidis(config.tuning);
      detectedString = nearestStringIndex(
        frequencyToMidiFloat(detectedHz, a4Hz),
        midis,
        this.stringIndex
      );
      if (detectedString !== null) {
        const note = config.tuning.notes[detectedString]!;
        forcedMidi = midis[detectedString]!;
        spelling = { letter: note.letter, accidental: note.accidental };
      }
    }
    this.stringIndex = detectedString;

    const raw = resolveChromaticNote(detectedHz, a4Hz, this.hysteresis, forcedMidi, spelling);
    const sameNote = this.hysteresis.previousMidi === raw.note.midi;
    const wasConfirmed = sameNote && this.hysteresis.previousDirection === 'in-tune';

    let match: ChromaticMatch = raw;
    if (raw.direction === 'in-tune') {
      if (!sameNote || this.toleranceSinceMs === null) {
        this.toleranceSinceMs = nowMs;
      }
      const confirmed =
        wasConfirmed || (!isHolding && nowMs - this.toleranceSinceMs >= IN_TUNE_DWELL_MS);
      if (!confirmed) {
        match = { ...raw, direction: raw.cents < 0 ? 'flat' : 'sharp', pendingInTune: true };
      }
    } else {
      this.toleranceSinceMs = null;
    }

    if (detectedString !== null) {
      match = { ...match, stringNumber: stringNumber(config.tuning, detectedString) };
    }

    this.hysteresis = { previousMidi: match.note.midi, previousDirection: match.direction };
    return {
      match,
      inToleranceForMs: this.toleranceSinceMs === null ? 0 : nowMs - this.toleranceSinceMs,
    };
  }
}
