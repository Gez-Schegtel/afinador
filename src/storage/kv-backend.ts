// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Backend KV sobre IndexedDB (navegador) o memoria (Vitest), junto con claves `meta` y tipos de
 * registros compartidos por la biblioteca local (Specs 009, 011, 014 y 019).
 */

import type { StoredCustomTuning } from '../core/music/custom-tunings';
import type { MidiImportReport } from '../core/tabs/bridge/midi-fretting';
import type { BeatSyncMap } from '../core/tabs/beat-sync';
import type { CatalogManifestV1 } from '../core/tabs/catalog-manifest';
import type { DifficultyLevel, ScoreDocument, ScoreOriginKind, TrackFamily } from '../core/tabs/model';
import { recordSuccessfulDbBoot, runIdbUpgradeMigrations } from './migrations';

export type TabsStoreName = 'indices' | 'payloads' | 'meta';

export interface TabsWriteOp<T = unknown> {
  readonly store: TabsStoreName;
  readonly key: string;
  readonly value: T;
}

export interface TabsKVBackend {
  get<T>(store: TabsStoreName, key: string): Promise<T | undefined>;
  put<T>(store: TabsStoreName, key: string, value: T, label?: string): Promise<void>;
  delete(store: TabsStoreName, key: string): Promise<void>;
  getAll<T>(store: TabsStoreName): Promise<T[]>;
  putBatch?(ops: readonly TabsWriteOp[], label?: string): Promise<void>;
  getAllEntries?<T>(store: TabsStoreName): Promise<Array<{ key: string; value: T }>>;
}

export const DB_NAME = 'endurend_tabs_db';
export const DB_VERSION = 1;
const STORES: readonly TabsStoreName[] = ['indices', 'payloads', 'meta'];

export const META_FAVORITES = 'favorites';
export const META_SETLISTS = 'setlists';
export const META_HISTORY = 'history';
export const META_LOOPS = 'loops';
export const META_SOUNDFONT = 'soundfont';
export const META_CATALOG_SOURCES = 'catalog_sources';
export const META_REVISIONS = 'revisions';
export const META_BEAT_SYNC = 'beat_sync';

export function formatQuotaErrorMessage(title = 'este elemento'): string {
  const safeTitle = title.trim() || 'este elemento';
  return `No hay espacio suficiente para guardar "${safeTitle}". Liberá espacio borrando partituras o catálogos descargados.`;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    err instanceof StorageQuotaError ||
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && e.message.includes('QuotaExceededError'))
  );
}

export class StorageQuotaError extends Error {
  public readonly itemTitle: string;

  constructor(itemTitle = 'este elemento', cause?: unknown) {
    super(formatQuotaErrorMessage(itemTitle));
    this.name = 'StorageQuotaError';
    this.itemTitle = itemTitle;
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

export async function writeBatchAtomic(
  backend: TabsKVBackend,
  ops: readonly TabsWriteOp[],
  label?: string
): Promise<void> {
  if (ops.length === 0) return;
  if (backend.putBatch) {
    await backend.putBatch(ops, label);
    return;
  }
  for (const op of ops) {
    await backend.put(op.store, op.key, op.value, label);
  }
}

function estimateSerializedBytes(value: unknown): number {
  let binaryExtra = 0;
  try {
    const json = JSON.stringify(value, (_k, v) => {
      if (v instanceof Uint8Array) {
        binaryExtra += v.byteLength;
        return `[u8:${v.byteLength}]`;
      }
      return v;
    });
    return (json?.length ?? 0) + binaryExtra;
  } catch {
    return 64;
  }
}

export interface MemoryBackendOptions {
  readonly maxBytes?: number;
}

export function createMemoryTabsBackend(options: MemoryBackendOptions = {}): TabsKVBackend {
  const stores: Record<TabsStoreName, Map<string, unknown>> = {
    indices: new Map(),
    payloads: new Map(),
    meta: new Map(),
  };

  function assertQuotaAvailable(ops: readonly TabsWriteOp[], label?: string): void {
    if (options.maxBytes === undefined) return;
    const simulated: Record<TabsStoreName, Map<string, unknown>> = {
      indices: new Map(stores.indices),
      payloads: new Map(stores.payloads),
      meta: new Map(stores.meta),
    };
    for (const op of ops) {
      simulated[op.store].set(op.key, structuredClone(op.value));
    }
    let totalBytes = 0;
    for (const s of STORES) {
      for (const [k, v] of simulated[s]) {
        totalBytes += k.length + estimateSerializedBytes(v);
      }
    }
    if (totalBytes > options.maxBytes) {
      throw new StorageQuotaError(label ?? String(ops[0]?.key ?? 'este elemento'));
    }
  }

  return {
    async get<T>(store: TabsStoreName, key: string) {
      const val = stores[store].get(key);
      return val === undefined ? undefined : (structuredClone(val) as T);
    },
    async put<T>(store: TabsStoreName, key: string, value: T, label?: string) {
      assertQuotaAvailable([{ store, key, value }], label);
      stores[store].set(key, structuredClone(value));
    },
    async putBatch(ops: readonly TabsWriteOp[], label?: string) {
      assertQuotaAvailable(ops, label);
      for (const op of ops) {
        stores[op.store].set(op.key, structuredClone(op.value));
      }
    },
    async delete(store: TabsStoreName, key: string) {
      stores[store].delete(key);
    },
    async getAll<T>(store: TabsStoreName) {
      return [...stores[store].values()].map((v) => structuredClone(v) as T);
    },
    async getAllEntries<T>(store: TabsStoreName) {
      return [...stores[store].entries()].map(([k, v]) => ({
        key: k,
        value: structuredClone(v) as T,
      }));
    },
  };
}

let cachedIdbPromise: Promise<IDBDatabase> | null = null;
let bootCheckScheduled = false;

function openIdb(backendForBoot?: TabsKVBackend): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB no disponible en este entorno'));
  }
  if (cachedIdbPromise) return cachedIdbPromise;

  cachedIdbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      runIdbUpgradeMigrations(req.result, req.transaction, ev.oldVersion, ev.newVersion ?? DB_VERSION);
    };
    req.onsuccess = () => {
      const db = req.result;
      if (!bootCheckScheduled && backendForBoot) {
        bootCheckScheduled = true;
        void recordSuccessfulDbBoot(backendForBoot).catch(() => {});
      }
      resolve(db);
    };
    req.onerror = () => {
      cachedIdbPromise = null;
      reject(req.error ?? new Error('No se pudo abrir IndexedDB'));
    };
  });

  return cachedIdbPromise;
}

function wrapWriteError(err: unknown, label?: string): Error {
  if (isQuotaExceededError(err)) {
    return err instanceof StorageQuotaError ? err : new StorageQuotaError(label, err);
  }
  if (err instanceof Error) return err;
  return new Error('Error al escribir en IndexedDB');
}

export function createIndexedDbTabsBackend(): TabsKVBackend {
  const backend: TabsKVBackend = {
    async get<T>(store: TabsStoreName, key: string) {
      const db = await openIdb(backend);
      return new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
    },
    async put<T>(store: TabsStoreName, key: string, value: T, label?: string) {
      return backend.putBatch!([{ store, key, value }], label);
    },
    async putBatch(ops: readonly TabsWriteOp[], label?: string) {
      if (ops.length === 0) return;
      const db = await openIdb(backend);
      const touchedStores = [...new Set(ops.map((op) => op.store))];
      return new Promise<void>((resolve, reject) => {
        let settled = false;
        const fail = (rawErr: unknown) => {
          if (settled) return;
          settled = true;
          reject(wrapWriteError(rawErr, label));
        };
        const tx = db.transaction(touchedStores, 'readwrite');
        tx.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        tx.onabort = () => fail(tx.error);
        tx.onerror = () => fail(tx.error);
        try {
          for (const op of ops) {
            const req = tx.objectStore(op.store).put(op.value, op.key);
            req.onerror = () => fail(req.error);
          }
        } catch (err) {
          fail(err);
        }
      });
    },
    async delete(store: TabsStoreName, key: string) {
      const db = await openIdb(backend);
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite');
        const req = tx.objectStore(store).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        req.onerror = () => reject(req.error);
      });
    },
    async getAll<T>(store: TabsStoreName) {
      const db = await openIdb(backend);
      return new Promise<T[]>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => reject(req.error);
      });
    },
    async getAllEntries<T>(store: TabsStoreName) {
      const db = await openIdb(backend);
      return new Promise<Array<{ key: string; value: T }>>((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const os = tx.objectStore(store);
        const keysReq = os.getAllKeys();
        keysReq.onsuccess = () => {
          const valsReq = os.getAll();
          valsReq.onsuccess = () => {
            const keys = keysReq.result ?? [];
            const vals = (valsReq.result as T[]) ?? [];
            resolve(keys.map((k, idx) => ({ key: String(k), value: vals[idx]! })));
          };
          valsReq.onerror = () => reject(valsReq.error);
        };
        keysReq.onerror = () => reject(keysReq.error);
      });
    },
  };
  return backend;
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
  readonly midiReport?: MidiImportReport;
  readonly error?: string;
}

export interface BatchMidiReportItem {
  readonly fileName: string;
  readonly title: string;
  readonly report: MidiImportReport;
}

export interface BatchImportSummary {
  readonly imported: readonly TabIndexEntry[];
  readonly duplicates: readonly { fileName: string; existingId: string }[];
  readonly errors: readonly { fileName: string; message: string }[];
  readonly midiReports?: readonly BatchMidiReportItem[];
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
  /** Progresiones guardadas (Spec 036 §2.6); ausente en backups anteriores. */
  readonly progressions?: readonly unknown[];
  /** Registro de práctica por día (Spec 037 §2.4); ausente en backups anteriores. */
  readonly practiceLog?: unknown;
  /** Revisiones del Editor, sincronización con audio y catálogos (auditoría Q11); ausentes antes del 24/12/2026. */
  readonly revisionsByDoc?: Readonly<Record<string, readonly ScoreRevisionRecord[]>>;
  readonly beatSyncByDoc?: Readonly<Record<string, BeatSyncMap>>;
  readonly catalogs?: readonly CatalogSourceRecord[];
  /** Ajustes de la app (`preferences-backup.ts`); ausentes en backups anteriores. */
  readonly preferences?: Readonly<Record<string, string>>;
}

export interface ScoreRevisionRecord {
  readonly id: string;
  readonly docId: string;
  readonly label: string;
  readonly createdAt: string;
  readonly document: ScoreDocument;
}
