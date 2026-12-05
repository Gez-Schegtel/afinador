// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Algoritmos determinísticos de digitación sobre el diapasón para escalas, modos y arpegios
 * (Specs 010 y 015). Cero tablas rígidas: funciona sobre cualquier afinación de 4 a 8 cuerdas.
 */

export {
  FINGERING_SYSTEM_LABELS,
  type FingeringRequest,
  type FingeringSystem,
  type FretboardNoteRole,
  type FrettedScaleNote,
  type ScalePosition,
  type StartRoot,
  type SweepFormRequest,
} from './fingering/types';
export { buildFretboardScaleMap, isFingeringSystemAvailable } from './fingering/fretboard-map';
export { listSweepForms } from './fingering/sweep';
export {
  findPositionStartingAt,
  firstRootIndex,
  formatStartRoot,
} from './fingering/start-root';
export { formatPositionLabel } from './fingering/fretboard-map';
export {
  computeScaleFingering,
  fingeringPositionCount,
  listScalePositions,
  migrateLegacyPosition,
} from './fingering/positions';
