// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Sustituto sin red de `catalogs-remote.ts` para la variante `offline` (`VITE_OFFLINE_ONLY=1`, Spec 025 §2.4).
 * Cero llamadas a `fetch()`.
 */

import {
  catalogDocId,
  type CatalogSourceRecord,
  type TabPayloadRecord,
  type TabsKVBackend,
} from './kv-backend';

export const MAX_CATALOG_JSON_BYTES = 5 * 1024 * 1024;
export const MAX_REMOTE_SCORE_BYTES = 32 * 1024 * 1024;
export const MAX_REMOTE_CHORDPRO_BYTES = 1024 * 1024;

export function readResponseWithLimit(): Promise<Uint8Array> {
  return Promise.reject(new Error('Esta versión no usa internet.'));
}

export function fetchRemoteCatalog(
  _backend: TabsKVBackend,
  _httpsUrl: string
): Promise<CatalogSourceRecord> {
  return Promise.reject(
    new Error(
      'Esta versión no usa internet. Para catálogos en línea, usá la versión web o la variante completa.'
    )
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
  throw new Error('Esta versión no usa internet.');
}

export function downloadEntireCatalogOffline(
  _backend: TabsKVBackend,
  _sourceId: string,
  _onProgress?: (done: number, total: number) => void
): Promise<{ downloaded: number; failed: number; quotaError?: string }> {
  return Promise.reject(new Error('Esta versión no usa internet.'));
}
