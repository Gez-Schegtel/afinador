// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lista de acordes de la pestaña «Tonalidad» (Spec 035 §2.5), guardada en `localStorage` para no
 * perderla al cambiar de pestaña. «Identificar» suma acordes a la misma lista.
 */

import { KEY_FINDER_MAX_CHORDS } from '../../core/music/key-finder';

export const STORAGE_KEY_FINDER = 'endurend_key_finder';

interface StoredKeyFinder {
  readonly chords?: unknown;
  readonly [key: string]: unknown;
}

function readStored(): StoredKeyFinder {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FINDER);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as StoredKeyFinder) : {};
  } catch {
    return {};
  }
}

export function loadKeyFinderChords(): string[] {
  const { chords } = readStored();
  return Array.isArray(chords)
    ? chords.filter((c): c is string => typeof c === 'string' && c.length > 0).slice(0, KEY_FINDER_MAX_CHORDS)
    : [];
}

export function saveKeyFinderChords(chords: readonly string[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_FINDER,
      JSON.stringify({ ...readStored(), chords: chords.slice(0, KEY_FINDER_MAX_CHORDS) })
    );
  } catch {
    // Ignorar si el almacenamiento está restringido
  }
}

/** Suma un cifrado al final de la lista. `false` si ya tiene el máximo de acordes. */
export function appendKeyFinderChord(symbol: string): boolean {
  const chords = loadKeyFinderChords();
  if (chords.length >= KEY_FINDER_MAX_CHORDS) return false;
  saveKeyFinderChords([...chords, symbol]);
  return true;
}

/** Vista de «Escalas para improvisar» (Spec 040 §2.5). */
export type ImprovView = 'progression' | 'per-chord';

export function loadKeyFinderView(): ImprovView {
  return readStored().view === 'per-chord' ? 'per-chord' : 'progression';
}

export function saveKeyFinderView(view: ImprovView): void {
  try {
    localStorage.setItem(STORAGE_KEY_FINDER, JSON.stringify({ ...readStored(), view }));
  } catch {
    // Ignorar si el almacenamiento está restringido
  }
}
