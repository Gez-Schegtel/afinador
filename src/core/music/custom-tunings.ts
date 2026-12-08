// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lógica pura de afinaciones personalizadas y recientes (Spec 019).
 *
 * Cero acceso a DOM o `localStorage`: recibe la lista de afinaciones propias como parámetro
 * para conservar la pureza del núcleo (`GEMINI.md §2.4`).
 */

import { DICTIONARY_ROOTS } from './chords';
import { DEFAULT_A4_HZ, midiToFrequency } from './notes';
import {
  defaultFlatPitchName,
  defaultSharpPitchName,
  formatPitchName,
  formatSpelledNote,
  parseSpelledNote,
  spellMidi,
  spelledToMidi,
  type PitchName,
  type SpelledNote,
} from './spelling';
import {
  INSTRUMENTS,
  TUNINGS,
  findTuning,
  getInstrument,
  isInstrumentId,
  type InstrumentFamily,
  type InstrumentId,
  type TuningDefinition,
} from './tunings';

export const CUSTOM_TUNING_ID_PREFIX = 'custom-';
export const CUSTOM_TUNING_NAME_MAX_LENGTH = 40;
export const CUSTOM_TUNING_OCTAVES = [0, 1, 2, 3, 4, 5] as const;
export const MAX_RECENT_TUNINGS = 3;

/** Las 17 grafías del diccionario disponibles por cuerda en el editor (C, C♯, D♭… B). */
export const TUNING_EDITOR_PITCHES: readonly PitchName[] = DICTIONARY_ROOTS;

/**
 * Límites MIDI por familia de instrumento (Spec 019 §2.2 y §6):
 * - Guitarra: B0 (23) − 4.ª justa (5 st) = F♯0 (18) hasta E5 (76).
 * - Bajo: B0 (23) − 4.ª justa (5 st) = F♯0 (18) hasta C4 (60).
 */
export const TUNING_MIDI_RANGE: Readonly<
  Record<InstrumentFamily, { readonly min: number; readonly max: number }>
> = {
  guitar: { min: 18, max: 76 },
  bass: { min: 18, max: 60 },
};

const EDITOR_MIN_MIDI = 12; // C0
const EDITOR_MAX_MIDI = 83; // B5

export interface StoredCustomTuning {
  readonly id: string;
  readonly instrument: InstrumentId;
  readonly name: string;
  readonly notes: readonly string[];
}

export type RecentTuningsByInstrument = Partial<Record<InstrumentId, readonly string[]>>;

export interface CustomTuningDraft {
  readonly id?: string;
  readonly instrument: InstrumentId;
  readonly name: string;
  readonly notes: readonly SpelledNote[];
}

export interface CustomTuningValidation {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly stringErrors: readonly (string | null)[];
  readonly equivalentTuning: TuningDefinition | null;
  readonly hasNonAscendingStrings: boolean;
}

export interface ParsedCustomTuningsResult {
  readonly tunings: readonly TuningDefinition[];
  readonly ignoredCount: number;
}

export interface MergeCustomTuningsResult {
  readonly tunings: readonly TuningDefinition[];
  readonly addedCount: number;
  readonly skippedDuplicates: number;
}

export function isCustomTuningId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.startsWith(CUSTOM_TUNING_ID_PREFIX);
}

function slugifyTuningName(name: string): string {
  const ascii = name
    .trim()
    .toLowerCase()
    .replace(/♯/g, '-sharp')
    .replace(/♭/g, '-flat')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return ascii || 'afinacion';
}

export function createCustomTuningId(
  name: string,
  existingIds: ReadonlySet<string> = new Set()
): string {
  const base = `${CUSTOM_TUNING_ID_PREFIX}${slugifyTuningName(name)}`;
  if (!existingIds.has(base)) return base;
  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix++;
  }
  return `${base}-${suffix}`;
}

/**
 * Desplaza una nota un semitono manteniendo octavas `0–5` y eligiendo sostenido al subir
 * o bemol al bajar (Spec 019 §2.1).
 */
export function shiftSpelledNote(note: SpelledNote, delta: -1 | 1): SpelledNote {
  const currentMidi = spelledToMidi(note);
  const nextMidi = Math.max(EDITOR_MIN_MIDI, Math.min(EDITOR_MAX_MIDI, currentMidi + delta));
  const pitch = delta > 0 ? defaultSharpPitchName(nextMidi) : defaultFlatPitchName(nextMidi);
  return spellMidi(nextMidi, pitch);
}

/** Etiqueta en español con frecuencia según el `A4` vigente, p. ej. `E2 · 82,41 Hz`. */
export function formatNoteFrequencyEs(
  note: SpelledNote,
  a4Hz: number = DEFAULT_A4_HZ
): string {
  const midi = spelledToMidi(note);
  const hz = midiToFrequency(midi, a4Hz).toFixed(2).replace('.', ',');
  return `${formatPitchName(note)}${note.octave} · ${hz} Hz`;
}

/** Busca una afinación con las mismas alturas MIDI en el mismo instrumento. */
export function findEquivalentTuning(
  instrument: InstrumentId,
  notes: readonly SpelledNote[],
  candidates: readonly TuningDefinition[] = TUNINGS,
  excludeId?: string
): TuningDefinition | undefined {
  const targetMidis = notes.map(spelledToMidi);
  return candidates.find((candidate) => {
    if (candidate.instrument !== instrument) return false;
    if (excludeId && candidate.id === excludeId) return false;
    if (candidate.notes.length !== targetMidis.length) return false;
    return candidate.notes.every((n, i) => spelledToMidi(n) === targetMidis[i]);
  });
}

/**
 * Valida nombre, cantidad de cuerdas y rango de altura por instrumento (Spec 019 §2.2),
 * además de avisos no bloqueantes por orden reentrante o coincidencia con el catálogo.
 */
export function validateCustomTuning(
  draft: CustomTuningDraft,
  catalogTunings: readonly TuningDefinition[] = TUNINGS,
  existingCustomTunings: readonly TuningDefinition[] = []
): CustomTuningValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const trimmedName = draft.name.trim();

  if (trimmedName.length === 0) {
    errors.push('Ingresá un nombre para la afinación.');
  } else if (trimmedName.length > CUSTOM_TUNING_NAME_MAX_LENGTH) {
    errors.push(`El nombre no puede superar los ${CUSTOM_TUNING_NAME_MAX_LENGTH} caracteres.`);
  }

  const inst = getInstrument(draft.instrument);
  const expectedCount = inst.stringCount;
  if (draft.notes.length !== expectedCount) {
    errors.push(`${inst.label} requiere ${expectedCount} cuerdas.`);
  }

  const range = TUNING_MIDI_RANGE[inst.family];
  const stringErrors: (string | null)[] = draft.notes.map(() => null);
  const midis = draft.notes.map(spelledToMidi);

  draft.notes.forEach((note, index) => {
    const midi = midis[index]!;
    const strNum = draft.notes.length - index;
    if (midi < range.min) {
      const msg = `Cuerda ${strNum}ª (${formatSpelledNote(note)}): Esa cuerda quedaría muy floja.`;
      stringErrors[index] = msg;
      errors.push(msg);
    } else if (midi > range.max) {
      const msg = `Cuerda ${strNum}ª (${formatSpelledNote(note)}): Esa cuerda quedaría muy tensa.`;
      stringErrors[index] = msg;
      errors.push(msg);
    }
  });

  let hasNonAscendingStrings = false;
  for (let i = 0; i + 1 < midis.length; i++) {
    const lowNum = draft.notes.length - i;
    const highNum = lowNum - 1;
    if (midis[i]! > midis[i + 1]!) {
      hasNonAscendingStrings = true;
      warnings.push(
        `La ${lowNum}.ª cuerda es más aguda que la ${highNum}.ª: los ejercicios de escalas pueden quedar raros.`
      );
    } else if (midis[i]! === midis[i + 1]!) {
      hasNonAscendingStrings = true;
      warnings.push(
        `La ${lowNum}.ª cuerda tiene la misma altura que la ${highNum}.ª: los ejercicios de escalas pueden quedar raros.`
      );
    }
  }

  const equivalentTuning =
    draft.notes.length === expectedCount
      ? findEquivalentTuning(
          draft.instrument,
          draft.notes,
          [...catalogTunings, ...existingCustomTunings],
          draft.id
        ) ?? null
      : null;

  if (equivalentTuning) {
    warnings.push(`Esta afinación ya existe: ${equivalentTuning.name}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stringErrors,
    equivalentTuning,
    hasNonAscendingStrings,
  };
}

export function serializeCustomTuning(tuning: TuningDefinition): StoredCustomTuning {
  return {
    id: tuning.id,
    instrument: tuning.instrument,
    name: tuning.name.trim(),
    notes: tuning.notes.map(formatSpelledNote),
  };
}

export function serializeCustomTunings(
  tunings: readonly TuningDefinition[]
): StoredCustomTuning[] {
  return tunings.map(serializeCustomTuning);
}

/**
 * Parsea la lista guardada de afinaciones propias. Ignora cualquier entrada corrupta
 * y contabiliza cuántas se descartaron para avisar una sola vez en la interfaz.
 */
export function parseCustomTunings(raw: unknown): ParsedCustomTuningsResult {
  if (raw === null || raw === undefined) {
    return { tunings: [], ignoredCount: 0 };
  }

  let data: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.trim().length === 0) {
      return { tunings: [], ignoredCount: 0 };
    }
    try {
      data = JSON.parse(raw);
    } catch {
      return { tunings: [], ignoredCount: 1 };
    }
  }

  if (!Array.isArray(data)) {
    return { tunings: [], ignoredCount: 1 };
  }

  const tunings: TuningDefinition[] = [];
  const seenIds = new Set<string>();
  let ignoredCount = 0;

  for (const item of data) {
    if (typeof item !== 'object' || item === null) {
      ignoredCount++;
      continue;
    }
    const obj = item as Record<string, unknown>;
    const id = obj.id;
    const instrument = obj.instrument;
    const rawName = obj.name;
    const rawNotes = obj.notes;

    if (
      typeof id !== 'string' ||
      !isCustomTuningId(id) ||
      id.length <= CUSTOM_TUNING_ID_PREFIX.length ||
      seenIds.has(id) ||
      !isInstrumentId(instrument) ||
      typeof rawName !== 'string' ||
      !Array.isArray(rawNotes) ||
      !rawNotes.every((n): n is string => typeof n === 'string')
    ) {
      ignoredCount++;
      continue;
    }

    let notes: SpelledNote[];
    try {
      notes = rawNotes.map(parseSpelledNote);
    } catch {
      ignoredCount++;
      continue;
    }

    const octaveValid = notes.every((n) => Number.isInteger(n.octave) && n.octave >= 0 && n.octave <= 5);
    if (!octaveValid) {
      ignoredCount++;
      continue;
    }

    const cleanName = rawName.trim();
    const check = validateCustomTuning({ id, instrument, name: cleanName, notes }, [], []);
    if (!check.valid) {
      ignoredCount++;
      continue;
    }

    seenIds.add(id);
    tunings.push({
      id,
      instrument,
      name: cleanName,
      description: '',
      group: 'custom',
      notes,
      requiresDedicatedStrings: false,
    });
  }

  return { tunings, ignoredCount };
}

function dedupeSignature(t: TuningDefinition): string {
  const normName = t.name.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${t.instrument}::${normName}::${t.notes.map(formatSpelledNote).join(' ')}`;
}

/**
 * Fusiona afinaciones propias importadas sin duplicar las que ya tienen el mismo
 * instrumento, nombre y notas escritas (Spec 019 §2.3).
 */
export function mergeCustomTunings(
  existing: readonly TuningDefinition[],
  incoming: readonly TuningDefinition[]
): MergeCustomTuningsResult {
  const result = [...existing];
  const existingSignatures = new Set(existing.map(dedupeSignature));
  const existingIds = new Set(existing.map((t) => t.id));
  let addedCount = 0;
  let skippedDuplicates = 0;

  for (const item of incoming) {
    if (item.group !== 'custom' && !isCustomTuningId(item.id)) continue;
    const sig = dedupeSignature(item);
    if (existingSignatures.has(sig)) {
      skippedDuplicates++;
      continue;
    }
    const id =
      isCustomTuningId(item.id) && !existingIds.has(item.id)
        ? item.id
        : createCustomTuningId(item.name, existingIds);
    const normalized: TuningDefinition = {
      ...item,
      id,
      description: '',
      group: 'custom',
      requiresDedicatedStrings: false,
    };
    existingSignatures.add(sig);
    existingIds.add(id);
    result.push(normalized);
    addedCount++;
  }

  return { tunings: result, addedCount, skippedDuplicates };
}

export function parseRecentTunings(raw: unknown): RecentTuningsByInstrument {
  if (!raw) return {};
  let data: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.trim().length === 0) return {};
    try {
      data = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {};
  }

  const obj = data as Record<string, unknown>;
  const out: Partial<Record<InstrumentId, readonly string[]>> = {};
  for (const inst of INSTRUMENTS) {
    const val = obj[inst.id];
    if (!Array.isArray(val)) continue;
    const unique: string[] = [];
    for (const entry of val) {
      if (typeof entry === 'string' && entry.length > 0 && !unique.includes(entry)) {
        unique.push(entry);
        if (unique.length >= MAX_RECENT_TUNINGS) break;
      }
    }
    if (unique.length > 0) {
      out[inst.id] = unique;
    }
  }
  return out;
}

export function recordRecentTuning(
  current: RecentTuningsByInstrument,
  instrument: InstrumentId,
  tuningId: string
): RecentTuningsByInstrument {
  const prev = current[instrument] ?? [];
  const next = [tuningId, ...prev.filter((id) => id !== tuningId)].slice(0, MAX_RECENT_TUNINGS);
  return {
    ...current,
    [instrument]: next,
  };
}

export function resolveRecentTunings(
  recents: RecentTuningsByInstrument,
  instrument: InstrumentId,
  customTunings: readonly TuningDefinition[] = []
): TuningDefinition[] {
  const ids = recents[instrument] ?? [];
  const seen = new Set<string>();
  const resolved: TuningDefinition[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const def = findTuning(id, customTunings);
    if (def && def.instrument === instrument) {
      seen.add(id);
      resolved.push(def);
    }
    if (resolved.length >= MAX_RECENT_TUNINGS) break;
  }
  return resolved;
}

export function removeTuningFromRecents(
  recents: RecentTuningsByInstrument,
  tuningId: string
): RecentTuningsByInstrument {
  const out: Partial<Record<InstrumentId, readonly string[]>> = {};
  for (const inst of INSTRUMENTS) {
    const list = recents[inst.id];
    if (!list) continue;
    const filtered = list.filter((id) => id !== tuningId);
    if (filtered.length > 0) {
      out[inst.id] = filtered;
    }
  }
  return out;
}
