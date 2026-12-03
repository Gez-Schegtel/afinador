// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Almacenamiento persistente (`navigator.storage.persist()` / `estimate()`),
 * estimación de cuota para catálogos y recordatorio de backup en Biblioteca (Spec 023 §2.1–2.2).
 */

import type { ScoreOriginKind } from '../core/tabs/model';

export const STORAGE_BACKUP_META_KEY = 'endurend_backup_reminder_v1';
export const BACKUP_REMINDER_MIN_OWN_SCORES = 10;
export const BACKUP_REMINDER_DAYS = 30;
export const DEFAULT_CATALOG_SONG_BYTES = 200 * 1024;
export const CATALOG_QUOTA_WARN_RATIO = 0.8;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

export interface StorageStatus {
  readonly persisted: boolean;
  readonly usage: number;
  readonly quota: number;
  readonly isNative: boolean;
  readonly supported: boolean;
}

export interface BackupReminderMeta {
  readonly v: 1;
  readonly lastBackupAt?: string;
  readonly dismissedAt?: string;
}

export interface CatalogQuotaCheck {
  readonly warns: boolean;
  readonly estimatedBytes: number;
  readonly availableBytes: number;
  readonly ratio: number;
  readonly message: string | null;
}

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

let persistAttemptedThisSession = false;
let persistedThisSession = false;

export function resetPersistentStorageSessionForTests(): void {
  persistAttemptedThisSession = false;
  persistedThisSession = false;
}

export function isNativeStorageEnvironment(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return cap?.isNativePlatform?.() === true;
}

function getDefaultStorageManager(): StorageManagerLike | null {
  if (typeof navigator === 'undefined') return null;
  return (navigator.storage as StorageManagerLike | undefined) ?? null;
}

function getDefaultLocalStorage(): KeyValueStorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export async function storageStatus(
  options: { storageManager?: StorageManagerLike | null; isNative?: boolean } = {}
): Promise<StorageStatus> {
  const isNative = options.isNative ?? isNativeStorageEnvironment();
  const mgr =
    options.storageManager !== undefined ? options.storageManager : getDefaultStorageManager();

  if (isNative) {
    let usage = 0;
    let quota = 0;
    if (mgr?.estimate) {
      try {
        const est = await mgr.estimate();
        usage = typeof est.usage === 'number' && Number.isFinite(est.usage) ? est.usage : 0;
        quota = typeof est.quota === 'number' && Number.isFinite(est.quota) ? est.quota : 0;
      } catch {
        // Ignorar si estimate no está disponible en WebView
      }
    }
    return { persisted: true, usage, quota, isNative: true, supported: true };
  }

  if (!mgr) {
    return { persisted: false, usage: 0, quota: 0, isNative: false, supported: false };
  }

  let persisted = persistedThisSession;
  let usage = 0;
  let quota = 0;

  if (mgr.persisted) {
    try {
      persisted = await mgr.persisted();
      if (persisted) persistedThisSession = true;
    } catch {
      persisted = false;
    }
  }

  if (mgr.estimate) {
    try {
      const est = await mgr.estimate();
      usage = typeof est.usage === 'number' && Number.isFinite(est.usage) ? est.usage : 0;
      quota = typeof est.quota === 'number' && Number.isFinite(est.quota) ? est.quota : 0;
    } catch {
      usage = 0;
      quota = 0;
    }
  }

  return {
    persisted,
    usage,
    quota,
    isNative: false,
    supported: Boolean(mgr.persisted || mgr.estimate || mgr.persist),
  };
}

/**
 * Solicita almacenamiento persistente la primera vez que el usuario guarda material propio.
 * Si se rechaza, no vuelve a insistir durante la misma sesión; en el APK nativo no se pide.
 */
export async function ensurePersistentStorage(
  options: { storageManager?: StorageManagerLike | null; isNative?: boolean } = {}
): Promise<boolean> {
  const isNative = options.isNative ?? isNativeStorageEnvironment();
  if (isNative) return true;
  if (persistedThisSession) return true;
  if (persistAttemptedThisSession) return false;

  const mgr =
    options.storageManager !== undefined ? options.storageManager : getDefaultStorageManager();
  if (!mgr) return false;

  if (mgr.persisted) {
    try {
      const already = await mgr.persisted();
      if (already) {
        persistedThisSession = true;
        persistAttemptedThisSession = true;
        return true;
      }
    } catch {
      // Continuar intentando persist()
    }
  }

  persistAttemptedThisSession = true;
  if (!mgr.persist) return false;

  try {
    const granted = await mgr.persist();
    persistedThisSession = Boolean(granted);
    return persistedThisSession;
  } catch {
    return false;
  }
}

export function formatStorageBytes(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  const KB = 1024;
  const MB = 1024 * 1024;
  const GB = 1024 * 1024 * 1024;
  if (safe >= GB) return `${(safe / GB).toFixed(1).replace('.', ',')} GB`;
  if (safe >= MB) return `${(safe / MB).toFixed(1).replace('.', ',')} MB`;
  if (safe >= KB) return `${(safe / KB).toFixed(1).replace('.', ',')} KB`;
  return `${Math.round(safe)} B`;
}

export function formatStorageUsageText(status: StorageStatus): string | null {
  if (status.quota > 0) {
    return `Usás ${formatStorageBytes(status.usage)} de ${formatStorageBytes(status.quota)} disponibles`;
  }
  if (status.usage > 0) {
    return `Usás ${formatStorageBytes(status.usage)} en tu biblioteca`;
  }
  return null;
}

export function loadBackupReminderMeta(
  storage: KeyValueStorageLike | null = getDefaultLocalStorage()
): BackupReminderMeta {
  if (!storage) return { v: 1 };
  try {
    const raw = storage.getItem(STORAGE_BACKUP_META_KEY);
    if (!raw) return { v: 1 };
    const parsed = JSON.parse(raw) as Partial<BackupReminderMeta>;
    return {
      v: 1,
      ...(typeof parsed.lastBackupAt === 'string' ? { lastBackupAt: parsed.lastBackupAt } : {}),
      ...(typeof parsed.dismissedAt === 'string' ? { dismissedAt: parsed.dismissedAt } : {}),
    };
  } catch {
    return { v: 1 };
  }
}

function saveBackupReminderMeta(
  meta: BackupReminderMeta,
  storage: KeyValueStorageLike | null = getDefaultLocalStorage()
): BackupReminderMeta {
  if (storage) {
    try {
      storage.setItem(STORAGE_BACKUP_META_KEY, JSON.stringify(meta));
    } catch {
      // Ignorar si localStorage no permite escribir
    }
  }
  return meta;
}

export function recordBackupExported(
  nowMs = Date.now(),
  storage: KeyValueStorageLike | null = getDefaultLocalStorage()
): BackupReminderMeta {
  const prev = loadBackupReminderMeta(storage);
  return saveBackupReminderMeta(
    {
      v: 1,
      lastBackupAt: new Date(nowMs).toISOString(),
      ...(prev.dismissedAt ? { dismissedAt: prev.dismissedAt } : {}),
    },
    storage
  );
}

export function dismissBackupReminder(
  nowMs = Date.now(),
  storage: KeyValueStorageLike | null = getDefaultLocalStorage()
): BackupReminderMeta {
  const prev = loadBackupReminderMeta(storage);
  return saveBackupReminderMeta(
    {
      v: 1,
      ...(prev.lastBackupAt ? { lastBackupAt: prev.lastBackupAt } : {}),
      dismissedAt: new Date(nowMs).toISOString(),
    },
    storage
  );
}

export function countUserOwnedEntries(
  entries: ReadonlyArray<{ readonly originKind: ScoreOriginKind }>
): number {
  let count = 0;
  for (const entry of entries) {
    if (entry.originKind === 'byot' || entry.originKind === 'studio') {
      count++;
    }
  }
  return count;
}

export function shouldShowBackupReminder(params: {
  readonly status: StorageStatus;
  readonly ownScoreCount: number;
  readonly meta: BackupReminderMeta;
  readonly nowMs?: number;
}): boolean {
  const { status, ownScoreCount, meta, nowMs = Date.now() } = params;
  if (status.isNative || status.persisted) return false;
  if (ownScoreCount < BACKUP_REMINDER_MIN_OWN_SCORES) return false;

  const cutoffMs = BACKUP_REMINDER_DAYS * MS_PER_DAY;
  if (meta.lastBackupAt) {
    const t = Date.parse(meta.lastBackupAt);
    if (Number.isFinite(t) && nowMs - t < cutoffMs) return false;
  }
  if (meta.dismissedAt) {
    const t = Date.parse(meta.dismissedAt);
    if (Number.isFinite(t) && nowMs - t < cutoffMs) return false;
  }
  return true;
}

export function estimateCatalogDownloadBytes(
  songs: ReadonlyArray<{ readonly id: string; readonly sizeBytes?: number }>,
  cachedSongIds: readonly string[] = []
): number {
  const cached = new Set(cachedSongIds);
  let total = 0;
  for (const song of songs) {
    if (cached.has(song.id)) continue;
    total +=
      typeof song.sizeBytes === 'number' && Number.isFinite(song.sizeBytes) && song.sizeBytes > 0
        ? song.sizeBytes
        : DEFAULT_CATALOG_SONG_BYTES;
  }
  return total;
}

export function checkCatalogQuotaWarning(
  estimatedBytes: number,
  status: StorageStatus
): CatalogQuotaCheck {
  if (estimatedBytes <= 0 || status.quota <= 0) {
    return { warns: false, estimatedBytes, availableBytes: 0, ratio: 0, message: null };
  }
  const availableBytes = Math.max(0, status.quota - status.usage);
  const ratio = availableBytes > 0 ? estimatedBytes / availableBytes : 1;
  if (availableBytes === 0 || ratio > CATALOG_QUOTA_WARN_RATIO) {
    return {
      warns: true,
      estimatedBytes,
      availableBytes,
      ratio,
      message: `La descarga estimada (${formatStorageBytes(estimatedBytes)}) supera el 80 % del espacio disponible (${formatStorageBytes(availableBytes)}). Podés continuar igual o liberar espacio primero.`,
    };
  }
  return { warns: false, estimatedBytes, availableBytes, ratio, message: null };
}
