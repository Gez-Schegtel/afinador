// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Backend KV sobre IndexedDB (navegador) o memoria (Vitest), junto con claves `meta` y tipos de
 * registros compartidos por la biblioteca local (Specs 009, 011, 014 y 019).
 */

import type { StoredCustomTuning } from '../core/music/custom-tunings';
import type { CatalogManifestV1 } from '../core/tabs/catalog-manifest';
import type { DifficultyLevel, ScoreDocument, ScoreOriginKind, TrackFamily } from '../core/tabs/model';

export type TabsStoreName = 'indices' | 'payloads' | 'meta';

export interface TabsKVBackend {
  get<T>(store: TabsStoreName, key: string): Promise<T | undefined>;
  put<T>(store: TabsStoreName, key: string, value: T): Promise<void>;
  delete(store: TabsStoreName, key: string): Promise<void>;
  getAll<T>(store: TabsStoreName): Promise<T[]>;
}

const DB_NAME = 'endurend_tabs_db';
const DB_VERSION = 1;
const STORES: readonly TabsStoreName[] = ['indices', 'payloads', 'meta'];

export const META_FAVORITES = 'favorites';
export const META_SETLISTS = 'setlists';
export const META_HISTORY = 'history';
export const META_LOOPS = 'loops';
export const META_SOUNDFONT = 'soundfont';
export const META_CATALOG_SOURCES = 'catalog_sources';
export const META_REVISIONS = 'revisions';
export const META_BEAT_SYNC = 'beat_sync';

export function createMemoryTabsBackend(): TabsKVBackend {
  const stores: Record<TabsStoreName, Map<string, unknown>> = {
    indices: new Map(),
    payloads: new Map(),
    meta: new Map(),
  };
  return {
    async get<T>(store: TabsStoreName, key: string) {
      const val = stores[store].get(key);
      return val === undefined ? undefined : (structuredClone(val) as T);
    },
    async put<T>(store: TabsStoreName, key: string, value: T) {
      stores[store].set(key, structuredClone(value));
    },
    async delete(store: TabsStoreName, key: string) {
      stores[store].delete(key);
    },
    async getAll<T>(store: TabsStoreName) {
      return [...stores[store].values()].map((v) => structuredClone(v) as T);
    },
  };
}

let cachedIdbPromise: Promise<IDBDatabase> | null = null;

function openIdb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB no disponible en este entorno'));
  }
  if (cachedIdbPromise) return cachedIdbPromise;

  cachedIdbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const storeName of STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      cachedIdbPromise = null;
      reject(req.error ?? new Error('No se pudo abrir IndexedDB'));
    };
  });

  return cachedIdbPromise;
}

export function createIndexedDbTabsBackend(): TabsKVBackend {
  return {
    async get<T>(store: TabsStoreName, key: string) {
      const db = await openIdb();
      return new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
    },
    async put<T>(store: TabsStoreName, key: string, value: T) {
      const db = await openIdb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        const req = tx.objectStore(store).put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    },
    async delete(store: TabsStoreName, key: string) {
      const db = await openIdb();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        const req = tx.objectStore(store).delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    },
    async getAll<T>(store: TabsStoreName) {
      const db = await openIdb();
      return new Promise<T[]>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => reject(req.error);
      });
    },
  };
}

export interface TabTrackSummary {
  readonly name: string;
  readonly family: TrackFamily;
  readonly tuningLabel: string;
}

export interface TabIndexEntry {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly difficulty?: DifficultyLevel;
  readonly tags: readonly string[];
  readonly bpm: number;
  readonly timeSignature: string;
  readonly barCount: number;
  readonly tracks: readonly TabTrackSummary[];
  readonly families: readonly TrackFamily[];
  readonly originKind: ScoreOriginKind;
  readonly sourceId?: string;
  readonly sourceName?: string;
  readonly sha256?: string;
  readonly hasChords: boolean;
  readonly hasSyncAudio: boolean;
  readonly offlineAvailable: boolean;
  readonly favorite: boolean;
  readonly updatedAt: string;
}

export interface TabPayloadRecord {
  readonly id: string;
  readonly document: ScoreDocument;
  readonly chordProText?: string;
}

export interface SavedLoopPreset {
  readonly id: string;
  readonly name: string;
  readonly startBar: number;
  readonly endBar: number;
}

export interface SetlistItem {
  readonly docId: string;
  readonly note: string;
}

export interface SetlistRecord {
  readonly id: string;
  readonly name: string;
  readonly items: readonly SetlistItem[];
  readonly updatedAt: string;
}

export interface RecentPlaybackEntry {
  readonly docId: string;
  readonly title: string;
  readonly artist: string;
  readonly trackIndex: number;
  readonly speedPct: number;
  readonly barIndex: number;
  readonly playedAt: string;
}

export interface StoredSoundFont {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly updatedAt: string;
}

export interface CatalogSourceRecord {
  readonly id: string;
  readonly manifest: CatalogManifestV1;
  readonly sourceUrl?: string;
  readonly kind: 'remote' | 'zip';
  readonly enabled: boolean;
  readonly cachedSongIds: readonly string[];
  readonly lastSyncedAt: string;
}

export function catalogDocId(sourceId: string, songId: string): string {
  return `cat:${sourceId}:${songId}`;
}

export interface ImportSingleResult {
  readonly status: 'imported' | 'duplicate' | 'error';
  readonly fileName: string;
  readonly entry?: TabIndexEntry;
  readonly existingId?: string;
  readonly document?: ScoreDocument;
  readonly chordProText?: string;
  readonly error?: string;
}

export interface BatchImportSummary {
  readonly imported: readonly TabIndexEntry[];
  readonly duplicates: readonly { fileName: string; existingId: string }[];
  readonly errors: readonly { fileName: string; message: string }[];
}

export interface SetlistPackageManifest {
  readonly packageVersion: 1;
  readonly setlist: SetlistRecord;
  readonly loopsByDoc: Readonly<Record<string, readonly SavedLoopPreset[]>>;
}

export interface FullBackupManifest {
  readonly backupVersion: 1;
  readonly exportedAt: string;
  readonly favorites: readonly string[];
  readonly setlists: readonly SetlistRecord[];
  readonly history: readonly RecentPlaybackEntry[];
  readonly loopsByDoc: Readonly<Record<string, readonly SavedLoopPreset[]>>;
  readonly indices: readonly TabIndexEntry[];
  readonly hasSoundFont: boolean;
  readonly soundFontName?: string;
  readonly customTunings?: readonly StoredCustomTuning[];
}

export interface ScoreRevisionRecord {
  readonly id: string;
  readonly docId: string;
  readonly label: string;
  readonly createdAt: string;
  readonly document: ScoreDocument;
}
