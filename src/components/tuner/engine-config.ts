// SPDX-License-Identifier: GPL-3.0-or-later
import type { TunerEngine } from '../../audio/tuner-engine';
import { midiToFrequency } from '../../core/music/notes';
import type { TunerReadingConfig } from '../../core/music/tuner-reading';
import { tuningMidis } from '../../core/music/tunings';

/** Lo que el afinador necesita del motor para configurar la detección. */
export type DetectionConfigTarget = Pick<TunerEngine, 'setTargetFrequency' | 'setStringFrequencies'>;

/**
 * Envía el modo al motor: nota objetivo en Manual; en Cuerdas, además, las frecuencias de las
 * cuerdas de la afinación (el detector busca solo en ese rango y engancha la cuerda reconocida).
 */
export function applyDetectionConfig(
  engine: DetectionConfigTarget | null | undefined,
  config: TunerReadingConfig,
  a4Hz: number,
  resetSmoother: boolean
): void {
  if (!engine) return;
  engine.setTargetFrequency(
    config.mode === 'manual' ? midiToFrequency(config.targetMidi, a4Hz) : null,
    resetSmoother
  );
  if (config.mode === 'strings') {
    engine.setStringFrequencies(tuningMidis(config.tuning).map((midi) => midiToFrequency(midi, a4Hz)));
  }
}
