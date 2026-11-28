// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Descompresión ZIP con límites (Specs 009 y 011). Núcleo 100% puro.
 *
 * Un `.zip` malicioso («bomba ZIP») o un catálogo enorme podrían agotar la memoria y cerrar la
 * pestaña o la app. `fflate` reserva la salida de cada archivo según el tamaño descomprimido que
 * declara el ZIP y nunca escribe más allá, así que basta con sumar esos tamaños antes de extraer.
 */

import { unzipSync, type Unzipped } from 'fflate';

/** Tope de lo descomprimido por paquete (biblioteca, setlist, backup o catálogo). */
export const MAX_UNZIPPED_BYTES = 256 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 5000;

export interface ZipLimits {
  readonly maxBytes?: number;
  readonly maxEntries?: number;
}

const MB = 1024 * 1024;

export function unzipWithLimits(bytes: Uint8Array, limits: ZipLimits = {}): Unzipped {
  const maxBytes = limits.maxBytes ?? MAX_UNZIPPED_BYTES;
  const maxEntries = limits.maxEntries ?? MAX_ZIP_ENTRIES;
  let total = 0;
  let count = 0;
  return unzipSync(bytes, {
    filter(file) {
      count++;
      total += file.originalSize;
      if (count > maxEntries) {
        throw new Error(`El ZIP tiene más de ${maxEntries} archivos.`);
      }
      if (total > maxBytes) {
        throw new Error(
          `El ZIP ocupa más de ${Math.round(maxBytes / MB)} MB descomprimido; no se abre para no agotar la memoria.`
        );
      }
      return true;
    },
  });
}
