// SPDX-License-Identifier: GPL-3.0-or-later
/** Persistencia local de preferencias del afinador (sin salir del dispositivo). */

import { DEFAULT_A4_HZ, clampA4, clampTargetMidi } from '../../core/music/notes';
import type { IntonationReference } from '../../core/music/intonation';
import { isTunerMode, type TunerMode } from '../../core/music/tuner-reading';
import {
  resolveTuningSelection,
  type InstrumentId,
  type TuningDefinition,
} from '../../core/music/tunings';
import { getCurrentCustomTunings } from '../../shell/useCustomTunings';

export const STORAGE_A4_KEY = 'afinador_a4_hz';
export const STORAGE_TARGET_MIDI_KEY = 'afinador_target_midi';
/** Clave anterior a la Spec 044 (solo se lee para migrar). */
export const STORAGE_MANUAL_MODE_KEY = 'afinador_manual_mode';
export const STORAGE_MODE_KEY = 'afinador_mode';
export const STORAGE_INSTRUMENT_KEY = 'afinador_instrument';
export const STORAGE_TUNING_KEY = 'afinador_tuning_id';
export const STORAGE_AUDIO_CUES_KEY = 'afinador_audio_cues';
export const STORAGE_INTONATION_REF_KEY = 'afinador_intonation_reference';
export const STORAGE_STABILITY_GRAPH_KEY = 'afinador_stability_graph';

export function loadInitialA4(): number {
  try {
    const raw = localStorage.getItem(STORAGE_A4_KEY);
    if (!raw) return DEFAULT_A4_HZ;
    return clampA4(Number.parseFloat(raw));
  } catch {
    return DEFAULT_A4_HZ;
  }
}

export function loadInitialTargetMidi(): number {
  try {
    const raw = localStorage.getItem(STORAGE_TARGET_MIDI_KEY);
    if (!raw) return 40; // E2 (6ª cuerda guitarra)
    return clampTargetMidi(Number.parseInt(raw, 10));
  } catch {
    return 40;
  }
}

/**
 * Modo del afinador (Spec 044 §2.5). Sin `afinador_mode` se migra desde `afinador_manual_mode`:
 * `1` → Manual; cualquier otro valor o ausencia → Cuerdas (el nuevo modo de inicio).
 */
export function loadInitialTunerMode(): TunerMode {
  try {
    const stored = localStorage.getItem(STORAGE_MODE_KEY);
    if (isTunerMode(stored)) return stored;
    return localStorage.getItem(STORAGE_MANUAL_MODE_KEY) === '1' ? 'manual' : 'strings';
  } catch {
    return 'strings';
  }
}

export function loadInitialAudioCues(): boolean {
  try {
    return localStorage.getItem(STORAGE_AUDIO_CUES_KEY) === '1';
  } catch {
    return false;
  }
}

export function loadInitialIntonationReference(): IntonationReference {
  try {
    return localStorage.getItem(STORAGE_INTONATION_REF_KEY) === 'harmonic' ? 'harmonic' : 'open';
  } catch {
    return 'open';
  }
}

export function loadInitialStabilityGraph(): boolean {
  try {
    return localStorage.getItem(STORAGE_STABILITY_GRAPH_KEY) === '1';
  } catch {
    return false;
  }
}

export function loadInitialTuning(): {
  instrument: InstrumentId;
  tuning: TuningDefinition;
} {
  try {
    return resolveTuningSelection(
      localStorage.getItem(STORAGE_INSTRUMENT_KEY),
      localStorage.getItem(STORAGE_TUNING_KEY),
      getCurrentCustomTunings()
    );
  } catch {
    return resolveTuningSelection(null, null);
  }
}

export function saveToStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignorar si el almacenamiento está restringido
  }
}
