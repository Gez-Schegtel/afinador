// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Puente bidireccional puro entre `alphaTab.model.Score` y el modelo canónico `ScoreDocument`,
 * además de importador unificado de formatos (.gp3/.gp4/.gp5/.gpx/.gp, .musicxml/.xml/.mxl,
 * .mid/.midi y .alphatex). Núcleo 100% puro y apto para Node/Vitest.
 */

export { alphaTabScoreToDocument, type BridgeImportOptions } from './bridge/from-alphatab';
export { applyTrackPan, documentToAlphaTabScore } from './bridge/to-alphatab';
export {
  inspectMidiBytes,
  isMidiFileName,
  parseScoreBytes,
  parseScoreBytesWithReport,
  type ParsedScoreWithReport,
} from './bridge/import-formats';
export {
  formatBarList,
  formatMidiImportReport,
  formatMidiImportTrackLines,
  type FormattedMidiImportReport,
  type MidiFileInspection,
  type MidiImportOptions,
  type MidiImportReport,
  type MidiImportTrackReport,
  type MidiTrackInspection,
  type MidiTrackTuningOverride,
  type MidiTuningSource,
} from './bridge/midi-fretting';
