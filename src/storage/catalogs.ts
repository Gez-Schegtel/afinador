// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Gestión de Catálogos Externos JSON y paquetes portables `.zip` (Spec 011).
 */

import { strFromU8 } from 'fflate';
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
  StorageQuotaError,
  writeBatchAtomic,
  type CatalogSourceRecord,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabsKVBackend,
} from './kv-backend';

/** Topes de descarga de catálogos remotos (Spec 011): evitan agotar la memoria. */
export const MAX_CATALOG_JSON_BYTES = 5 * 1024 * 1024;
export const MAX_REMOTE_SCORE_BYTES = 32 * 1024 * 1024;
export const MAX_REMOTE_CHORDPRO_BYTES = 1024 * 1024;

/**
 * Lee el cuerpo de una respuesta cortando apenas supera `maxBytes` (rechaza de entrada si el
 * servidor declara un `Content-Length` mayor).
 */
export async function readResponseWithLimit(
  res: Response,
  maxBytes: number,
  what: string
): Promise<Uint8Array> {
  const tooBig = () =>
    new Error(`${what} pesa más de ${Math.round(maxBytes / 1024 / 1024)} MB; no se descarga.`);
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw tooBig();
  if (!res.body) {
    const all = new Uint8Array(await res.arrayBuffer());
    if (all.byteLength > maxBytes) throw tooBig();
    return all;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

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

async function saveCatalogSources(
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

/** Únicamente se invoca bajo acción explícita del usuario en Catálogos Externos. */
export async function fetchRemoteCatalog(
  backend: TabsKVBackend,
  httpsUrl: string
): Promise<CatalogSourceRecord> {
  const trimmed = httpsUrl.trim();
  if (!isValidHttpsUrl(trimmed)) {
    throw new Error('URL no segura: solo se admiten orígenes https://');
  }
  let response: Response;
  try {
    response = await fetch(trimmed, { cache: 'no-store' });
  } catch {
    throw new Error('Error de red o bloqueo CORS al consultar el catálogo remoto.');
  }
  if (!response.ok) {
    throw new Error(`El servidor respondió HTTP ${response.status} al leer catalog.json.`);
  }
  const body = await readResponseWithLimit(response, MAX_CATALOG_JSON_BYTES, 'El catálogo');
  let json: unknown;
  try {
    json = JSON.parse(strFromU8(body));
  } catch {
    throw new Error('La respuesta remota no es un JSON válido.');
  }
  return connectRemoteCatalogFromJson(backend, trimmed, json);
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

export async function downloadCatalogSongOffline(
  backend: TabsKVBackend,
  sourceId: string,
  songId: string
): Promise<TabPayloadRecord | null> {
  const docId = catalogDocId(sourceId, songId);
  const cached = await backend.get<TabPayloadRecord>('payloads', docId);
  if (cached) return cached;

  const sources = await listCatalogSources(backend);
  const src = sources.find((s) => s.id === sourceId);
  const song = src?.manifest.songs.find((s) => s.id === songId);
  if (!src || !song) return null;
  if (!isValidHttpsUrl(song.scoreUrl)) {
    throw new Error('Este tema de catálogo solo estaba empaquetado localmente y no tiene copia en caché.');
  }

  let res: Response;
  try {
    res = await fetch(song.scoreUrl);
  } catch {
    throw new Error('Sin conexión o CORS bloqueado al descargar la partitura del catálogo.');
  }
  if (!res.ok) {
    throw new Error(`No se pudo descargar "${song.title}" (HTTP ${res.status}).`);
  }
  const bytes = await readResponseWithLimit(res, MAX_REMOTE_SCORE_BYTES, `«${song.title}»`);
  const parsed = parseScoreBytes(bytes, `${song.id}.${song.scoreFormat}`, {
    kind: 'catalog',
    sourceId: src.id,
    sourceName: src.manifest.catalog.name,
    importedAt: new Date().toISOString(),
  });
  const doc: ScoreDocument = {
    ...parsed,
    id: docId,
    title: song.title || parsed.title,
    artist: song.artist || parsed.artist,
    tags: [...song.tags],
  };

  let chordProText: string | undefined;
  if (song.chordsUrl && isValidHttpsUrl(song.chordsUrl)) {
    try {
      const cr = await fetch(song.chordsUrl);
      if (cr.ok) {
        chordProText = strFromU8(
          await readResponseWithLimit(cr, MAX_REMOTE_CHORDPRO_BYTES, 'El cifrado')
        );
      }
    } catch {
      // Ignorar fallo opcional de acordes
    }
  }

  const record: TabPayloadRecord = {
    id: docId,
    document: doc,
    ...(chordProText ? { chordProText } : {}),
  };
  const nextSources = sources.map((s) =>
    s.id === sourceId && !s.cachedSongIds.includes(songId)
      ? { ...s, cachedSongIds: [...s.cachedSongIds, songId] }
      : s
  );
  await writeBatchAtomic(
    backend,
    [
      { store: 'payloads', key: docId, value: record },
      { store: 'meta', key: META_CATALOG_SOURCES, value: nextSources },
    ],
    song.title
  );
  return record;
}

export async function downloadEntireCatalogOffline(
  backend: TabsKVBackend,
  sourceId: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ downloaded: number; failed: number; quotaError?: string }> {
  const sources = await listCatalogSources(backend);
  const src = sources.find((s) => s.id === sourceId);
  if (!src) throw new Error('Catálogo no encontrado');
  let downloaded = 0;
  let failed = 0;
  let quotaError: string | undefined;
  const total = src.manifest.songs.length;
  for (let i = 0; i < total; i++) {
    const song = src.manifest.songs[i]!;
    try {
      await downloadCatalogSongOffline(backend, sourceId, song.id);
      downloaded++;
    } catch (err) {
      failed++;
      if (err instanceof StorageQuotaError) {
        quotaError = err.message;
        onProgress?.(i + 1, total);
        break;
      }
    }
    onProgress?.(i + 1, total);
  }
  return { downloaded, failed, ...(quotaError ? { quotaError } : {}) };
}
