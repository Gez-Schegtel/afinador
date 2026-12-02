// SPDX-License-Identifier: GPL-3.0-or-later
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  createInsertOrAppendBarCommand,
  type BeatLocationRange,
  type CursorPosition,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import {
  INITIAL_FRET_BUFFER,
  resetFretBuffer,
  type FretBufferState,
} from '../../../core/tabs/fret-input-buffer';
import type { ScoreBeat, ScoreDocument } from '../../../core/tabs/model';
import { inspectVoiceRhythm } from '../../../core/tabs/rest-completion';

interface UseEditorCaretOptions {
  readonly docRef: RefObject<ScoreDocument>;
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly dispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => ScoreDocument;
}

function clampCursorToDoc(
  prev: CursorPosition,
  doc: ScoreDocument,
  activeTrackIndex: number
): CursorPosition {
  const barIndex = Math.min(prev.barIndex, Math.max(0, doc.masterBars.length - 1));
  if (prev.trackIndex === activeTrackIndex && prev.barIndex === barIndex) {
    return prev;
  }
  return {
    ...prev,
    trackIndex: activeTrackIndex,
    barIndex,
  };
}

export function useEditorCaret({
  docRef,
  doc,
  activeTrackIndex,
  dispatchCommand,
}: UseEditorCaretOptions) {
  const [rawCursor, setRawCursor] = useState<CursorPosition>({
    trackIndex: activeTrackIndex,
    barIndex: 0,
    voiceIndex: 0,
    beatIndex: 0,
    stringIndex: 0,
  });
  const [selectionAnchor, setSelectionAnchor] = useState<CursorPosition | null>(null);
  const [clipboard, setClipboard] = useState<ScoreBeat[]>([]);
  const fretBufferRef = useRef<FretBufferState>(INITIAL_FRET_BUFFER);

  // Derivado en render para acotar pista y compás sin setState en efectos (Spec 022).
  const cursor = useMemo(
    () => clampCursorToDoc(rawCursor, doc, activeTrackIndex),
    [rawCursor, doc, activeTrackIndex]
  );

  const setCursor = useCallback(
    (action: SetStateAction<CursorPosition>) => {
      setRawCursor((prev) => {
        const current = clampCursorToDoc(prev, docRef.current, activeTrackIndex);
        return typeof action === 'function' ? action(current) : action;
      });
    },
    [activeTrackIndex, docRef]
  );

  const selectionRange = useMemo<BeatLocationRange | null>(() => {
    if (!selectionAnchor) return null;
    const aFirst =
      selectionAnchor.barIndex < cursor.barIndex ||
      (selectionAnchor.barIndex === cursor.barIndex && selectionAnchor.beatIndex <= cursor.beatIndex);
    const start = aFirst ? selectionAnchor : cursor;
    const end = aFirst ? cursor : selectionAnchor;
    return {
      trackIndex: cursor.trackIndex,
      voiceIndex: cursor.voiceIndex,
      startBar: start.barIndex,
      startBeat: start.beatIndex,
      endBar: end.barIndex,
      endBeat: end.beatIndex,
    };
  }, [selectionAnchor, cursor]);

  const copySelectedRange = useCallback((): ScoreBeat[] => {
    const t = docRef.current.tracks[cursor.trackIndex];
    if (!t) return [];
    const range = selectionRange ?? {
      trackIndex: cursor.trackIndex,
      voiceIndex: cursor.voiceIndex,
      startBar: cursor.barIndex,
      startBeat: cursor.beatIndex,
      endBar: cursor.barIndex,
      endBeat: cursor.beatIndex,
    };
    const collected: ScoreBeat[] = [];
    for (let b = range.startBar; b <= range.endBar; b++) {
      const beats = t.bars[b]?.voices[range.voiceIndex]?.beats ?? [];
      const from = b === range.startBar ? range.startBeat : 0;
      const to = b === range.endBar ? range.endBeat : beats.length - 1;
      for (let i = from; i <= to; i++) {
        if (beats[i]) collected.push(structuredClone(beats[i]!));
      }
    }
    setClipboard(collected);
    return collected;
  }, [cursor, docRef, selectionRange]);

  const moveCaret = useCallback(
    (dBar: number, dBeat: number, dString: number, keepSelection = false) => {
      fretBufferRef.current = resetFretBuffer();
      const d = docRef.current;
      const tr = d.tracks[cursor.trackIndex];
      if (!tr) return;

      if (keepSelection && !selectionAnchor) {
        setSelectionAnchor(cursor);
      } else if (!keepSelection && selectionAnchor) {
        setSelectionAnchor(null);
      }

      let nextBar = cursor.barIndex + dBar;
      let nextBeat = cursor.beatIndex + dBeat;
      const maxStr = tr.isPercussion ? 0 : Math.max(0, tr.tuning.length - 1);
      const nextStr = Math.max(0, Math.min(maxStr, cursor.stringIndex + dString));

      // `→` al final del último compás completo crea automáticamente un compás vacío
      if (dBeat > 0) {
        const curBeats = tr.bars[cursor.barIndex]?.voices[cursor.voiceIndex]?.beats ?? [];
        if (nextBeat >= curBeats.length) {
          if (cursor.barIndex >= tr.bars.length - 1) {
            const mb = d.masterBars[cursor.barIndex];
            const rep = mb ? inspectVoiceRhythm(curBeats, mb.timeSignature) : null;
            if (rep?.status === 'complete') {
              dispatchCommand(createInsertOrAppendBarCommand(cursor.barIndex));
              setCursor({
                ...cursor,
                barIndex: cursor.barIndex + 1,
                beatIndex: 0,
                stringIndex: nextStr,
              });
              return;
            }
          }
          nextBar = Math.min(tr.bars.length - 1, cursor.barIndex + 1);
          nextBeat = 0;
        }
      } else if (nextBeat < 0) {
        if (cursor.barIndex > 0) {
          nextBar = cursor.barIndex - 1;
          const prevBeats = tr.bars[nextBar]?.voices[cursor.voiceIndex]?.beats ?? [];
          nextBeat = Math.max(0, prevBeats.length - 1);
        } else {
          nextBeat = 0;
        }
      }

      nextBar = Math.max(0, Math.min(tr.bars.length - 1, nextBar));
      const targetLen = tr.bars[nextBar]?.voices[cursor.voiceIndex]?.beats.length ?? 1;
      nextBeat = Math.max(0, Math.min(targetLen - 1, nextBeat));

      setCursor({
        ...cursor,
        barIndex: nextBar,
        beatIndex: nextBeat,
        stringIndex: nextStr,
      });
    },
    [cursor, dispatchCommand, docRef, selectionAnchor, setCursor]
  );

  return {
    cursor,
    setCursor,
    selectionRange,
    clipboard,
    fretBufferRef,
    copySelectedRange,
    moveCaret,
  };
}
