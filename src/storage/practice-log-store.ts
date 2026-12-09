// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Registro de práctica (Spec 037 §2.4) en el backend de la Biblioteca: store `meta`, clave
 * `practice_log`, como totales por día. La escritura usa el manejo atómico de cuota (Spec 023).
 */

import { EMPTY_PRACTICE_LOG, sanitizePracticeLog, type PracticeLog } from '../core/practice/practice-log';
import { writeBatchAtomic, type TabsKVBackend } from './kv-backend';

export const META_PRACTICE_LOG = 'practice_log';
const LABEL = 'Registro de práctica';

export async function loadPracticeLog(backend: TabsKVBackend): Promise<PracticeLog> {
  const raw = await backend.get<unknown>('meta', META_PRACTICE_LOG);
  return raw ? sanitizePracticeLog(raw) : EMPTY_PRACTICE_LOG;
}

/** Lanza `StorageQuotaError` si no hay lugar (el recolector avisa una vez y deja de registrar). */
export async function savePracticeLog(backend: TabsKVBackend, log: PracticeLog): Promise<void> {
  await writeBatchAtomic(backend, [{ store: 'meta', key: META_PRACTICE_LOG, value: log }], LABEL);
}

export async function clearPracticeLog(backend: TabsKVBackend): Promise<void> {
  await backend.delete('meta', META_PRACTICE_LOG);
}

export function hasPracticeDays(log: PracticeLog): boolean {
  return Object.keys(log.days).length > 0;
}
