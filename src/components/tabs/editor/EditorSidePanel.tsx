// SPDX-License-Identifier: GPL-3.0-or-later
import { useState, type SetStateAction } from 'react';
import {
  extractChordProFromDocument,
  formatChordProText,
  parseChordProText,
} from '../../../core/music/chordpro';
import type { BeatSyncMap } from '../../../core/tabs/beat-sync';
import {
  createAddTrackCommand,
  createDuplicateTrackCommand,
  createRemoveTrackCommand,
  createReorderTrackCommand,
  createReplaceDocumentCommand,
  createSetNoteTechniqueCommand,
  createUpdateBeatPropsCommand,
  createUpdateTrackConfigCommand,
  type CursorPosition,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import type {
  BendPoint,
  ScoreBeat,
  ScoreDocument,
  ScoreNote,
  ScoreTrack,
} from '../../../core/tabs/model';
import type { ScoreRevisionRecord } from '../../../storage/tabs-db';
import { BeatMapperView } from '../BeatMapperView';
import { BendEditorModal } from '../BendEditorModal';
import { ChordProView } from '../ChordProView';
import { DiffViewer } from '../DiffViewer';
import { DrumPalette } from '../DrumPalette';
import { LiveFretboard } from '../LiveFretboard';
import { TrackInspector } from '../TrackInspector';
import { VirtualKeyboard } from '../VirtualKeyboard';
import { EditorChordModal } from './EditorChordModal';

interface EditorInlineToolsProps {
  readonly doc: ScoreDocument;
  readonly cursor: CursorPosition;
  readonly activeTrack: ScoreTrack | undefined;
  readonly activeBeat: ScoreBeat | undefined;
  readonly activeNote: ScoreNote | undefined;
  readonly showInstrumentInput: boolean;
  readonly showSplitChordPro: boolean;
  readonly showBeatMapper: boolean;
  readonly showDiffViewer: boolean;
  readonly chordProText?: string;
  readonly revisions: readonly ScoreRevisionRecord[];
  readonly beatSyncMap: BeatSyncMap | null;
  readonly onSetCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly onWriteFretAtCursor: (fret: number, customCursor?: CursorPosition) => void;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
  readonly onSaveChordProText?: (text: string) => Promise<void>;
  readonly onSaveRevision?: (label: string, snapshot: ScoreDocument) => Promise<void>;
  readonly onDeleteRevision?: (revId: string) => Promise<void>;
  readonly onSaveBeatSyncMap?: (map: BeatSyncMap) => Promise<void>;
  readonly onTogglePlayPreview: () => void;
  readonly onStatusMsg: (msg: string | null) => void;
}

export function EditorInlineTools({
  doc,
  cursor,
  activeTrack,
  activeBeat,
  activeNote,
  showInstrumentInput,
  showSplitChordPro,
  showBeatMapper,
  showDiffViewer,
  chordProText,
  revisions,
  beatSyncMap,
  onSetCursor,
  onWriteFretAtCursor,
  onDispatchCommand,
  onSaveChordProText,
  onSaveRevision,
  onDeleteRevision,
  onSaveBeatSyncMap,
  onTogglePlayPreview,
  onStatusMsg,
}: EditorInlineToolsProps) {
  // Estado con clave para derivar ChordPro al cambiar de partitura/pista sin useEffect (Spec 022).
  const draftKey = `${doc.id}:${cursor.trackIndex}:${chordProText ?? ''}`;
  const [draftState, setDraftState] = useState<{ key: string; text: string }>(() => ({
    key: draftKey,
    text: chordProText ?? formatChordProText(extractChordProFromDocument(doc, cursor.trackIndex)),
  }));
  const chordProDraft =
    draftState.key === draftKey
      ? draftState.text
      : (chordProText ?? formatChordProText(extractChordProFromDocument(doc, cursor.trackIndex)));

  return (
    <>
      {showInstrumentInput && activeTrack && !activeTrack.isPercussion && (
        activeTrack.family === 'keyboard' || activeTrack.tuning.length === 0 ? (
          <VirtualKeyboard
            activeMidis={activeBeat?.notes.map((n) => n.midi) ?? []}
            onClickMidi={(midi) => onWriteFretAtCursor(midi)}
          />
        ) : (
          <LiveFretboard
            tuning={activeTrack.tuning}
            capo={activeTrack.capo}
            activeNotes={activeBeat?.notes.map((n) => ({ stringIndex: n.stringIndex, fret: n.fret })) ?? []}
            onClickFret={(strIdx, fret) => {
              const nextPos = { ...cursor, stringIndex: strIdx };
              onSetCursor(nextPos);
              onWriteFretAtCursor(fret, nextPos);
            }}
          />
        )
      )}

      {activeTrack?.isPercussion && (
        <DrumPalette
          activePieceId={activeNote?.percussionArticulation ?? activeNote?.midi}
          onSelectPiece={(gmId) => onWriteFretAtCursor(gmId)}
        />
      )}

      {showSplitChordPro && (
        <section className="panel-card">
          <div className="tabs-toolbar">
            <strong>Editor Dividido Acordes / Letra (ChordPro)</strong>
            {onSaveChordProText && (
              <button
                type="button"
                className="chip-btn is-active"
                onClick={() =>
                  void onSaveChordProText(chordProDraft).then(() =>
                    onStatusMsg('Letra y acordes ChordPro guardados.')
                  )
                }
              >
                Guardar ChordPro
              </button>
            )}
          </div>
          <div className="split-chordpro-grid">
            <textarea
              className="target-select chordpro-editor-textarea"
              rows={12}
              value={chordProDraft}
              onChange={(e) => setDraftState({ key: draftKey, text: e.target.value })}
              aria-label="Código ChordPro"
            />
            <ChordProView
              chordProDoc={parseChordProText(chordProDraft)}
              tuning={activeTrack?.tuning ?? []}
            />
          </div>
        </section>
      )}

      {showBeatMapper && (
        <BeatMapperView
          doc={doc}
          initialSyncMap={beatSyncMap}
          onSaveSyncMap={onSaveBeatSyncMap ?? (async () => {})}
        />
      )}

      {showDiffViewer && (
        <DiffViewer
          currentDoc={doc}
          revisions={revisions}
          onSaveSnapshot={async (label) => {
            await onSaveRevision?.(label, doc);
          }}
          onDeleteRevision={async (revId) => {
            await onDeleteRevision?.(revId);
          }}
          onRestoreRevision={(snapshot, label) => {
            onDispatchCommand(createReplaceDocumentCommand(snapshot, `Restaurar «${label}»`));
            onStatusMsg(`Revisión «${label}» restaurada (podés usar Ctrl+Z si cambiás de idea).`);
          }}
          onAuditionBar={(barIdx) => {
            onSetCursor((c) => ({ ...c, barIndex: barIdx, beatIndex: 0 }));
            onTogglePlayPreview();
          }}
        />
      )}
    </>
  );
}

interface EditorSidePanelProps {
  readonly doc: ScoreDocument;
  readonly cursor: CursorPosition;
  readonly activeBeat: ScoreBeat | undefined;
  readonly activeNote: ScoreNote | undefined;
  readonly showInspector: boolean;
  readonly showBendModal: boolean;
  readonly showChordModal?: boolean;
  readonly onChangeTrackIndex: (idx: number) => void;
  readonly onSetCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
  readonly onCloseBendModal: () => void;
  readonly onCloseChordModal?: () => void;
}

export function EditorSidePanel({
  doc,
  cursor,
  activeBeat,
  activeNote,
  showInspector,
  showBendModal,
  showChordModal = false,
  onChangeTrackIndex,
  onSetCursor,
  onDispatchCommand,
  onCloseBendModal,
  onCloseChordModal,
}: EditorSidePanelProps) {
  return (
    <>
      {showInspector && (
        <TrackInspector
          tracks={doc.tracks}
          activeTrackIndex={cursor.trackIndex}
          onSelectTrack={(idx) => {
            onChangeTrackIndex(idx);
            onSetCursor((c) => ({ ...c, trackIndex: idx, stringIndex: 0 }));
          }}
          onAddTrack={(opts) => onDispatchCommand(createAddTrackCommand(opts))}
          onDuplicateTrack={(idx) => onDispatchCommand(createDuplicateTrackCommand(idx))}
          onRemoveTrack={(idx) => {
            onDispatchCommand(createRemoveTrackCommand(idx));
            onChangeTrackIndex(Math.max(0, idx - 1));
          }}
          onReorderTrack={(from, to) => onDispatchCommand(createReorderTrackCommand(from, to))}
          onUpdateTrack={(idx, patch) =>
            onDispatchCommand(createUpdateTrackConfigCommand(idx, patch))
          }
        />
      )}

      {showBendModal && (
        <BendEditorModal
          title={activeNote ? 'Curva Bend de Nota' : 'Curva Whammy Bar de Pulso'}
          initialPoints={
            activeNote ? activeNote.bendPoints : (activeBeat?.whammyBarPoints ?? [])
          }
          onClose={onCloseBendModal}
          onApply={(points: BendPoint[]) => {
            if (activeNote) {
              onDispatchCommand(createSetNoteTechniqueCommand(cursor, { bendPoints: points }));
            } else if (activeBeat) {
              onDispatchCommand(createUpdateBeatPropsCommand(cursor, { whammyBarPoints: points }));
            }
            onCloseBendModal();
          }}
        />
      )}

      {showChordModal && onCloseChordModal && (
        <EditorChordModal
          barNumber={cursor.barIndex + 1}
          beatNumber={cursor.beatIndex + 1}
          currentChord={activeBeat?.chordSymbol}
          onApply={(symbol) =>
            onDispatchCommand(createUpdateBeatPropsCommand(cursor, { chordSymbol: symbol }))
          }
          onClear={() =>
            onDispatchCommand(createUpdateBeatPropsCommand(cursor, { chordSymbol: '' }))
          }
          onClose={onCloseChordModal}
        />
      )}
    </>
  );
}
