// SPDX-License-Identifier: GPL-3.0-or-later
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { BeatSyncMap } from '../core/tabs/beat-sync';
import { validateCatalogManifest } from '../core/tabs/catalog-manifest';
import { createEmptyScoreDocument, type ScoreDocument } from '../core/tabs/model';
import {
  TabsLibraryService,
  catalogDocId,
  createMemoryTabsBackend,
  type CatalogSourceRecord,
  type TabIndexEntry,
  type TabsKVBackend,
} from './tabs-db';

function score(id: string, title: string): ScoreDocument {
  return createEmptyScoreDocument({
    id,
    title,
    artist: 'Prueba',
    origin: { kind: 'studio', importedAt: '2026-01-01T00:00:00.000Z' },
  });
}

/** Fija la fecha de la última edición, para no depender del reloj. */
async function setUpdatedAt(backend: TabsKVBackend, id: string, updatedAt: string): Promise<void> {
  const entry = (await backend.get<TabIndexEntry>('indices', id))!;
  await backend.put('indices', id, { ...entry, updatedAt });
}

function library() {
  const backend = createMemoryTabsBackend();
  return { backend, db: new TabsLibraryService(backend) };
}

function manifest(raw: unknown): CatalogSourceRecord['manifest'] {
  const result = validateCatalogManifest(raw, { allowRelativeZip: true });
  if (!result.valid) throw new Error(result.errors.join('; '));
  return result.manifest;
}

const played = { artist: 'Prueba', trackIndex: 0, speedPct: 100, barIndex: 0 };
const loop = (id: string) => ({ id, name: id, startBar: 0, endBar: 1 });
const setlist = (id: string, name: string) => ({ id, name, items: [], updatedAt: '' });

describe('restaurar un backup suma, no reemplaza (auditoría Q10)', () => {
  it('conserva setlists, bucles, historial, favoritos y ediciones más nuevas del dispositivo', async () => {
    const old = library();
    await old.db.saveDocument(score('t1', 'Tema viejo'));
    await setUpdatedAt(old.backend, 't1', '2026-12-01T00:00:00.000Z');
    await old.db.saveLoopPreset('t1', loop('del-backup'));
    await old.db.saveSetlist(setlist('s-viejo', 'Del backup'));
    await old.db.toggleFavorite('t1');
    await old.db.recordRecentPlayback({ docId: 't1', title: 'Tema viejo', ...played });
    const zip = await old.db.exportFullBackupZip();

    const now = library();
    await now.db.saveDocument(score('t1', 'Tema corregido hoy'));
    await setUpdatedAt(now.backend, 't1', '2026-12-24T00:00:00.000Z');
    await now.db.saveDocument(score('t2', 'Nuevo'));
    await now.db.toggleFavorite('t2');
    await now.db.saveLoopPreset('t1', loop('local'));
    await now.db.saveLoopPreset('t2', loop('solo'));
    await now.db.saveSetlist(setlist('s-hoy', 'Ensayo'));
    await now.db.recordRecentPlayback({ docId: 't2', title: 'Nuevo', ...played });

    const result = await now.db.importFullBackupZip(zip);
    expect(result).toMatchObject({ restoredCount: 0, keptNewerCount: 1 });

    expect((await now.db.getDocument('t1'))?.document.title).toBe('Tema corregido hoy');
    expect((await now.db.listSetlists()).map((s) => s.name).sort()).toEqual(['Del backup', 'Ensayo']);
    expect((await now.db.getLoopsForDoc('t1')).map((l) => l.id)).toEqual(['local', 'del-backup']);
    expect((await now.db.getLoopsForDoc('t2')).map((l) => l.id)).toEqual(['solo']);
    expect((await now.db.getHistory()).map((h) => h.docId).sort()).toEqual(['t1', 't2']);
    const favorites = (await now.db.listLibraryEntries()).filter((e) => e.favorite).map((e) => e.id);
    expect(favorites.sort()).toEqual(['t1', 't2']);
  });

  it('trae la versión del backup cuando es más nueva, y repetirlo no duplica nada', async () => {
    const source = library();
    await source.db.saveDocument(score('t1', 'Corregido en el otro equipo'));
    await setUpdatedAt(source.backend, 't1', '2026-12-24T00:00:00.000Z');
    await source.db.saveLoopPreset('t1', loop('a'));
    await source.db.saveSetlist(setlist('s', 'Ensayo'));
    const zip = await source.db.exportFullBackupZip();

    const target = library();
    await target.db.saveDocument(score('t1', 'Versión anterior'));
    await setUpdatedAt(target.backend, 't1', '2026-12-01T00:00:00.000Z');
    for (let i = 0; i < 2; i++) {
      expect(await target.db.importFullBackupZip(zip)).toMatchObject({ restoredCount: 1, keptNewerCount: 0 });
    }
    expect((await target.db.getDocument('t1'))?.document.title).toBe('Corregido en el otro equipo');
    expect(await target.db.getLoopsForDoc('t1')).toHaveLength(1);
    expect(await target.db.listSetlists()).toHaveLength(1);
  });

  it('un backup vacío o incompleto no borra nada', async () => {
    const { db } = library();
    await db.saveDocument(score('t1', 'Mío'));
    await db.saveSetlist(setlist('s', 'Ensayo'));
    const minimal = zipSync({ 'manifest.json': strToU8(JSON.stringify({ backupVersion: 1 })) });
    expect((await db.importFullBackupZip(minimal)).restoredCount).toBe(0);
    expect(await db.listSetlists()).toHaveLength(1);
    expect((await db.getDocument('t1'))?.document.title).toBe('Mío');
  });

  it('un archivo dañado o de otra versión da un aviso en castellano', async () => {
    const { db } = library();
    const zipOf = (text: string) => zipSync({ 'manifest.json': strToU8(text) });
    await expect(db.importFullBackupZip(zipSync({ 'otro.txt': strToU8('x') }))).rejects.toThrow(
      'Backup inválido: falta manifest.json'
    );
    await expect(db.importFullBackupZip(zipOf('{roto'))).rejects.toThrow('Backup inválido: el archivo está dañado.');
    await expect(db.importFullBackupZip(zipOf('{"backupVersion":2}'))).rejects.toThrow(
      'Versión de backup incompatible'
    );
  });
});

describe('el backup lleva revisiones, sincronización y catálogos (auditoría Q11)', () => {
  const sync = (docId: string): BeatSyncMap => ({
    version: 1,
    docId,
    audioFileName: `${docId}.mp3`,
    anchors: [{ barIndex: 0, timeSec: 0 }],
  });
  const catalog: CatalogSourceRecord = {
    id: 'banda',
    kind: 'zip',
    enabled: true,
    cachedSongIds: ['uno'],
    lastSyncedAt: '2026-12-01T00:00:00.000Z',
    manifest: manifest({
      schemaVersion: '1.0',
      catalog: { id: 'banda', name: 'Banda', maintainer: 'Banda', license: 'CC0-1.0' },
      songs: [{ id: 'uno', title: 'Uno', scoreUrl: 'scores/uno.gp', scoreFormat: 'gp' }],
    }),
  };

  it('los restaura en un equipo limpio y respeta lo local', async () => {
    const source = library();
    await source.db.saveDocument(score('t1', 'Uno'));
    await source.db.saveRevision('t1', 'Primera', score('t1', 'Uno'));
    await source.db.saveBeatSync(sync('t1'));
    const songId = catalogDocId('banda', 'uno');
    await source.backend.put('payloads', songId, { id: songId, document: score(songId, 'Uno de catálogo') });
    await source.backend.put('meta', 'catalog_sources', [catalog]);
    const zip = await source.db.exportFullBackupZip();

    const clean = library();
    await clean.db.importFullBackupZip(zip);
    expect((await clean.db.listRevisions('t1')).map((r) => r.label)).toEqual(['Primera']);
    expect(await clean.db.getBeatSync('t1')).toMatchObject({ audioFileName: 't1.mp3' });
    expect((await clean.db.listCatalogSources())[0]).toMatchObject({ id: 'banda', cachedSongIds: ['uno'] });
    expect((await clean.db.getDocument(songId))?.document.title).toBe('Uno de catálogo');

    const busy = library();
    await busy.db.saveDocument(score('t1', 'Uno'));
    await busy.db.saveBeatSync({ ...sync('t1'), audioFileName: 'mi-audio.mp3' });
    await busy.backend.put('meta', 'catalog_sources', [{ ...catalog, enabled: false }]);
    await busy.db.importFullBackupZip(zip);
    expect(await busy.db.getBeatSync('t1')).toMatchObject({ audioFileName: 'mi-audio.mp3' });
    expect((await busy.db.listCatalogSources()).map((s) => s.enabled)).toEqual([false]);
  });

  it('borrar una partitura limpia sus bucles, revisiones, sincronización, historial y favorito', async () => {
    const { backend, db } = library();
    for (const id of ['t1', 't2']) {
      await db.saveDocument(score(id, id));
      await db.saveLoopPreset(id, loop('a'));
      await db.saveRevision(id, 'Primera', score(id, id));
      await db.saveBeatSync(sync(id));
      await db.toggleFavorite(id);
      await db.recordRecentPlayback({ docId: id, title: id, ...played });
    }
    await db.deleteEntry('t1');
    for (const key of ['loops', 'revisions', 'beat_sync']) {
      expect(Object.keys((await backend.get<object>('meta', key))!), key).toEqual(['t2']);
    }
    expect((await db.getHistory()).map((h) => h.docId)).toEqual(['t2']);
    expect(await backend.get('meta', 'favorites')).toEqual(['t2']);
  });
});
