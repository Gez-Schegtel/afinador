// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Estado observable de actualizaciones del Service Worker protegidas por `whenIdle` y
 * volcado inmediato del autoguardado (Spec 023 §2.3).
 */

import { flushPendingWork, whenIdle } from './activity';

export interface PwaUpdateSnapshot {
  readonly updateAvailable: boolean;
  readonly applying: boolean;
}

let snapshot: PwaUpdateSnapshot = { updateAvailable: false, applying: false };
let pendingApplyFn: (() => void | Promise<void>) | null = null;
let cancelIdleWait: (() => void) | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function setSnapshot(next: PwaUpdateSnapshot): void {
  if (
    snapshot.updateAvailable === next.updateAvailable &&
    snapshot.applying === next.applying
  ) {
    return;
  }
  snapshot = next;
  emit();
}

export function subscribePwaUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPwaUpdateSnapshot(): PwaUpdateSnapshot {
  return snapshot;
}

/**
 * Registra una nueva versión del Service Worker (`onNeedRefresh`).
 * Si el usuario está tocando audio o tiene cambios sin guardar, espera a que termine antes de
 * aplicar la actualización; si ya está libre, deja visible el aviso con «Actualizar ahora».
 */
export function notifyPwaUpdateAvailable(applyUpdate: () => void | Promise<void>): void {
  pendingApplyFn = applyUpdate;
  cancelIdleWait?.();
  cancelIdleWait = null;

  setSnapshot({ updateAvailable: true, applying: false });

  // Se aplica sola en cuanto no haya audio ni cambios sin guardar (Spec 023 §2.3): enseguida si ya
  // está todo libre. Antes solo se programaba si había algo ocupado y, si no, la versión nueva
  // quedaba esperando el botón para siempre.
  cancelIdleWait = whenIdle(() => {
    void applyPwaUpdateNow();
  });
}

/** Vuelca cualquier cambio pendiente del editor y aplica la actualización del Service Worker. */
export async function applyPwaUpdateNow(): Promise<void> {
  if (snapshot.applying || !pendingApplyFn) return;
  const apply = pendingApplyFn;
  cancelIdleWait?.();
  cancelIdleWait = null;
  setSnapshot({ updateAvailable: true, applying: true });

  try {
    await flushPendingWork();
  } catch {
    // Nunca bloquear una actualización iniciada si el volcado falla
  }

  try {
    await apply();
  } catch {
    setSnapshot({ updateAvailable: true, applying: false });
  }
}

export function resetPwaUpdatesForTests(): void {
  cancelIdleWait?.();
  cancelIdleWait = null;
  pendingApplyFn = null;
  listeners.clear();
  snapshot = { updateAvailable: false, applying: false };
}
