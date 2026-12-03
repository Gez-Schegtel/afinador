// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Coordinador de actividad (audio + trabajo sin guardar) para evitar que una actualización del
 * Service Worker recargue la app mientras el usuario toca, afina o edita sin haber guardado
 * (Specs 006, 008 y 023 §2.3).
 */

export type ActivityKind = 'audio' | 'unsaved';
export type ReloadFlushFn = () => Promise<void> | void;

const busyEntries = new Map<string, ActivityKind>();
const idleListeners = new Set<() => void>();
const beforeReloadFlushers = new Map<string, ReloadFlushFn>();

function entryKey(kind: ActivityKind, key: string): string {
  return `${kind}:${key}`;
}

export function setActivityBusy(
  key: string,
  busy: boolean,
  kind: ActivityKind = 'audio'
): void {
  const fullKey = entryKey(kind, key);
  if (busy) {
    busyEntries.set(fullKey, kind);
    return;
  }
  busyEntries.delete(fullKey);
  if (busyEntries.size === 0) {
    const listeners = [...idleListeners];
    idleListeners.clear();
    for (const listener of listeners) listener();
  }
}

export function isActivityBusy(kind?: ActivityKind): boolean {
  if (!kind) return busyEntries.size > 0;
  for (const activeKind of busyEntries.values()) {
    if (activeKind === kind) return true;
  }
  return false;
}

/**
 * Ejecuta `callback` una sola vez apenas no quede actividad de audio ni trabajo sin guardar
 * (o al instante si ya está libre). Devuelve una función para cancelar la espera.
 */
export function whenIdle(callback: () => void): () => void {
  if (!isActivityBusy()) {
    callback();
    return () => {};
  }
  idleListeners.add(callback);
  return () => {
    idleListeners.delete(callback);
  };
}

/** Registra una rutina de guardado rápido previa a una recarga automática o manual de PWA. */
export function registerBeforeReloadFlush(key: string, flusher: ReloadFlushFn): () => void {
  beforeReloadFlushers.set(key, flusher);
  return () => {
    if (beforeReloadFlushers.get(key) === flusher) {
      beforeReloadFlushers.delete(key);
    }
  };
}

/** Ejecuta en paralelo todos los guardados pendientes antes de recargar la página. */
export async function flushPendingWork(): Promise<void> {
  if (beforeReloadFlushers.size === 0) return;
  const tasks = [...beforeReloadFlushers.values()].map((fn) =>
    Promise.resolve().then(() => fn())
  );
  await Promise.allSettled(tasks);
}

export function resetActivityForTests(): void {
  busyEntries.clear();
  idleListeners.clear();
  beforeReloadFlushers.clear();
}

// Alias heredados para compatibilidad con callers existentes de audio
export function setAudioBusy(key: string, busy: boolean): void {
  setActivityBusy(key, busy, 'audio');
}

export function isAudioBusy(): boolean {
  return isActivityBusy('audio');
}

export const whenAudioIdle = whenIdle;
