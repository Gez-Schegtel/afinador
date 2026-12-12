// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Conexión compartida a la base local (IndexedDB) de la Biblioteca. Está aparte de `tabs-db.ts` para
 * que quien solo guarda el registro de práctica (metrónomo, oído) no cargue la Biblioteca entera,
 * que arrastra el motor de partituras (alphaTab, ~1,4 MB) para importar archivos.
 */

import { createIndexedDbTabsBackend, type TabsKVBackend } from './kv-backend';

let shared: TabsKVBackend | null = null;

export function defaultTabsBackend(): TabsKVBackend {
  shared ??= createIndexedDbTabsBackend();
  return shared;
}
