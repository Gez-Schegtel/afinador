// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Modo Edición Estilo Guitar Pro / Modo Partitura (Specs 013 y 046).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import { staveProfileToAlphaTab } from '../../audio/alphatab-runtime';
import { keySignatureAccidental } from '../../core/music/key-signature';
import { formatPitchName, spelledToMidi } from '../../core/music/spelling';
import type { BeatSyncMap } from '../../core/tabs/beat-sync';
import {
  createDeleteStaffNoteCommand,
  createInsertTupletGroupCommand,
  createSetBeatDurationCommand,
  createSetNoteAccidentalCommand,
  createToggleEnharmonicCommand,
  createTransposeStaffNoteCommand,
} from '../../core/tabs/commands';
import type { EditorInputMode } from '../../core/tabs/editor-shortcuts';
import {
  TRACK_CLEF_LABELS,
  resolveTrackClef,
  validateScoreDocument,
  type ScoreDocument,
} from '../../core/tabs/model';
import { type BaseDuration, type DotCount, type TupletRatio } from '../../core/tabs/rhythm';
import { HeaderActions, HeaderSubtitle, useSpaceShortcut } from '../../shell/AppShell';
import type { ScoreRevisionRecord } from '../../storage/tabs-db';
import { EditorCaretGrid } from './editor/EditorCaretGrid';
import { EditorPalette } from './editor/EditorPalette';
import { EditorInlineTools, EditorSidePanel } from './editor/EditorSidePanel';
import { EditorStaffCanvas } from './editor/EditorStaffCanvas';
import { EditorModeBar, EditorStaffTouchBar } from './editor/EditorStaffTouchBar';
import { EditorToolbar } from './editor/EditorToolbar';
import { loadEditorPrefs, saveEditorPrefs, type EditorPrefs } from './editor/editor-prefs';
import { useEditorAutosave } from './editor/useEditorAutosave';
import { useEditorCaret } from './editor/useEditorCaret';
import { useEditorHistory } from './editor/useEditorHistory';
import { useEditorNoteInput } from './editor/useEditorNoteInput';
import { useEditorPreview } from './editor/useEditorPreview';
import { useEditorShortcuts } from './editor/useEditorShortcuts';
import { ScoreSheetHeader } from './ScoreSheetHeader';

interface ScoreEditorProps {
  doc: ScoreDocument;
  activeTrackIndex: number;
  onChangeTrackIndex: (idx: number) => void;
  onReplaceDocument: (nextDoc: ScoreDocument) => void;
  onAutosaveDocument: (doc: ScoreDocument) => Promise<void>;
  onBackToPractice: () => void;
  chordProText?: string;
  onSaveChordProText?: (text: string) => Promise<void>;
  revisions?: readonly ScoreRevisionRecord[];
  onSaveRevision?: (label: string, snapshot: ScoreDocument) => Promise<void>;
  onDeleteRevision?: (revId: string) => Promise<void>;
  beatSyncMap?: BeatSyncMap | null;
  onSaveBeatSyncMap?: (map: BeatSyncMap) => Promise<void>;
  extraModals?: ReactNode;
}

export function ScoreEditor({
  doc,
  activeTrackIndex,
  onChangeTrackIndex,
  onReplaceDocument,
  onAutosaveDocument,
  onBackToPractice,
  chordProText,
  onSaveChordProText,
  revisions = [],
  onSaveRevision,
  onDeleteRevision,
  beatSyncMap = null,
  onSaveBeatSyncMap,
  extraModals,
}: ScoreEditorProps) {
  const [rawStickyRhythm, setRawStickyRhythm] = useState<{
    forBeatKey: string;
    duration: BaseDuration;
    dots: DotCount;
    tuplet: TupletRatio | undefined;
  }>({
    forBeatKey: 'init',
    duration: 8,
    dots: 0,
    tuplet: undefined,
  });
  const [editorPrefs, setEditorPrefs] = useState<EditorPrefs>(() => loadEditorPrefs());
  const [chordMode, setChordMode] = useState(false);
  const [rawSelectedNoteId, setRawSelectedNoteId] = useState<string | undefined>(undefined);
  const [entryOctaveState, setEntryOctaveState] = useState<{
    trackId: string;
    octave: number;
  } | null>(null);
  const [maxFret] = useState(24);
  const [soundFeedback, setSoundFeedback] = useState(true);

  const [showInspector, setShowInspector] = useState(false);
  const [showInstrumentInput, setShowInstrumentInput] = useState(false);
  const [showChordModal, setShowChordModal] = useState(false);
  const [showBendModal, setShowBendModal] = useState(false);
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [showSplitChordPro, setShowSplitChordPro] = useState(false);
  const [showBeatMapper, setShowBeatMapper] = useState(false);
  const [showDiffViewer, setShowDiffViewer] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { autosaveStatus, setAutosaveStatus, scheduleAutosave } = useEditorAutosave({
    onAutosaveDocument,
    onError: setStatusMsg,
  });

  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const {
    canUndo,
    canRedo,
    clearHistoryForDoc,
    dispatchCommand,
    handleUndo,
    handleRedo,
  } = useEditorHistory({
    doc,
    docRef,
    onReplaceDocument,
    scheduleAutosave,
    setAutosaveStatus,
    setStatusMsg,
  });

  const {
    cursor,
    setCursor,
    selectionRange,
    clipboard,
    fretBufferRef,
    copySelectedRange,
    moveCaret,
  } = useEditorCaret({
    docRef,
    doc,
    activeTrackIndex,
    stickyDuration: rawStickyRhythm.duration,
    stickyDots: rawStickyRhythm.dots,
    stickyTuplet: rawStickyRhythm.tuplet,
    dispatchCommand,
  });

  const activeTrack = doc.tracks[cursor.trackIndex] ?? doc.tracks[0];
  const canUseTab = Boolean(activeTrack && (activeTrack.isPercussion || activeTrack.tuning.length > 0));
  const editorMode: EditorInputMode = activeTrack?.isPercussion
    ? 'tab'
    : !canUseTab
      ? 'staff'
      : editorPrefs.preferredMode;
  const effectiveStaveProfile =
    !activeTrack || activeTrack.isPercussion || activeTrack.tuning.length === 0
      ? alphaTab.StaveProfile.Score
      : staveProfileToAlphaTab(editorPrefs.staveProfile, false);

  const { previewContainerRef, isPreviewPlaying, togglePlayPreview } = useEditorPreview({
    doc,
    docRef,
    activeTrackIndex,
    staveProfile: effectiveStaveProfile,
    playChordBacking: editorPrefs.playChordBacking,
  });

  useSpaceShortcut(togglePlayPreview);

  const updatePrefs = useCallback((patch: Partial<EditorPrefs>) => {
    setEditorPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveEditorPrefs(next);
      return next;
    });
  }, []);

  const stringCount = activeTrack?.isPercussion ? 1 : Math.max(1, activeTrack?.tuning.length ?? 6);
  const activeBar = activeTrack?.bars[cursor.barIndex];
  const activeVoice = activeBar?.voices[cursor.voiceIndex] ?? activeBar?.voices[0];
  const activeBeat = activeVoice?.beats[cursor.beatIndex];
  const selectedNoteId =
    rawSelectedNoteId && activeBeat?.notes.some((n) => n.id === rawSelectedNoteId)
      ? rawSelectedNoteId
      : undefined;
  const activeNote =
    (selectedNoteId ? activeBeat?.notes.find((n) => n.id === selectedNoteId) : undefined) ??
    activeBeat?.notes.find((n) => n.stringIndex === cursor.stringIndex) ??
    (activeTrack?.tuning.length === 0 ? activeBeat?.notes[0] : undefined);
  const currentMasterBar = doc.masterBars[cursor.barIndex];
  const activeKeyFifths = currentMasterBar?.keySignature.fifths ?? 0;

  const activeBeatKey = `${cursor.trackIndex}:${cursor.barIndex}:${cursor.voiceIndex}:${cursor.beatIndex}:${activeBeat?.id ?? 'none'}`;
  const stickyDuration =
    rawStickyRhythm.forBeatKey === activeBeatKey
      ? rawStickyRhythm.duration
      : (activeBeat?.duration ?? rawStickyRhythm.duration);
  const stickyDots =
    rawStickyRhythm.forBeatKey === activeBeatKey
      ? rawStickyRhythm.dots
      : (activeBeat?.dots ?? rawStickyRhythm.dots);
  const stickyTuplet =
    rawStickyRhythm.forBeatKey === activeBeatKey
      ? rawStickyRhythm.tuplet
      : (activeBeat ? activeBeat.tuplet : rawStickyRhythm.tuplet);

  const setStickyDuration = useCallback(
    (duration: BaseDuration) =>
      setRawStickyRhythm({ forBeatKey: activeBeatKey, duration, dots: stickyDots, tuplet: stickyTuplet }),
    [activeBeatKey, stickyDots, stickyTuplet]
  );
  const setStickyDots = useCallback(
    (dots: DotCount) =>
      setRawStickyRhythm({ forBeatKey: activeBeatKey, duration: stickyDuration, dots, tuplet: stickyTuplet }),
    [activeBeatKey, stickyDuration, stickyTuplet]
  );
  const setStickyTuplet = useCallback(
    (tuplet: TupletRatio | undefined) =>
      setRawStickyRhythm({ forBeatKey: activeBeatKey, duration: stickyDuration, dots: stickyDots, tuplet }),
    [activeBeatKey, stickyDuration, stickyDots]
  );

  const defaultOctave = useMemo(() => {
    const clef = activeTrack ? resolveTrackClef(activeTrack) : 'treble';
    if (clef === 'bass-8vb') return 2;
    if (clef === 'bass' || clef === 'treble-8vb') return 3;
    return 4;
  }, [activeTrack]);
  const entryOctave =
    entryOctaveState && entryOctaveState.trackId === (activeTrack?.id ?? '')
      ? entryOctaveState.octave
      : defaultOctave;

  const {
    midiEnabled,
    setMidiEnabled,
    midiSupported,
    writeStaffPitch,
    writeFretAtCursor,
    handleStaffLetter,
  } = useEditorNoteInput({
    docRef,
    cursor,
    activeTrack,
    activeNote,
    activeKeyFifths,
    selectedNoteId,
    chordMode,
    autoAdvance: editorPrefs.autoAdvance,
    soundFeedback,
    maxFret,
    stickyDuration,
    stickyDots,
    stickyTuplet,
    setCursor,
    setSelectedNoteId: setRawSelectedNoteId,
    setStatusMsg,
    dispatchCommand,
  });

  useEditorShortcuts({
    editorMode,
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
    onStaffLetter: handleStaffLetter,
    onStaffMovePitch: (steps) =>
      dispatchCommand(
        createTransposeStaffNoteCommand(cursor, { noteId: selectedNoteId, diatonicSteps: steps, maxFret })
      ),
    onStaffAlterSemitone: (delta) =>
      dispatchCommand(
        createTransposeStaffNoteCommand(cursor, { noteId: selectedNoteId, semitones: delta, maxFret })
      ),
    onStaffOctave: (delta) =>
      dispatchCommand(
        createTransposeStaffNoteCommand(cursor, { noteId: selectedNoteId, octaves: delta, maxFret })
      ),
    onToggleEnharmonic: () =>
      dispatchCommand(createToggleEnharmonicCommand(cursor, { noteId: selectedNoteId })),
    onDeleteStaffNote: () =>
      dispatchCommand(createDeleteStaffNoteCommand(cursor, selectedNoteId)),
    dispatchCommand,
    handleUndo,
    handleRedo,
  });

  const handleCreateDocument = (created: ScoreDocument) => {
    docRef.current = created;
    clearHistoryForDoc(created.id);
    onReplaceDocument(created);
    scheduleAutosave(created);
    setCursor({ trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 });
    setRawSelectedNoteId(undefined);
  };

  const hasAnyChords = useMemo(
    () =>
      Boolean(
        activeTrack?.bars.some((b) =>
          (b.voices[0]?.beats ?? []).some((bt) => Boolean(bt.chordSymbol?.trim()))
        )
      ),
    [activeTrack]
  );
  const docValidation = useMemo(() => validateScoreDocument(doc), [doc]);

  return (
    <>
      <HeaderSubtitle>
        Estudio · {doc.title} · {docValidation.valid ? 'Compases completos' : `${docValidation.issues.length} avisos`}
      </HeaderSubtitle>
      <HeaderActions>
        <span className="desktop-shortcut-hint">
          {editorMode === 'staff'
            ? 'A–G: Nota · 1–7: Figura · ↑/↓: Grado · Alt+↑/↓: Octava · J: Enarm. · Ctrl+Z/Y: Deshacer'
            : '0–9: Traste · +/−: Duración · Alt+↑/↓: Cuerda · Ctrl+Z/Y: Deshacer/Rehacer'}
        </span>
      </HeaderActions>

      <div className="editor-shell">
        <EditorToolbar
          doc={doc}
          activeTrackIndex={activeTrackIndex}
          autosaveStatus={autosaveStatus}
          canUndo={canUndo}
          canRedo={canRedo}
          isPreviewPlaying={isPreviewPlaying}
          soundFeedback={soundFeedback}
          midiEnabled={midiEnabled}
          midiSupported={midiSupported}
          showBeatMapper={showBeatMapper}
          showDiffViewer={showDiffViewer}
          revisionCount={revisions.length}
          showExportPanel={showExportPanel}
          statusMsg={statusMsg}
          onBackToPractice={onBackToPractice}
          onDispatchCommand={dispatchCommand}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onTogglePreview={togglePlayPreview}
          onToggleSoundFeedback={() => setSoundFeedback((s) => !s)}
          onToggleMidi={() => setMidiEnabled((m) => !m)}
          onToggleBeatMapper={() => setShowBeatMapper((s) => !s)}
          onToggleDiffViewer={() => setShowDiffViewer((s) => !s)}
          onToggleExportPanel={() => setShowExportPanel((s) => !s)}
          onCloseExportPanel={() => setShowExportPanel(false)}
          onCreateDocument={handleCreateDocument}
        />

        <div className="editor-workspace">
          <EditorPalette
            cursor={cursor}
            activeTrack={activeTrack}
            selectedNoteId={selectedNoteId}
            stickyDuration={stickyDuration}
            stickyDots={stickyDots}
            stickyTuplet={stickyTuplet}
            activeBeat={activeBeat}
            activeNote={activeNote}
            currentMasterBar={currentMasterBar}
            masterBarCount={doc.masterBars.length}
            trackCount={doc.tracks.length}
            maxFret={maxFret}
            showInspector={showInspector}
            showInstrumentInput={showInstrumentInput}
            showSplitChordPro={showSplitChordPro}
            onSetStickyDuration={setStickyDuration}
            onSetStickyDots={setStickyDots}
            onSetStickyTuplet={setStickyTuplet}
            onDispatchCommand={dispatchCommand}
            onSetCursor={setCursor}
            onOpenChordModal={() => setShowChordModal(true)}
            onOpenBendModal={() => setShowBendModal(true)}
            onToggleInspector={() => setShowInspector((s) => !s)}
            onToggleInstrumentInput={() => setShowInstrumentInput((s) => !s)}
            onToggleSplitChordPro={() => setShowSplitChordPro((s) => !s)}
          />

          <main className="editor-main-col">
            <EditorModeBar
              editorMode={editorMode}
              canUseTab={canUseTab}
              isPercussion={Boolean(activeTrack?.isPercussion)}
              autoAdvance={editorPrefs.autoAdvance}
              chordMode={chordMode}
              staveProfile={editorPrefs.staveProfile}
              playChordBacking={editorPrefs.playChordBacking}
              hasAnyChords={hasAnyChords}
              onChangeMode={(mode) => updatePrefs({ preferredMode: mode })}
              onToggleAutoAdvance={() => updatePrefs({ autoAdvance: !editorPrefs.autoAdvance })}
              onToggleChordMode={() => setChordMode((c) => !c)}
              onToggleChordBacking={() =>
                updatePrefs({ playChordBacking: !editorPrefs.playChordBacking })
              }
              onChangeStaveProfile={(staveProfile) => updatePrefs({ staveProfile })}
            />

            {editorMode === 'staff' ? (
              <>
                <EditorStaffCanvas
                  doc={doc}
                  cursor={cursor}
                  activeTrack={activeTrack}
                  activeBar={activeBar}
                  currentMasterBar={currentMasterBar}
                  activeNoteId={selectedNoteId}
                  chordMode={chordMode}
                  onSetCursor={setCursor}
                  onSelectNoteId={setRawSelectedNoteId}
                  onDispatchCommand={dispatchCommand}
                  onWriteStaffPitch={writeStaffPitch}
                />
                <EditorStaffTouchBar
                  stickyDuration={stickyDuration}
                  stickyDots={stickyDots}
                  stickyTuplet={stickyTuplet}
                  isRest={Boolean(activeBeat?.isRest)}
                  keyFifths={activeKeyFifths}
                  entryOctave={entryOctave}
                  hasActiveNote={Boolean(activeNote)}
                  activeAccidental={activeNote?.spelledAccidental}
                  activeChordSymbol={activeBeat?.chordSymbol}
                  onSelectDuration={(dur) => {
                    setStickyDuration(dur);
                    dispatchCommand(createSetBeatDurationCommand(cursor, { duration: dur }));
                  }}
                  onCycleDots={() => {
                    const nextDots: DotCount = stickyDots === 0 ? 1 : stickyDots === 1 ? 2 : 0;
                    setStickyDots(nextDots);
                    dispatchCommand(createSetBeatDurationCommand(cursor, { dots: nextDots }));
                  }}
                  onInsertTriplet={() => {
                    const ratio: TupletRatio = { enter: 3, in: 2 };
                    setStickyTuplet(ratio);
                    dispatchCommand(createInsertTupletGroupCommand(cursor, stickyDuration, ratio));
                  }}
                  onToggleRest={() =>
                    dispatchCommand(
                      createSetBeatDurationCommand(cursor, { isRest: !(activeBeat?.isRest ?? false) })
                    )
                  }
                  onOpenChordModal={() => setShowChordModal(true)}
                  onPressLetter={(letter) => {
                    const acc = keySignatureAccidental(activeKeyFifths, letter);
                    const midi = spelledToMidi({ letter, accidental: acc, octave: entryOctave });
                    writeStaffPitch(midi, { addToChord: chordMode });
                  }}
                  onChangeOctave={(delta) =>
                    setEntryOctaveState({
                      trackId: activeTrack?.id ?? '',
                      octave: Math.max(1, Math.min(6, entryOctave + delta)),
                    })
                  }
                  onSetAccidental={(acc) =>
                    dispatchCommand(
                      createSetNoteAccidentalCommand(cursor, acc, { noteId: selectedNoteId, maxFret })
                    )
                  }
                  onStepPitch={(steps) =>
                    dispatchCommand(
                      createTransposeStaffNoteCommand(cursor, {
                        noteId: selectedNoteId,
                        diatonicSteps: steps,
                        maxFret,
                      })
                    )
                  }
                />
              </>
            ) : (
              <EditorCaretGrid
                doc={doc}
                cursor={cursor}
                activeTrack={activeTrack}
                activeBar={activeBar}
                activeNote={activeNote}
                currentMasterBar={currentMasterBar}
                stringCount={stringCount}
                onSetCursor={setCursor}
                onDispatchCommand={dispatchCommand}
                onWriteFretAtCursor={writeFretAtCursor}
              />
            )}

            <EditorInlineTools
              doc={doc}
              cursor={cursor}
              activeTrack={activeTrack}
              activeBeat={activeBeat}
              activeNote={activeNote}
              showInstrumentInput={showInstrumentInput}
              showSplitChordPro={showSplitChordPro}
              showBeatMapper={showBeatMapper}
              showDiffViewer={showDiffViewer}
              chordProText={chordProText}
              revisions={revisions}
              beatSyncMap={beatSyncMap}
              onSetCursor={setCursor}
              onWriteFretAtCursor={writeFretAtCursor}
              onDispatchCommand={dispatchCommand}
              onSaveChordProText={onSaveChordProText}
              onSaveRevision={onSaveRevision}
              onDeleteRevision={onDeleteRevision}
              onSaveBeatSyncMap={onSaveBeatSyncMap}
              onTogglePlayPreview={togglePlayPreview}
              onStatusMsg={setStatusMsg}
            />

            <section className="score-stage theme-endurend-dark">
              <div className="tuning-changes">
                Vista previa en pentagrama/tablatura ({activeTrack?.name ?? 'Pista'} ·{' '}
                {activeTrack?.tuning.length
                  ? activeTrack.tuning.map(formatPitchName).join(' ')
                  : activeTrack
                    ? TRACK_CLEF_LABELS[resolveTrackClef(activeTrack)]
                    : 'Percusión'}
                )
              </div>
              <ScoreSheetHeader doc={doc} />
              <div ref={previewContainerRef} className="score-viewport" />
            </section>
          </main>
        </div>

        <EditorSidePanel
          doc={doc}
          cursor={cursor}
          activeBeat={activeBeat}
          activeNote={activeNote}
          showInspector={showInspector}
          showBendModal={showBendModal}
          showChordModal={showChordModal}
          onChangeTrackIndex={onChangeTrackIndex}
          onSetCursor={setCursor}
          onDispatchCommand={dispatchCommand}
          onCloseBendModal={() => setShowBendModal(false)}
          onCloseChordModal={() => setShowChordModal(false)}
        />

        {extraModals}
      </div>
    </>
  );
}
