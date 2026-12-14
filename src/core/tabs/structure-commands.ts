// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Comandos reversibles de estructura (Spec 013): compases, compás maestro (métrica, armadura,
 * tempo, repeticiones), metadatos, pistas y reemplazo del documento.
 */

import {
  cloneScoreDocument,
  makeDefaultGuitarTuning,
  type KeySignature,
  type MasterBar,
  type ScoreBar,
  type ScoreDocument,
  type ScoreTrack,
  type StructuralDirection,
  type TimeSignature,
  type TrackClef,
  type TrackFamily,
} from './model';
import type { BaseDuration } from './rhythm';
import type { SpelledNote } from '../music/spelling';
import { uid, makeTrackSliceCommand, makeFullDocCommand, type ScoreCommand } from './command-core';

export function createInsertOrAppendBarCommand(afterBarIndex?: number): ScoreCommand {
  const fixedSeed = uid('baradd');
  return makeFullDocCommand('Insertar compás', (next) => {
    const insertAt =
      afterBarIndex === undefined
        ? next.masterBars.length
        : Math.max(0, Math.min(next.masterBars.length, afterBarIndex + 1));
    const refMb =
      next.masterBars[Math.max(0, insertAt - 1)] ?? next.masterBars[0];
    const ts: TimeSignature = refMb ? { ...refMb.timeSignature } : { numerator: 4, denominator: 4 };
    const ks: KeySignature = refMb ? { ...refMb.keySignature } : { fifths: 0, mode: 'major' };

    (next.masterBars as MasterBar[]).splice(insertAt, 0, {
      id: `${fixedSeed}-mb`,
      timeSignature: ts,
      tempoChanges: [],
      keySignature: ks,
      repeatStart: false,
      repeatEndCount: 0,
      alternateEndings: [],
    });

    const defaultDur: BaseDuration = ts.denominator === 8 ? 8 : 4;
    next.tracks.forEach((track, ti) => {
      (track.bars as ScoreBar[]).splice(insertAt, 0, {
        id: `${fixedSeed}-t${ti}-bar`,
        voices: [
          {
            id: `${fixedSeed}-t${ti}-v1`,
            beats: [
              {
                id: `${fixedSeed}-t${ti}-beat`,
                duration: defaultDur,
                dots: 0,
                isRest: true,
                notes: [],
              },
            ],
          },
        ],
      });
    });
    return next;
  });
}

export function createDeleteBarCommand(barIndex: number): ScoreCommand {
  return makeFullDocCommand(`Eliminar compás ${barIndex + 1}`, (next) => {
    if (next.masterBars.length <= 1) return next;
    if (barIndex < 0 || barIndex >= next.masterBars.length) return next;
    (next.masterBars as MasterBar[]).splice(barIndex, 1);
    next.tracks.forEach((t) => {
      (t.bars as ScoreBar[]).splice(barIndex, 1);
    });
    return next;
  });
}

export interface MasterBarPatch {
  readonly timeSignature?: TimeSignature;
  readonly bpm?: number;
  readonly keySignature?: KeySignature;
  readonly repeatStart?: boolean;
  readonly repeatEndCount?: number;
  readonly alternateEndings?: readonly number[];
  readonly isDoubleBar?: boolean;
  readonly fermata?: boolean;
  readonly sectionText?: string | null;
  readonly directions?: readonly StructuralDirection[];
}

export type MasterBarRangeScope = 'single' | 'from-here' | 'all';

function applyMasterBarPatch(mb: MasterBar, patch: MasterBarPatch): MasterBar {
  return {
    ...mb,
    ...(patch.timeSignature ? { timeSignature: { ...patch.timeSignature } } : {}),
    ...(patch.bpm !== undefined
      ? { tempoChanges: [{ tickOffset: 0, bpm: Math.max(25, Math.min(350, Math.round(patch.bpm))) }] }
      : {}),
    ...(patch.keySignature ? { keySignature: { ...patch.keySignature } } : {}),
    ...(patch.repeatStart !== undefined ? { repeatStart: patch.repeatStart } : {}),
    ...(patch.repeatEndCount !== undefined
      ? { repeatEndCount: Math.max(0, Math.min(99, Math.trunc(patch.repeatEndCount))) }
      : {}),
    ...(patch.alternateEndings !== undefined
      ? { alternateEndings: [...patch.alternateEndings] }
      : {}),
    ...(patch.isDoubleBar !== undefined ? { isDoubleBar: patch.isDoubleBar || undefined } : {}),
    ...(patch.fermata !== undefined ? { fermata: patch.fermata || undefined } : {}),
    ...(patch.directions !== undefined ? { directions: [...patch.directions] } : {}),
    ...(patch.sectionText === null
      ? { section: undefined }
      : patch.sectionText !== undefined
        ? { section: { text: patch.sectionText } }
        : {}),
  };
}

export function createUpdateMasterBarCommand(
  barIndex: number,
  patch: MasterBarPatch
): ScoreCommand {
  return makeFullDocCommand(`Editar compás ${barIndex + 1}`, (next) => {
    const mb = next.masterBars[barIndex];
    if (!mb) return next;
    (next.masterBars as MasterBar[])[barIndex] = applyMasterBarPatch(mb, patch);
    return next;
  });
}

export function createUpdateMasterBarRangeCommand(
  barIndex: number,
  patch: MasterBarPatch,
  scope: MasterBarRangeScope = 'from-here'
): ScoreCommand {
  const scopeLabel =
    scope === 'all'
      ? 'toda la partitura'
      : scope === 'from-here'
        ? `desde compás ${barIndex + 1}`
        : `compás ${barIndex + 1}`;
  return makeFullDocCommand(`Editar estructura (${scopeLabel})`, (next) => {
    const refMb = next.masterBars[barIndex];
    if (!refMb) return next;
    if (scope === 'single') {
      (next.masterBars as MasterBar[])[barIndex] = applyMasterBarPatch(refMb, patch);
      return next;
    }
    const startIdx = scope === 'all' ? 0 : barIndex;
    for (let i = startIdx; i < next.masterBars.length; i++) {
      const cur = next.masterBars[i]!;
      if (scope === 'from-here' && i > barIndex) {
        if (
          patch.keySignature &&
          (cur.keySignature.fifths !== refMb.keySignature.fifths ||
            cur.keySignature.mode !== refMb.keySignature.mode)
        ) {
          break;
        }
        if (
          patch.timeSignature &&
          (cur.timeSignature.numerator !== refMb.timeSignature.numerator ||
            cur.timeSignature.denominator !== refMb.timeSignature.denominator)
        ) {
          break;
        }
      }
      (next.masterBars as MasterBar[])[i] = applyMasterBarPatch(cur, patch);
    }
    return next;
  });
}

export function createUpdateMetadataCommand(
  patch: Partial<Pick<ScoreDocument, 'title' | 'artist' | 'album' | 'subtitle'>>
): ScoreCommand {
  return makeFullDocCommand('Editar metadatos', (next) => ({
    ...next,
    ...patch,
  }));
}

export function createAddTrackCommand(opts: {
  name: string;
  family: TrackFamily;
  clef?: TrackClef;
  tuning?: readonly SpelledNote[];
  midiProgram?: number;
  capo?: number;
}): ScoreCommand {
  const fixedSeed = uid('trk');
  return makeFullDocCommand(`Agregar pista ${opts.name}`, (next) => {
    const isPerc = opts.family === 'drums' || opts.clef === 'percussion';
    const isGrand = opts.clef === 'grand' || (opts.family === 'keyboard' && opts.tuning === undefined);
    const tuning = isPerc
      ? []
      : opts.tuning !== undefined
        ? [...opts.tuning]
        : isGrand
          ? []
          : [...makeDefaultGuitarTuning()];
    const resolvedClef: TrackClef | undefined = isPerc
      ? 'percussion'
      : opts.clef ?? (isGrand ? 'grand' : undefined);
    const bars: ScoreBar[] = next.masterBars.map((mb, i) => ({
      id: `${fixedSeed}-b${i}`,
      voices: [
        {
          id: `${fixedSeed}-b${i}-v1`,
          beats: [
            {
              id: `${fixedSeed}-b${i}-beat`,
              duration: mb.timeSignature.denominator === 8 ? 8 : 4,
              dots: 0,
              isRest: true,
              notes: [],
            },
          ],
        },
      ],
    }));

    (next.tracks as ScoreTrack[]).push({
      id: fixedSeed,
      name: opts.name,
      shortName: opts.name.slice(0, 4) || 'Trk',
      family: opts.family,
      ...(resolvedClef ? { clef: resolvedClef } : {}),
      midiProgram:
        opts.midiProgram ??
        (isPerc
          ? 0
          : opts.family === 'bass'
            ? 33
            : isGrand || tuning.length === 0
              ? 0
              : 25),
      isPercussion: isPerc,
      tuning,
      capo: opts.capo ?? 0,
      mix: { volume: 1, pan: 0, mute: false, solo: false },
      bars,
    });
    return next;
  });
}

export function createDuplicateTrackCommand(trackIndex: number): ScoreCommand {
  const fixedTrackId = uid('trkcopy');
  return makeFullDocCommand('Duplicar pista', (next) => {
    const src = next.tracks[trackIndex];
    if (!src) return next;
    const copy = structuredClone(src) as ScoreTrack;
    const renamed: ScoreTrack = {
      ...copy,
      id: fixedTrackId,
      name: `${copy.name} (copia)`,
    };
    (next.tracks as ScoreTrack[]).splice(trackIndex + 1, 0, renamed);
    return next;
  });
}

export function createRemoveTrackCommand(trackIndex: number): ScoreCommand {
  return makeFullDocCommand('Eliminar pista', (next) => {
    if (next.tracks.length <= 1) return next;
    if (trackIndex < 0 || trackIndex >= next.tracks.length) return next;
    (next.tracks as ScoreTrack[]).splice(trackIndex, 1);
    return next;
  });
}

export function createReorderTrackCommand(
  fromIndex: number,
  toIndex: number
): ScoreCommand {
  return makeFullDocCommand('Reordenar pistas', (next) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= next.tracks.length ||
      toIndex >= next.tracks.length ||
      fromIndex === toIndex
    ) {
      return next;
    }
    const [item] = (next.tracks as ScoreTrack[]).splice(fromIndex, 1);
    (next.tracks as ScoreTrack[]).splice(toIndex, 0, item!);
    return next;
  });
}

export function createUpdateTrackConfigCommand(
  trackIndex: number,
  patch: Partial<
    Pick<
      ScoreTrack,
      'name' | 'shortName' | 'family' | 'clef' | 'midiProgram' | 'isPercussion' | 'tuning' | 'capo'
    >
  >
): ScoreCommand {
  return makeTrackSliceCommand('Configurar pista', trackIndex, (next, track) => {
    const updated: ScoreTrack = {
      ...track,
      ...patch,
      tuning: patch.isPercussion ? [] : [...(patch.tuning ?? track.tuning)],
    };
    (next.tracks as ScoreTrack[])[trackIndex] = updated;
  });
}

export function createReplaceDocumentCommand(
  nextSnapshot: ScoreDocument,
  label = 'Restaurar revisión'
): ScoreCommand {
  return makeFullDocCommand(label, () => cloneScoreDocument(nextSnapshot));
}
