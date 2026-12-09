// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Exportación e importación de Respaldo Portable completo (partituras, favoritos, setlists,
 * historial, bucles, SoundFont y afinaciones personalizadas de Spec 019).
 */

import { strFromU8, strToU8, zipSync } from 'fflate';
import { parseCustomTunings, serializeCustomTunings } from '../core/music/custom-tunings';
import type { TuningDefinition } from '../core/music/tunings';
import { unzipWithLimits } from '../core/tabs/safe-zip';
import {
  META_HISTORY,
  META_LOOPS,
  META_SETLISTS,
  writeBatchAtomic,
  type FullBackupManifest,
  type SavedLoopPreset,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabsKVBackend,
  type TabsWriteOp,
} from './kv-backend';
import {
  getFavoriteSet,
  getHistory,
  loadUserSoundFont,
  saveFavoriteSet,
  saveUserSoundFont,
} from './library';
import { mergeLogs, sanitizePracticeLog } from '../core/practice/practice-log';
import { hasPracticeDays, loadPracticeLog, savePracticeLog } from './practice-log-store';
import { sanitizeSavedProgressions, type SavedProgression } from './progression-storage';
import { listSetlists } from './setlists';
import { ensurePersistentStorage } from './storage-persistence';

/** Exporta un Backup Portable completo de toda la biblioteca, favoritos, setlists, historial, bucles y afinaciones propias. */
export async function exportFullBackupZip(
  backend: TabsKVBackend,
  options: {
    customTunings?: readonly TuningDefinition[];
    progressions?: readonly SavedProgression[];
  } = {}
): Promise<Uint8Array> {
  const [indices, favorites, setlists, history, loopsByDoc, soundfont, practiceLog] = await Promise.all([
    backend.getAll<TabIndexEntry>('indices'),
    getFavoriteSet(backend),
    listSetlists(backend),
    getHistory(backend),
    backend.get<Record<string, SavedLoopPreset[]>>('meta', META_LOOPS),
    loadUserSoundFont(backend),
    loadPracticeLog(backend),
  ]);

  const files: Record<string, Uint8Array> = {};
  for (const entry of indices) {
    const payload = await backend.get<TabPayloadRecord>('payloads', entry.id);
    if (payload) {
      files[`scores/${entry.id}.json`] = strToU8(JSON.stringify(payload));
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
  };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  return zipSync(files);
}

export async function importFullBackupZip(
  backend: TabsKVBackend,
  zipBytes: Uint8Array
): Promise<{
  restoredCount: number;
  customTunings: readonly TuningDefinition[];
  ignoredCustomTunings: number;
  progressions: readonly SavedProgression[];
}> {
  const files = unzipWithLimits(zipBytes);
  const manifestBytes = files['manifest.json'];
  if (!manifestBytes) throw new Error('Backup inválido: falta manifest.json');
  const manifest = JSON.parse(strFromU8(manifestBytes)) as FullBackupManifest;
  if (manifest.backupVersion !== 1) throw new Error('Versión de backup incompatible');

  let restoredCount = 0;
  for (const entry of manifest.indices) {
    const ops: TabsWriteOp[] = [{ store: 'indices', key: entry.id, value: entry }];
    const scoreBytes = files[`scores/${entry.id}.json`];
    if (scoreBytes) {
      const payload = JSON.parse(strFromU8(scoreBytes)) as TabPayloadRecord;
      ops.push({ store: 'payloads', key: entry.id, value: payload });
    }
    await writeBatchAtomic(backend, ops, entry.title);
    if (scoreBytes) restoredCount++;
  }

  await saveFavoriteSet(backend, new Set(manifest.favorites ?? []));
  await backend.put('meta', META_SETLISTS, manifest.setlists ?? [], 'Setlists');
  await backend.put('meta', META_HISTORY, manifest.history ?? [], 'Historial');
  await backend.put('meta', META_LOOPS, manifest.loopsByDoc ?? {}, 'Bucles');

  if (manifest.hasSoundFont && files['soundfont/custom.sf2']) {
    await saveUserSoundFont(
      backend,
      manifest.soundFontName || 'custom.sf2',
      files['soundfont/custom.sf2']!
    );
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
    customTunings: parsedCustom.tunings,
    ignoredCustomTunings: parsedCustom.ignoredCount,
    progressions: sanitizeSavedProgressions(manifest.progressions ?? []),
  };
}
