// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Puente bidireccional puro entre `alphaTab.model.Score` y el modelo canónico `ScoreDocument`,
 * además de importador unificado de formatos (.gp3/.gp4/.gp5/.gpx/.gp, .musicxml/.xml/.mxl,
 * .mid/.midi y .alphatex). Núcleo 100% puro y apto para Node/Vitest.
 */

export { alphaTabScoreToDocument, type BridgeImportOptions } from './bridge/from-alphatab';
export { documentToAlphaTabScore } from './bridge/to-alphatab';
export { parseScoreBytes } from './bridge/import-formats';
