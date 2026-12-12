// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Base del Command Bus reversible (Spec 013): el tipo de comando, la posición del cursor, los
 * comandos que guardan una pista o el documento entero para deshacer y los lotes.
 */

import {
  cloneScoreDocument,
  type MasterBar,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreTrack,
} from './model';

export interface ScoreCommand {
  readonly id: string;
  readonly label: string;
  execute(doc: ScoreDocument): ScoreDocument;
  undo(doc: ScoreDocument): ScoreDocument;
}

export interface CursorPosition {
  readonly trackIndex: number;
  readonly barIndex: number;
  readonly voiceIndex: number;
  readonly beatIndex: number;
  readonly stringIndex: number;
}

export interface BeatLocationRange {
  readonly trackIndex: number;
  readonly voiceIndex: number;
  readonly startBar: number;
  readonly startBeat: number;
  readonly endBar: number;
  readonly endBeat: number;
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Envuelve cualquier transformación pura guardando un rollback exacto de una pista o documento. */
export function makeTrackSliceCommand(
  label: string,
  trackIndex: number,
  mutator: (next: ScoreDocument, track: ScoreTrack) => void
): ScoreCommand {
  let prevTrack: ScoreTrack | null = null;
  let prevMasterBars: readonly MasterBar[] | null = null;

  return {
    id: uid('cmd'),
    label,
    execute(doc) {
      const targetTrack = doc.tracks[trackIndex];
      if (!targetTrack) return doc;
      prevTrack = structuredClone(targetTrack);
      prevMasterBars = structuredClone(doc.masterBars);
      const next = cloneScoreDocument(doc);
      mutator(next, next.tracks[trackIndex]!);
      return next;
    },
    undo(doc) {
      if (!prevTrack || !prevMasterBars) return doc;
      const next = cloneScoreDocument(doc) as unknown as {
        tracks: ScoreTrack[];
        masterBars: MasterBar[];
      };
      next.tracks[trackIndex] = structuredClone(prevTrack);
      next.masterBars = structuredClone(prevMasterBars) as MasterBar[];
      return next as unknown as ScoreDocument;
    },
  };
}

export function makeFullDocCommand(
  label: string,
  mutator: (doc: ScoreDocument) => ScoreDocument
): ScoreCommand {
  let before: ScoreDocument | null = null;
  return {
    id: uid('cmd'),
    label,
    execute(doc) {
      before = cloneScoreDocument(doc);
      return mutator(cloneScoreDocument(doc));
    },
    undo(doc) {
      return before ? cloneScoreDocument(before) : doc;
    },
  };
}

export function ensureVoice(bar: ScoreBar, voiceIndex: number, barId: string): {
  beats: ScoreBeat[];
} {
  const mutableVoices = bar.voices as { id: string; beats: ScoreBeat[] }[];
  while (mutableVoices.length <= voiceIndex) {
    mutableVoices.push({
      id: `${barId}-v${mutableVoices.length + 1}`,
      beats: [],
    });
  }
  return mutableVoices[voiceIndex]!;
}

export function createBatchCommand(
  label: string,
  commands: readonly ScoreCommand[]
): ScoreCommand {
  return {
    id: uid('batch'),
    label,
    execute(doc) {
      let cur = doc;
      for (const cmd of commands) {
        cur = cmd.execute(cur);
      }
      return cur;
    },
    undo(doc) {
      let cur = doc;
      for (let i = commands.length - 1; i >= 0; i--) {
        cur = commands[i]!.undo(cur);
      }
      return cur;
    },
  };
}
