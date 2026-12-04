// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Parser e inspección pura de Standard MIDI File (SMF 0 / 1) hacia `ScoreDocument` en PPQ = 960
 * con asignación de cuerdas/trastes e informe completo de cambios (Spec 031).
 */

import { strFromU8 } from 'fflate';
import { formatSpelledNote, spelledToMidi, type SpelledNote } from '../../music/spelling';
import { TUNINGS, type TuningDefinition } from '../../music/tunings';
import {
  type MasterBar,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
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
import {
  DEFAULT_MIDI_MAX_FRET,
  ENDUREND_TUNING_PREFIX,
  assignFrets,
  findMatchingCatalogTuning,
  formatTuningDisplayName,
  parseEndurendTuningText,
  suggestTuning,
  type FrettingInputBeat,
} from './midi-fretting';
import {
  formatMidiPitchLabel,
  type MidiFileInspection,
  type MidiImportOptions,
  type MidiImportReport,
  type MidiImportTrackReport,
  type MidiTrackInspection,
  type MidiTuningSource,
} from './midi-import-report';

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

interface ParsedMidiNote {
  readonly tick: number;
  readonly midi: number;
  readonly durationTicks: number;
  readonly rawDurationTicks: number;
}

interface ParsedMidiTrack {
  readonly name: string;
  readonly program: number;
  readonly isPercussion: boolean;
  readonly family: TrackFamily;
  readonly embeddedTuning: readonly SpelledNote[] | null;
  readonly notes: readonly ParsedMidiNote[];
}

interface RawMidiSummary {
  readonly bpm: number;
  readonly num: number;
  readonly den: number;
  readonly maxCanonTick: number;
  readonly tracks: readonly ParsedMidiTrack[];
}

function detectMidiTrackFamily(program: number, isPercussion: boolean): TrackFamily {
  if (isPercussion) return 'drums';
  if (program >= 32 && program <= 39) return 'bass';
  if (program <= 23 || program >= 80) return 'keyboard';
  return 'guitar';
}

function parseRawMidiTracks(bytes: Uint8Array): RawMidiSummary {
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
    let embeddedTuning: SpelledNote[] | null = null;
    let program = 25;
    let usesChannel9 = false;
    const openNotes = new Map<string, number>();
    const notes: ParsedMidiNote[] = [];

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
        } else if (metaType === 0x01) {
          const text = strFromU8(bytes.slice(cursor.pos, end)).trim();
          if (text.startsWith(ENDUREND_TUNING_PREFIX)) {
            const parsed = parseEndurendTuningText(text);
            if (parsed) embeddedTuning = parsed;
          }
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
          const rawDur = Math.max(0, canonTick - startT);
          const durT = Math.max(PPQ / 8, rawDur);
          notes.push({ tick: startT, midi: d1, durationTicks: durT, rawDurationTicks: rawDur });
          if (startT + durT > maxCanonTick) maxCanonTick = startT + durT;
        }
      }
    }

    if (notes.length > 0) {
      const family = detectMidiTrackFamily(program, usesChannel9);
      parsedTracks.push({
        name: trackName || (usesChannel9 ? 'Batería' : `Pista ${parsedTracks.length + 1}`),
        program,
        isPercussion: usesChannel9,
        family,
        embeddedTuning: family === 'guitar' || family === 'bass' ? embeddedTuning : null,
        notes,
      });
    }
  }

  return { bpm, num, den, maxCanonTick, tracks: parsedTracks };
}

function resolveTuningLabel(
  notes: readonly SpelledNote[],
  family: 'guitar' | 'bass',
  customTunings: readonly TuningDefinition[]
): string {
  const match = findMatchingCatalogTuning(notes, family, [...TUNINGS, ...customTunings]);
  if (match) return formatTuningDisplayName(match);
  return notes.map(formatSpelledNote).join(' ');
}

/** Inspecciona las pistas de un archivo MIDI antes de importarlo (Spec 031 §2.1). */
export function inspectMidiBytes(
  bytes: Uint8Array,
  fileName: string,
  customTunings: readonly TuningDefinition[] = []
): MidiFileInspection {
  const raw = parseRawMidiTracks(bytes);
  const title = fileName.replace(/\.[^.]+$/, '') || 'Archivo MIDI';

  const tracks: MidiTrackInspection[] = raw.tracks.map((pt, trackIndex) => {
    const midis = pt.notes.map((n) => n.midi);
    const lowestMidi = midis.length > 0 ? Math.min(...midis) : null;
    const highestMidi = midis.length > 0 ? Math.max(...midis) : null;
    const isFretted = pt.family === 'guitar' || pt.family === 'bass';
    const suggestedTuning = isFretted
      ? suggestTuning(lowestMidi, pt.family === 'bass' ? 'bass' : 'guitar', TUNINGS)
      : null;

    return {
      trackIndex,
      name: pt.name,
      family: pt.family,
      noteCount: pt.notes.length,
      lowestMidi,
      highestMidi,
      lowestNoteLabel: formatMidiPitchLabel(lowestMidi),
      highestNoteLabel: formatMidiPitchLabel(highestMidi),
      embeddedTuning: pt.embeddedTuning,
      embeddedTuningLabel:
        pt.embeddedTuning && isFretted
          ? resolveTuningLabel(
              pt.embeddedTuning,
              pt.family === 'bass' ? 'bass' : 'guitar',
              customTunings
            )
          : null,
      suggestedTuning,
    };
  });

  const needsTuningDialog = tracks.some(
    (t) => (t.family === 'guitar' || t.family === 'bass') && t.embeddedTuning === null
  );

  return {
    fileName,
    title,
    bpm: raw.bpm,
    timeSignature: `${raw.num}/${raw.den}`,
    tracks,
    needsTuningDialog,
  };
}

function buildScoreNote(
  id: string,
  stringIndex: number,
  fret: number,
  midi: number,
  isPercussion: boolean
): ScoreNote {
  return {
    id,
    stringIndex,
    fret,
    midi,
    ...(isPercussion ? { percussionArticulation: midi } : {}),
    tieDestination: false,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none',
    palmMute: false,
    letRing: false,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none',
  };
}

/** Parser puro de archivos Standard MIDI File (SMF 0 / 1) hacia `ScoreDocument` + informe. */
export function parseMidiBytesToDocumentWithReport(
  bytes: Uint8Array,
  origin: ScoreOrigin,
  fallbackTitle: string,
  midiOptions: MidiImportOptions = {}
): { readonly document: ScoreDocument; readonly report: MidiImportReport } {
  const raw = parseRawMidiTracks(bytes);
  const { bpm, num, den, maxCanonTick } = raw;
  const customTunings = midiOptions.customTunings ?? [];
  const maxFret = midiOptions.maxFret ?? DEFAULT_MIDI_MAX_FRET;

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

  const rawTracksOrFallback: readonly ParsedMidiTrack[] =
    raw.tracks.length > 0
      ? raw.tracks
      : [
          {
            name: fallbackTitle || 'Pista 1',
            program: 25,
            isPercussion: false,
            family: 'guitar',
            embeddedTuning: null,
            notes: [],
          },
        ];

  const trackReports: MidiImportTrackReport[] = [];

  const tracks: ScoreTrack[] = rawTracksOrFallback.map((pt, ti) => {
    const isFretted = pt.family === 'guitar' || pt.family === 'bass';
    const lowestMidi = pt.notes.length > 0 ? Math.min(...pt.notes.map((n) => n.midi)) : null;
    const lowestNoteLabel = formatMidiPitchLabel(lowestMidi);

    let tuning: readonly SpelledNote[] = [];
    let tuningLabel: string | undefined;
    let tuningSource: MidiTuningSource | undefined;

    if (isFretted) {
      const fam = pt.family === 'bass' ? 'bass' : 'guitar';
      const override = midiOptions.trackTunings?.[ti];
      if (override) {
        tuning = [...override.tuning];
        tuningLabel = override.label;
        tuningSource = override.source;
      } else if (pt.embeddedTuning) {
        tuning = [...pt.embeddedTuning];
        tuningLabel = resolveTuningLabel(pt.embeddedTuning, fam, customTunings);
        tuningSource = 'embedded';
      } else {
        const suggested = suggestTuning(lowestMidi, fam, TUNINGS);
        tuning = [...suggested.notes];
        tuningLabel = formatTuningDisplayName(suggested);
        tuningSource = 'suggested';
      }
    }

    interface BeatEntry {
      readonly grp: ParsedMidiNote[];
      readonly q: { duration: BaseDuration; dots: DotCount };
    }

    const barBuckets: BeatEntry[][] = Array.from({ length: barCount }, () => []);
    const flatBeats: FrettingInputBeat[] = [];
    let roundedDurationCount = 0;
    const roundedDurationBars: number[] = [];
    const roundedBarsSeen = new Set<number>();

    for (let bi = 0; bi < barCount; bi++) {
      const start = bi * barCap;
      const end = start + barCap;
      const barNotes = pt.notes.filter((n) => n.tick >= start && n.tick < end);
      const groups = new Map<number, ParsedMidiNote[]>();
      for (const n of barNotes) {
        const list = groups.get(n.tick) ?? [];
        list.push(n);
        groups.set(n.tick, list);
      }
      const sortedGroups = [...groups.entries()].sort((a, b) => a[0] - b[0]);
      for (const [, grp] of sortedGroups) {
        const q = quantizeTicksToBeat(grp[0]!.durationTicks);
        const qTicks = Math.round(ticksToFloat(beatDurationTicks(q.duration, q.dots)));
        for (const gn of grp) {
          if (Math.abs(qTicks - gn.rawDurationTicks) > 1) {
            roundedDurationCount++;
            if (!roundedBarsSeen.has(bi + 1)) {
              roundedBarsSeen.add(bi + 1);
              roundedDurationBars.push(bi + 1);
            }
          }
        }
        barBuckets[bi]!.push({ grp, q });
        if (isFretted) {
          flatBeats.push({ barNumber: bi + 1, notes: grp.map((g) => ({ midi: g.midi })) });
        }
      }
    }

    const fretting = isFretted
      ? assignFrets(flatBeats, tuning.map(spelledToMidi), { maxFret })
      : null;

    let flatIdx = 0;
    const bars: ScoreBar[] = Array.from({ length: barCount }, (_, bi) => {
      const entries = barBuckets[bi]!;
      const beats: ScoreBeat[] =
        entries.length === 0
          ? [{ id: `m-t${ti}-b${bi}-r`, duration: 4, dots: 0, isRest: true, notes: [] }]
          : entries.map((entry, gi) => {
              const assigned = fretting ? fretting.beats[flatIdx++]!.notes : null;
              const notes: ScoreNote[] = assigned
                ? assigned.map((an, ni) =>
                    buildScoreNote(`m-n-${ti}-${bi}-${gi}-${ni}`, an.stringIndex, an.fret, an.midi, false)
                  )
                : entry.grp.map((gn, ni) =>
                    buildScoreNote(`m-n-${ti}-${bi}-${gi}-${ni}`, 0, 0, gn.midi, pt.isPercussion)
                  );
              return {
                id: `m-t${ti}-b${bi}-bt${gi}`,
                duration: entry.q.duration,
                dots: entry.q.dots,
                isRest: false,
                notes,
              };
            });
      return { id: `m-bar-${ti}-${bi}`, voices: [{ id: `m-v1-${ti}-${bi}`, beats }] };
    });

    if (raw.tracks.length > 0) {
      trackReports.push({
        trackIndex: ti,
        trackName: pt.name,
        family: pt.family,
        ...(tuningLabel ? { tuningLabel, tuningSource, lowestNoteLabel } : {}),
        octaveShiftedCount: fretting?.report.octaveShiftedCount ?? 0,
        octaveShiftedBars: fretting?.report.octaveShiftedBars ?? [],
        droppedCount: fretting?.report.droppedCount ?? 0,
        droppedBars: fretting?.report.droppedBars ?? [],
        roundedDurationCount,
        roundedDurationBars,
        ...(pt.family === 'keyboard' ? { importedAsNonTab: 'keyboard' as const } : {}),
      });
    }

    return {
      id: `midi-t-${ti + 1}`,
      name: pt.name,
      shortName: pt.name.slice(0, 4) || `P${ti + 1}`,
      family: pt.family,
      midiProgram: pt.program,
      isPercussion: pt.isPercussion,
      tuning: [...tuning],
      capo: 0,
      mix: { volume: 1, pan: 0, mute: false, solo: false },
      bars,
    };
  });

  const hasChanges = trackReports.some(
    (tr) =>
      tr.tuningSource === 'suggested' ||
      tr.tuningSource === 'user' ||
      tr.octaveShiftedCount > 0 ||
      tr.droppedCount > 0 ||
      tr.roundedDurationCount > 0 ||
      tr.importedAsNonTab !== undefined
  );

  return {
    document: {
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
    },
    report: {
      tracks: trackReports,
      hasChanges,
    },
  };
}
