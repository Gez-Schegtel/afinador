// SPDX-License-Identifier: GPL-3.0-or-later
import type { PitchResult } from '../core/dsp/mpm';

/** Órdenes del hilo principal al procesador de afinación. */
export type WorkletCommandMessage =
  /** Cromático (`null`) o Manual (nota objetivo en Hz). Sale del modo Cuerdas. */
  | { type: 'set-target'; targetHz: number | null }
  /** Modo Cuerdas: frecuencias de las cuerdas de la afinación (`null` para salir). */
  | { type: 'set-strings'; stringsHz: readonly number[] | null };

/** Resultado de cada cuadro: el del detector y si buscó solo alrededor de una cuerda reconocida. */
export interface WorkletPitchMessage extends PitchResult {
  narrowRange: boolean;
}
