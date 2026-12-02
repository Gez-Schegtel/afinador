// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef } from 'react';
import type { ScoreDocument } from '../../../core/tabs/model';
import type {
  BatchImportSummary,
  ImportSingleResult,
  RecentPlaybackEntry,
  TabsLibraryService,
} from '../../../storage/tabs-db';
import { BackupPanel } from './BackupPanel';

export interface PendingSingleImport {
  readonly fileName: string;
  readonly bytes: Uint8Array;
  readonly preview: ImportSingleResult;
}

interface ImportPanelProps {
  libraryService: TabsLibraryService;
  dragging: boolean;
  pendingSingle: PendingSingleImport | null;
  batchReport: BatchImportSummary | null;
  statusMsg: string | null;
  onIncomingFiles: (files: FileList | File[]) => Promise<void>;
  onConfirmImportSingle: () => Promise<void>;
  onCancelPendingSingle: () => void;
  onOpenDocument: (
    doc: ScoreDocument,
    opts?: {
      setlistId?: string;
      temporary?: boolean;
      chordProText?: string;
      resumeHistory?: RecentPlaybackEntry;
    }
  ) => void;
  onRefreshLibrary: () => Promise<void>;
  onStatusMsg: (msg: string | null) => void;
}

export function ImportPanel({
  libraryService,
  dragging,
  pendingSingle,
  batchReport,
  statusMsg,
  onIncomingFiles,
  onConfirmImportSingle,
  onCancelPendingSingle,
  onOpenDocument,
  onRefreshLibrary,
  onStatusMsg,
}: ImportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className={`panel-card dropzone-card ${dragging ? 'is-dragging' : ''}`}>
      <div className="dropzone-row">
        <div>
          <strong>Biblioteca Local (BYOT)</strong>
          <p className="tuning-changes">
            Arrastrá acá archivos <code>.gp3/.gp4/.gp5/.gpx/.gp</code>, <code>.musicxml/.mxl</code>,{' '}
            <code>.mid</code>, <code>.alphatex</code>, <code>.cho</code> o colecciones <code>.zip</code>.
          </p>
        </div>
        <div className="tabs-toolbar-actions">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept=".gp3,.gp4,.gp5,.gpx,.gp,.tg,.musicxml,.xml,.mxl,.mid,.midi,.alphatex,.atex,.cho,.chopro,.zip"
            onChange={(e) => {
              if (e.target.files) void onIncomingFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="chip-btn is-active"
            onClick={() => fileInputRef.current?.click()}
          >
            + Abrir o Importar archivo
          </button>
          <BackupPanel
            libraryService={libraryService}
            onRefreshLibrary={onRefreshLibrary}
            onStatusMsg={onStatusMsg}
          />
        </div>
      </div>

      {pendingSingle?.preview.entry && (
        <div className="info-banner instant-drop-preview">
          <div>
            <strong>{pendingSingle.preview.entry.title}</strong>
            {pendingSingle.preview.entry.artist && ` · ${pendingSingle.preview.entry.artist}`} (
            {pendingSingle.preview.entry.tracks.length} pista(s),{' '}
            {pendingSingle.preview.entry.bpm} BPM, {pendingSingle.preview.entry.timeSignature})
          </div>
          <div className="tabs-toolbar-actions">
            <button
              type="button"
              className="chip-btn is-active"
              onClick={() => {
                const doc = pendingSingle.preview.document;
                const chordProText = pendingSingle.preview.chordProText;
                onCancelPendingSingle();
                if (doc) onOpenDocument(doc, { temporary: true, chordProText });
              }}
            >
              Abrir y tocar ahora
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => void onConfirmImportSingle()}
            >
              Importar a Mi Biblioteca
            </button>
            <button type="button" className="chip-btn" onClick={onCancelPendingSingle}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {batchReport && (
        <div className="info-banner">
          Lote procesado: <strong>{batchReport.imported.length}</strong> importados ·{' '}
          <strong>{batchReport.duplicates.length}</strong> duplicados omitidos ·{' '}
          <strong>{batchReport.errors.length}</strong> con error
          {batchReport.errors.length > 0 && (
            <ul className="batch-error-list">
              {batchReport.errors.map((err, i) => (
                <li key={i}>
                  <code>{err.fileName}</code>: {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {statusMsg && (
        <p className="info-banner tabs-subroute-note" role="status">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
