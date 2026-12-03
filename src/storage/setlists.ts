// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Gestión de Setlists y exportación/importación de paquetes portables `.zip` (Spec 009).
 */

import { strFromU8, strToU8, zipSync } from 'fflate';
import { unzipWithLimits } from '../core/tabs/safe-zip';
import {
  META_SETLISTS,
  type SavedLoopPreset,
  type SetlistPackageManifest,
  type SetlistRecord,
  type TabPayloadRecord,
  type TabsKVBackend,
} from './kv-backend';
import { getDocument, getLoopsForDoc, saveDocument, saveLoopPreset } from './library';
import { ensurePersistentStorage } from './storage-persistence';

export async function listSetlists(backend: TabsKVBackend): Promise<SetlistRecord[]> {
  return (await backend.get<SetlistRecord[]>('meta', META_SETLISTS)) ?? [];
}

export async function saveSetlist(
  backend: TabsKVBackend,
  setlist: SetlistRecord
): Promise<SetlistRecord[]> {
  const current = await listSetlists(backend);
  const updated: SetlistRecord = { ...setlist, updatedAt: new Date().toISOString() };
  const next = [...current.filter((s) => s.id !== setlist.id), updated];
  await backend.put('meta', META_SETLISTS, next, setlist.name);
  void ensurePersistentStorage();
  return next;
}

export async function deleteSetlist(backend: TabsKVBackend, id: string): Promise<SetlistRecord[]> {
  const next = (await listSetlists(backend)).filter((s) => s.id !== id);
  await backend.put('meta', META_SETLISTS, next);
  return next;
}

/** Exporta un Paquete Portable de Ensayo `.zip` con setlist, partituras y bucles guardados. */
export async function exportSetlistZip(
  backend: TabsKVBackend,
  setlistId: string
): Promise<Uint8Array> {
  const setlist = (await listSetlists(backend)).find((s) => s.id === setlistId);
  if (!setlist) throw new Error('Setlist no encontrado');

  const files: Record<string, Uint8Array> = {};
  const loopsByDoc: Record<string, SavedLoopPreset[]> = {};

  for (const item of setlist.items) {
    const payload = await getDocument(backend, item.docId);
    if (payload) {
      files[`scores/${item.docId}.json`] = strToU8(JSON.stringify(payload));
    }
    const loops = await getLoopsForDoc(backend, item.docId);
    if (loops.length > 0) loopsByDoc[item.docId] = loops;
  }

  const manifest: SetlistPackageManifest = {
    packageVersion: 1,
    setlist,
    loopsByDoc,
  };
  files['setlist.json'] = strToU8(JSON.stringify(manifest, null, 2));
  return zipSync(files);
}

export async function importSetlistZip(
  backend: TabsKVBackend,
  zipBytes: Uint8Array
): Promise<SetlistRecord> {
  const files = unzipWithLimits(zipBytes);
  const manifestBytes = files['setlist.json'];
  if (!manifestBytes) {
    throw new Error('El paquete de ensayo no contiene setlist.json');
  }
  const manifest = JSON.parse(strFromU8(manifestBytes)) as SetlistPackageManifest;
  if (manifest.packageVersion !== 1 || !manifest.setlist) {
    throw new Error('Versión de paquete de ensayo incompatible');
  }

  for (const item of manifest.setlist.items) {
    const scoreBytes = files[`scores/${item.docId}.json`];
    if (!scoreBytes) continue;
    const payload = JSON.parse(strFromU8(scoreBytes)) as TabPayloadRecord;
    const existing = await getDocument(backend, payload.id);
    if (!existing && payload.document.origin.kind !== 'factory') {
      await saveDocument(backend, payload.document, { chordProText: payload.chordProText });
    } else if (!existing && payload.document.origin.kind === 'factory') {
      await saveDocument(backend, payload.document, { chordProText: payload.chordProText });
    }
  }

  for (const [docId, loops] of Object.entries(manifest.loopsByDoc ?? {})) {
    for (const loop of loops) {
      await saveLoopPreset(backend, docId, loop);
    }
  }

  await saveSetlist(backend, manifest.setlist);
  return manifest.setlist;
}
