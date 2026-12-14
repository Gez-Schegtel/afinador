// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, type RefObject, type SetStateAction } from 'react';
import type { Letter } from '../../../core/music/spelling';
import {
  createDeleteNoteOrBeatCommand,
  createInsertBeatCommand,
  createPasteBeatsCommand,
  createRangeTransformCommand,
  createSetBeatDurationCommand,
  createSetNoteTechniqueCommand,
  createShiftStringCommand,
  type BeatLocationRange,
  type CursorPosition,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import {
  DUR_ORDER,
  isEditableTagName,
  resolveEditorShortcut,
  type EditorInputMode,
} from '../../../core/tabs/editor-shortcuts';
import { pushFretDigit, type FretBufferState } from '../../../core/tabs/fret-input-buffer';
import type { ScoreBeat, ScoreDocument, ScoreNote } from '../../../core/tabs/model';
import type { BaseDuration, DotCount, TupletRatio } from '../../../core/tabs/rhythm';

interface UseEditorShortcutsOptions {
  readonly editorMode?: EditorInputMode;
  readonly cursor: CursorPosition;
  readonly setCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly selectionRange: BeatLocationRange | null;
  readonly clipboard: readonly ScoreBeat[];
  readonly activeBeat: ScoreBeat | undefined;
  readonly activeNote: ScoreNote | undefined;
  readonly stickyDuration: BaseDuration;
  readonly stickyDots: DotCount;
  readonly stickyTuplet: TupletRatio | undefined;
  readonly maxFret: number;
  readonly fretBufferRef: RefObject<FretBufferState>;
  readonly setStickyDuration: (d: BaseDuration) => void;
  readonly setStickyDots: (d: DotCount) => void;
  readonly setStickyTuplet: (t: TupletRatio | undefined) => void;
  readonly setStatusMsg: (msg: string | null) => void;
  readonly copySelectedRange: () => ScoreBeat[];
  readonly moveCaret: (dBar: number, dBeat: number, dString: number, keepSelection?: boolean) => void;
  readonly writeFretAtCursor: (fret: number, customCursor?: CursorPosition) => void;
  readonly onStaffLetter?: (letter: Letter, addToChord: boolean) => void;
  readonly onStaffMovePitch?: (steps: -1 | 1) => void;
  readonly onStaffAlterSemitone?: (delta: -1 | 1) => void;
  readonly onStaffOctave?: (delta: -1 | 1) => void;
  readonly onToggleEnharmonic?: () => void;
  readonly onDeleteStaffNote?: () => void;
  readonly dispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => ScoreDocument;
  readonly handleUndo: () => void;
  readonly handleRedo: () => void;
}

export function useEditorShortcuts({
  editorMode = 'tab',
  cursor,
  setCursor,
  selectionRange,
  clipboard,
  activeBeat,
  activeNote,
  stickyDuration,
  stickyDots,
  stickyTuplet,
  maxFret,
  fretBufferRef,
  setStickyDuration,
  setStickyDots,
  setStickyTuplet,
  setStatusMsg,
  copySelectedRange,
  moveCaret,
  writeFretAtCursor,
  onStaffLetter,
  onStaffMovePitch,
  onStaffAlterSemitone,
  onStaffOctave,
  onToggleEnharmonic,
  onDeleteStaffNote,
  dispatchCommand,
  handleUndo,
  handleRedo,
}: UseEditorShortcutsOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (target && isEditableTagName(target.tagName, target.isContentEditable)) {
        return;
      }

      const action = resolveEditorShortcut(
        {
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
        },
        editorMode
      );
      if (!action) return;
      if (action.preventDefault) e.preventDefault();

      switch (action.type) {
        case 'undo':
          handleUndo();
          return;
        case 'redo':
          handleRedo();
          return;
        case 'copy':
          copySelectedRange();
          setStatusMsg('Pulsos copiados al portapapeles.');
          return;
        case 'paste':
          if (clipboard.length > 0) dispatchCommand(createPasteBeatsCommand(cursor, [...clipboard]));
          return;
        case 'cut': {
          copySelectedRange();
          const range = selectionRange ?? {
            trackIndex: cursor.trackIndex,
            voiceIndex: cursor.voiceIndex,
            startBar: cursor.barIndex,
            startBeat: cursor.beatIndex,
            endBar: cursor.barIndex,
            endBeat: cursor.beatIndex,
          };
          dispatchCommand(createRangeTransformCommand(range, 'Cortar pulsos', () => null));
          return;
        }
        case 'duplicate': {
          const copied = copySelectedRange();
          if (copied.length > 0) dispatchCommand(createPasteBeatsCommand(cursor, copied));
          return;
        }
        case 'select-voice':
          setCursor((c) => ({ ...c, voiceIndex: action.voiceIndex, beatIndex: 0 }));
          return;
        case 'shift-string':
          dispatchCommand(createShiftStringCommand(cursor, action.delta, maxFret));
          return;
        case 'move-caret':
          moveCaret(action.dBar, action.dBeat, action.dString, action.keepSelection);
          return;
        case 'fret-digit': {
          const step = pushFretDigit(
            fretBufferRef.current,
            action.digit,
            performance.now(),
            maxFret
          );
          fretBufferRef.current = step.nextState;
          if (!step.rejected && step.fret !== null) {
            writeFretAtCursor(step.fret);
          }
          return;
        }
        case 'set-duration':
          setStickyDuration(action.duration);
          dispatchCommand(createSetBeatDurationCommand(cursor, { duration: action.duration }));
          return;
        case 'staff-letter':
          onStaffLetter?.(action.letter, action.addToChord);
          return;
        case 'staff-move-pitch':
          onStaffMovePitch?.(action.steps);
          return;
        case 'staff-alter-semitone':
          onStaffAlterSemitone?.(action.delta);
          return;
        case 'staff-octave':
          onStaffOctave?.(action.delta);
          return;
        case 'toggle-enharmonic':
          onToggleEnharmonic?.();
          return;
        case 'insert-beat':
          dispatchCommand(createInsertBeatCommand(cursor, stickyDuration, stickyDots, stickyTuplet));
          return;
        case 'delete':
          if (editorMode === 'staff' && onDeleteStaffNote) {
            onDeleteStaffNote();
          } else {
            dispatchCommand(createDeleteNoteOrBeatCommand(cursor));
          }
          return;
        case 'duration-step': {
          const idx = DUR_ORDER.indexOf(stickyDuration);
          const nextIdx =
            action.direction < 0
              ? Math.max(0, idx - 1)
              : Math.min(DUR_ORDER.length - 1, idx + 1);
          const nextDur = DUR_ORDER[nextIdx]!;
          setStickyDuration(nextDur);
          dispatchCommand(createSetBeatDurationCommand(cursor, { duration: nextDur }));
          return;
        }
        case 'cycle-dots': {
          const nextDots: DotCount = stickyDots === 0 ? 1 : stickyDots === 1 ? 2 : 0;
          setStickyDots(nextDots);
          dispatchCommand(createSetBeatDurationCommand(cursor, { dots: nextDots }));
          return;
        }
        case 'toggle-rest':
          dispatchCommand(
            createSetBeatDurationCommand(cursor, { isRest: !(activeBeat?.isRest ?? false) })
          );
          return;
        case 'toggle-tie':
          if (activeNote) {
            dispatchCommand(
              createSetNoteTechniqueCommand(cursor, { tieDestination: !activeNote.tieDestination })
            );
          }
          return;
        case 'set-tuplet':
          setStickyTuplet(action.ratio);
          dispatchCommand(createSetBeatDurationCommand(cursor, { tuplet: action.ratio }));
          return;
        case 'toggle-technique': {
          if (!activeNote) return;
          switch (action.technique) {
            case 'hammerOrPull':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, { hammerOrPull: !activeNote.hammerOrPull })
              );
              return;
            case 'slideOut':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, {
                  slideOut: activeNote.slideOut ? undefined : 'legato',
                })
              );
              return;
            case 'vibrato':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, {
                  vibrato: activeNote.vibrato === 'none' ? 'slight' : 'none',
                })
              );
              return;
            case 'palmMute':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, { palmMute: !activeNote.palmMute })
              );
              return;
            case 'deadNote':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, { deadNote: !activeNote.deadNote })
              );
              return;
            case 'ghostNote':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, { ghostNote: !activeNote.ghostNote })
              );
              return;
            case 'harmonic':
              dispatchCommand(
                createSetNoteTechniqueCommand(cursor, {
                  harmonic: activeNote.harmonic ? undefined : 'natural',
                })
              );
              return;
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeBeat?.isRest,
    activeNote,
    clipboard,
    copySelectedRange,
    cursor,
    dispatchCommand,
    editorMode,
    fretBufferRef,
    handleRedo,
    handleUndo,
    maxFret,
    moveCaret,
    onDeleteStaffNote,
    onStaffAlterSemitone,
    onStaffLetter,
    onStaffMovePitch,
    onStaffOctave,
    onToggleEnharmonic,
    selectionRange,
    setCursor,
    setStatusMsg,
    setStickyDots,
    setStickyDuration,
    setStickyTuplet,
    stickyDots,
    stickyDuration,
    stickyTuplet,
    writeFretAtCursor,
  ]);
}
