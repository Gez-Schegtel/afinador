// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Detección e importación unificada de formatos de partitura (.gp3/.gp4/.gp5/.gpx/.gp,
 * .musicxml/.xml/.mxl, .mid/.midi y .alphatex) hacia `ScoreDocument`.
 */

import * as alphaTab from '@coderline/alphatab/core';
import { strFromU8 } from 'fflate';
import { type ScoreDocument, type ScoreOrigin } from '../model';
import { unzipWithLimits } from '../safe-zip';
import { alphaTabScoreToDocument } from './from-alphatab';
import { inspectMidiBytes, parseMidiBytesToDocumentWithReport } from './midi-import';
import type { MidiImportOptions, MidiImportReport } from './midi-import-report';

const { importer: imp, Settings } = alphaTab;

export { inspectMidiBytes };

export interface ParsedScoreWithReport {
  readonly document: ScoreDocument;
  readonly midiReport?: MidiImportReport;
}

export function isMidiFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return lower.endsWith('.mid') || lower.endsWith('.midi');
}

function extractMusicXmlFromMxl(bytes: Uint8Array): Uint8Array {
  const archive = unzipWithLimits(bytes);
  const containerBytes = archive['META-INF/container.xml'];
  if (containerBytes) {
    const containerXml = strFromU8(containerBytes);
    const match = /full-path="([^"]+)"/.exec(containerXml);
    if (match?.[1] && archive[match[1]]) {
      return archive[match[1]]!;
    }
  }
  const xmlEntry = Object.keys(archive).find(
    (name) => !name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(name)
  );
  if (!xmlEntry || !archive[xmlEntry]) {
    throw new Error('El archivo .mxl no contiene un documento MusicXML válido.');
  }
  return archive[xmlEntry]!;
}

/**
 * Importa bytes de partitura devolviendo también el informe de importación MIDI cuando aplica.
 */
export function parseScoreBytesWithReport(
  bytes: Uint8Array,
  fileName: string,
  origin: ScoreOrigin = { kind: 'byot' },
  midiOptions?: MidiImportOptions
): ParsedScoreWithReport {
  const lower = fileName.toLowerCase();
  const baseTitle = fileName.replace(/\.[^.]+$/, '');
  const settings = new Settings();

  if (lower.endsWith('.tg')) {
    throw new Error(
      'Los archivos TuxGuitar (.tg) binarios no son compatibles directamente; exportalos desde TuxGuitar como .gp, .gp5 o .musicxml.'
    );
  }

  if (isMidiFileName(fileName)) {
    const res = parseMidiBytesToDocumentWithReport(bytes, origin, baseTitle, midiOptions);
    return { document: res.document, midiReport: res.report };
  }

  let score: alphaTab.model.Score;
  if (lower.endsWith('.alphatex') || lower.endsWith('.atex')) {
    const texImporter = new imp.AlphaTexImporter();
    texImporter.initFromString(strFromU8(bytes), settings);
    score = texImporter.readScore();
  } else if (lower.endsWith('.mxl')) {
    const xmlBytes = extractMusicXmlFromMxl(bytes);
    score = imp.ScoreLoader.loadScoreFromBytes(xmlBytes, settings);
  } else {
    score = imp.ScoreLoader.loadScoreFromBytes(bytes, settings);
  }

  return {
    document: alphaTabScoreToDocument(score, {
      origin,
      fallbackTitle: baseTitle,
    }),
  };
}

/**
 * Importa bytes de partitura (.gp3/.gp4/.gp5/.gpx/.gp, .musicxml/.xml/.mxl, .mid/.midi, .alphatex)
 * hacia el modelo canónico `ScoreDocument`.
 */
export function parseScoreBytes(
  bytes: Uint8Array,
  fileName: string,
  origin: ScoreOrigin = { kind: 'byot' }
): ScoreDocument {
  return parseScoreBytesWithReport(bytes, fileName, origin).document;
}
