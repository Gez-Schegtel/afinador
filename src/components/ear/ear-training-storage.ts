// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Preferencias del entrenamiento auditivo (Spec 034 §2.6) en `localStorage`: ejercicio, nivel,
 * opciones personalizadas y forma de tocar. El puntaje no se guarda.
 */

import {
  EAR_EXERCISES,
  EAR_LEVELS,
  EAR_LEVEL_COUNT,
  EAR_MIN_OPTIONS,
  sanitizeOptionIds,
  type ChordPlayback,
  type EarExercise,
  type IntervalPlayback,
} from '../../core/music/ear-training';

export const STORAGE_EAR_TRAINING = 'endurend_ear_training';

/** Nivel 0–3 (se muestra como 1–4) o el conjunto personalizado. */
export type EarLevel = number | 'custom';

export interface EarSettings {
  readonly exercise: EarExercise;
  readonly level: EarLevel;
  readonly custom: Readonly<Record<EarExercise, readonly string[]>>;
  readonly intervalPlayback: IntervalPlayback;
  readonly chordPlayback: ChordPlayback;
}

export const DEFAULT_EAR_SETTINGS: EarSettings = {
  exercise: 'intervals',
  level: 0,
  custom: {
    intervals: EAR_LEVELS.intervals[0]!,
    chords: EAR_LEVELS.chords[0]!,
    modes: EAR_LEVELS.modes[0]!,
  },
  intervalPlayback: 'ascending',
  chordPlayback: 'strum',
};

const INTERVAL_PLAYBACKS: readonly IntervalPlayback[] = ['ascending', 'descending', 'harmonic'];
const CHORD_PLAYBACKS: readonly ChordPlayback[] = ['strum', 'arpeggio'];

/** Completa y corrige un valor guardado (o parcial) con los valores por defecto. */
export function resolveEarSettings(raw: unknown): EarSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const exercise = EAR_EXERCISES.includes(r.exercise as EarExercise)
    ? (r.exercise as EarExercise)
    : DEFAULT_EAR_SETTINGS.exercise;
  const level =
    r.level === 'custom'
      ? 'custom'
      : Number.isInteger(r.level) && (r.level as number) >= 0 && (r.level as number) < EAR_LEVEL_COUNT
        ? (r.level as number)
        : DEFAULT_EAR_SETTINGS.level;
  const rawCustom = r.custom && typeof r.custom === 'object' ? (r.custom as Record<string, unknown>) : {};
  const custom = Object.fromEntries(
    EAR_EXERCISES.map((ex) => {
      const ids = Array.isArray(rawCustom[ex])
        ? sanitizeOptionIds(ex, (rawCustom[ex] as unknown[]).filter((x): x is string => typeof x === 'string'))
        : [];
      return [ex, ids.length >= EAR_MIN_OPTIONS ? ids : DEFAULT_EAR_SETTINGS.custom[ex]];
    })
  ) as Record<EarExercise, readonly string[]>;
  return {
    exercise,
    level,
    custom,
    intervalPlayback: INTERVAL_PLAYBACKS.includes(r.intervalPlayback as IntervalPlayback)
      ? (r.intervalPlayback as IntervalPlayback)
      : DEFAULT_EAR_SETTINGS.intervalPlayback,
    chordPlayback: CHORD_PLAYBACKS.includes(r.chordPlayback as ChordPlayback)
      ? (r.chordPlayback as ChordPlayback)
      : DEFAULT_EAR_SETTINGS.chordPlayback,
  };
}

export function loadEarSettings(): EarSettings {
  try {
    const raw = localStorage.getItem(STORAGE_EAR_TRAINING);
    return resolveEarSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_EAR_SETTINGS;
  }
}

export function saveEarSettings(settings: EarSettings): void {
  try {
    localStorage.setItem(STORAGE_EAR_TRAINING, JSON.stringify(settings));
  } catch {
    // Ignorar si el almacenamiento está restringido
  }
}

/** Opciones activas según el nivel o el conjunto personalizado. */
export function activeOptionIds(settings: EarSettings): readonly string[] {
  return settings.level === 'custom'
    ? settings.custom[settings.exercise]
    : EAR_LEVELS[settings.exercise][settings.level]!;
}
