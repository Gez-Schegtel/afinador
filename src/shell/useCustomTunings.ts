// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Único punto de acceso a `localStorage` para afinaciones personalizadas y recientes (Spec 019).
 * Sincroniza instantáneamente todas las secciones abiertas vía `useSyncExternalStore` + `storage`.
 */

import { useCallback, useSyncExternalStore } from 'react';
import {
  createCustomTuningId,
  mergeCustomTunings,
  parseCustomTunings,
  parseRecentTunings,
  recordRecentTuning,
  removeTuningFromRecents,
  serializeCustomTunings,
  validateCustomTuning,
  type CustomTuningDraft,
  type MergeCustomTuningsResult,
  type RecentTuningsByInstrument,
} from '../core/music/custom-tunings';
import { TUNINGS, type InstrumentId, type TuningDefinition } from '../core/music/tunings';

export const STORAGE_CUSTOM_TUNINGS_KEY = 'afinador_custom_tunings';
export const STORAGE_RECENT_TUNINGS_KEY = 'afinador_recent_tunings';

export interface CustomTuningsSnapshot {
  readonly customTunings: readonly TuningDefinition[];
  readonly recents: RecentTuningsByInstrument;
  readonly corruptNotice: string | null;
}

const listeners = new Set<() => void>();

let lastCustomRaw: string | null | undefined = undefined;
let lastRecentsRaw: string | null | undefined = undefined;
let acknowledgedCorruptRaw: string | null = null;
let cachedSnapshot: CustomTuningsSnapshot = {
  customTunings: [],
  recents: {},
  corruptNotice: null,
};

function readStorage(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
    return true;
  } catch {
    return false;
  }
}

function formatCorruptNotice(ignoredCount: number): string | null {
  if (ignoredCount <= 0) return null;
  if (ignoredCount === 1) {
    return 'Se ignoró 1 afinación guardada con datos inválidos.';
  }
  return `Se ignoraron ${ignoredCount} afinaciones guardadas con datos inválidos.`;
}

function getSnapshot(): CustomTuningsSnapshot {
  const rawCustom = readStorage(STORAGE_CUSTOM_TUNINGS_KEY);
  const rawRecents = readStorage(STORAGE_RECENT_TUNINGS_KEY);

  if (rawCustom !== lastCustomRaw && rawCustom !== acknowledgedCorruptRaw) {
    acknowledgedCorruptRaw = null;
  }

  const nextNoticePreview =
    rawCustom === acknowledgedCorruptRaw ? null : cachedSnapshot.corruptNotice;

  if (
    rawCustom === lastCustomRaw &&
    rawRecents === lastRecentsRaw &&
    nextNoticePreview === cachedSnapshot.corruptNotice
  ) {
    return cachedSnapshot;
  }

  const parsedCustom = parseCustomTunings(rawCustom);
  const recents = parseRecentTunings(rawRecents);
  const corruptNotice =
    rawCustom !== null && rawCustom === acknowledgedCorruptRaw
      ? null
      : formatCorruptNotice(parsedCustom.ignoredCount);

  lastCustomRaw = rawCustom;
  lastRecentsRaw = rawRecents;
  cachedSnapshot = {
    customTunings: parsedCustom.tunings,
    recents,
    corruptNotice,
  };
  return cachedSnapshot;
}

function emitChange(): void {
  // Forzar reevaluación limpia del snapshot tras mutaciones locales o eventos externos.
  lastCustomRaw = undefined;
  lastRecentsRaw = undefined;
  getSnapshot();
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === null ||
      e.key === STORAGE_CUSTOM_TUNINGS_KEY ||
      e.key === STORAGE_RECENT_TUNINGS_KEY
    ) {
      emitChange();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function persistCustomList(list: readonly TuningDefinition[]): void {
  if (list.length === 0) {
    writeStorage(STORAGE_CUSTOM_TUNINGS_KEY, null);
  } else {
    writeStorage(STORAGE_CUSTOM_TUNINGS_KEY, JSON.stringify(serializeCustomTunings(list)));
  }
}

function persistRecents(recents: RecentTuningsByInstrument): void {
  if (Object.keys(recents).length === 0) {
    writeStorage(STORAGE_RECENT_TUNINGS_KEY, null);
  } else {
    writeStorage(STORAGE_RECENT_TUNINGS_KEY, JSON.stringify(recents));
  }
}

/** Lectura síncrona actual útil dentro de callbacks justo después de guardar/borrar. */
export function getCurrentCustomTunings(): readonly TuningDefinition[] {
  return getSnapshot().customTunings;
}

export function saveCustomTuning(draft: CustomTuningDraft): TuningDefinition {
  const current = getSnapshot().customTunings;
  const validation = validateCustomTuning(draft, TUNINGS, current);
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? 'Afinación personalizada inválida.');
  }

  const existingIds = new Set(current.map((t) => t.id));
  const editingExisting = Boolean(draft.id && existingIds.has(draft.id));
  const id = editingExisting ? draft.id! : createCustomTuningId(draft.name, existingIds);

  const saved: TuningDefinition = {
    id,
    instrument: draft.instrument,
    name: draft.name.trim(),
    description: '',
    group: 'custom',
    notes: [...draft.notes],
    requiresDedicatedStrings: false,
  };

  const next = editingExisting
    ? current.map((t) => (t.id === id ? saved : t))
    : [...current, saved];

  persistCustomList(next);
  emitChange();
  return saved;
}

export function deleteCustomTuning(tuningId: string): void {
  const snap = getSnapshot();
  const nextCustom = snap.customTunings.filter((t) => t.id !== tuningId);
  const nextRecents = removeTuningFromRecents(snap.recents, tuningId);
  persistCustomList(nextCustom);
  persistRecents(nextRecents);
  emitChange();
}

export function recordRecentTuningChoice(
  instrument: InstrumentId,
  tuningId: string
): void {
  const snap = getSnapshot();
  const nextRecents = recordRecentTuning(snap.recents, instrument, tuningId);
  persistRecents(nextRecents);
  emitChange();
}

export function importCustomTuningsFromBackup(
  incoming: readonly TuningDefinition[]
): MergeCustomTuningsResult {
  const snap = getSnapshot();
  const merged = mergeCustomTunings(snap.customTunings, incoming);
  if (merged.addedCount > 0) {
    persistCustomList(merged.tunings);
    emitChange();
  }
  return merged;
}

export function dismissCorruptCustomTuningsNotice(): void {
  const rawBefore = readStorage(STORAGE_CUSTOM_TUNINGS_KEY);
  const parsed = parseCustomTunings(rawBefore);
  persistCustomList(parsed.tunings);
  const rawAfter = readStorage(STORAGE_CUSTOM_TUNINGS_KEY);
  if (rawAfter === rawBefore && rawBefore !== null) {
    acknowledgedCorruptRaw = rawBefore;
  } else {
    acknowledgedCorruptRaw = null;
  }
  cachedSnapshot = {
    ...getSnapshot(),
    corruptNotice: null,
  };
  emitChange();
}

export function useCustomTunings() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const handleSave = useCallback((draft: CustomTuningDraft) => saveCustomTuning(draft), []);
  const handleDelete = useCallback((id: string) => deleteCustomTuning(id), []);
  const handleRecordRecent = useCallback(
    (instrument: InstrumentId, tuningId: string) =>
      recordRecentTuningChoice(instrument, tuningId),
    []
  );
  const handleImport = useCallback(
    (incoming: readonly TuningDefinition[]) => importCustomTuningsFromBackup(incoming),
    []
  );
  const handleDismissCorrupt = useCallback(() => dismissCorruptCustomTuningsNotice(), []);

  return {
    customTunings: snapshot.customTunings,
    recents: snapshot.recents,
    corruptNotice: snapshot.corruptNotice,
    saveCustomTuning: handleSave,
    deleteCustomTuning: handleDelete,
    recordRecent: handleRecordRecent,
    importCustomTunings: handleImport,
    dismissCorruptNotice: handleDismissCorrupt,
  };
}
