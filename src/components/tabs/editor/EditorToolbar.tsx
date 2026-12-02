// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { findTuning, resolveTuningSelection, type InstrumentId } from '../../../core/music/tunings';
import { createUpdateMetadataCommand, type ScoreCommand } from '../../../core/tabs/commands';
import { createEmptyScoreDocument, type ScoreDocument } from '../../../core/tabs/model';
import { getCurrentCustomTunings } from '../../../shell/useCustomTunings';
import { TuningPicker } from '../../TuningPicker';
import { ExportScorePanel } from '../ExportScorePanel';

interface EditorToolbarProps {
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly autosaveStatus: 'saved' | 'saving' | 'cow';
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly isPreviewPlaying: boolean;
  readonly soundFeedback: boolean;
  readonly midiEnabled: boolean;
  readonly midiSupported: boolean;
  readonly showBeatMapper: boolean;
  readonly showDiffViewer: boolean;
  readonly revisionCount: number;
  readonly showExportPanel: boolean;
  readonly statusMsg: string | null;
  readonly onBackToPractice: () => void;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onTogglePreview: () => void;
  readonly onToggleSoundFeedback: () => void;
  readonly onToggleMidi: () => void;
  readonly onToggleBeatMapper: () => void;
  readonly onToggleDiffViewer: () => void;
  readonly onToggleExportPanel: () => void;
  readonly onCloseExportPanel: () => void;
  readonly onCreateDocument: (created: ScoreDocument) => void;
}

export function EditorToolbar({
  doc,
  activeTrackIndex,
  autosaveStatus,
  canUndo,
  canRedo,
  isPreviewPlaying,
  soundFeedback,
  midiEnabled,
  midiSupported,
  showBeatMapper,
  showDiffViewer,
  revisionCount,
  showExportPanel,
  statusMsg,
  onBackToPractice,
  onDispatchCommand,
  onUndo,
  onRedo,
  onTogglePreview,
  onToggleSoundFeedback,
  onToggleMidi,
  onToggleBeatMapper,
  onToggleDiffViewer,
  onToggleExportPanel,
  onCloseExportPanel,
  onCreateDocument,
}: EditorToolbarProps) {
  const [showNewWizard, setShowNewWizard] = useState(false);
  const [newTitle, setNewTitle] = useState('Nueva Composición');
  const [newInst, setNewInst] = useState<InstrumentId>('guitar6');
  const [newTuningId, setNewTuningId] = useState(() => resolveTuningSelection('guitar6', null).tuning.id);
  const [newBpm, setNewBpm] = useState(110);
  const [newNum, setNewNum] = useState(4);
  const [newDen, setNewDen] = useState(4);

  const handleCreateNewDoc = () => {
    const tDef = findTuning(newTuningId, getCurrentCustomTunings());
    const created = createEmptyScoreDocument({
      id: `studio-${Date.now().toString(36)}`,
      title: newTitle.trim() || 'Nueva Composición',
      bpm: newBpm,
      timeSignature: { numerator: newNum, denominator: newDen },
      barCount: 4,
      family: newInst.startsWith('bass') ? 'bass' : 'guitar',
      trackName: newInst.startsWith('bass') ? 'Bajo' : 'Guitarra',
      tuning: tDef?.notes,
      origin: { kind: 'studio', importedAt: new Date().toISOString() },
    });
    setShowNewWizard(false);
    onCreateDocument(created);
  };

  return (
    <>
      <header className="panel-card practice-topbar">
        <div className="practice-topbar-left">
          <button type="button" className="chip-btn is-active" onClick={onBackToPractice}>
            ← Volver a Práctica
          </button>

          <input
            type="text"
            className="target-select"
            value={doc.title}
            aria-label="Título de partitura"
            onChange={(e) => onDispatchCommand(createUpdateMetadataCommand({ title: e.target.value }))}
          />

          <span className="origin-badge">
            {autosaveStatus === 'saving'
              ? 'Guardando…'
              : autosaveStatus === 'cow'
                ? 'Copia Estudio ✓'
                : 'Guardado ✓'}
          </span>
        </div>

        <div className="practice-topbar-right">
          <button
            type="button"
            className="chip-btn"
            disabled={!canUndo}
            onClick={onUndo}
            title="Deshacer (Ctrl+Z)"
          >
            ↶ Deshacer
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={!canRedo}
            onClick={onRedo}
            title="Rehacer (Ctrl+Y)"
          >
            ↷ Rehacer
          </button>

          <button
            type="button"
            className={`chip-btn ${isPreviewPlaying ? 'is-active' : ''}`}
            onClick={onTogglePreview}
          >
            {isPreviewPlaying ? '⏸ Pausar' : '▶ Probar audio'}
          </button>

          <button
            type="button"
            className={`chip-btn ${soundFeedback ? 'is-active' : ''}`}
            onClick={onToggleSoundFeedback}
          >
            🔊 Feedback
          </button>

          {midiSupported && (
            <button
              type="button"
              className={`chip-btn ${midiEnabled ? 'is-active' : ''}`}
              onClick={onToggleMidi}
            >
              MIDI {midiEnabled ? 'ON' : 'OFF'}
            </button>
          )}

          <button
            type="button"
            className="chip-btn"
            onClick={() => setShowNewWizard((s) => !s)}
          >
            + Nueva partitura
          </button>

          <button
            type="button"
            className={`chip-btn ${showBeatMapper ? 'is-active' : ''}`}
            onClick={onToggleBeatMapper}
          >
            Beat-Mapper
          </button>

          <button
            type="button"
            className={`chip-btn ${showDiffViewer ? 'is-active' : ''}`}
            onClick={onToggleDiffViewer}
          >
            Revisiones ({revisionCount})
          </button>

          <button
            type="button"
            className={`chip-btn ${showExportPanel ? 'is-active' : ''}`}
            onClick={onToggleExportPanel}
          >
            Exportar
          </button>
        </div>
      </header>

      {showExportPanel && (
        <ExportScorePanel
          doc={doc}
          activeTrackIndex={activeTrackIndex}
          onClose={onCloseExportPanel}
        />
      )}

      {statusMsg && <p className="info-banner tabs-subroute-note">{statusMsg}</p>}

      {showNewWizard && (
        <section className="panel-card editor-wizard">
          <strong>Crear nueva partitura en Estudio</strong>
          <div className="practice-drawer-grid">
            <label className="gym-field">
              <span>Título</span>
              <input
                type="text"
                className="target-select"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span>Tempo (BPM)</span>
              <input
                type="number"
                className="target-select"
                min={30}
                max={300}
                value={newBpm}
                onChange={(e) => setNewBpm(Number(e.target.value))}
              />
            </label>
            <TuningPicker
              instrumentId={newInst}
              tuningId={newTuningId}
              onChange={(inst, tid) => {
                setNewInst(inst);
                setNewTuningId(tid);
              }}
            />
            <label className="gym-field">
              <span>Compás inicial</span>
              <div className="gym-row-2">
                <input
                  type="number"
                  className="target-select"
                  min={1}
                  max={12}
                  value={newNum}
                  onChange={(e) => setNewNum(Number(e.target.value))}
                />
                <select
                  className="target-select"
                  value={newDen}
                  onChange={(e) => setNewDen(Number(e.target.value))}
                >
                  <option value={4}>4</option>
                  <option value={8}>8</option>
                </select>
              </div>
            </label>
          </div>
          <div className="tabs-toolbar-actions">
            <button type="button" className="chip-btn is-active" onClick={handleCreateNewDoc}>
              Crear y abrir
            </button>
            <button type="button" className="chip-btn" onClick={() => setShowNewWizard(false)}>
              Cancelar
            </button>
          </div>
        </section>
      )}
    </>
  );
}
