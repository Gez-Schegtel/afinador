// SPDX-License-Identifier: GPL-3.0-or-later
import { useState, type DragEvent } from 'react';
import {
  inspectMidiBytes,
  isMidiFileName,
  type MidiTrackTuningOverride,
} from '../../core/tabs/alphatab-bridge';
import {
  DEFAULT_LIBRARY_FILTERS,
  filterLibraryEntries,
  type LibraryFilterCriteria,
  type LibrarySourceFilter,
} from '../../core/tabs/library-filters';
import type { DifficultyLevel, ScoreDocument, TrackFamily } from '../../core/tabs/model';
import { useCustomTunings } from '../../shell/useCustomTunings';
import {
  TabsLibraryService,
  countUserOwnedEntries,
  type BatchImportSummary,
  type CatalogSourceRecord,
  type RecentPlaybackEntry,
  type SetlistRecord,
  type TabIndexEntry,
} from '../../storage/tabs-db';
import {
  ImportPanel,
  type MidiImportReportState,
  type PendingMidiImport,
  type PendingSingleImport,
} from './library/ImportPanel';
import { LibraryList } from './library/LibraryList';
import { PracticeLogPanel } from './library/PracticeLogPanel';
import { SetlistsPanel } from './library/SetlistsPanel';

export type LibraryTabView =
  | 'all'
  | 'factory'
  | 'user'
  | 'favorites'
  | 'setlists'
  | 'history'
  | 'practice';

const INSTRUMENT_FILTERS: ReadonlyArray<{ value: TrackFamily | 'all'; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'guitar', label: 'Guitarra' },
  { value: 'bass', label: 'Bajo' },
  { value: 'drums', label: 'Batería' },
  { value: 'keyboard', label: 'Teclado' },
  { value: 'other', label: 'Otros' },
];

interface TabsLibraryProps {
  libraryService: TabsLibraryService;
  entries: readonly TabIndexEntry[];
  setlists: readonly SetlistRecord[];
  history: readonly RecentPlaybackEntry[];
  catalogSources: readonly CatalogSourceRecord[];
  instrumentFilter: TrackFamily | 'all';
  onChangeInstrumentFilter: (filter: TrackFamily | 'all') => void;
  searchQuery: string;
  onChangeSearchQuery: (query: string) => void;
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
}

export function TabsLibrary({
  libraryService,
  entries,
  setlists,
  history,
  catalogSources,
  instrumentFilter,
  onChangeInstrumentFilter,
  searchQuery,
  onChangeSearchQuery,
  onOpenDocument,
  onRefreshLibrary,
}: TabsLibraryProps) {
  const [view, setView] = useState<LibraryTabView>('all');
  const query = searchQuery;
  const setQuery = onChangeSearchQuery;
  const [showFilters, setShowFilters] = useState(false);
  const [extraFilters, setExtraFilters] = useState<Omit<LibraryFilterCriteria, 'query' | 'instrumentFilter'>>({
    sourceFilter: DEFAULT_LIBRARY_FILTERS.sourceFilter,
    tuningQuery: '',
    timeSignature: 'all',
    minBpm: null,
    maxBpm: null,
    difficulty: 'all',
    hasChordsOnly: false,
    hasSyncAudioOnly: false,
    offlineOnly: false,
  });
  const { customTunings } = useCustomTunings();
  const [dragging, setDragging] = useState(false);
  const [pendingSingle, setPendingSingle] = useState<PendingSingleImport | null>(null);
  const [pendingMidi, setPendingMidi] = useState<PendingMidiImport | null>(null);
  const [midiReportState, setMidiReportState] = useState<MidiImportReportState | null>(null);
  const [batchReport, setBatchReport] = useState<BatchImportSummary | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleIncomingFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setBatchReport(null);
    setPendingSingle(null);
    setPendingMidi(null);
    setMidiReportState(null);
    setStatusMsg(null);

    if (files.length === 1 && !files[0]!.name.toLowerCase().endsWith('.zip')) {
      const f = files[0]!;
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (isMidiFileName(f.name)) {
        try {
          const inspection = inspectMidiBytes(bytes, f.name, customTunings);
          if (inspection.needsTuningDialog) {
            setPendingMidi({ fileName: f.name, bytes, inspection });
            return;
          }
        } catch (err) {
          setStatusMsg(err instanceof Error ? err.message : 'No se pudo leer el archivo MIDI.');
          return;
        }
      }
      const preview = await libraryService.importFileBytes(bytes, f.name, {
        temporary: true,
        midiOptions: { customTunings },
      });
      if (preview.status === 'error') {
        setStatusMsg(preview.error ?? 'No se pudo leer el archivo.');
        return;
      }
      setPendingSingle({ fileName: f.name, bytes, preview });
      return;
    }

    const loaded = await Promise.all(
      files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))
    );
    const summary = await libraryService.importBatchOrZip(loaded, { customTunings });
    setBatchReport(summary);
    await onRefreshLibrary();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer?.files?.length) {
      void handleIncomingFiles(e.dataTransfer.files);
    }
  };

  const confirmImportSingle = async () => {
    if (!pendingSingle) return;
    const res = await libraryService.importFileBytes(pendingSingle.bytes, pendingSingle.fileName, {
      midiOptions: { customTunings },
    });
    setPendingSingle(null);
    if (res.status === 'duplicate' && res.existingId) {
      setStatusMsg('Ese tema ya está en tu biblioteca.');
      const existing = await libraryService.getDocument(res.existingId);
      if (existing) onOpenDocument(existing.document, { chordProText: existing.chordProText });
      return;
    }
    if (res.status === 'error') {
      setStatusMsg(res.error ?? 'Error al importar.');
      return;
    }
    await onRefreshLibrary();
    if (res.midiReport) {
      setMidiReportState({
        fileName: pendingSingle.fileName,
        title: res.entry?.title ?? pendingSingle.fileName,
        report: res.midiReport,
      });
    }
    setStatusMsg(`«${res.entry?.title ?? pendingSingle.fileName}» guardado en Mi Biblioteca.`);
  };

  const confirmMidiImport = async (trackTunings: Readonly<Record<number, MidiTrackTuningOverride>>) => {
    if (!pendingMidi) return;
    const { bytes, fileName } = pendingMidi;
    const res = await libraryService.importFileBytes(bytes, fileName, {
      midiOptions: { trackTunings, customTunings },
    });
    setPendingMidi(null);
    if (res.status === 'duplicate' && res.existingId) {
      setStatusMsg('Ese tema ya está en tu biblioteca.');
      const existing = await libraryService.getDocument(res.existingId);
      if (existing) onOpenDocument(existing.document, { chordProText: existing.chordProText });
      return;
    }
    if (res.status === 'error') {
      setStatusMsg(res.error ?? 'Error al importar.');
      return;
    }
    await onRefreshLibrary();
    if (res.midiReport) {
      setMidiReportState({
        fileName,
        title: res.entry?.title ?? fileName,
        report: res.midiReport,
      });
    }
    setStatusMsg(`«${res.entry?.title ?? fileName}» guardado en Mi Biblioteca.`);
  };

  const openEntry = async (
    entry: TabIndexEntry,
    extraOpts?: { setlistId?: string; resumeHistory?: RecentPlaybackEntry }
  ) => {
    const payload = await libraryService.getDocument(entry.id);
    if (!payload) return;
    onOpenDocument(payload.document, {
      chordProText: payload.chordProText,
      ...extraOpts,
    });
  };

  const filteredByCriteria = filterLibraryEntries(entries, {
    ...extraFilters,
    query,
    instrumentFilter,
  });

  const filteredEntries = filteredByCriteria.filter((entry) => {
    if (view === 'factory' && entry.originKind !== 'factory') return false;
    if (view === 'user' && (entry.originKind === 'factory' || entry.originKind === 'catalog')) {
      return false;
    }
    if (view === 'favorites' && !entry.favorite) return false;
    return true;
  });

  const entryMap = new Map(entries.map((e) => [e.id, e]));
  const factoryCount = entries.filter((e) => e.originKind === 'factory').length;
  const ownScoreCount = countUserOwnedEntries(entries);

  return (
    <div
      className="tabs-shell"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <ImportPanel
        libraryService={libraryService}
        ownScoreCount={ownScoreCount}
        dragging={dragging}
        pendingSingle={pendingSingle}
        pendingMidi={pendingMidi}
        midiReportState={midiReportState}
        batchReport={batchReport}
        statusMsg={statusMsg}
        onIncomingFiles={handleIncomingFiles}
        onConfirmImportSingle={confirmImportSingle}
        onCancelPendingSingle={() => setPendingSingle(null)}
        onConfirmMidiImport={confirmMidiImport}
        onCancelPendingMidi={() => setPendingMidi(null)}
        onDismissMidiReport={() => setMidiReportState(null)}
        onOpenDocument={onOpenDocument}
        onRefreshLibrary={onRefreshLibrary}
        onStatusMsg={setStatusMsg}
      />

      {/* Sub-vistas y Filtros */}
      <div className="panel-card library-controls-bar">
        <div className="preset-chips" role="tablist" aria-label="Vista de biblioteca">
          {(
            [
              ['all', `Todos (${entries.length})`],
              ['factory', `Fábrica (${factoryCount})`],
              ['user', 'Mis Tabs'],
              ['favorites', 'Favoritos'],
              ['setlists', `Setlists (${setlists.length})`],
              ['history', `Historial (${history.length})`],
              ['practice', 'Mi práctica'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              className={`chip-btn ${view === id ? 'is-active' : ''}`}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {view !== 'setlists' && view !== 'history' && view !== 'practice' && (
          <div className="library-filter-row">
            <input
              type="search"
              className="target-select library-search"
              placeholder="Buscar título, artista, afinación, etiqueta…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar en biblioteca"
            />
            <div className="preset-chips" role="group" aria-label="Filtro por instrumento">
              {INSTRUMENT_FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={`chip-btn ${instrumentFilter === f.value ? 'is-active' : ''}`}
                  onClick={() => onChangeInstrumentFilter(f.value)}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                className={`chip-btn ${showFilters ? 'is-active' : ''}`}
                onClick={() => setShowFilters((s) => !s)}
              >
                Filtros
              </button>
            </div>
          </div>
        )}

        {showFilters && view !== 'setlists' && view !== 'history' && view !== 'practice' && (
          <div className="secondary-filters-panel">
            <div className="secondary-filters-grid">
              <label className="gym-field">
                <span>Origen</span>
                <select
                  className="target-select"
                  value={extraFilters.sourceFilter}
                  onChange={(e) =>
                    setExtraFilters((p) => ({
                      ...p,
                      sourceFilter: e.target.value as LibrarySourceFilter,
                    }))
                  }
                >
                  <option value="all">Todos los orígenes</option>
                  <option value="factory">Fábrica ({factoryCount})</option>
                  <option value="byot">Mi Biblioteca BYOT</option>
                  <option value="studio">Creaciones Estudio</option>
                  {catalogSources.map((src) => (
                    <option key={src.id} value={`source:${src.id}`}>
                      Catálogo: {src.manifest.catalog.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="gym-field">
                <span>Afinación</span>
                <input
                  type="text"
                  className="target-select"
                  placeholder="Ej. Drop D, DADGAD…"
                  value={extraFilters.tuningQuery}
                  onChange={(e) =>
                    setExtraFilters((p) => ({ ...p, tuningQuery: e.target.value }))
                  }
                />
              </label>

              <label className="gym-field">
                <span>Compás</span>
                <select
                  className="target-select"
                  value={extraFilters.timeSignature}
                  onChange={(e) =>
                    setExtraFilters((p) => ({ ...p, timeSignature: e.target.value }))
                  }
                >
                  <option value="all">Cualquier compás</option>
                  <option value="4/4">4/4</option>
                  <option value="3/4">3/4</option>
                  <option value="6/8">6/8</option>
                  <option value="5/4">5/4</option>
                  <option value="7/8">7/8</option>
                </select>
              </label>

              <label className="gym-field">
                <span>Dificultad</span>
                <select
                  className="target-select"
                  value={extraFilters.difficulty}
                  onChange={(e) =>
                    setExtraFilters((p) => ({
                      ...p,
                      difficulty: e.target.value as DifficultyLevel | 'all',
                    }))
                  }
                >
                  <option value="all">Todas</option>
                  <option value="beginner">Inicial</option>
                  <option value="intermediate">Intermedio</option>
                  <option value="advanced">Avanzado</option>
                </select>
              </label>

              <label className="gym-field">
                <span>BPM mín / máx</span>
                <div className="gym-row-2">
                  <input
                    type="number"
                    className="target-select"
                    placeholder="Min"
                    value={extraFilters.minBpm ?? ''}
                    onChange={(e) =>
                      setExtraFilters((p) => ({
                        ...p,
                        minBpm: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                  />
                  <input
                    type="number"
                    className="target-select"
                    placeholder="Max"
                    value={extraFilters.maxBpm ?? ''}
                    onChange={(e) =>
                      setExtraFilters((p) => ({
                        ...p,
                        maxBpm: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                  />
                </div>
              </label>
            </div>

            <div className="tabs-toolbar-actions">
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={extraFilters.hasChordsOnly}
                  onChange={(e) =>
                    setExtraFilters((p) => ({ ...p, hasChordsOnly: e.target.checked }))
                  }
                />
                <span>Con Acordes / ChordPro</span>
              </label>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={extraFilters.hasSyncAudioOnly}
                  onChange={(e) =>
                    setExtraFilters((p) => ({ ...p, hasSyncAudioOnly: e.target.checked }))
                  }
                />
                <span>Con Audio Sincronizado</span>
              </label>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={extraFilters.offlineOnly}
                  onChange={(e) =>
                    setExtraFilters((p) => ({ ...p, offlineOnly: e.target.checked }))
                  }
                />
                <span>Disponible offline</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Listado principal */}
      {view === 'practice' ? (
        <PracticeLogPanel />
      ) : view === 'setlists' ? (
        <SetlistsPanel
          libraryService={libraryService}
          setlists={setlists}
          entryMap={entryMap}
          onOpenEntry={openEntry}
          onRefreshLibrary={onRefreshLibrary}
          onStatusMsg={setStatusMsg}
        />
      ) : (
        <LibraryList
          libraryService={libraryService}
          view={view}
          filteredEntries={filteredEntries}
          history={history}
          setlists={setlists}
          entryMap={entryMap}
          onOpenEntry={openEntry}
          onRefreshLibrary={onRefreshLibrary}
          onStatusMsg={setStatusMsg}
        />
      )}
    </div>
  );
}
