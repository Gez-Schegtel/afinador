// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Exportación e importación de Respaldo Portable completo (partituras, favoritos, setlists,
 * historial, bucles, revisiones, sincronización, catálogos, SoundFont y afinaciones propias).
 *
 * Restaurar **suma**: lo que ya está en el dispositivo no se borra nunca y, si algo cambió en los
 * dos lados, queda lo más nuevo (auditoría Q10).
 */

import { strFromU8, strToU8, zipSync } from 'fflate';
import { parseCustomTunings, serializeCustomTunings } from '../core/music/custom-tunings';
import type { TuningDefinition } from '../core/music/tunings';
import type { BeatSyncMap } from '../core/tabs/beat-sync';
import { validateCatalogManifest } from '../core/tabs/catalog-manifest';
import { unzipWithLimits } from '../core/tabs/safe-zip';
import {
  META_BEAT_SYNC,
  META_CATALOG_SOURCES,
  META_HISTORY,
  META_LOOPS,
  META_REVISIONS,
  META_SETLISTS,
  catalogDocId,
  writeBatchAtomic,
  type CatalogSourceRecord,
  type FullBackupManifest,
  type RecentPlaybackEntry,
  type SavedLoopPreset,
  type ScoreRevisionRecord,
  type SetlistRecord,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabsKVBackend,
  type TabsWriteOp,
} from './kv-backend';
import {
  HISTORY_LIMIT,
  getFavoriteSet,
  getHistory,
  loadUserSoundFont,
  saveFavoriteSet,
  saveUserSoundFont,
} from './library';
import { mergeLogs, sanitizePracticeLog } from '../core/practice/practice-log';
import { hasPracticeDays, loadPracticeLog, savePracticeLog } from './practice-log-store';
import { sanitizePreferences, type PortablePreferences } from './preferences-backup';
import { sanitizeSavedProgressions, type SavedProgression } from './progression-storage';
import { REVISIONS_LIMIT } from './revisions';
import { listSetlists } from './setlists';
import { ensurePersistentStorage } from './storage-persistence';

type ByDoc<T> = Readonly<Record<string, T>>;

/** Exporta un Backup Portable completo de toda la biblioteca, favoritos, setlists, historial, bucles y afinaciones propias. */
export async function exportFullBackupZip(
  backend: TabsKVBackend,
  options: {
    customTunings?: readonly TuningDefinition[];
    progressions?: readonly SavedProgression[];
    preferences?: PortablePreferences;
  } = {}
): Promise<Uint8Array> {
  const [indices, favorites, setlists, history, loopsByDoc, revisionsByDoc, beatSyncByDoc, catalogs] =
    await Promise.all([
      backend.getAll<TabIndexEntry>('indices'),
      getFavoriteSet(backend),
      listSetlists(backend),
      getHistory(backend),
      backend.get<ByDoc<SavedLoopPreset[]>>('meta', META_LOOPS),
      backend.get<ByDoc<ScoreRevisionRecord[]>>('meta', META_REVISIONS),
      backend.get<ByDoc<BeatSyncMap>>('meta', META_BEAT_SYNC),
      backend.get<CatalogSourceRecord[]>('meta', META_CATALOG_SOURCES),
    ]);
  const [soundfont, practiceLog] = await Promise.all([
    loadUserSoundFont(backend),
    loadPracticeLog(backend),
  ]);

  const files: Record<string, Uint8Array> = {};
  const addPayload = async (id: string, path: string) => {
    const payload = await backend.get<TabPayloadRecord>('payloads', id);
    if (payload) files[path] = strToU8(JSON.stringify(payload));
  };
  for (const entry of indices) await addPayload(entry.id, `scores/${entry.id}.json`);
  for (const source of catalogs ?? []) {
    for (const songId of source.cachedSongIds) {
      const id = catalogDocId(source.id, songId);
      await addPayload(id, catalogScorePath(id));
    }
  }
  if (soundfont) {
    files['soundfont/custom.sf2'] = soundfont.bytes;
  }

  const storedCustomTunings =
    options.customTunings && options.customTunings.length > 0
      ? serializeCustomTunings(options.customTunings)
      : undefined;

  const manifest: FullBackupManifest = {
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    favorites: [...favorites],
    setlists,
    history,
    loopsByDoc: loopsByDoc ?? {},
    indices,
    hasSoundFont: Boolean(soundfont),
    ...(soundfont ? { soundFontName: soundfont.name } : {}),
    ...(storedCustomTunings ? { customTunings: storedCustomTunings } : {}),
    ...(options.progressions && options.progressions.length > 0
      ? { progressions: [...options.progressions] }
      : {}),
    ...(hasPracticeDays(practiceLog) ? { practiceLog } : {}),
    ...(revisionsByDoc && Object.keys(revisionsByDoc).length > 0 ? { revisionsByDoc } : {}),
    ...(beatSyncByDoc && Object.keys(beatSyncByDoc).length > 0 ? { beatSyncByDoc } : {}),
    ...(catalogs && catalogs.length > 0 ? { catalogs } : {}),
    ...(options.preferences && Object.keys(options.preferences).length > 0
      ? { preferences: options.preferences }
      : {}),
  };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  return zipSync(files);
}

/** Los ids de catálogo llevan `:` y texto ajeno: se codifican para que sirvan como nombre de archivo. */
function catalogScorePath(docId: string): string {
  return `catalog-scores/${encodeURIComponent(docId)}.json`;
}

function asArray<T>(value: unknown): readonly T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function asRecord<T>(value: unknown): ByDoc<T> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as ByDoc<T>) : {};
}

function readManifest(files: Readonly<Record<string, Uint8Array>>): FullBackupManifest {
  const bytes = files['manifest.json'];
  if (!bytes) throw new Error('Backup inválido: falta manifest.json');
  let raw: Partial<FullBackupManifest> | null;
  try {
    raw = JSON.parse(strFromU8(bytes)) as Partial<FullBackupManifest> | null;
  } catch {
    throw new Error('Backup inválido: el archivo está dañado.');
  }
  if (raw?.backupVersion !== 1) throw new Error('Versión de backup incompatible');
  return {
    ...raw,
    backupVersion: 1,
    exportedAt: raw.exportedAt ?? '',
    favorites: asArray<string>(raw.favorites),
    setlists: asArray<SetlistRecord>(raw.setlists),
    history: asArray<RecentPlaybackEntry>(raw.history),
    loopsByDoc: asRecord<SavedLoopPreset[]>(raw.loopsByDoc),
    indices: asArray<TabIndexEntry>(raw.indices).filter((e) => typeof e?.id === 'string' && e.id),
    hasSoundFont: Boolean(raw.hasSoundFont),
  };
}

function readPayload(bytes: Uint8Array | undefined, id: string): TabPayloadRecord | null {
  if (!bytes) return null;
  try {
    const payload = JSON.parse(strFromU8(bytes)) as TabPayloadRecord | null;
    return payload?.document ? { ...payload, id } : null;
  } catch {
    return null;
  }
}

/** Une dos listas sin repetir `id`: si están en las dos, queda la de fecha más nueva (o la local). */
function mergeNewest<T>(
  local: readonly T[],
  incoming: readonly T[],
  idOf: (item: T) => string,
  dateOf: (item: T) => string
): T[] {
  const merged = new Map(local.map((item) => [idOf(item), item]));
  for (const item of incoming) {
    const current = merged.get(idOf(item));
    if (!current || (dateOf(item) ?? '') > (dateOf(current) ?? '')) merged.set(idOf(item), item);
  }
  return [...merged.values()];
}

/** Suma, por partitura, los elementos del backup cuyo `id` no está en el dispositivo. */
function mergeByDoc<T extends { readonly id: string }>(
  local: ByDoc<readonly T[]>,
  incoming: ByDoc<readonly T[]>
): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const [docId, list] of Object.entries(local)) out[docId] = [...list];
  for (const [docId, list] of Object.entries(incoming)) {
    const current = out[docId] ?? [];
    const known = new Set(current.map((item) => item.id));
    out[docId] = [...current, ...asArray<T>(list).filter((item) => item?.id && !known.has(item.id))];
  }
  return out;
}

async function restoreScores(
  backend: TabsKVBackend,
  manifest: FullBackupManifest,
  files: Readonly<Record<string, Uint8Array>>
): Promise<{ restoredCount: number; keptNewerCount: number }> {
  let restoredCount = 0;
  let keptNewerCount = 0;
  for (const entry of manifest.indices) {
    const payload = readPayload(files[`scores/${entry.id}.json`], entry.id);
    if (!payload) continue;
    const local = await backend.get<TabIndexEntry>('indices', entry.id);
    if (local && (local.updatedAt ?? '') > (entry.updatedAt ?? '')) {
      keptNewerCount++;
      continue;
    }
    const ops: TabsWriteOp[] = [
      { store: 'indices', key: entry.id, value: entry },
      { store: 'payloads', key: entry.id, value: payload },
    ];
    await writeBatchAtomic(backend, ops, entry.title);
    restoredCount++;
  }
  return { restoredCount, keptNewerCount };
}

async function restoreCatalogs(
  backend: TabsKVBackend,
  incoming: readonly CatalogSourceRecord[],
  files: Readonly<Record<string, Uint8Array>>
): Promise<void> {
  const local = (await backend.get<CatalogSourceRecord[]>('meta', META_CATALOG_SOURCES)) ?? [];
  const known = new Set(local.map((s) => s.id));
  const added: CatalogSourceRecord[] = [];
  for (const source of incoming) {
    // Un catálogo importado como `.zip` no tiene dirección web: sus rutas son relativas.
    const validation = validateCatalogManifest(source?.manifest, {
      allowRelativeZip: source?.kind === 'zip',
    });
    if (!validation.valid) continue;
    const { id } = validation.manifest.catalog;
    if (known.has(id)) continue;
    known.add(id);
    const cachedSongIds: string[] = [];
    for (const song of validation.manifest.songs) {
      const docId = catalogDocId(id, song.id);
      const payload = readPayload(files[catalogScorePath(docId)], docId);
      if (!payload) continue;
      await backend.put('payloads', docId, payload, song.title);
      cachedSongIds.push(song.id);
    }
    added.push({ ...source, id, manifest: validation.manifest, cachedSongIds });
  }
  if (added.length > 0) {
    await backend.put('meta', META_CATALOG_SOURCES, [...local, ...added], 'Catálogos');
  }
}

export async function importFullBackupZip(
  backend: TabsKVBackend,
  zipBytes: Uint8Array
): Promise<{
  restoredCount: number;
  /** Partituras que no se tocaron porque la del dispositivo es más nueva que la del backup. */
  keptNewerCount: number;
  customTunings: readonly TuningDefinition[];
  ignoredCustomTunings: number;
  progressions: readonly SavedProgression[];
  /** Ajustes del backup: no se aplican solos, los decide el usuario (`BackupPanel.tsx`). */
  preferences: PortablePreferences;
}> {
  const files = unzipWithLimits(zipBytes);
  const manifest = readManifest(files);

  const { restoredCount, keptNewerCount } = await restoreScores(backend, manifest, files);

  const favorites = await getFavoriteSet(backend);
  await saveFavoriteSet(backend, new Set([...favorites, ...manifest.favorites]));

  const setlists = mergeNewest(
    await listSetlists(backend),
    manifest.setlists.filter((s) => s?.id && Array.isArray(s.items)),
    (s) => s.id,
    (s) => s.updatedAt
  );
  await backend.put('meta', META_SETLISTS, setlists, 'Setlists');

  const history = mergeNewest(
    await getHistory(backend),
    manifest.history.filter((h) => h?.docId),
    (h) => h.docId,
    (h) => h.playedAt
  )
    .sort((a, b) => (b.playedAt ?? '').localeCompare(a.playedAt ?? ''))
    .slice(0, HISTORY_LIMIT);
  await backend.put('meta', META_HISTORY, history, 'Historial');

  const localLoops = (await backend.get<ByDoc<SavedLoopPreset[]>>('meta', META_LOOPS)) ?? {};
  await backend.put('meta', META_LOOPS, mergeByDoc(localLoops, manifest.loopsByDoc), 'Bucles');

  if (manifest.revisionsByDoc) {
    const local = (await backend.get<ByDoc<ScoreRevisionRecord[]>>('meta', META_REVISIONS)) ?? {};
    const merged = mergeByDoc(local, asRecord<ScoreRevisionRecord[]>(manifest.revisionsByDoc));
    for (const list of Object.values(merged)) {
      list.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
      list.splice(REVISIONS_LIMIT);
    }
    await backend.put('meta', META_REVISIONS, merged, 'Revisiones');
  }
  if (manifest.beatSyncByDoc) {
    const local = (await backend.get<ByDoc<BeatSyncMap>>('meta', META_BEAT_SYNC)) ?? {};
    const merged = { ...asRecord<BeatSyncMap>(manifest.beatSyncByDoc), ...local };
    await backend.put('meta', META_BEAT_SYNC, merged, 'Sincronización con audio');
  }
  if (manifest.catalogs) await restoreCatalogs(backend, asArray(manifest.catalogs), files);

  const soundFontBytes = files['soundfont/custom.sf2'];
  if (manifest.hasSoundFont && soundFontBytes && !(await loadUserSoundFont(backend))) {
    await saveUserSoundFont(backend, manifest.soundFontName || 'custom.sf2', soundFontBytes);
  }

  // Registro de práctica: se suman los días nuevos y en los repetidos queda el mayor (Spec 037 §2.4).
  if (manifest.practiceLog) {
    const imported = sanitizePracticeLog(manifest.practiceLog);
    if (hasPracticeDays(imported)) {
      await savePracticeLog(backend, mergeLogs(await loadPracticeLog(backend), imported));
    }
  }

  void ensurePersistentStorage();

  const parsedCustom = parseCustomTunings(manifest.customTunings ?? []);
  return {
    restoredCount,
    keptNewerCount,
    customTunings: parsedCustom.tunings,
    ignoredCustomTunings: parsedCustom.ignoredCount,
    progressions: sanitizeSavedProgressions(manifest.progressions ?? []),
    preferences: sanitizePreferences(manifest.preferences),
  };
}
