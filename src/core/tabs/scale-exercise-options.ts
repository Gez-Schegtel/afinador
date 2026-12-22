// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Opciones del generador de ejercicios de escala: patrones melódicos, figuras rítmicas, articulación y
 * acompañamiento, con sus nombres en pantalla (Specs 010, 015 y 016).
 */

import type { ScaleDefinition } from '../music/scales';
import type { PitchName, SpelledNote } from '../music/spelling';
import type { ScoreOrigin, TrackFamily } from './model';
import type { FingeringSystem, FrettedScaleNote } from './scale-fingering';
import type { PositionJoin } from './scale-multi-position';

export type MelodicPatternId =
  | 'asc-desc'
  | 'asc'
  | 'desc'
  | 'thirds'
  | 'groups-3'
  | 'groups-4'
  | 'pedal-tone'
  | 'string-skipping'
  | 'sweep'
  | 'neck-tour';

export const MELODIC_PATTERN_LABELS: Readonly<Record<MelodicPatternId, string>> = {
  'asc-desc': 'Ascendente y descendente',
  asc: 'Solo ascendente',
  desc: 'Solo descendente',
  thirds: 'Por terceras diatónicas',
  'groups-3': 'Grupos de 3 notas (1-2-3, 2-3-4…)',
  'groups-4': 'Grupos de 4 notas (1-2-3-4…)',
  'pedal-tone': 'Pedal Tone (nota pivote)',
  'string-skipping': 'String Skipping (salto de cuerda)',
  sweep: 'Sweep Picking (ciclo cerrado)',
  'neck-tour': 'Recorrido por el mástil',
};

export type ScaleRhythmFigure =
  | 'quarter'
  | 'eighth'
  | 'triplet-eighth'
  | 'sixteenth';

export const SCALE_RHYTHM_LABELS: Readonly<Record<ScaleRhythmFigure, string>> = {
  quarter: 'Negras (1/4)',
  eighth: 'Corcheas (1/8)',
  'triplet-eighth': 'Tresillos de corchea (3)',
  sixteenth: 'Semicorcheas (1/16)',
};

export type ScaleArticulation = 'alternate' | 'legato' | 'palm-mute';

export const SCALE_ARTICULATION_LABELS: Readonly<Record<ScaleArticulation, string>> = {
  alternate: 'Púa alterna',
  legato: 'Legato (Hammer / Pull)',
  'palm-mute': 'Palm Mute',
};

export type DrumBackingStyle = 'none' | 'rock' | 'ballad' | 'shuffle' | 'hihat';

export const DRUM_BACKING_LABELS: Readonly<Record<DrumBackingStyle, string>> = {
  none: 'Sin batería',
  rock: 'Rock 4/4',
  ballad: 'Balada (half-time)',
  shuffle: 'Shuffle / Swing',
  hihat: 'Clic de Hi-Hat',
};

export type ScaleBackingMode = 'none' | 'pedal' | 'progression';

export const SCALE_BACKING_LABELS: Readonly<Record<ScaleBackingMode, string>> = {
  none: 'Sin acompañamiento',
  pedal: 'Acorde pedal',
  progression: 'Progresión del modo',
};

export interface ScaleExerciseOptions {
  readonly id?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly bpm?: number;
  readonly tuning: readonly SpelledNote[];
  readonly instrumentFamily?: TrackFamily;
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly system: FingeringSystem;
  readonly position?: number;
  /** Ejercicio de varias posiciones: cómo se unen (Spec 049). Reemplaza a `position`. */
  readonly join?: PositionJoin;
  /** Posiciones que entran con `join`; si falta, todas las del mástil. */
  readonly positions?: readonly number[];
  readonly maxFret?: number;
  readonly stringIndex?: number;
  readonly sweepStrings?: 3 | 4 | 5;
  readonly pattern: MelodicPatternId;
  /** Recorrido en una sola pasada cambiando de posición en cada cuerda (Spec 015 §2.5). */
  readonly diagonal3nps?: boolean;
  /**
   * Empieza (y termina) el ejercicio en la tónica aunque la posición elegida tenga notas más
   * graves que ella. Por defecto `true`. Con `false` se recorre la posición desde su nota más grave.
   */
  readonly fromRoot?: boolean;
  /** Secuencia ya digitada (omite digitación y patrón): estudios de fábrica hechos a medida. */
  readonly sequence?: readonly FrettedScaleNote[];
  /**
   * Repite la nota más aguda en el cambio de dirección para terceras, grupos de 3 y grupos de 4.
   * Por defecto `true`; con `false` la bajada empieza en la nota siguiente (Spec 020 §2.1).
   */
  readonly repeatTurn?: boolean;
  /** Cierra con una nota larga en la tónica (por defecto `true`). */
  readonly closeOnRoot?: boolean;
  readonly rhythm: ScaleRhythmFigure;
  readonly articulation: ScaleArticulation;
  readonly drumStyle?: DrumBackingStyle;
  readonly modalDrone?: boolean;
  /** Modo de acompañamiento armónico: `'none'`, `'pedal'` o `'progression'` (Spec 016 §2.5). */
  readonly backing?: ScaleBackingMode;
  readonly origin?: ScoreOrigin;
  readonly tags?: readonly string[];
  readonly difficulty?: 'beginner' | 'intermediate' | 'advanced';
}
