// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Modo Edición Estilo Guitar Pro / Estudio Creativo (Spec 013).
 * Implementa Command Bus reversible, Caret inmediato (< 16 ms), buffer de trastes 400 ms,
 * semáforo rítmico PPQ = 960, completado exacto de silencios, Alt+↑/↓, copy-on-write,
 * autoguardado debounced 1.5 s, inspector multipista y entrada desde diapasón/Web MIDI.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import { createAlphaTabSettings } from '../../audio/alphatab-runtime';
import { ReferenceToneEngine } from '../../audio/reference-tone';
import { DEFAULT_A4_HZ } from '../../core/music/notes';
import { formatPitchName } from '../../core/music/spelling';
import { documentToAlphaTabScore } from '../../core/tabs/alphatab-bridge';
import type { BeatSyncMap } from '../../core/tabs/beat-sync';
import {
  createSetNoteFretCommand,
  type CursorPosition,
  type ScoreCommand,
} from '../../core/tabs/commands';
import { CommandHistory } from '../../core/tabs/history';
import {
  computeNoteMidi,
  validateScoreDocument,
  type ScoreDocument,
} from '../../core/tabs/model';
import { type BaseDuration, type DotCount, type TupletRatio } from '../../core/tabs/rhythm';
import { HeaderActions, HeaderSubtitle, useSpaceShortcut } from '../../shell/AppShell';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import type { ScoreRevisionRecord } from '../../storage/tabs-db';
import { EditorCaretGrid } from './editor/EditorCaretGrid';
import { EditorPalette } from './editor/EditorPalette';
import { EditorInlineTools, EditorSidePanel } from './editor/EditorSidePanel';
import { EditorToolbar } from './editor/EditorToolbar';
import { useEditorCaret } from './editor/useEditorCaret';
import { useEditorShortcuts } from './editor/useEditorShortcuts';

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

interface MIDIAccessLike {
  inputs: Map<string, { onmidimessage: ((ev: { data: Uint8Array }) => void) | null }>;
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
  const [stickyDuration, setStickyDuration] = useState<BaseDuration>(8);
  const [stickyDots, setStickyDots] = useState<DotCount>(0);
  const [stickyTuplet, setStickyTuplet] = useState<TupletRatio | undefined>(undefined);
  const [maxFret] = useState(24);
  const [soundFeedback, setSoundFeedback] = useState(true);
  const [midiEnabled, setMidiEnabled] = useState(false);
  const [midiSupported] = useState(() => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator);

  const [autosaveStatus, setAutosaveStatus] = useState<'saved' | 'saving' | 'cow'>('saved');
  const [showInspector, setShowInspector] = useState(false);
  const [showInstrumentInput, setShowInstrumentInput] = useState(false);
  const [showBendModal, setShowBendModal] = useState(false);
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [showSplitChordPro, setShowSplitChordPro] = useState(false);
  const [showBeatMapper, setShowBeatMapper] = useState(false);
  const [showDiffViewer, setShowDiffViewer] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [historyMeta, setHistoryMeta] = useState({
    lastDocId: doc.id,
    canUndo: false,
    canRedo: false,
  });

  const historyRef = useRef(new CommandHistory());
  const toneRef = useRef<ReferenceToneEngine | null>(null);
  const docRef = useRef(doc);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Preview sincronizado con alphaTab Worker (debounced 220ms tras mutaciones)
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewApiRef = useRef<alphaTab.AlphaTabApi | null>(null);

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  // Limpiar historial solo cuando el usuario abre una partitura distinta (no copy-on-write)
  const prevOriginRef = useRef(doc.id);
  useEffect(() => {
    if (doc.id !== prevOriginRef.current && doc.origin.sourceId !== prevOriginRef.current) {
      historyRef.current.clear();
    }
    prevOriginRef.current = doc.id;
  }, [doc.id, doc.origin.sourceId]);

  useEffect(() => {
    const tone = new ReferenceToneEngine();
    toneRef.current = tone;
    return () => {
      tone.dispose();
      toneRef.current = null;
    };
  }, []);

  // Autoguardado continuo en IndexedDB (1.5 s de debounce)
  const scheduleAutosave = useCallback(
    (updatedDoc: ScoreDocument) => {
      setAutosaveStatus('saving');
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        void onAutosaveDocument(updatedDoc).then(() => setAutosaveStatus('saved'));
      }, 1500);
    },
    [onAutosaveDocument]
  );

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const syncHistoryMeta = useCallback((nextDocId: string) => {
    setHistoryMeta({
      lastDocId: nextDocId,
      canUndo: historyRef.current.canUndo(),
      canRedo: historyRef.current.canRedo(),
    });
  }, []);

  const dispatchCommand = useCallback(
    (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => {
      let baseDoc = docRef.current;
      let cowNotice = false;
      // Copy-on-write sobre orígenes inmutables (Fábrica o Catálogo)
      if (baseDoc.origin.kind === 'factory' || baseDoc.origin.kind === 'catalog') {
        baseDoc = {
          ...baseDoc,
          id: `studio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          origin: {
            kind: 'studio',
            sourceId: baseDoc.id,
            sourceName: baseDoc.title,
            importedAt: new Date().toISOString(),
          },
        };
        cowNotice = true;
      }

      const nextDoc =
        batchExtra && batchExtra.length > 0
          ? historyRef.current.dispatchBatch(baseDoc, cmd.label, [cmd, ...batchExtra])
          : historyRef.current.dispatch(baseDoc, cmd);

      docRef.current = nextDoc;
      syncHistoryMeta(nextDoc.id);
      onReplaceDocument(nextDoc);
      scheduleAutosave(nextDoc);
      if (cowNotice) {
        setAutosaveStatus('cow');
        setStatusMsg('Copia editable creada en «Mis Tabs / Estudio» sin alterar el original.');
      }
      return nextDoc;
    },
    [onReplaceDocument, scheduleAutosave, syncHistoryMeta]
  );

  const handleUndo = useCallback(() => {
    const { doc: undoneDoc } = historyRef.current.undo(docRef.current);
    docRef.current = undoneDoc;
    syncHistoryMeta(undoneDoc.id);
    onReplaceDocument(undoneDoc);
    scheduleAutosave(undoneDoc);
  }, [onReplaceDocument, scheduleAutosave, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const { doc: redoneDoc } = historyRef.current.redo(docRef.current);
    docRef.current = redoneDoc;
    syncHistoryMeta(redoneDoc.id);
    onReplaceDocument(redoneDoc);
    scheduleAutosave(redoneDoc);
  }, [onReplaceDocument, scheduleAutosave, syncHistoryMeta]);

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
    dispatchCommand,
  });

  // Motor alphaTab de vista previa en tiempo real (debounced 220ms para que el Caret sea < 16ms)
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const settings = createAlphaTabSettings('endurend-dark');
    settings.display.scale = 0.88;
    const api = new alphaTab.AlphaTabApi(el, settings);
    previewApiRef.current = api;

    const unsubState = api.playerStateChanged.on((args) => {
      const playing = args.state === alphaTab.synth.PlayerState.Playing;
      setIsPreviewPlaying(playing);
      audioArbitrator.setActive('tabs', playing);
    });
    const unreg = audioArbitrator.register('tabs', {
      stop: () => {
        api.pause();
        audioArbitrator.setActive('tabs', false);
      },
    });
    api.renderScore(documentToAlphaTabScore(docRef.current));

    return () => {
      unreg();
      audioArbitrator.release('tabs');
      unsubState();
      api.destroy();
      previewApiRef.current = null;
      setIsPreviewPlaying(false);
    };
  }, []);

  useEffect(() => {
    const api = previewApiRef.current;
    if (!api) return;
    const timer = setTimeout(() => {
      const ab = documentToAlphaTabScore(doc);
      api.renderScore(ab);
      const t = api.score?.tracks[activeTrackIndex];
      if (t) api.renderTracks([t]);
    }, 220);
    return () => clearTimeout(timer);
  }, [doc, activeTrackIndex]);

  const activeTrack = doc.tracks[cursor.trackIndex] ?? doc.tracks[0];
  const stringCount = activeTrack?.isPercussion ? 1 : Math.max(1, activeTrack?.tuning.length ?? 6);
  const activeBar = activeTrack?.bars[cursor.barIndex];
  const activeVoice = activeBar?.voices[cursor.voiceIndex] ?? activeBar?.voices[0];
  const activeBeat = activeVoice?.beats[cursor.beatIndex];
  const activeNote = activeBeat?.notes.find((n) => n.stringIndex === cursor.stringIndex);
  const currentMasterBar = doc.masterBars[cursor.barIndex];

  const writeFretAtCursor = useCallback(
    (fret: number, customCursor?: CursorPosition) => {
      const pos = customCursor ?? cursor;
      const track = docRef.current.tracks[pos.trackIndex];
      if (!track) return;
      const cmd = createSetNoteFretCommand(pos, fret);
      dispatchCommand(cmd);
      if (soundFeedback && !track.isPercussion && track.tuning[pos.stringIndex]) {
        const midi = computeNoteMidi(track.tuning, track.capo, pos.stringIndex, fret);
        void toneRef.current?.play(midi, DEFAULT_A4_HZ, 0.55);
      }
    },
    [cursor, dispatchCommand, soundFeedback]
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
              if (!t || t.isPercussion || t.tuning.length === 0) return;
              // Buscar mejor cuerda/traste válido dentro [0, maxFret]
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
  }, [midiEnabled, midiSupported, cursor, maxFret, writeFretAtCursor]);

  const togglePlayPreview = useCallback(() => {
    const api = previewApiRef.current;
    if (!api) return;
    if (isPreviewPlaying) {
      api.pause();
      return;
    }
    void audioArbitrator.acquire('tabs').then(() => api.play());
  }, [isPreviewPlaying]);

  useSpaceShortcut(togglePlayPreview);

  useEditorShortcuts({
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
    dispatchCommand,
    handleUndo,
    handleRedo,
  });

  const handleCreateDocument = (created: ScoreDocument) => {
    historyRef.current.clear();
    docRef.current = created;
    syncHistoryMeta(created.id);
    onReplaceDocument(created);
    scheduleAutosave(created);
    setCursor({ trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 });
  };

  const docValidation = useMemo(() => validateScoreDocument(doc), [doc]);
  const isSameHistorySession =
    doc.id === historyMeta.lastDocId || doc.origin.sourceId === historyMeta.lastDocId;
  const canUndo = isSameHistorySession && historyMeta.canUndo;
  const canRedo = isSameHistorySession && historyMeta.canRedo;

  return (
    <>
      <HeaderSubtitle>
        Estudio · {doc.title} · {docValidation.valid ? 'Métrica exacta' : `${docValidation.issues.length} avisos`}
      </HeaderSubtitle>
      <HeaderActions>
        <span className="desktop-shortcut-hint">
          0–9: Traste · +/−: Duración · Alt+↑/↓: Cuerda · Ctrl+Z/Y: Deshacer/Rehacer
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

        {/* ÁREA PRINCIPAL DE 2 COLUMNAS EN PC: PALETA IZQUIERDA + CARET/LIENZO */}
        <div className="editor-workspace">
          <EditorPalette
            cursor={cursor}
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
            onOpenBendModal={() => setShowBendModal(true)}
            onToggleInspector={() => setShowInspector((s) => !s)}
            onToggleInstrumentInput={() => setShowInstrumentInput((s) => !s)}
            onToggleSplitChordPro={() => setShowSplitChordPro((s) => !s)}
          />

          {/* LIENZO INTERACTIVO CON CARET < 16 MS Y SEMÁFOROS RÍTMICOS */}
          <main className="editor-main-col">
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

            {/* Previsualización musical alphaTab en vivo */}
            <section className="score-stage theme-endurend-dark">
              <div className="tuning-changes">
                Vista previa en pentagrama/tablatura ({activeTrack?.name ?? 'Pista'} ·{' '}
                {activeTrack?.tuning.map(formatPitchName).join(' ') || 'Percusión'})
              </div>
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
          onChangeTrackIndex={onChangeTrackIndex}
          onSetCursor={setCursor}
          onDispatchCommand={dispatchCommand}
          onCloseBendModal={() => setShowBendModal(false)}
        />

        {extraModals}
      </div>
    </>
  );
}
