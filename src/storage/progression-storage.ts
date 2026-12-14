// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Progresión actual y progresiones guardadas (Spec 036 §2.6) en `localStorage`, clave
 * `endurend_progression`. Las guardadas viajan en el backup portátil (`backup.ts`).
 */

import { parseChordSymbol } from '../core/music/capo';
import type { KeyMode } from '../core/music/key-finder';
import {
  CHIP_BARS,
  MAX_CAPO,
  MAX_TRANSPOSE,
  MIN_TRANSPOSE,
  templateProgression,
  type ChipBars,
  type ChordSize,
  type ProgressionChip,
  type StrumPattern,
} from '../core/music/progressions';
import { formatPitchName, parsePitchName, type PitchName } from '../core/music/spelling';

export const STORAGE_PROGRESSION = 'endurend_progression';
export const MAX_SAVED_PROGRESSIONS = 50;
export const MAX_PROGRESSION_CHIPS = 64;
const MAX_NAME_LENGTH = 60;
const MAX_SYMBOL_LENGTH = 32;

export interface ProgressionState {
  readonly tonic: string;
  readonly mode: KeyMode;
  readonly chips: readonly ProgressionChip[];
  readonly size: ChordSize;
  readonly strum: StrumPattern;
  readonly volume: number;
  readonly metronomeClick: boolean;
  readonly transpose: number;
  readonly capo: number;
}

export interface SavedProgression {
  readonly id: string;
  readonly name: string;
  readonly savedAt: string;
  readonly tonic: string;
  readonly mode: KeyMode;
  readonly chips: readonly ProgressionChip[];
}

export interface ProgressionStore {
  readonly current: ProgressionState;
  readonly saved: readonly SavedProgression[];
}

const STRUMS: readonly StrumPattern[] = ['bar', 'pulse', 'eighths'];

const pop = templateProgression('pop', 0);

export const DEFAULT_PROGRESSION_STATE: ProgressionState = {
  tonic: formatPitchName(pop.key.tonic),
  mode: 'major',
  chips: pop.chips,
  size: 3,
  strum: 'pulse',
  volume: 70,
  metronomeClick: true,
  transpose: 0,
  capo: 0,
};

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Tónica guardada (`E♭`, `Eb`, `F#`) o `null` si no es una nota válida. */
export function parseTonic(raw: unknown): PitchName | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 4) return null;
  try {
    const p = parsePitchName(raw.replace(/♯/g, '#').replace(/♭/g, 'b'));
    return Math.abs(p.accidental) <= 1 ? p : null;
  } catch {
    return null;
  }
}

function resolveMode(raw: unknown): KeyMode {
  return raw === 'minor' ? 'minor' : 'major';
}

function resolveChips(raw: unknown): ProgressionChip[] {
  if (!Array.isArray(raw)) return [];
  const out: ProgressionChip[] = [];
  for (const item of raw.slice(0, MAX_PROGRESSION_CHIPS)) {
    const r = asRecord(item);
    const symbol = typeof r.symbol === 'string' ? r.symbol.trim() : '';
    if (!symbol || symbol.length > MAX_SYMBOL_LENGTH || !parseChordSymbol(symbol)?.quality) continue;
    const bars = CHIP_BARS.includes(r.bars as ChipBars) ? (r.bars as ChipBars) : 1;
    out.push({ symbol, bars });
  }
  return out;
}

export function resolveProgressionState(raw: unknown): ProgressionState {
  const r = asRecord(raw);
  const tonic = parseTonic(r.tonic);
  return {
    tonic: tonic ? formatPitchName(tonic) : DEFAULT_PROGRESSION_STATE.tonic,
    mode: tonic ? resolveMode(r.mode) : DEFAULT_PROGRESSION_STATE.mode,
    chips: Array.isArray(r.chips) ? resolveChips(r.chips) : DEFAULT_PROGRESSION_STATE.chips,
    size: r.size === 4 ? 4 : 3,
    strum: STRUMS.includes(r.strum as StrumPattern) ? (r.strum as StrumPattern) : DEFAULT_PROGRESSION_STATE.strum,
    volume: clampInt(r.volume, 0, 100, DEFAULT_PROGRESSION_STATE.volume),
    metronomeClick: r.metronomeClick !== false,
    transpose: clampInt(r.transpose, MIN_TRANSPOSE, MAX_TRANSPOSE, 0),
    capo: clampInt(r.capo, 0, MAX_CAPO, 0),
  };
}

/** Progresiones guardadas válidas (de `localStorage` o de un backup); las inválidas se descartan. */
export function sanitizeSavedProgressions(raw: unknown): SavedProgression[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedProgression[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_SAVED_PROGRESSIONS) break;
    const r = asRecord(item);
    const id = typeof r.id === 'string' ? r.id.slice(0, 64) : '';
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, MAX_NAME_LENGTH) : '';
    const tonic = parseTonic(r.tonic);
    const chips = resolveChips(r.chips);
    if (!id || ids.has(id) || !name || !tonic || chips.length === 0) continue;
    ids.add(id);
    out.push({
      id,
      name,
      savedAt: typeof r.savedAt === 'string' ? r.savedAt.slice(0, 40) : '',
      tonic: formatPitchName(tonic),
      mode: resolveMode(r.mode),
      chips,
    });
  }
  return out;
}

export function resolveProgressionStore(raw: unknown): ProgressionStore {
  const r = asRecord(raw);
  return {
    current: r.current ? resolveProgressionState(r.current) : DEFAULT_PROGRESSION_STATE,
    saved: sanitizeSavedProgressions(r.saved),
  };
}

export function loadProgressionStore(): ProgressionStore {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESSION);
    return resolveProgressionStore(raw ? JSON.parse(raw) : null);
  } catch {
    return resolveProgressionStore(null);
  }
}

export function saveProgressionStore(store: ProgressionStore): void {
  try {
    localStorage.setItem(STORAGE_PROGRESSION, JSON.stringify({ v: 1, ...store }));
  } catch {
    // Ignorar si el almacenamiento está restringido
  }
}

function sameContent(a: SavedProgression, b: SavedProgression): boolean {
  return (
    a.name === b.name &&
    a.tonic === b.tonic &&
    a.mode === b.mode &&
    a.chips.length === b.chips.length &&
    a.chips.every((c, i) => c.symbol === b.chips[i]!.symbol && c.bars === b.chips[i]!.bars)
  );
}

/**
 * Suma las progresiones de un backup a las guardadas, sin repetir (mismo `id` o mismo contenido)
 * y sin pasar de 50. Devuelve la lista nueva y cuántas sumó.
 */
export function mergeSavedProgressions(
  existing: readonly SavedProgression[],
  incoming: readonly SavedProgression[]
): { saved: SavedProgression[]; added: number } {
  const saved = [...existing];
  let added = 0;
  for (const p of incoming) {
    if (saved.length >= MAX_SAVED_PROGRESSIONS) break;
    if (saved.some((s) => s.id === p.id || sameContent(s, p))) continue;
    saved.push(p);
    added++;
  }
  return { saved, added };
}

/** Lee las guardadas, suma las del backup y las escribe; devuelve cuántas sumó. */
export function importSavedProgressions(incoming: readonly SavedProgression[]): number {
  if (incoming.length === 0) return 0;
  const store = loadProgressionStore();
  const { saved, added } = mergeSavedProgressions(store.saved, incoming);
  if (added > 0) saveProgressionStore({ ...store, saved });
  return added;
}
