// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Command Bus reversible estricto para mutar `ScoreDocument` (Spec 013).
 * Todas las ediciones del Estudio pasan por comandos atómicos o por lotes (`BatchCommand`)
 * garantizando `undo(execute(doc))` idéntico al estado previo y `redo` exacto.
 */

import {
  computeNoteMidi,
  type BeatCrescendo,
  type BendPoint,
  type BrushType,
  type DynamicLevel,
  type GraceType,
  type PickStroke,
  type ScoreBeat,
  type ScoreNote,
  type ScoreTrack,
} from './model';
import { completeVoiceWithRests } from './rest-completion';
import type { BaseDuration, DotCount, TupletRatio } from './rhythm';
import { shiftNoteToAdjacentString } from './string-shift';
import {
  uid,
  makeTrackSliceCommand,
  ensureVoice,
  type ScoreCommand,
  type CursorPosition,
  type BeatLocationRange,
} from './command-core';

export { createBatchCommand } from './command-core';
export type { ScoreCommand, CursorPosition, BeatLocationRange } from './command-core';
export {
  createInsertOrAppendBarCommand,
  createDeleteBarCommand,
  createUpdateMasterBarCommand,
  createUpdateMasterBarRangeCommand,
  createUpdateMetadataCommand,
  createAddTrackCommand,
  createDuplicateTrackCommand,
  createRemoveTrackCommand,
  createReorderTrackCommand,
  createUpdateTrackConfigCommand,
  createReplaceDocumentCommand,
} from './structure-commands';
export type { MasterBarPatch, MasterBarRangeScope } from './structure-commands';
export {
  checkMidiTrackRange,
  createDeleteStaffNoteCommand,
  createInsertTupletGroupCommand,
  createSetNoteAccidentalCommand,
  createSetStaffNoteCommand,
  createToggleEnharmonicCommand,
  createTransposeStaffNoteCommand,
} from './staff-commands';

export function createSetNoteFretCommand(
  pos: CursorPosition,
  fretOrPercId: number
): ScoreCommand {
  const fixedNoteId = uid('note');
  return makeTrackSliceCommand(
    `Escribir traste ${fretOrPercId}`,
    pos.trackIndex,
    (_, track) => {
      const bar = track.bars[pos.barIndex];
      if (!bar) return;
      const voice = ensureVoice(bar, pos.voiceIndex, bar.id);
      const beat = voice.beats[pos.beatIndex] as {
        isRest: boolean;
        notes: ScoreNote[];
      } | undefined;
      if (!beat) return;

      beat.isRest = false;
      const midi = track.isPercussion
        ? Math.max(27, Math.min(87, Math.trunc(fretOrPercId)))
        : track.tuning.length > 0
          ? computeNoteMidi(
              track.tuning,
              track.capo,
              Math.max(0, Math.min(track.tuning.length - 1, pos.stringIndex)),
              Math.max(0, Math.trunc(fretOrPercId))
            )
          : Math.max(0, Math.min(127, Math.trunc(fretOrPercId)));

      const existingIdx =
        !track.isPercussion && track.tuning.length === 0
          ? beat.notes.findIndex((n) => n.midi === midi)
          : beat.notes.findIndex((n) => n.stringIndex === pos.stringIndex);
      const existing = existingIdx >= 0 ? beat.notes[existingIdx] : undefined;

      const newNote: ScoreNote = {
        id: existing?.id ?? fixedNoteId,
        stringIndex: track.isPercussion ? 0 : pos.stringIndex,
        fret: track.isPercussion ? 0 : Math.max(0, Math.trunc(fretOrPercId)),
        midi,
        ...(track.isPercussion ? { percussionArticulation: Math.trunc(fretOrPercId) } : {}),
        tieDestination: existing?.tieDestination ?? false,
        hammerOrPull: existing?.hammerOrPull ?? false,
        ...(existing?.slideIn ? { slideIn: existing.slideIn } : {}),
        ...(existing?.slideOut ? { slideOut: existing.slideOut } : {}),
        bendPoints: existing?.bendPoints ?? [],
        vibrato: existing?.vibrato ?? 'none',
        palmMute: existing?.palmMute ?? false,
        letRing: existing?.letRing ?? false,
        deadNote: existing?.deadNote ?? false,
        ghostNote: existing?.ghostNote ?? false,
        ...(existing?.harmonic ? { harmonic: existing.harmonic } : {}),
        ...(existing?.harmonicValue !== undefined ? { harmonicValue: existing.harmonicValue } : {}),
        leftHandTapped: existing?.leftHandTapped ?? false,
        slap: existing?.slap ?? false,
        pop: existing?.pop ?? false,
        staccato: existing?.staccato ?? false,
        accent: existing?.accent ?? 'none',
        ...(existing?.tremoloPicking ? { tremoloPicking: existing.tremoloPicking } : {}),
        ...(existing?.trill ? { trill: existing.trill } : {}),
      };

      if (existingIdx >= 0) {
        beat.notes[existingIdx] = newNote;
      } else {
        beat.notes.push(newNote);
      }
    }
  );
}

export function createDeleteNoteOrBeatCommand(
  pos: CursorPosition,
  deleteEntireBeatIfEmpty = false
): ScoreCommand {
  return makeTrackSliceCommand('Borrar nota o pulso', pos.trackIndex, (_, track) => {
    const bar = track.bars[pos.barIndex];
    const voice = bar?.voices[pos.voiceIndex];
    if (!voice) return;
    const beat = voice.beats[pos.beatIndex] as { isRest: boolean; notes: ScoreNote[] } | undefined;
    if (!beat) return;

    const noteIdx = beat.notes.findIndex((n) => n.stringIndex === pos.stringIndex);
    if (noteIdx >= 0) {
      beat.notes.splice(noteIdx, 1);
      if (beat.notes.length === 0) {
        if (deleteEntireBeatIfEmpty && voice.beats.length > 1) {
          (voice.beats as ScoreBeat[]).splice(pos.beatIndex, 1);
        } else {
          beat.isRest = true;
        }
      }
    } else if (voice.beats.length > 1) {
      (voice.beats as ScoreBeat[]).splice(pos.beatIndex, 1);
    } else {
      beat.isRest = true;
      beat.notes = [];
    }
  });
}

export function createSetBeatDurationCommand(
  pos: CursorPosition,
  patch: {
    duration?: BaseDuration;
    dots?: DotCount;
    tuplet?: TupletRatio | null;
    isRest?: boolean;
  }
): ScoreCommand {
  return makeTrackSliceCommand('Cambiar duración', pos.trackIndex, (_, track) => {
    const beat = track.bars[pos.barIndex]?.voices[pos.voiceIndex]?.beats[pos.beatIndex] as {
      duration: BaseDuration;
      dots: DotCount;
      tuplet?: TupletRatio;
      isRest: boolean;
      notes: ScoreNote[];
    } | undefined;
    if (!beat) return;
    if (patch.duration !== undefined) beat.duration = patch.duration;
    if (patch.dots !== undefined) beat.dots = patch.dots;
    if (patch.tuplet === null) delete beat.tuplet;
    else if (patch.tuplet !== undefined) beat.tuplet = { ...patch.tuplet };
    if (patch.isRest !== undefined) {
      beat.isRest = patch.isRest;
      if (patch.isRest) beat.notes = [];
    }
  });
}

export function createInsertBeatCommand(
  pos: CursorPosition,
  duration: BaseDuration,
  dots: DotCount = 0,
  tuplet?: TupletRatio
): ScoreCommand {
  const fixedBeatId = uid('beat');
  return makeTrackSliceCommand('Insertar pulso', pos.trackIndex, (_, track) => {
    const bar = track.bars[pos.barIndex];
    if (!bar) return;
    const voice = ensureVoice(bar, pos.voiceIndex, bar.id);
    const insertIdx = Math.max(0, Math.min(voice.beats.length, pos.beatIndex));
    voice.beats.splice(insertIdx, 0, {
      id: fixedBeatId,
      duration,
      dots,
      ...(tuplet ? { tuplet: { ...tuplet } } : {}),
      isRest: true,
      notes: [],
    });
  });
}

export function createCompleteBarRestsCommand(
  trackIndex: number,
  barIndex: number,
  voiceIndex = 0
): ScoreCommand {
  const fixedPrefix = uid('rest');
  return makeTrackSliceCommand(
    `Completar compás ${barIndex + 1} con silencios`,
    trackIndex,
    (next, track) => {
      const mb = next.masterBars[barIndex];
      const bar = track.bars[barIndex];
      const voice = bar?.voices[voiceIndex] as { beats: ScoreBeat[] } | undefined;
      if (!mb || !voice) return;
      voice.beats = completeVoiceWithRests(voice.beats, mb.timeSignature, fixedPrefix);
    }
  );
}

export function createShiftStringCommand(
  pos: CursorPosition,
  deltaString: -1 | 1,
  maxFret = 24
): ScoreCommand {
  return makeTrackSliceCommand('Mover nota entre cuerdas', pos.trackIndex, (_, track) => {
    const beat = track.bars[pos.barIndex]?.voices[pos.voiceIndex]?.beats[pos.beatIndex] as {
      notes: ScoreNote[];
    } | undefined;
    if (!beat) return;
    const noteIdx = beat.notes.findIndex((n) => n.stringIndex === pos.stringIndex);
    if (noteIdx < 0) return;
    const res = shiftNoteToAdjacentString(beat.notes[noteIdx]!, track, deltaString, maxFret);
    if (!res.ok) return;

    const collisionIdx = beat.notes.findIndex((n) => n.stringIndex === res.note.stringIndex);
    if (collisionIdx >= 0 && collisionIdx !== noteIdx) {
      beat.notes[collisionIdx] = res.note;
      beat.notes.splice(noteIdx, 1);
    } else {
      beat.notes[noteIdx] = res.note;
    }
  });
}

export type NoteTechniquePatch = Partial<
  Pick<
    ScoreNote,
    | 'tieDestination'
    | 'hammerOrPull'
    | 'slideIn'
    | 'slideOut'
    | 'bendPoints'
    | 'vibrato'
    | 'palmMute'
    | 'letRing'
    | 'deadNote'
    | 'ghostNote'
    | 'harmonic'
    | 'leftHandTapped'
    | 'slap'
    | 'pop'
    | 'staccato'
    | 'accent'
    | 'tremoloPicking'
    | 'trill'
  >
>;

export function createSetNoteTechniqueCommand(
  pos: CursorPosition,
  patch: NoteTechniquePatch
): ScoreCommand {
  return makeTrackSliceCommand('Aplicar técnica de nota', pos.trackIndex, (_, track) => {
    const beat = track.bars[pos.barIndex]?.voices[pos.voiceIndex]?.beats[pos.beatIndex] as {
      notes: ScoreNote[];
    } | undefined;
    if (!beat) return;
    const idx = beat.notes.findIndex((n) => n.stringIndex === pos.stringIndex);
    if (idx < 0) return;
    beat.notes[idx] = { ...beat.notes[idx]!, ...patch };
  });
}

export interface BeatPropsPatch {
  readonly pickStroke?: PickStroke;
  readonly brush?: BrushType;
  readonly dynamic?: DynamicLevel;
  readonly crescendo?: BeatCrescendo;
  readonly grace?: GraceType;
  readonly whammyBarPoints?: readonly BendPoint[];
  readonly chordSymbol?: string;
  readonly lyrics?: string;
}

export function createUpdateBeatPropsCommand(
  pos: CursorPosition,
  patch: BeatPropsPatch
): ScoreCommand {
  return makeTrackSliceCommand('Editar propiedades del pulso', pos.trackIndex, (_, track) => {
    const voice = track.bars[pos.barIndex]?.voices[pos.voiceIndex];
    const beat = voice?.beats[pos.beatIndex];
    if (!voice || !beat) return;
    (voice.beats as ScoreBeat[])[pos.beatIndex] = { ...beat, ...patch };
  });
}

export function createRangeTransformCommand(
  range: BeatLocationRange,
  label: string,
  fn: (beat: ScoreBeat, track: ScoreTrack, barIdx: number, beatIdx: number) => ScoreBeat | null
): ScoreCommand {
  const fixedSeed = uid('rng');
  return makeTrackSliceCommand(label, range.trackIndex, (_, track) => {
    for (let b = range.startBar; b <= range.endBar; b++) {
      const voice = track.bars[b]?.voices[range.voiceIndex] as { beats: ScoreBeat[] } | undefined;
      if (!voice) continue;
      const fromBeat = b === range.startBar ? range.startBeat : 0;
      const toBeat = b === range.endBar ? range.endBeat : voice.beats.length - 1;
      const rebuilt: ScoreBeat[] = [];
      voice.beats.forEach((beat, bi) => {
        if (bi < fromBeat || bi > toBeat) {
          rebuilt.push(beat);
          return;
        }
        const transformed = fn(beat, track, b, bi);
        if (transformed !== null) rebuilt.push(transformed);
      });
      voice.beats = rebuilt.length > 0
        ? rebuilt
        : [{ id: `${fixedSeed}-b${b}-rest`, duration: 4, dots: 0, isRest: true, notes: [] }];
    }
  });
}

export function createPasteBeatsCommand(
  pos: CursorPosition,
  copiedBeats: readonly ScoreBeat[]
): ScoreCommand {
  const fixedSeed = uid('paste');
  return makeTrackSliceCommand('Pegar pulsos', pos.trackIndex, (_, track) => {
    const bar = track.bars[pos.barIndex];
    if (!bar || copiedBeats.length === 0) return;
    const voice = ensureVoice(bar, pos.voiceIndex, bar.id);
    const cloned = copiedBeats.map((b, bi) => ({
      ...structuredClone(b),
      id: `${fixedSeed}-b${bi}`,
      notes: b.notes.map((n, ni) => ({ ...structuredClone(n), id: `${fixedSeed}-b${bi}-n${ni}` })),
    }));
    const insertIdx = Math.max(0, Math.min(voice.beats.length, pos.beatIndex));
    voice.beats.splice(insertIdx, cloned.length > 0 && voice.beats.length === 1 && voice.beats[0]?.isRest ? 1 : 0, ...cloned);
  });
}
