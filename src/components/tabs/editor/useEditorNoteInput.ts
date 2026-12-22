// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useRef, useState, type RefObject, type SetStateAction } from 'react';
import { ReferenceToneEngine } from '../../../audio/reference-tone';
import { DEFAULT_A4_HZ } from '../../../core/music/notes';
import type { Letter } from '../../../core/music/spelling';
import {
  checkMidiTrackRange,
  createSetNoteFretCommand,
  createSetStaffNoteCommand,
  type CursorPosition,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import {
  computeNoteMidi,
  resolveTrackClef,
  type ScoreDocument,
  type ScoreNote,
  type ScoreTrack,
} from '../../../core/tabs/model';
import type { BaseDuration, DotCount, TupletRatio } from '../../../core/tabs/rhythm';
import {
  defaultReferenceMidiForClef,
  nearestDiatonicMidiForLetter,
} from '../../../core/tabs/staff-notation';
import { buildAutoAdvancePlan } from './useEditorCaret';

interface MIDIAccessLike {
  inputs: Map<string, { onmidimessage: ((ev: { data: Uint8Array }) => void) | null }>;
}

interface UseEditorNoteInputOptions {
  readonly docRef: RefObject<ScoreDocument>;
  readonly cursor: CursorPosition;
  readonly activeTrack: ScoreTrack | undefined;
  readonly activeNote: ScoreNote | undefined;
  readonly activeKeyFifths: number;
  readonly selectedNoteId: string | undefined;
  readonly chordMode: boolean;
  readonly autoAdvance: boolean;
  readonly soundFeedback: boolean;
  readonly maxFret: number;
  readonly stickyDuration: BaseDuration;
  readonly stickyDots: DotCount;
  readonly stickyTuplet: TupletRatio | undefined;
  readonly setCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly setSelectedNoteId: (id: string | undefined) => void;
  readonly setStatusMsg: (msg: string | null) => void;
  readonly dispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => ScoreDocument;
}

export function useEditorNoteInput({
  docRef,
  cursor,
  activeTrack,
  activeNote,
  activeKeyFifths,
  selectedNoteId,
  chordMode,
  autoAdvance,
  soundFeedback,
  maxFret,
  stickyDuration,
  stickyDots,
  stickyTuplet,
  setCursor,
  setSelectedNoteId,
  setStatusMsg,
  dispatchCommand,
}: UseEditorNoteInputOptions) {
  const toneRef = useRef<ReferenceToneEngine | null>(null);
  const [midiEnabled, setMidiEnabled] = useState(false);
  const [midiSupported] = useState(
    () => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
  );

  useEffect(() => {
    const tone = new ReferenceToneEngine(undefined, { voice: 'guitar' });
    toneRef.current = tone;
    return () => {
      tone.dispose();
      toneRef.current = null;
    };
  }, []);

  const writeStaffPitch = useCallback(
    (midi: number, opts: { barIndex?: number; beatIndex?: number; addToChord: boolean }) => {
      const targetPos: CursorPosition = {
        ...cursor,
        barIndex: opts.barIndex ?? cursor.barIndex,
        beatIndex: opts.beatIndex ?? cursor.beatIndex,
      };
      const track = docRef.current.tracks[targetPos.trackIndex];
      if (!track) return;

      const rangeCheck = checkMidiTrackRange(midi, track, maxFret);
      if (!rangeCheck.inRange) {
        setStatusMsg(
          'Nota fuera del rango de trastes del instrumento; en tablatura puede adaptarse de octava.'
        );
      }

      const cmd = createSetStaffNoteCommand(targetPos, {
        midi,
        mode: opts.addToChord ? 'toggle-chord' : 'replace',
        maxFret,
        selectedNoteId: opts.beatIndex === undefined ? selectedNoteId : undefined,
      });

      if (autoAdvance && !opts.addToChord) {
        const afterWrite = cmd.execute(docRef.current);
        const plan = buildAutoAdvancePlan(
          afterWrite,
          targetPos,
          stickyDuration,
          stickyDots,
          stickyTuplet
        );
        dispatchCommand(cmd, [...plan.extraCommands]);
        setCursor(plan.nextCursor);
        setSelectedNoteId(undefined);
      } else {
        dispatchCommand(cmd);
        setCursor(targetPos);
      }

      if (soundFeedback && !track.isPercussion) {
        void toneRef.current?.play(midi, DEFAULT_A4_HZ, 0.55, track.family === 'bass' ? 'synth' : 'guitar');
      }
    },
    [
      autoAdvance,
      cursor,
      dispatchCommand,
      docRef,
      maxFret,
      selectedNoteId,
      setCursor,
      setSelectedNoteId,
      setStatusMsg,
      soundFeedback,
      stickyDots,
      stickyDuration,
      stickyTuplet,
    ]
  );

  const writeFretAtCursor = useCallback(
    (fretOrMidi: number, customCursor?: CursorPosition) => {
      const pos = customCursor ?? cursor;
      const track = docRef.current.tracks[pos.trackIndex];
      if (!track) return;
      if (!track.isPercussion && track.tuning.length === 0) {
        writeStaffPitch(fretOrMidi, { addToChord: chordMode });
        return;
      }
      dispatchCommand(createSetNoteFretCommand(pos, fretOrMidi));
      if (soundFeedback && !track.isPercussion && track.tuning[pos.stringIndex]) {
        const midi = computeNoteMidi(track.tuning, track.capo, pos.stringIndex, fretOrMidi);
        void toneRef.current?.play(midi, DEFAULT_A4_HZ, 0.55, track.family === 'bass' ? 'synth' : 'guitar');
      }
    },
    [chordMode, cursor, dispatchCommand, docRef, soundFeedback, writeStaffPitch]
  );

  const handleStaffLetter = useCallback(
    (letter: Letter, addToChord: boolean) => {
      const refMidi =
        activeNote?.midi ??
        defaultReferenceMidiForClef(activeTrack ? resolveTrackClef(activeTrack) : 'treble');
      const target = nearestDiatonicMidiForLetter(letter, refMidi, activeKeyFifths);
      writeStaffPitch(target.midi, { addToChord: addToChord || chordMode });
    },
    [activeKeyFifths, activeNote?.midi, activeTrack, chordMode, writeStaffPitch]
  );

  // Web MIDI opcional en escritorio
  useEffect(() => {
    if (!midiEnabled || !midiSupported) return;
    let disposed = false;
    const attachedInputs: { onmidimessage: null }[] = [];

    const nav = navigator as Navigator & {
      requestMIDIAccess?: () => Promise<MIDIAccessLike>;
    };
    void nav.requestMIDIAccess?.()
      .then((access) => {
        if (disposed) return;
        for (const input of access.inputs.values()) {
          input.onmidimessage = (ev) => {
            if (!ev.data) return;
            const [status, noteMidi, velocity] = ev.data;
            if ((status! & 0xf0) === 0x90 && (velocity ?? 0) > 0 && noteMidi !== undefined) {
              const t = docRef.current.tracks[cursor.trackIndex];
              if (!t || t.isPercussion) return;
              if (t.tuning.length === 0) {
                writeStaffPitch(noteMidi, { addToChord: chordMode });
                return;
              }
              for (let si = t.tuning.length - 1; si >= 0; si--) {
                const candidate = noteMidi - computeNoteMidi(t.tuning, t.capo, si, 0);
                if (candidate >= 0 && candidate <= maxFret) {
                  writeFretAtCursor(candidate, { ...cursor, stringIndex: si });
                  break;
                }
              }
            }
          };
          attachedInputs.push(input as unknown as { onmidimessage: null });
        }
      })
      .catch(() => setMidiEnabled(false));

    return () => {
      disposed = true;
      attachedInputs.forEach((inp) => {
        inp.onmidimessage = null;
      });
    };
  }, [
    midiEnabled,
    midiSupported,
    cursor,
    docRef,
    maxFret,
    chordMode,
    writeFretAtCursor,
    writeStaffPitch,
  ]);

  return {
    midiEnabled,
    setMidiEnabled,
    midiSupported,
    writeStaffPitch,
    writeFretAtCursor,
    handleStaffLetter,
  };
}
