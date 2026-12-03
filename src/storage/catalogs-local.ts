// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Gestión local / offline de Catálogos (`CatalogManifestV1` en JSON validado y paquetes `.zip`, Spec 011).
 * No realiza peticiones de red ni importa `fetch`.
 */

import { parseScoreBytes } from '../core/tabs/alphatab-bridge';
import { parseCatalogPackageZip } from '../core/tabs/catalog-export';
import {
  isValidHttpsUrl,
  validateCatalogManifest,
  type CatalogSongEntry,
} from '../core/tabs/catalog-manifest';
import type { ScoreDocument, TrackFamily } from '../core/tabs/model';
import {
  catalogDocId,
  META_CATALOG_SOURCES,
  type CatalogSourceRecord,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabsKVBackend,
} from './kv-backend';

export function entryFromCatalogSong(
  source: CatalogSourceRecord,
  song: CatalogSongEntry,
  favorites: Set<string>
): TabIndexEntry {
  const docId = catalogDocId(source.id, song.id);
  const families: TrackFamily[] = [];
  for (const t of song.tracks) {
    if (!families.includes(t.instrumentFamily)) families.push(t.instrumentFamily);
  }
  if (families.length === 0) families.push('other');

  return {
    id: docId,
    title: song.title,
    artist: song.artist,
    album: source.manifest.catalog.name,
    ...(song.difficulty ? { difficulty: song.difficulty } : {}),
    tags: [...song.tags],
    bpm: song.bpm,
    timeSignature: song.timeSignature,
    barCount: 0,
    tracks: song.tracks.map((t) => ({
      name: t.name,
      family: t.instrumentFamily,
      tuningLabel: t.tuningName,
    })),
    families,
    originKind: 'catalog',
    sourceId: source.id,
    sourceName: source.manifest.catalog.name,
    hasChords: Boolean(song.chordsUrl),
    hasSyncAudio: Boolean(song.syncUrl),
    offlineAvailable: source.cachedSongIds.includes(song.id),
    favorite: favorites.has(docId),
    updatedAt: song.updatedAt || source.lastSyncedAt,
  };
}

export async function listCatalogSources(backend: TabsKVBackend): Promise<CatalogSourceRecord[]> {
  return (await backend.get<CatalogSourceRecord[]>('meta', META_CATALOG_SOURCES)) ?? [];
}

export async function saveCatalogSources(
  backend: TabsKVBackend,
  list: CatalogSourceRecord[]
): Promise<void> {
  await backend.put('meta', META_CATALOG_SOURCES, list);
}

export async function connectRemoteCatalogFromJson(
  backend: TabsKVBackend,
  sourceUrl: string,
  rawManifest: unknown
): Promise<CatalogSourceRecord> {
  if (!isValidHttpsUrl(sourceUrl)) {
    throw new Error('La URL del catálogo debe usar protocolo seguro https://');
  }
  const validation = validateCatalogManifest(rawManifest);
  if (!validation.valid) {
    throw new Error(`Manifiesto CatalogManifestV1 inválido: ${validation.errors.join('; ')}`);
  }

  const sources = await listCatalogSources(backend);
  const existing = sources.find((s) => s.id === validation.manifest.catalog.id);
  const nextRecord: CatalogSourceRecord = {
    id: validation.manifest.catalog.id,
    manifest: validation.manifest,
    sourceUrl: sourceUrl.trim(),
    kind: 'remote',
    enabled: existing?.enabled ?? true,
    cachedSongIds: existing?.cachedSongIds ?? [],
    lastSyncedAt: new Date().toISOString(),
  };

  const updated = [nextRecord, ...sources.filter((s) => s.id !== nextRecord.id)];
  await saveCatalogSources(backend, updated);
  return nextRecord;
}

export async function importCatalogZipPackage(
  backend: TabsKVBackend,
  zipBytes: Uint8Array
): Promise<CatalogSourceRecord> {
  const pkg = parseCatalogPackageZip(zipBytes);
  const sourceId = pkg.manifest.catalog.id;
  const cachedSongIds: string[] = [];

  for (const song of pkg.manifest.songs) {
    const scoreBytes = pkg.scoreBytesBySongId.get(song.id);
    if (!scoreBytes) continue;
    const chordProText = pkg.chordProBySongId.get(song.id);
    const doc = parseScoreBytes(scoreBytes, `${song.id}.${song.scoreFormat}`, {
      kind: 'catalog',
      sourceId,
      sourceName: pkg.manifest.catalog.name,
      importedAt: new Date().toISOString(),
    });
    const withId: ScoreDocument = {
      ...doc,
      id: catalogDocId(sourceId, song.id),
      title: song.title || doc.title,
      artist: song.artist || doc.artist,
      tags: [...song.tags],
    };
    await backend.put<TabPayloadRecord>('payloads', withId.id, {
      id: withId.id,
      document: withId,
      ...(chordProText ? { chordProText } : {}),
    });
    cachedSongIds.push(song.id);
  }

  const sources = await listCatalogSources(backend);
  const record: CatalogSourceRecord = {
    id: sourceId,
    manifest: pkg.manifest,
    kind: 'zip',
    enabled: true,
    cachedSongIds,
    lastSyncedAt: new Date().toISOString(),
  };
  await saveCatalogSources(backend, [record, ...sources.filter((s) => s.id !== sourceId)]);
  return record;
}

export async function toggleCatalogSource(
  backend: TabsKVBackend,
  sourceId: string,
  enabled: boolean
): Promise<void> {
  const sources = await listCatalogSources(backend);
  await saveCatalogSources(
    backend,
    sources.map((s) => (s.id === sourceId ? { ...s, enabled } : s))
  );
}

export async function deleteCatalogSource(
  backend: TabsKVBackend,
  sourceId: string
): Promise<void> {
  const sources = await listCatalogSources(backend);
  const target = sources.find((s) => s.id === sourceId);
  if (target) {
    await Promise.all(
      target.cachedSongIds.map((songId) =>
        backend.delete('payloads', catalogDocId(sourceId, songId))
      )
    );
  }
  await saveCatalogSources(
    backend,
    sources.filter((s) => s.id !== sourceId)
  );
}
