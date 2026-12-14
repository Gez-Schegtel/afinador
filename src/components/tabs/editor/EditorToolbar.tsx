// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { findTuning, resolveTuningSelection, type InstrumentId } from '../../../core/music/tunings';
import { createUpdateMetadataCommand, type ScoreCommand } from '../../../core/tabs/commands';
import {
  TRACK_CLEF_LABELS,
  createEmptyScoreDocument,
  type ScoreDocument,
  type TrackClef,
} from '../../../core/tabs/model';
import { KEY_SIGNATURE_OPTIONS } from '../../../core/tabs/staff-notation';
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
  const [newArtist, setNewArtist] = useState('');
  const [newTrackKind, setNewTrackKind] = useState<'tabbed' | 'staff'>('tabbed');
  const [newInst, setNewInst] = useState<InstrumentId>('guitar6');
  const [newTuningId, setNewTuningId] = useState(() => resolveTuningSelection('guitar6', null).tuning.id);
  const [newClef, setNewClef] = useState<TrackClef>('treble-8vb');
  const [newKeyFifths, setNewKeyFifths] = useState(0);
  const [newKeyMode, setNewKeyMode] = useState<'major' | 'minor'>('major');
  const [newBpm, setNewBpm] = useState(110);
  const [newNum, setNewNum] = useState(4);
  const [newDen, setNewDen] = useState(4);

  useEffect(() => {
    if (!showNewWizard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowNewWizard(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNewWizard]);

  const handleCreateNewDoc = () => {
    const tDef = findTuning(newTuningId, getCurrentCustomTunings());
    const isStaffOnly = newTrackKind === 'staff';
    const created = createEmptyScoreDocument({
      id: `studio-${Date.now().toString(36)}`,
      title: newTitle.trim() || 'Nueva Composición',
      artist: newArtist.trim(),
      bpm: newBpm,
      timeSignature: { numerator: newNum, denominator: newDen },
      keySignature: { fifths: newKeyFifths, mode: newKeyMode },
      barCount: 4,
      family: isStaffOnly
        ? newClef === 'grand'
          ? 'keyboard'
          : 'other'
        : newInst.startsWith('bass')
          ? 'bass'
          : 'guitar',
      clef: newClef,
      midiProgram: isStaffOnly ? 0 : undefined,
      trackName: isStaffOnly
        ? newClef === 'bass'
          ? 'Clave de Fa'
          : newClef === 'grand'
            ? 'Teclado'
            : 'Partitura'
        : newInst.startsWith('bass')
          ? 'Bajo'
          : 'Guitarra',
      tuning: isStaffOnly ? [] : tDef?.notes,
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

          <input
            type="text"
            className="target-select editor-artist-input"
            value={doc.artist}
            placeholder="Compositor / Artista"
            aria-label="Compositor o artista"
            onChange={(e) => onDispatchCommand(createUpdateMetadataCommand({ artist: e.target.value }))}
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
              <span>Compositor / Artista</span>
              <input
                type="text"
                className="target-select"
                placeholder="Ej. Chick Corea"
                value={newArtist}
                onChange={(e) => setNewArtist(e.target.value)}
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
            <label className="gym-field">
              <span>Modalidad de pista</span>
              <select
                className="target-select"
                value={newTrackKind}
                onChange={(e) => {
                  const kind = e.target.value as 'tabbed' | 'staff';
                  setNewTrackKind(kind);
                  setNewClef(
                    kind === 'staff'
                      ? 'treble'
                      : newInst.startsWith('bass')
                        ? 'bass-8vb'
                        : 'treble-8vb'
                  );
                }}
              >
                <option value="tabbed">Con cuerdas (Tab + Partitura)</option>
                <option value="staff">Solo pentagrama</option>
              </select>
            </label>
            {newTrackKind === 'tabbed' && (
              <TuningPicker
                instrumentId={newInst}
                tuningId={newTuningId}
                onChange={(inst, tid) => {
                  setNewInst(inst);
                  setNewTuningId(tid);
                  setNewClef(inst.startsWith('bass') ? 'bass-8vb' : 'treble-8vb');
                }}
              />
            )}
            <label className="gym-field">
              <span>Clave inicial</span>
              <select
                className="target-select"
                value={newClef}
                onChange={(e) => setNewClef(e.target.value as TrackClef)}
              >
                {(newTrackKind === 'staff'
                  ? (['treble', 'bass', 'alto', 'tenor', 'grand'] as const)
                  : (['treble-8vb', 'treble', 'bass-8vb', 'bass'] as const)
                ).map((c) => (
                  <option key={c} value={c}>
                    {TRACK_CLEF_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="gym-field">
              <span>Armadura inicial</span>
              <div className="gym-row-2">
                <select
                  className="target-select"
                  aria-label="Armadura inicial"
                  value={newKeyFifths}
                  onChange={(e) => setNewKeyFifths(Number(e.target.value))}
                >
                  {KEY_SIGNATURE_OPTIONS.map((opt) => (
                    <option key={opt.fifths} value={opt.fifths}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  className="target-select"
                  aria-label="Modo de armadura inicial"
                  value={newKeyMode}
                  onChange={(e) => setNewKeyMode(e.target.value as 'major' | 'minor')}
                >
                  <option value="major">Mayor</option>
                  <option value="minor">Menor</option>
                </select>
              </div>
            </label>
            <label className="gym-field">
              <span>Compás inicial</span>
              <div className="gym-row-2">
                <input
                  type="number"
                  className="target-select"
                  aria-label="Numerador inicial"
                  min={1}
                  max={16}
                  value={newNum}
                  onChange={(e) => setNewNum(Number(e.target.value))}
                />
                <select
                  className="target-select"
                  aria-label="Denominador inicial"
                  value={newDen}
                  onChange={(e) => setNewDen(Number(e.target.value))}
                >
                  <option value={2}>2</option>
                  <option value={4}>4</option>
                  <option value={8}>8</option>
                  <option value={16}>16</option>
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
