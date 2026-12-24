// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import type {
  RecentPlaybackEntry,
  SetlistRecord,
  TabIndexEntry,
  TabsLibraryService,
} from '../../../storage/tabs-db';
import { ConfirmDialog } from '../../ConfirmDialog';
import type { LibraryTabView } from '../TabsLibrary';

interface LibraryListProps {
  libraryService: TabsLibraryService;
  view: Exclude<LibraryTabView, 'setlists'>;
  filteredEntries: readonly TabIndexEntry[];
  history: readonly RecentPlaybackEntry[];
  setlists: readonly SetlistRecord[];
  entryMap: ReadonlyMap<string, TabIndexEntry>;
  onOpenEntry: (
    entry: TabIndexEntry,
    extraOpts?: { setlistId?: string; resumeHistory?: RecentPlaybackEntry }
  ) => Promise<void>;
  onRefreshLibrary: () => Promise<void>;
  onStatusMsg: (msg: string | null) => void;
}

export function LibraryList({
  libraryService,
  view,
  filteredEntries,
  history,
  setlists,
  entryMap,
  onOpenEntry,
  onRefreshLibrary,
  onStatusMsg,
}: LibraryListProps) {
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaDraft, setMetaDraft] = useState({ title: '', artist: '', tags: '' });
  const [deleting, setDeleting] = useState<TabIndexEntry | null>(null);

  const handleSaveMetadata = async (id: string) => {
    await libraryService.updateEntryMetadata(id, {
      title: metaDraft.title.trim() || 'Sin título',
      artist: metaDraft.artist.trim(),
      tags: metaDraft.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setEditingMetaId(null);
    await onRefreshLibrary();
  };

  const addEntryToSetlist = async (entryId: string, setlistId: string) => {
    const setlist = setlists.find((s) => s.id === setlistId);
    if (!setlist) return;
    if (setlist.items.some((i) => i.docId === entryId)) return;
    await libraryService.saveSetlist({
      ...setlist,
      items: [...setlist.items, { docId: entryId, note: '' }],
    });
    await onRefreshLibrary();
    onStatusMsg(`Agregado al setlist «${setlist.name}».`);
  };

  if (view === 'history') {
    return (
      <div className="panel-card library-list">
        {history.length === 0 ? (
          <p className="tuning-changes">Todavía no practicaste ningún tema en esta sesión.</p>
        ) : (
          history.map((h) => {
            const entry = entryMap.get(h.docId);
            return (
              <div key={h.docId} className="library-item">
                <div>
                  <strong>{h.title}</strong>
                  {h.artist && <span className="tuning-changes"> · {h.artist}</span>}
                  <div className="tuning-changes">
                    Última práctica: Pista {h.trackIndex + 1} · {h.speedPct}% velocidad · Compás{' '}
                    {h.barIndex + 1}
                  </div>
                </div>
                {entry && (
                  <button
                    type="button"
                    className="chip-btn is-active"
                    onClick={() => void onOpenEntry(entry, { resumeHistory: h })}
                  >
                    Retomar
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }

  return (
    <div className="panel-card library-list">
      {filteredEntries.length === 0 ? (
        <p className="tuning-changes">No hay tablaturas que coincidan con los filtros actuales.</p>
      ) : (
        filteredEntries.map((entry) => {
          const isEditing = editingMetaId === entry.id;
          return (
            <div key={entry.id} className="library-item">
              <div className="library-item-main">
                {isEditing ? (
                  <div className="library-meta-edit">
                    <input
                      type="text"
                      className="target-select"
                      value={metaDraft.title}
                      onChange={(e) => setMetaDraft((p) => ({ ...p, title: e.target.value }))}
                      aria-label="Editar título"
                    />
                    <input
                      type="text"
                      className="target-select"
                      placeholder="Artista"
                      value={metaDraft.artist}
                      onChange={(e) => setMetaDraft((p) => ({ ...p, artist: e.target.value }))}
                      aria-label="Editar artista"
                    />
                    <input
                      type="text"
                      className="target-select"
                      placeholder="Etiquetas separadas por coma"
                      value={metaDraft.tags}
                      onChange={(e) => setMetaDraft((p) => ({ ...p, tags: e.target.value }))}
                      aria-label="Editar etiquetas"
                    />
                    <div className="tabs-toolbar-actions">
                      <button
                        type="button"
                        className="chip-btn is-active"
                        onClick={() => void handleSaveMetadata(entry.id)}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => setEditingMetaId(null)}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="library-item-title">
                      <strong>{entry.title}</strong>
                      <span className="origin-badge">
                        {entry.originKind === 'factory'
                          ? 'Fábrica'
                          : entry.originKind === 'studio'
                            ? 'Estudio'
                            : entry.originKind === 'catalog'
                              ? entry.sourceName ?? 'Catálogo'
                              : 'Mi Tab'}
                      </span>
                    </div>
                    <div className="tuning-changes">
                      {entry.artist || 'Anónimo'} · {entry.bpm} BPM · {entry.timeSignature} ·{' '}
                      {entry.barCount} compases ·{' '}
                      {entry.tracks.map((t) => `${t.name} (${t.tuningLabel})`).join(' · ')}
                    </div>
                  </>
                )}
              </div>

              <div className="tabs-toolbar-actions">
                <button
                  type="button"
                  className={`chip-btn ${entry.favorite ? 'is-active' : ''}`}
                  onClick={() => void libraryService.toggleFavorite(entry.id).then(onRefreshLibrary)}
                  aria-label={entry.favorite ? 'Quitar favorito' : 'Marcar favorito'}
                  title={entry.favorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                >
                  {entry.favorite ? '★' : '☆'}
                </button>

                {setlists.length > 0 && (
                  <select
                    className="target-select tabs-theme-select"
                    defaultValue=""
                    aria-label="Agregar a setlist"
                    onChange={(e) => {
                      if (e.target.value) void addEntryToSetlist(entry.id, e.target.value);
                      e.target.value = '';
                    }}
                  >
                    <option value="">+ Setlist…</option>
                    {setlists.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}

                {entry.originKind === 'catalog' && (
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      void libraryService
                        .cloneEntryToUserLibrary(entry.id)
                        .then(() => {
                          onStatusMsg(`«${entry.title}» clonado a Mis Tabs.`);
                          return onRefreshLibrary();
                        })
                    }
                  >
                    Clonar a Mis Tabs
                  </button>
                )}

                {entry.originKind !== 'factory' && entry.originKind !== 'catalog' && !isEditing && (
                  <>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => {
                        setEditingMetaId(entry.id);
                        setMetaDraft({
                          title: entry.title,
                          artist: entry.artist,
                          tags: entry.tags.join(', '),
                        });
                      }}
                    >
                      Metadatos
                    </button>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => setDeleting(entry)}
                    >
                      Borrar
                    </button>
                  </>
                )}

                <button
                  type="button"
                  className="chip-btn is-active"
                  onClick={() => void onOpenEntry(entry)}
                >
                  Practicar
                </button>
              </div>
            </div>
          );
        })
      )}

      {deleting && (
        <ConfirmDialog
          title={`¿Borrar «${deleting.title}»?`}
          confirmLabel="Borrar partitura"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            setDeleting(null);
            void libraryService.deleteEntry(deleting.id).then(() => {
              onStatusMsg(`Borré «${deleting.title}».`);
              return onRefreshLibrary();
            });
          }}
        >
          Se borra de este dispositivo junto con sus bucles y versiones guardadas. No se puede deshacer.
        </ConfirmDialog>
      )}
    </div>
  );
}
