// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Operaciones CRUD de Biblioteca BYOT, importación unitaria o por lotes/`.zip`, favoritos,
 * bucles guardados A–B, historial reciente, SoundFont de usuario y clonación (Spec 009).
 */

import { strFromU8 } from 'fflate';
import { formatPitchName, type SpelledNote } from '../core/music/spelling';
import type { TuningDefinition } from '../core/music/tunings';
import {
  parseScoreBytesWithReport,
  type MidiImportOptions,
  type MidiImportReport,
} from '../core/tabs/alphatab-bridge';
import { getFactoryExamples } from '../core/tabs/factory-examples';
import { createEmptyScoreDocument, type ScoreDocument } from '../core/tabs/model';
import { unzipWithLimits } from '../core/tabs/safe-zip';
import { sha256Hex } from '../core/tabs/sha256';
import {
  downloadCatalogSongOffline,
  entryFromCatalogSong,
  listCatalogSources,
} from './catalogs';
import {
  META_BEAT_SYNC,
  META_FAVORITES,
  META_HISTORY,
  META_LOOPS,
  META_REVISIONS,
  META_SOUNDFONT,
  StorageQuotaError,
  isQuotaExceededError,
  writeBatchAtomic,
  type BatchImportSummary,
  type BatchMidiReportItem,
  type ImportSingleResult,
  type RecentPlaybackEntry,
  type SavedLoopPreset,
  type StoredSoundFont,
  type TabIndexEntry,
  type TabPayloadRecord,
  type TabsKVBackend,
  type TabsWriteOp,
} from './kv-backend';
import { ensurePersistentStorage } from './storage-persistence';

/** Partituras que recuerda el historial reciente. */
export const HISTORY_LIMIT = 30;

const SUPPORTED_EXT_RE = /\.(gp3|gp4|gp5|gpx|gp|tg|musicxml|xml|mxl|mid|midi|alphatex|atex|cho|chopro)$/i;

function formatTuningSummary(tuning: readonly SpelledNote[]): string {
  if (tuning.length === 0) return 'Estándar';
  return tuning.map((n) => formatPitchName(n)).join(' ');
}

function normalizeDedupeKey(title: string, artist: string): string {
  const norm = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  return `${norm(artist)}::${norm(title)}`;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Sin contexto seguro (HTTP en la red local) se usa la misma función en JS puro.
  return sha256Hex(bytes);
}

export function indexEntryFromDocument(
  doc: ScoreDocument,
  extra: Partial<Pick<TabIndexEntry, 'sha256' | 'favorite' | 'hasChords' | 'hasSyncAudio' | 'offlineAvailable'>> = {}
): TabIndexEntry {
  const mb0 = doc.masterBars[0];
  const bpm = mb0?.tempoChanges[0]?.bpm ?? 100;
  const timeSignature = mb0
    ? `${mb0.timeSignature.numerator}/${mb0.timeSignature.denominator}`
    : '4/4';
  const families = [...new Set(doc.tracks.map((t) => t.family))];
  const docHasChords = doc.tracks.some((tr) =>
    tr.bars.some((b) => b.voices.some((v) => v.beats.some((bt) => Boolean(bt.chordSymbol))))
  );

  return {
    id: doc.id,
    title: doc.title,
    artist: doc.artist,
    album: doc.album,
    ...(doc.difficulty ? { difficulty: doc.difficulty } : {}),
    tags: [...doc.tags],
    bpm,
    timeSignature,
    barCount: doc.masterBars.length,
    tracks: doc.tracks.map((t) => ({
      name: t.name,
      family: t.family,
      tuningLabel: formatTuningSummary(t.tuning),
    })),
    families,
    originKind: doc.origin.kind,
    ...(doc.origin.sourceId ? { sourceId: doc.origin.sourceId } : {}),
    ...(doc.origin.sourceName ? { sourceName: doc.origin.sourceName } : {}),
    ...(extra.sha256 ? { sha256: extra.sha256 } : {}),
    hasChords: extra.hasChords ?? docHasChords,
    hasSyncAudio: extra.hasSyncAudio ?? false,
    offlineAvailable: extra.offlineAvailable ?? true,
    favorite: extra.favorite ?? false,
    updatedAt: new Date().toISOString(),
  };
}

function parseChordProStub(raw: string, fileName: string): {
  document: ScoreDocument;
  chordProText: string;
} {
  const titleMatch = /\{(?:title|t):([^}]+)\}/i.exec(raw);
  const artistMatch = /\{(?:artist|subtitle|st):([^}]+)\}/i.exec(raw);
  const tempoMatch = /\{tempo:\s*(\d+)/i.exec(raw);
  const baseTitle = fileName.replace(/\.[^.]+$/, '');
  const doc = createEmptyScoreDocument({
    id: `cho-${Math.random().toString(36).slice(2, 10)}`,
    title: titleMatch?.[1]?.trim() || baseTitle,
    artist: artistMatch?.[1]?.trim() || '',
    bpm: tempoMatch ? Number.parseInt(tempoMatch[1]!, 10) || 100 : 100,
    origin: { kind: 'byot', importedAt: new Date().toISOString() },
  });
  return { document: doc, chordProText: raw };
}

export async function getFavoriteSet(backend: TabsKVBackend): Promise<Set<string>> {
  const raw = (await backend.get<string[]>('meta', META_FAVORITES)) ?? [];
  return new Set(raw);
}

export async function saveFavoriteSet(backend: TabsKVBackend, set: Set<string>): Promise<void> {
  await backend.put('meta', META_FAVORITES, [...set]);
}

/** Lista todos los índices (26 ejemplos curados de fábrica, piezas locales y catálogos activos). */
export async function listLibraryEntries(backend: TabsKVBackend): Promise<TabIndexEntry[]> {
  const [stored, favorites, catalogSources] = await Promise.all([
    backend.getAll<TabIndexEntry>('indices'),
    getFavoriteSet(backend),
    listCatalogSources(backend),
  ]);

  const storedMap = new Map(stored.map((e) => [e.id, e]));
  const factoryEntries = getFactoryExamples()
    .filter((doc) => !storedMap.has(doc.id))
    .map((doc) =>
      indexEntryFromDocument(doc, {
        favorite: favorites.has(doc.id),
        offlineAvailable: true,
      })
    );

  const userEntries = stored.map((e) => ({
    ...e,
    favorite: favorites.has(e.id) || e.favorite,
  }));

  const catalogEntries = catalogSources
    .filter((src) => src.enabled)
    .flatMap((src) =>
      src.manifest.songs.map((song) => entryFromCatalogSong(src, song, favorites))
    );

  return [...userEntries, ...factoryEntries, ...catalogEntries];
}

export async function getDocument(
  backend: TabsKVBackend,
  id: string
): Promise<TabPayloadRecord | null> {
  const stored = await backend.get<TabPayloadRecord>('payloads', id);
  if (stored) return stored;

  const factory = getFactoryExamples().find((doc) => doc.id === id);
  if (factory) return { id: factory.id, document: factory };

  if (id.startsWith('cat:')) {
    const parts = id.split(':');
    const sourceId = parts[1];
    const songId = parts.slice(2).join(':');
    if (sourceId && songId) {
      return downloadCatalogSongOffline(backend, sourceId, songId);
    }
  }
  return null;
}

export async function saveDocument(
  backend: TabsKVBackend,
  doc: ScoreDocument,
  extra: { sha256?: string; chordProText?: string; favorite?: boolean } = {}
): Promise<TabIndexEntry> {
  const favorites = await getFavoriteSet(backend);
  const isFav = extra.favorite ?? favorites.has(doc.id);
  const entry = indexEntryFromDocument(doc, {
    sha256: extra.sha256,
    favorite: isFav,
    hasChords: Boolean(extra.chordProText),
  });
  const ops: TabsWriteOp[] = [
    { store: 'indices', key: entry.id, value: entry },
    {
      store: 'payloads',
      key: entry.id,
      value: {
        id: entry.id,
        document: doc,
        ...(extra.chordProText ? { chordProText: extra.chordProText } : {}),
      } satisfies TabPayloadRecord,
    },
  ];
  await writeBatchAtomic(backend, ops, doc.title);
  if (doc.origin.kind === 'byot' || doc.origin.kind === 'studio') {
    void ensurePersistentStorage();
  }
  return entry;
}

export async function updateEntryMetadata(
  backend: TabsKVBackend,
  id: string,
  patch: Partial<Pick<TabIndexEntry, 'title' | 'artist' | 'album' | 'difficulty' | 'tags'>>
): Promise<TabIndexEntry | null> {
  const existing = await backend.get<TabIndexEntry>('indices', id);
  if (!existing) return null;
  const updated: TabIndexEntry = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const ops: TabsWriteOp[] = [{ store: 'indices', key: id, value: updated }];

  const payload = await backend.get<TabPayloadRecord>('payloads', id);
  if (payload) {
    ops.push({
      store: 'payloads',
      key: id,
      value: {
        ...payload,
        document: {
          ...payload.document,
          title: updated.title,
          artist: updated.artist,
          album: updated.album,
          ...(updated.difficulty ? { difficulty: updated.difficulty } : {}),
          tags: updated.tags,
        },
      } satisfies TabPayloadRecord,
    });
  }
  await writeBatchAtomic(backend, ops, updated.title);
  return updated;
}

/** Borra la partitura y lo que solo sirve con ella: favorito, historial, bucles, revisiones y audio. */
export async function deleteEntry(backend: TabsKVBackend, id: string): Promise<void> {
  await Promise.all([backend.delete('indices', id), backend.delete('payloads', id)]);

  const favorites = await getFavoriteSet(backend);
  if (favorites.delete(id)) await saveFavoriteSet(backend, favorites);

  const history = await getHistory(backend);
  if (history.some((h) => h.docId === id)) {
    await backend.put('meta', META_HISTORY, history.filter((h) => h.docId !== id));
  }
  for (const key of [META_LOOPS, META_REVISIONS, META_BEAT_SYNC]) {
    const byDoc = await backend.get<Record<string, unknown>>('meta', key);
    if (!byDoc || !(id in byDoc)) continue;
    const { [id]: _removed, ...rest } = byDoc;
    await backend.put('meta', key, rest);
  }
}

export async function importFileBytes(
  backend: TabsKVBackend,
  bytes: Uint8Array,
  fileName: string,
  options: { temporary?: boolean; midiOptions?: MidiImportOptions } = {}
): Promise<ImportSingleResult> {
  let parsedTitle = fileName;
  try {
    const lower = fileName.toLowerCase();
    let doc: ScoreDocument;
    let chordProText: string | undefined;
    let midiReport: MidiImportReport | undefined;

    if (lower.endsWith('.cho') || lower.endsWith('.chopro')) {
      const parsed = parseChordProStub(strFromU8(bytes), fileName);
      doc = parsed.document;
      chordProText = parsed.chordProText;
    } else {
      const parsed = parseScoreBytesWithReport(
        bytes,
        fileName,
        {
          kind: 'byot',
          sourceName: 'Importado local',
          importedAt: new Date().toISOString(),
        },
        options.midiOptions
      );
      doc = parsed.document;
      midiReport = parsed.midiReport;
    }
    parsedTitle = doc.title || fileName;

    const sha256 = await computeSha256Hex(bytes);
    const uniqueId = `byot-${sha256.slice(0, 12)}-${Date.now().toString(36)}`;
    const finalDoc: ScoreDocument = { ...doc, id: uniqueId };

    if (options.temporary) {
      const tempEntry = indexEntryFromDocument(finalDoc, {
        sha256,
        hasChords: Boolean(chordProText),
      });
      return {
        status: 'imported',
        fileName,
        entry: tempEntry,
        document: finalDoc,
        chordProText,
        ...(midiReport ? { midiReport } : {}),
      };
    }

    const existing = await backend.getAll<TabIndexEntry>('indices');
    const targetKey = normalizeDedupeKey(finalDoc.title, finalDoc.artist);
    const dup = existing.find(
      (e) =>
        (e.sha256 && e.sha256 === sha256) ||
        (finalDoc.artist.trim().length > 0 &&
          normalizeDedupeKey(e.title, e.artist) === targetKey)
    );
    if (dup) {
      return {
        status: 'duplicate',
        fileName,
        existingId: dup.id,
      };
    }

    const saved = await saveDocument(backend, finalDoc, { sha256, chordProText });
    return {
      status: 'imported',
      fileName,
      entry: saved,
      document: finalDoc,
      chordProText,
      ...(midiReport ? { midiReport } : {}),
    };
  } catch (err) {
    const msg =
      err instanceof StorageQuotaError
        ? err.message
        : isQuotaExceededError(err)
          ? new StorageQuotaError(parsedTitle, err).message
          : err instanceof Error
            ? err.message
            : 'Archivo no reconocido o dañado.';
    return {
      status: 'error',
      fileName,
      error: msg,
    };
  }
}

export async function importBatchOrZip(
  backend: TabsKVBackend,
  files: readonly { name: string; bytes: Uint8Array }[],
  options: { customTunings?: readonly TuningDefinition[] } = {}
): Promise<BatchImportSummary> {
  const imported: TabIndexEntry[] = [];
  const duplicates: { fileName: string; existingId: string }[] = [];
  const errors: { fileName: string; message: string }[] = [];
  const midiReports: BatchMidiReportItem[] = [];

  const candidates: Array<{ name: string; bytes: Uint8Array }> = [];
  for (const file of files) {
    if (file.name.toLowerCase().endsWith('.zip')) {
      try {
        const unzipped = unzipWithLimits(file.bytes);
        for (const [entryName, entryBytes] of Object.entries(unzipped)) {
          if (
            entryName.endsWith('/') ||
            entryName.startsWith('__MACOSX/') ||
            entryName.split('/').pop()?.startsWith('.')
          ) {
            continue;
          }
          if (SUPPORTED_EXT_RE.test(entryName)) {
            candidates.push({ name: entryName.split('/').pop() ?? entryName, bytes: entryBytes });
          }
        }
      } catch (err) {
        errors.push({
          fileName: file.name,
          message: err instanceof Error ? err.message : 'ZIP inválido',
        });
      }
    } else {
      candidates.push(file);
    }
  }

  for (const item of candidates) {
    const res = await importFileBytes(backend, item.bytes, item.name, {
      midiOptions: { customTunings: options.customTunings },
    });
    if (res.status === 'imported' && res.entry) {
      imported.push(res.entry);
      if (res.midiReport) {
        midiReports.push({
          fileName: item.name,
          title: res.entry.title,
          report: res.midiReport,
        });
      }
    } else if (res.status === 'duplicate' && res.existingId) {
      duplicates.push({ fileName: item.name, existingId: res.existingId });
    } else if (res.status === 'error') {
      errors.push({ fileName: item.name, message: res.error ?? 'Error al importar' });
    }
  }

  return {
    imported,
    duplicates,
    errors,
    ...(midiReports.length > 0 ? { midiReports } : {}),
  };
}

export async function toggleFavorite(backend: TabsKVBackend, docId: string): Promise<boolean> {
  const favorites = await getFavoriteSet(backend);
  const next = !favorites.has(docId);
  if (next) favorites.add(docId);
  else favorites.delete(docId);
  await saveFavoriteSet(backend, favorites);

  const existing = await backend.get<TabIndexEntry>('indices', docId);
  if (existing) {
    await backend.put('indices', docId, { ...existing, favorite: next });
  }
  return next;
}

export async function getLoopsForDoc(
  backend: TabsKVBackend,
  docId: string
): Promise<SavedLoopPreset[]> {
  const all = (await backend.get<Record<string, SavedLoopPreset[]>>('meta', META_LOOPS)) ?? {};
  return all[docId] ?? [];
}

export async function saveLoopPreset(
  backend: TabsKVBackend,
  docId: string,
  loop: SavedLoopPreset
): Promise<SavedLoopPreset[]> {
  const all = (await backend.get<Record<string, SavedLoopPreset[]>>('meta', META_LOOPS)) ?? {};
  const list = [...(all[docId] ?? []).filter((l) => l.id !== loop.id), loop];
  all[docId] = list;
  await backend.put('meta', META_LOOPS, all);
  return list;
}

export async function deleteLoopPreset(
  backend: TabsKVBackend,
  docId: string,
  loopId: string
): Promise<SavedLoopPreset[]> {
  const all = (await backend.get<Record<string, SavedLoopPreset[]>>('meta', META_LOOPS)) ?? {};
  const list = (all[docId] ?? []).filter((l) => l.id !== loopId);
  all[docId] = list;
  await backend.put('meta', META_LOOPS, all);
  return list;
}

export async function recordRecentPlayback(
  backend: TabsKVBackend,
  entry: Omit<RecentPlaybackEntry, 'playedAt'>
): Promise<RecentPlaybackEntry[]> {
  const current = (await backend.get<RecentPlaybackEntry[]>('meta', META_HISTORY)) ?? [];
  const nextEntry: RecentPlaybackEntry = {
    ...entry,
    playedAt: new Date().toISOString(),
  };
  const next = [nextEntry, ...current.filter((h) => h.docId !== entry.docId)].slice(0, HISTORY_LIMIT);
  await backend.put('meta', META_HISTORY, next);
  return next;
}

export async function getHistory(backend: TabsKVBackend): Promise<RecentPlaybackEntry[]> {
  return (await backend.get<RecentPlaybackEntry[]>('meta', META_HISTORY)) ?? [];
}

export async function saveUserSoundFont(
  backend: TabsKVBackend,
  name: string,
  bytes: Uint8Array
): Promise<void> {
  await backend.put<StoredSoundFont>('meta', META_SOUNDFONT, {
    name,
    bytes,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadUserSoundFont(backend: TabsKVBackend): Promise<StoredSoundFont | null> {
  return (await backend.get<StoredSoundFont>('meta', META_SOUNDFONT)) ?? null;
}

export async function clearUserSoundFont(backend: TabsKVBackend): Promise<void> {
  await backend.delete('meta', META_SOUNDFONT);
}

/** Clona una partitura de fábrica o catálogo como copia local independiente en Mi Biblioteca. */
export async function cloneEntryToUserLibrary(
  backend: TabsKVBackend,
  sourceDocId: string
): Promise<TabIndexEntry> {
  const payload = await getDocument(backend, sourceDocId);
  if (!payload) throw new Error('Partitura original no disponible para clonar.');
  const clonedDoc: ScoreDocument = {
    ...payload.document,
    id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    origin: {
      kind: 'byot',
      sourceId: payload.document.id,
      sourceName: payload.document.origin.sourceName,
      importedAt: new Date().toISOString(),
    },
  };
  return saveDocument(backend, clonedDoc, { chordProText: payload.chordProText });
}
