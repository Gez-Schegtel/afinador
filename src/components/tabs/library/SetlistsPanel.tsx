// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef, useState } from 'react';
import type {
  RecentPlaybackEntry,
  SetlistRecord,
  TabIndexEntry,
  TabsLibraryService,
} from '../../../storage/tabs-db';
import { ConfirmDialog } from '../../ConfirmDialog';
import { downloadUint8 } from './BackupPanel';

interface SetlistsPanelProps {
  libraryService: TabsLibraryService;
  setlists: readonly SetlistRecord[];
  entryMap: ReadonlyMap<string, TabIndexEntry>;
  onOpenEntry: (
    entry: TabIndexEntry,
    extraOpts?: { setlistId?: string; resumeHistory?: RecentPlaybackEntry }
  ) => Promise<void>;
  onRefreshLibrary: () => Promise<void>;
  onStatusMsg: (msg: string | null) => void;
}

export function SetlistsPanel({
  libraryService,
  setlists,
  entryMap,
  onOpenEntry,
  onRefreshLibrary,
  onStatusMsg,
}: SetlistsPanelProps) {
  const [newSetlistName, setNewSetlistName] = useState('');
  const [deleting, setDeleting] = useState<SetlistRecord | null>(null);
  const setlistImportRef = useRef<HTMLInputElement | null>(null);

  const handleCreateSetlist = async () => {
    const name = newSetlistName.trim();
    if (!name) return;
    await libraryService.saveSetlist({
      id: `set-${Date.now().toString(36)}`,
      name,
      items: [],
      updatedAt: new Date().toISOString(),
    });
    setNewSetlistName('');
    await onRefreshLibrary();
  };

  const moveSetlistItem = async (setlist: SetlistRecord, idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= setlist.items.length) return;
    const copy = [...setlist.items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed!);
    await libraryService.saveSetlist({ ...setlist, items: copy });
    await onRefreshLibrary();
  };

  const updateSetlistItemNote = async (setlist: SetlistRecord, idx: number, note: string) => {
    const copy = setlist.items.map((item, i) => (i === idx ? { ...item, note } : item));
    await libraryService.saveSetlist({ ...setlist, items: copy });
    await onRefreshLibrary();
  };

  const removeSetlistItem = async (setlist: SetlistRecord, idx: number) => {
    const copy = setlist.items.filter((_, i) => i !== idx);
    await libraryService.saveSetlist({ ...setlist, items: copy });
    await onRefreshLibrary();
  };

  const handleExportSetlist = async (setlist: SetlistRecord) => {
    const zipBytes = await libraryService.exportSetlistZip(setlist.id);
    downloadUint8(zipBytes, `${setlist.name.replace(/[^\w-]+/g, '_') || 'setlist'}.zip`);
  };

  const handleImportSetlist = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const imported = await libraryService.importSetlistZip(bytes);
      await onRefreshLibrary();
      onStatusMsg(`Setlist «${imported.name}» importado (${imported.items.length} temas).`);
    } catch (err) {
      onStatusMsg(err instanceof Error ? err.message : 'No se pudo importar el setlist.');
    }
  };

  return (
    <div className="panel-card setlists-panel">
      <div className="library-filter-row">
        <input
          type="text"
          className="target-select"
          placeholder="Nombre del nuevo Setlist / lista de ensayo…"
          value={newSetlistName}
          onChange={(e) => setNewSetlistName(e.target.value)}
        />
        <button type="button" className="chip-btn is-active" onClick={() => void handleCreateSetlist()}>
          Crear Setlist
        </button>
        <input
          ref={setlistImportRef}
          type="file"
          hidden
          accept=".zip"
          onChange={(e) => {
            void handleImportSetlist(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="chip-btn" onClick={() => setlistImportRef.current?.click()}>
          Importar Paquete (.zip)
        </button>
      </div>

      {setlists.length === 0 ? (
        <p className="tuning-changes">
          Todavía no tenés setlists. Creá uno y agregá temas desde la lista principal.
        </p>
      ) : (
        setlists.map((setlist) => (
          <div key={setlist.id} className="chord-info-card setlist-card">
            <div className="tabs-toolbar">
              <strong>
                {setlist.name} ({setlist.items.length} temas)
              </strong>
              <div className="tabs-toolbar-actions">
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => void handleExportSetlist(setlist)}
                >
                  Exportar .zip
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => setDeleting(setlist)}
                >
                  Eliminar
                </button>
              </div>
            </div>
            {setlist.items.map((item, idx) => {
              const e = entryMap.get(item.docId);
              return (
                <div key={`${item.docId}-${idx}`} className="setlist-item-row">
                  <span>
                    {idx + 1}. <strong>{e?.title ?? item.docId}</strong>
                  </span>
                  <input
                    type="text"
                    className="target-select setlist-note-input"
                    placeholder="Nota de ensayo (p. ej. Capo 2)…"
                    defaultValue={item.note}
                    onBlur={(ev) => void updateSetlistItemNote(setlist, idx, ev.target.value)}
                  />
                  <div className="tabs-toolbar-actions">
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => void moveSetlistItem(setlist, idx, -1)}
                      disabled={idx === 0}
                      aria-label="Subir"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => void moveSetlistItem(setlist, idx, 1)}
                      disabled={idx === setlist.items.length - 1}
                      aria-label="Bajar"
                    >
                      ↓
                    </button>
                    {e && (
                      <button
                        type="button"
                        className="chip-btn is-active"
                        onClick={() => void onOpenEntry(e, { setlistId: setlist.id })}
                      >
                        Tocar
                      </button>
                    )}
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => void removeSetlistItem(setlist, idx)}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))
      )}

      {deleting && (
        <ConfirmDialog
          title={`¿Borrar el setlist «${deleting.name}»?`}
          confirmLabel="Borrar setlist"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            setDeleting(null);
            void libraryService.deleteSetlist(deleting.id).then(() => {
              onStatusMsg(`Borré el setlist «${deleting.name}».`);
              return onRefreshLibrary();
            });
          }}
        >
          Se borran el orden y las notas de ensayo. Las partituras quedan en tu biblioteca. No se puede
          deshacer.
        </ConfirmDialog>
      )}
    </div>
  );
}
