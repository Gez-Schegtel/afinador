// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Historial de revisiones A/B del Estudio y mapa de sincronización Beat-Sync (Spec 014).
 */

import type { BeatSyncMap } from '../core/tabs/beat-sync';
import type { ScoreDocument } from '../core/tabs/model';
import {
  META_BEAT_SYNC,
  META_REVISIONS,
  writeBatchAtomic,
  type ScoreRevisionRecord,
  type TabIndexEntry,
  type TabsKVBackend,
  type TabsWriteOp,
} from './kv-backend';

/** Revisiones que se guardan por partitura. */
export const REVISIONS_LIMIT = 30;

export async function listRevisions(
  backend: TabsKVBackend,
  docId: string
): Promise<ScoreRevisionRecord[]> {
  const all =
    (await backend.get<Record<string, ScoreRevisionRecord[]>>('meta', META_REVISIONS)) ?? {};
  return all[docId] ?? [];
}

export async function saveRevision(
  backend: TabsKVBackend,
  docId: string,
  label: string,
  document: ScoreDocument
): Promise<ScoreRevisionRecord[]> {
  const all =
    (await backend.get<Record<string, ScoreRevisionRecord[]>>('meta', META_REVISIONS)) ?? {};
  const list = all[docId] ?? [];
  const nextRev: ScoreRevisionRecord = {
    id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    docId,
    label: label.trim() || `Revisión ${list.length + 1}`,
    createdAt: new Date().toISOString(),
    document: structuredClone(document),
  };
  const nextList = [nextRev, ...list].slice(0, REVISIONS_LIMIT);
  await backend.put('meta', META_REVISIONS, { ...all, [docId]: nextList });
  return nextList;
}

export async function deleteRevision(
  backend: TabsKVBackend,
  docId: string,
  revId: string
): Promise<ScoreRevisionRecord[]> {
  const all =
    (await backend.get<Record<string, ScoreRevisionRecord[]>>('meta', META_REVISIONS)) ?? {};
  const nextList = (all[docId] ?? []).filter((r) => r.id !== revId);
  await backend.put('meta', META_REVISIONS, { ...all, [docId]: nextList });
  return nextList;
}

export async function getBeatSync(
  backend: TabsKVBackend,
  docId: string
): Promise<BeatSyncMap | null> {
  const all = (await backend.get<Record<string, BeatSyncMap>>('meta', META_BEAT_SYNC)) ?? {};
  return all[docId] ?? null;
}

export async function saveBeatSync(backend: TabsKVBackend, map: BeatSyncMap): Promise<void> {
  const all = (await backend.get<Record<string, BeatSyncMap>>('meta', META_BEAT_SYNC)) ?? {};
  const ops: TabsWriteOp[] = [
    { store: 'meta', key: META_BEAT_SYNC, value: { ...all, [map.docId]: map } },
  ];

  const existing = await backend.get<TabIndexEntry>('indices', map.docId);
  if (existing) {
    ops.push({ store: 'indices', key: map.docId, value: { ...existing, hasSyncAudio: true } });
  }
  await writeBatchAtomic(backend, ops, existing?.title ?? 'Beat-Sync');
}
