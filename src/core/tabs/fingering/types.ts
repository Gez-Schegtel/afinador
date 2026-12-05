// SPDX-License-Identifier: GPL-3.0-or-later
import type { PitchName, SpelledNote } from '../../music/spelling';
import type { ScaleDefinition } from '../../music/scales';

export type FingeringSystem =
  | '3nps'
  | 'caged'
  | 'two-octaves'
  | 'single-string'
  | 'sweep';

export const FINGERING_SYSTEM_LABELS: Readonly<Record<FingeringSystem, string>> = {
  caged: 'Caja / Posición fija (CAGED)',
  '3nps': '3 Notas por Cuerda (3NPS · 2NPS en pentatónicas)',
  'two-octaves': '2 Octavas desde tónica',
  'single-string': 'Horizontal en 1 cuerda',
  sweep: 'Sweep Picking (Arpegio)',
};

export type FretboardNoteRole = 'root' | 'chord' | 'characteristic' | 'scale';

export interface FrettedScaleNote {
  readonly stringIndex: number;
  readonly fret: number;
  readonly midi: number;
  readonly pitch: PitchName;
  readonly degreeLabel: string;
  readonly role: FretboardNoteRole;
}

export interface FingeringRequest {
  readonly tuning: readonly SpelledNote[];
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly system: FingeringSystem;
  /** Posición elegida (1..N según sistema y cantidad de trastes). */
  readonly position?: number;
  /** Índice de cuerda (0 = más grave) para `single-string`. */
  readonly stringIndex?: number;
  /** Cantidad de cuerdas agudas a barrer en `sweep` (3, 4 o 5). */
  readonly sweepStrings?: 3 | 4 | 5;
  readonly maxFret?: number;
}

/** Casilla de una tónica en el mástil (`stringIndex` 0 = cuerda más grave). */
export interface StartRoot {
  readonly stringIndex: number;
  readonly fret: number;
}

export interface ScalePosition {
  /** Número de posición 1-based en orden desde la cejuela. */
  readonly index: number;
  readonly minFret: number;
  readonly maxFret: number;
  /** Nombre CAGED de la forma (p. ej. `Do`, `Mim`), solo donde aplica (Spec 015 §2.3). */
  readonly shapeName?: string;
  /**
   * Tónica más grave de la posición, desde la que arranca el ejercicio con «Empezar y terminar en
   * la tónica» (Spec 029). Solo en CAGED, 3NPS y «2 Octavas desde tónica».
   */
  readonly startRoot?: StartRoot;
  readonly label: string;
  readonly notes: readonly FrettedScaleNote[];
}

export interface SweepFormRequest {
  readonly tuning: readonly SpelledNote[];
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly sweepStrings?: 3 | 4 | 5;
  readonly maxFret?: number;
}

export interface ScaleDegreeInfo {
  readonly degreeIndex: number;
  readonly pitch: PitchName;
  readonly degreeLabel: string;
  readonly role: FretboardNoteRole;
}
