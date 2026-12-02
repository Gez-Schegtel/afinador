// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Detección e importación unificada de formatos de partitura (.gp3/.gp4/.gp5/.gpx/.gp,
 * .musicxml/.xml/.mxl, .mid/.midi y .alphatex) hacia `ScoreDocument`.
 */

import * as alphaTab from '@coderline/alphatab/core';
import { strFromU8 } from 'fflate';
import { parseSpelledNote, spelledToMidi } from '../../music/spelling';
import {
  type MasterBar,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreOrigin,
  type ScoreTrack,
  type TrackFamily,
} from '../model';
import {
  barCapacityTicks,
  beatDurationTicks,
  PPQ,
  ticksToFloat,
  type BaseDuration,
  type DotCount,
} from '../rhythm';
import { unzipWithLimits } from '../safe-zip';
import { alphaTabScoreToDocument } from './from-alphatab';

const { importer: imp, Settings } = alphaTab;

function readVarLen(bytes: Uint8Array, cursor: { pos: number }): number {
  let value = 0;
  for (let i = 0; i < 4 && cursor.pos < bytes.length; i++) {
    const b = bytes[cursor.pos++]!;
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return value;
}

function quantizeTicksToBeat(ticks: number): { duration: BaseDuration; dots: DotCount } {
  const candidates: ReadonlyArray<{ duration: BaseDuration; dots: DotCount }> = [
    { duration: 1, dots: 0 },
    { duration: 2, dots: 1 },
    { duration: 2, dots: 0 },
    { duration: 4, dots: 1 },
    { duration: 4, dots: 0 },
    { duration: 8, dots: 1 },
    { duration: 8, dots: 0 },
    { duration: 16, dots: 1 },
    { duration: 16, dots: 0 },
    { duration: 32, dots: 0 },
  ];
  let best = candidates[4]!;
  let bestDiff = Infinity;
  for (const cand of candidates) {
    const t = ticksToFloat(beatDurationTicks(cand.duration, cand.dots));
    const diff = Math.abs(t - ticks);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = cand;
    }
  }
  return best;
}

/** Parser puro de archivos Standard MIDI File (SMF 0 / 1) hacia `ScoreDocument` en PPQ = 960. */
function parseMidiBytesToDocument(
  bytes: Uint8Array,
  origin: ScoreOrigin,
  fallbackTitle: string
): ScoreDocument {
  if (bytes.length < 14 || String.fromCharCode(...bytes.slice(0, 4)) !== 'MThd') {
    throw new Error('Archivo MIDI inválido: falta encabezado MThd.');
  }
  const division = (bytes[12]! << 8) | bytes[13]!;
  const midiPpq = division > 0 ? division : 480;
  const scaleToCanon = PPQ / midiPpq;

  let bpm = 120;
  let num = 4;
  let den = 4;
  let maxCanonTick = PPQ * 4;

  interface ParsedMidiTrack {
    name: string;
    program: number;
    isPercussion: boolean;
    notes: { tick: number; midi: number; durationTicks: number }[];
  }
  const parsedTracks: ParsedMidiTrack[] = [];

  let offset = 14;
  while (offset + 8 <= bytes.length) {
    const tag = String.fromCharCode(...bytes.slice(offset, offset + 4));
    const chunkLen =
      ((bytes[offset + 4]! << 24) |
        (bytes[offset + 5]! << 16) |
        (bytes[offset + 6]! << 8) |
        bytes[offset + 7]!) >>>
      0;
    const chunkStart = offset + 8;
    const chunkEnd = Math.min(bytes.length, chunkStart + chunkLen);
    offset = chunkEnd;
    if (tag !== 'MTrk') continue;

    const cursor = { pos: chunkStart };
    let runningStatus = 0;
    let rawTick = 0;
    let trackName = '';
    let program = 25;
    let usesChannel9 = false;
    const openNotes = new Map<string, number>();
    const notes: { tick: number; midi: number; durationTicks: number }[] = [];

    while (cursor.pos < chunkEnd) {
      rawTick += readVarLen(bytes, cursor);
      if (cursor.pos >= chunkEnd) break;
      let status = bytes[cursor.pos]!;
      if (status < 0x80) {
        status = runningStatus;
      } else {
        cursor.pos++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        const metaType = bytes[cursor.pos++] ?? 0;
        const len = readVarLen(bytes, cursor);
        const end = Math.min(chunkEnd, cursor.pos + len);
        if (metaType === 0x03) {
          trackName = strFromU8(bytes.slice(cursor.pos, end)).trim();
        } else if (metaType === 0x51 && end - cursor.pos >= 3) {
          const mpq =
            (bytes[cursor.pos]! << 16) | (bytes[cursor.pos + 1]! << 8) | bytes[cursor.pos + 2]!;
          if (mpq > 0) bpm = Math.round(60_000_000 / mpq);
        } else if (metaType === 0x58 && end - cursor.pos >= 2) {
          num = Math.max(1, bytes[cursor.pos]!);
          den = Math.pow(2, bytes[cursor.pos + 1]!);
        }
        cursor.pos = end;
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const len = readVarLen(bytes, cursor);
        cursor.pos = Math.min(chunkEnd, cursor.pos + len);
        continue;
      }

      const type = status & 0xf0;
      const ch = status & 0x0f;
      const canonTick = Math.round(rawTick * scaleToCanon);
      if (ch === 9) usesChannel9 = true;

      if (type === 0xc0 || type === 0xd0) {
        const d1 = bytes[cursor.pos++] ?? 0;
        if (type === 0xc0) program = d1;
        continue;
      }

      const d1 = bytes[cursor.pos++] ?? 0;
      const d2 = bytes[cursor.pos++] ?? 0;
      if (type === 0x90 && d2 > 0) {
        openNotes.set(`${ch}:${d1}`, canonTick);
      } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
        const startT = openNotes.get(`${ch}:${d1}`);
        if (startT !== undefined) {
          openNotes.delete(`${ch}:${d1}`);
          const durT = Math.max(PPQ / 8, canonTick - startT);
          notes.push({ tick: startT, midi: d1, durationTicks: durT });
          if (startT + durT > maxCanonTick) maxCanonTick = startT + durT;
        }
      }
    }

    if (notes.length > 0) {
      parsedTracks.push({
        name: trackName || (usesChannel9 ? 'Batería' : `Pista ${parsedTracks.length + 1}`),
        program,
        isPercussion: usesChannel9,
        notes,
      });
    }
  }

  const barCap = Math.max(PPQ / 2, Math.round(ticksToFloat(barCapacityTicks(num, den))));
  const barCount = Math.max(1, Math.ceil(maxCanonTick / barCap));

  const masterBars: MasterBar[] = Array.from({ length: barCount }, (_, i) => ({
    id: `midi-mb-${i + 1}`,
    timeSignature: { numerator: num, denominator: den },
    tempoChanges: i === 0 ? [{ tickOffset: 0, bpm }] : [],
    keySignature: { fifths: 0, mode: 'major' },
    repeatStart: false,
    repeatEndCount: 0,
    alternateEndings: [],
  }));

  const defaultGtr = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote);
  const defaultBass = ['E1', 'A1', 'D2', 'G2'].map(parseSpelledNote);

  const tracks: ScoreTrack[] = (
    parsedTracks.length > 0
      ? parsedTracks
      : [{ name: fallbackTitle || 'Pista 1', program: 25, isPercussion: false, notes: [] }]
  ).map((pt, ti) => {
    const family: TrackFamily = pt.isPercussion
      ? 'drums'
      : pt.program >= 32 && pt.program <= 39
        ? 'bass'
        : pt.program <= 23 || pt.program >= 80
          ? 'keyboard'
          : 'guitar';
    const tuning =
      pt.isPercussion || family === 'keyboard'
        ? []
        : family === 'bass'
          ? defaultBass
          : defaultGtr;

    const bars: ScoreBar[] = Array.from({ length: barCount }, (_, bi) => {
      const start = bi * barCap;
      const end = start + barCap;
      const barNotes = pt.notes.filter((n) => n.tick >= start && n.tick < end);
      const groups = new Map<number, typeof barNotes>();
      barNotes.forEach((n) => {
        const list = groups.get(n.tick) ?? [];
        list.push(n);
        groups.set(n.tick, list);
      });
      const beats: ScoreBeat[] =
        groups.size === 0
          ? [{ id: `m-t${ti}-b${bi}-r`, duration: 4, dots: 0, isRest: true, notes: [] }]
          : [...groups.entries()]
              .sort((a, b) => a[0] - b[0])
              .map(([, grp], gi) => {
                const q = quantizeTicksToBeat(grp[0]!.durationTicks);
                return {
                  id: `m-t${ti}-b${bi}-bt${gi}`,
                  duration: q.duration,
                  dots: q.dots,
                  isRest: false,
                  notes: grp.map((gn, ni) => {
                    const fret =
                      tuning.length > 0
                        ? Math.max(0, Math.min(24, gn.midi - spelledToMidi(tuning[0]!)))
                        : 0;
                    return {
                      id: `m-n-${ti}-${bi}-${gi}-${ni}`,
                      stringIndex: 0,
                      fret,
                      midi: gn.midi,
                      ...(pt.isPercussion ? { percussionArticulation: gn.midi } : {}),
                      tieDestination: false,
                      hammerOrPull: false,
                      bendPoints: [],
                      vibrato: 'none' as const,
                      palmMute: false,
                      letRing: false,
                      deadNote: false,
                      ghostNote: false,
                      leftHandTapped: false,
                      slap: false,
                      pop: false,
                      staccato: false,
                      accent: 'none' as const,
                    };
                  }),
                };
              });
      return { id: `m-bar-${ti}-${bi}`, voices: [{ id: `m-v1-${ti}-${bi}`, beats }] };
    });

    return {
      id: `midi-t-${ti + 1}`,
      name: pt.name,
      shortName: pt.name.slice(0, 4) || `P${ti + 1}`,
      family,
      midiProgram: pt.program,
      isPercussion: pt.isPercussion,
      tuning,
      capo: 0,
      mix: { volume: 1, pan: 0, mute: false, solo: false },
      bars,
    };
  });

  return {
    schemaVersion: 1,
    id: `midi-${Date.now().toString(36)}`,
    title: fallbackTitle || 'Archivo MIDI',
    artist: '',
    album: '',
    subtitle: '',
    copyright: '',
    license: 'GPL-3.0-or-later',
    tags: [],
    origin,
    masterBars,
    tracks,
  };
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
 * Importa bytes de partitura (.gp3/.gp4/.gp5/.gpx/.gp, .musicxml/.xml/.mxl, .mid/.midi, .alphatex)
 * hacia el modelo canónico `ScoreDocument`.
 */
export function parseScoreBytes(
  bytes: Uint8Array,
  fileName: string,
  origin: ScoreOrigin = { kind: 'byot' }
): ScoreDocument {
  const lower = fileName.toLowerCase();
  const baseTitle = fileName.replace(/\.[^.]+$/, '');
  const settings = new Settings();

  if (lower.endsWith('.tg')) {
    throw new Error(
      'Los archivos TuxGuitar (.tg) binarios no son compatibles directamente; exportalos desde TuxGuitar como .gp, .gp5 o .musicxml.'
    );
  }

  if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
    return parseMidiBytesToDocument(bytes, origin, baseTitle);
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

  return alphaTabScoreToDocument(score, {
    origin,
    fallbackTitle: baseTitle,
  });
}
