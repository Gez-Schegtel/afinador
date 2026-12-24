// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Persistencia local de Biblioteca BYOT, Favoritos, Setlists portables (.zip), Bucles A–B,
 * Historial, Catálogos Externos, Revisiones y Respaldo total (Specs 009, 011, 014 y 019).
 * Fachada pública sobre los módulos en `src/storage/` que mantiene la API original de `TabsLibraryService`.
 */

import type { TuningDefinition } from '../core/music/tunings';
import type { MidiImportOptions } from '../core/tabs/alphatab-bridge';
import type { BeatSyncMap } from '../core/tabs/beat-sync';
import type { ScoreDocument } from '../core/tabs/model';
import * as backupOps from './backup';
import * as catalogOps from './catalogs';
import { defaultTabsBackend } from './default-backend';
import {
  createIndexedDbTabsBackend,
  type BatchImportSummary,
  type CatalogSourceRecord,
  type ImportSingleResult,
  type RecentPlaybackEntry,
  type SavedLoopPreset,
  type ScoreRevisionRecord,
  type SetlistRecord,
  type StoredSoundFont,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabsKVBackend,
} from './kv-backend';
import * as libraryOps from './library';
import * as revisionOps from './revisions';
import * as setlistOps from './setlists';
import type { PortablePreferences } from './preferences-backup';
import type { SavedProgression } from './progression-storage';
import * as practiceLogOps from './practice-log-store';
import type { PracticeLog } from '../core/practice/practice-log';

export {
  DB_NAME,
  DB_VERSION,
  StorageQuotaError,
  catalogDocId,
  createIndexedDbTabsBackend,
  createMemoryTabsBackend,
  formatQuotaErrorMessage,
  isQuotaExceededError,
  writeBatchAtomic,
  type BatchImportSummary,
  type BatchMidiReportItem,
  type CatalogSourceRecord,
  type FullBackupManifest,
  type ImportSingleResult,
  type MemoryBackendOptions,
  type RecentPlaybackEntry,
  type SavedLoopPreset,
  type ScoreRevisionRecord,
  type SetlistItem,
  type SetlistPackageManifest,
  type SetlistRecord,
  type StoredSoundFont,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabTrackSummary,
  type TabsKVBackend,
  type TabsStoreName,
  type TabsWriteOp,
} from './kv-backend';
export {
  BACKUP_PRE_PREFIX,
  DB_MIGRATIONS,
  META_MIGRATION_STATE,
  MIGRATION_BACKUP_BOOT_TTL,
  recordSuccessfulDbBoot,
  runIdbUpgradeMigrations,
  runMigrationsInOrder,
  type DbMigrationStep,
  type MigrationSnapshot,
  type MigrationStateEntry,
  type MigrationStateRecord,
  type MigrationStoreContext,
} from './migrations';
export {
  BACKUP_REMINDER_DAYS,
  BACKUP_REMINDER_MIN_OWN_SCORES,
  CATALOG_QUOTA_WARN_RATIO,
  DEFAULT_CATALOG_SONG_BYTES,
  STORAGE_BACKUP_META_KEY,
  checkCatalogQuotaWarning,
  countUserOwnedEntries,
  dismissBackupReminder,
  ensurePersistentStorage,
  estimateCatalogDownloadBytes,
  formatStorageBytes,
  formatStorageUsageText,
  isNativeStorageEnvironment,
  loadBackupReminderMeta,
  recordBackupExported,
  resetPersistentStorageSessionForTests,
  shouldShowBackupReminder,
  storageStatus,
  type BackupReminderMeta,
  type CatalogQuotaCheck,
  type KeyValueStorageLike,
  type StorageManagerLike,
  type StorageStatus,
} from './storage-persistence';
export {
  MAX_CATALOG_JSON_BYTES,
  MAX_REMOTE_CHORDPRO_BYTES,
  MAX_REMOTE_SCORE_BYTES,
  readResponseWithLimit,
} from './catalogs';
export { computeSha256Hex, indexEntryFromDocument } from './library';

export class TabsLibraryService {
  private readonly backend: TabsKVBackend;

  constructor(backend: TabsKVBackend = createIndexedDbTabsBackend()) {
    this.backend = backend;
  }

  /** Lista todos los índices (26 ejemplos curados de fábrica, piezas locales y catálogos activos). */
  public listLibraryEntries(): Promise<TabIndexEntry[]> {
    return libraryOps.listLibraryEntries(this.backend);
  }

  public getDocument(id: string): Promise<TabPayloadRecord | null> {
    return libraryOps.getDocument(this.backend, id);
  }

  public saveDocument(
    doc: ScoreDocument,
    extra: { sha256?: string; chordProText?: string; favorite?: boolean } = {}
  ): Promise<TabIndexEntry> {
    return libraryOps.saveDocument(this.backend, doc, extra);
  }

  public updateEntryMetadata(
    id: string,
    patch: Partial<Pick<TabIndexEntry, 'title' | 'artist' | 'album' | 'difficulty' | 'tags'>>
  ): Promise<TabIndexEntry | null> {
    return libraryOps.updateEntryMetadata(this.backend, id, patch);
  }

  public deleteEntry(id: string): Promise<void> {
    return libraryOps.deleteEntry(this.backend, id);
  }

  public importFileBytes(
    bytes: Uint8Array,
    fileName: string,
    options: { temporary?: boolean; midiOptions?: MidiImportOptions } = {}
  ): Promise<ImportSingleResult> {
    return libraryOps.importFileBytes(this.backend, bytes, fileName, options);
  }

  public importBatchOrZip(
    files: readonly { name: string; bytes: Uint8Array }[],
    options: { customTunings?: readonly TuningDefinition[] } = {}
  ): Promise<BatchImportSummary> {
    return libraryOps.importBatchOrZip(this.backend, files, options);
  }

  public toggleFavorite(docId: string): Promise<boolean> {
    return libraryOps.toggleFavorite(this.backend, docId);
  }

  public getLoopsForDoc(docId: string): Promise<SavedLoopPreset[]> {
    return libraryOps.getLoopsForDoc(this.backend, docId);
  }

  public saveLoopPreset(docId: string, loop: SavedLoopPreset): Promise<SavedLoopPreset[]> {
    return libraryOps.saveLoopPreset(this.backend, docId, loop);
  }

  public deleteLoopPreset(docId: string, loopId: string): Promise<SavedLoopPreset[]> {
    return libraryOps.deleteLoopPreset(this.backend, docId, loopId);
  }

  public recordRecentPlayback(
    entry: Omit<RecentPlaybackEntry, 'playedAt'>
  ): Promise<RecentPlaybackEntry[]> {
    return libraryOps.recordRecentPlayback(this.backend, entry);
  }

  public getHistory(): Promise<RecentPlaybackEntry[]> {
    return libraryOps.getHistory(this.backend);
  }

  public listSetlists(): Promise<SetlistRecord[]> {
    return setlistOps.listSetlists(this.backend);
  }

  public saveSetlist(setlist: SetlistRecord): Promise<SetlistRecord[]> {
    return setlistOps.saveSetlist(this.backend, setlist);
  }

  public deleteSetlist(id: string): Promise<SetlistRecord[]> {
    return setlistOps.deleteSetlist(this.backend, id);
  }

  /** Exporta un Paquete Portable de Ensayo `.zip` con setlist, partituras y bucles guardados. */
  public exportSetlistZip(setlistId: string): Promise<Uint8Array> {
    return setlistOps.exportSetlistZip(this.backend, setlistId);
  }

  public importSetlistZip(zipBytes: Uint8Array): Promise<SetlistRecord> {
    return setlistOps.importSetlistZip(this.backend, zipBytes);
  }

  public saveUserSoundFont(name: string, bytes: Uint8Array): Promise<void> {
    return libraryOps.saveUserSoundFont(this.backend, name, bytes);
  }

  public loadUserSoundFont(): Promise<StoredSoundFont | null> {
    return libraryOps.loadUserSoundFont(this.backend);
  }

  public clearUserSoundFont(): Promise<void> {
    return libraryOps.clearUserSoundFont(this.backend);
  }

  /** Exporta un Backup Portable completo de toda la biblioteca, favoritos, setlists, historial, bucles y afinaciones propias. */
  public exportFullBackupZip(
    options: {
      customTunings?: readonly TuningDefinition[];
      progressions?: readonly SavedProgression[];
      preferences?: PortablePreferences;
    } = {}
  ): Promise<Uint8Array> {
    return backupOps.exportFullBackupZip(this.backend, options);
  }

  public importFullBackupZip(zipBytes: Uint8Array): Promise<{
    restoredCount: number;
    keptNewerCount: number;
    customTunings: readonly TuningDefinition[];
    ignoredCustomTunings: number;
    progressions: readonly SavedProgression[];
    preferences: PortablePreferences;
  }> {
    return backupOps.importFullBackupZip(this.backend, zipBytes);
  }

  // --- Registro de práctica local (Spec 037) ---
  public loadPracticeLog(): Promise<PracticeLog> {
    return practiceLogOps.loadPracticeLog(this.backend);
  }

  public savePracticeLog(log: PracticeLog): Promise<void> {
    return practiceLogOps.savePracticeLog(this.backend, log);
  }

  public clearPracticeLog(): Promise<void> {
    return practiceLogOps.clearPracticeLog(this.backend);
  }

  // --- Catálogos Externos JSON / Offline .zip (Spec 011) ---

  public listCatalogSources(): Promise<CatalogSourceRecord[]> {
    return catalogOps.listCatalogSources(this.backend);
  }

  public connectRemoteCatalogFromJson(
    sourceUrl: string,
    rawManifest: unknown
  ): Promise<CatalogSourceRecord> {
    return catalogOps.connectRemoteCatalogFromJson(this.backend, sourceUrl, rawManifest);
  }

  /** Únicamente se invoca bajo acción explícita del usuario en Catálogos Externos. */
  public fetchRemoteCatalog(httpsUrl: string): Promise<CatalogSourceRecord> {
    return catalogOps.fetchRemoteCatalog(this.backend, httpsUrl);
  }

  public importCatalogZipPackage(zipBytes: Uint8Array): Promise<CatalogSourceRecord> {
    return catalogOps.importCatalogZipPackage(this.backend, zipBytes);
  }

  public toggleCatalogSource(sourceId: string, enabled: boolean): Promise<void> {
    return catalogOps.toggleCatalogSource(this.backend, sourceId, enabled);
  }

  public deleteCatalogSource(sourceId: string): Promise<void> {
    return catalogOps.deleteCatalogSource(this.backend, sourceId);
  }

  public downloadCatalogSongOffline(
    sourceId: string,
    songId: string
  ): Promise<TabPayloadRecord | null> {
    return catalogOps.downloadCatalogSongOffline(this.backend, sourceId, songId);
  }

  public downloadEntireCatalogOffline(
    sourceId: string,
    onProgress?: (done: number, total: number) => void
  ): Promise<{ downloaded: number; failed: number; quotaError?: string }> {
    return catalogOps.downloadEntireCatalogOffline(this.backend, sourceId, onProgress);
  }

  /** Clona una partitura de fábrica o catálogo como copia local independiente en Mi Biblioteca. */
  public cloneEntryToUserLibrary(sourceDocId: string): Promise<TabIndexEntry> {
    return libraryOps.cloneEntryToUserLibrary(this.backend, sourceDocId);
  }

  // --- Historial de Revisiones A/B y Beat-Sync Map (Spec 014) ---

  public listRevisions(docId: string): Promise<ScoreRevisionRecord[]> {
    return revisionOps.listRevisions(this.backend, docId);
  }

  public saveRevision(
    docId: string,
    label: string,
    document: ScoreDocument
  ): Promise<ScoreRevisionRecord[]> {
    return revisionOps.saveRevision(this.backend, docId, label, document);
  }

  public deleteRevision(docId: string, revId: string): Promise<ScoreRevisionRecord[]> {
    return revisionOps.deleteRevision(this.backend, docId, revId);
  }

  public getBeatSync(docId: string): Promise<BeatSyncMap | null> {
    return revisionOps.getBeatSync(this.backend, docId);
  }

  public saveBeatSync(map: BeatSyncMap): Promise<void> {
    return revisionOps.saveBeatSync(this.backend, map);
  }
}

/** Comparte la conexión con el registro de práctica (`default-backend.ts`). */
export const defaultTabsLibrary = new TabsLibraryService(defaultTabsBackend());
