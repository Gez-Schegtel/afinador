// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lógica pura de asignación de cuerdas/trastes, sugerencia y lectura de afinaciones
 * al importar archivos MIDI (Spec 031). Cero React/DOM (`GEMINI.md §2.4`).
 */

import { parseSpelledNote, spelledToMidi, type Accidental, type SpelledNote } from '../../music/spelling';
import {
  TUNINGS,
  getInstrument,
  standardTuningFor,
  tuningMidis,
  type InstrumentFamily,
  type InstrumentId,
  type TuningDefinition,
} from '../../music/tunings';

export {
  formatBarList,
  formatMidiImportReport,
  formatMidiImportTrackLines,
  formatMidiPitchLabel,
  type FormattedMidiImportReport,
  type MidiFileInspection,
  type MidiImportOptions,
  type MidiImportReport,
  type MidiImportTrackReport,
  type MidiTrackInspection,
  type MidiTrackTuningOverride,
  type MidiTuningSource,
  type TrackFamilyLike,
} from './midi-import-report';

export const DEFAULT_MIDI_MAX_FRET = 24;
export const ENDUREND_TUNING_PREFIX = 'endurend:tuning=';

const COMMON_TUNING_IDS: Readonly<Record<InstrumentFamily, readonly string[]>> = {
  guitar: [
    'guitar6-standard',
    'guitar6-half-down',
    'guitar6-drop-d',
    'guitar6-drop-c-sharp',
    'guitar6-drop-c',
    'guitar7-standard',
    'guitar7-half-down',
    'guitar7-drop-a',
    'guitar8-standard',
    'guitar8-drop-e',
  ],
  bass: [
    'bass4-standard',
    'bass4-half-down',
    'bass4-drop-d',
    'bass4-drop-c',
    'bass5-standard',
    'bass5-half-down',
    'bass5-drop-a',
  ],
};

const ASCII_ACCIDENTAL: Readonly<Record<Accidental, string>> = {
  [-2]: 'bb',
  [-1]: 'b',
  [0]: '',
  [1]: '#',
  [2]: '##',
};

/** Serializa una afinación para meta-evento `FF 01` usando ASCII compatible con cualquier DAW. */
export function formatEndurendTuningText(notes: readonly SpelledNote[]): string {
  const tokens = notes.map((n) => `${n.letter}${ASCII_ACCIDENTAL[n.accidental]}${n.octave}`);
  return `${ENDUREND_TUNING_PREFIX}${tokens.join(' ')}`;
}

/** Parsea `endurend:tuning=…`; devuelve `null` si el texto no corresponde o está mal formado. */
export function parseEndurendTuningText(text: string): SpelledNote[] | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith(ENDUREND_TUNING_PREFIX)) return null;
  const body = trimmed.slice(ENDUREND_TUNING_PREFIX.length).trim();
  if (!body) return null;
  const tokens = body.split(/\s+/);
  if (tokens.length < 4 || tokens.length > 8) return null;

  const notes: SpelledNote[] = [];
  for (const tok of tokens) {
    try {
      const note = parseSpelledNote(tok);
      const midi = spelledToMidi(note);
      if (note.octave < 0 || note.octave > 6 || midi < 12 || midi > 108) {
        return null;
      }
      notes.push(note);
    } catch {
      return null;
    }
  }
  return notes;
}

function defaultFamilyInstrument(family: InstrumentFamily): InstrumentId {
  return family === 'bass' ? 'bass4' : 'guitar6';
}

function minTuningMidi(t: TuningDefinition): number {
  return Math.min(...tuningMidis(t));
}

/**
 * Elige la afinación más común de la familia que cubre `lowestMidi` sin tener que subir
 * la nota de octava (Spec 031 §2.1 y §3).
 */
export function suggestTuning(
  lowestMidi: number | null,
  family: InstrumentFamily,
  catalog: readonly TuningDefinition[] = TUNINGS
): TuningDefinition {
  const familyTunings = catalog.filter((t) => getInstrument(t.instrument).family === family);
  const fallbackStandard =
    familyTunings.find((t) => t.id === `${defaultFamilyInstrument(family)}-standard`) ??
    familyTunings[0] ??
    standardTuningFor(defaultFamilyInstrument(family));

  if (lowestMidi === null || !Number.isFinite(lowestMidi)) {
    return fallbackStandard;
  }

  for (const id of COMMON_TUNING_IDS[family]) {
    const candidate = familyTunings.find((t) => t.id === id);
    if (candidate && minTuningMidi(candidate) <= lowestMidi) {
      return candidate;
    }
  }

  const otherMatches = familyTunings
    .filter((t) => minTuningMidi(t) <= lowestMidi)
    .sort((a, b) => {
      const diffMin = minTuningMidi(b) - minTuningMidi(a);
      if (diffMin !== 0) return diffMin;
      return a.notes.length - b.notes.length;
    });

  return otherMatches[0] ?? fallbackStandard;
}

/** Busca una afinación del catálogo (o propia) con las mismas alturas MIDI en esa familia. */
export function findMatchingCatalogTuning(
  notes: readonly SpelledNote[],
  family: InstrumentFamily,
  catalog: readonly TuningDefinition[] = TUNINGS
): TuningDefinition | undefined {
  const targetMidis = notes.map(spelledToMidi);
  return catalog.find((t) => {
    if (getInstrument(t.instrument).family !== family) return false;
    if (t.notes.length !== targetMidis.length) return false;
    return t.notes.every((n, idx) => spelledToMidi(n) === targetMidis[idx]);
  });
}

/** Nombre legible de la afinación para informes y etiquetas. */
export function formatTuningDisplayName(tuning: TuningDefinition): string {
  if (tuning.instrument === 'guitar6' || tuning.instrument === 'bass4') {
    return tuning.name;
  }
  return `${getInstrument(tuning.instrument).label} · ${tuning.name}`;
}

export interface FrettingInputNote {
  readonly midi: number;
}

export interface FrettingInputBeat {
  readonly barNumber: number;
  readonly notes: readonly FrettingInputNote[];
}

export interface AssignFretsOptions {
  readonly maxFret?: number;
}

export interface AssignedNote {
  readonly stringIndex: number;
  readonly fret: number;
  readonly midi: number;
  readonly originalMidi: number;
  readonly octaveShifted: boolean;
}

export interface FrettingBeatResult {
  readonly notes: readonly AssignedNote[];
}

export interface FrettingReport {
  readonly octaveShiftedCount: number;
  readonly octaveShiftedBars: readonly number[];
  readonly droppedCount: number;
  readonly droppedBars: readonly number[];
}

export interface AssignFretsResult {
  readonly beats: readonly FrettingBeatResult[];
  readonly report: FrettingReport;
}

interface PlacedCandidate {
  readonly orderIndex: number;
  readonly stringIndex: number;
  readonly fret: number;
  readonly midi: number;
  readonly originalMidi: number;
  readonly octaveShifted: boolean;
}

function fitMidiToRange(originalMidi: number, minMidi: number, maxMidi: number): number {
  let m = originalMidi;
  while (m < minMidi) m += 12;
  while (m > maxMidi) m -= 12;
  if (m < minMidi || m > maxMidi) {
    m = Math.max(minMidi, Math.min(maxMidi, m));
  }
  return m;
}

function selectNotesForStringCap<T extends { readonly midi: number }>(
  notes: readonly T[],
  maxCount: number
): { readonly kept: T[]; readonly dropped: number } {
  if (notes.length <= maxCount) {
    return { kept: [...notes], dropped: 0 };
  }
  const sorted = [...notes].sort((a, b) => a.midi - b.midi);
  if (maxCount <= 1) {
    return { kept: [sorted[0]!], dropped: sorted.length - 1 };
  }
  const highCount = maxCount - 1;
  const kept = [sorted[0]!, ...sorted.slice(sorted.length - highCount)];
  return { kept, dropped: sorted.length - kept.length };
}

function scorePlacement(
  placed: readonly PlacedCandidate[],
  tuningMidisList: readonly number[],
  handPos: number | null,
  prevSingleString: number | null
): number {
  const fretted = placed.filter((p) => p.fret > 0);
  let spanCost = 0;
  let minF = 0;
  let maxF = 0;
  if (fretted.length > 0) {
    minF = Math.min(...fretted.map((p) => p.fret));
    maxF = Math.max(...fretted.map((p) => p.fret));
    const span = maxF - minF;
    spanCost = span > 4 ? 1000 + (span - 4) * 200 : span * 2.5;
  }

  let chordCost = 0;
  if (placed.length >= 2) {
    const byString = [...placed].sort((a, b) => a.stringIndex - b.stringIndex);
    for (let i = 1; i < byString.length; i++) {
      const gap = byString[i]!.stringIndex - byString[i - 1]!.stringIndex - 1;
      if (gap > 0) chordCost += gap * 12;
    }
    for (let i = 0; i < byString.length; i++) {
      for (let j = i + 1; j < byString.length; j++) {
        const lowStr = byString[i]!;
        const highStr = byString[j]!;
        if (
          tuningMidisList[lowStr.stringIndex]! < tuningMidisList[highStr.stringIndex]! &&
          lowStr.midi > highStr.midi
        ) {
          chordCost += 25;
        }
      }
    }
  }

  let continuityCost = 0;
  if (handPos !== null) {
    if (fretted.length > 0) {
      const center = (minF + maxF) / 2;
      continuityCost = Math.abs(center - handPos) * 6;
    } else if (handPos > 4) {
      continuityCost = (handPos - 4) * 3;
    }
  }
  if (placed.length === 1 && prevSingleString !== null) {
    continuityCost += Math.abs(placed[0]!.stringIndex - prevSingleString) * 2;
  }

  const totalFret = placed.reduce((acc, p) => acc + p.fret, 0);
  const openCount = placed.length - fretted.length;
  const comfortCost = (totalFret / placed.length) * 1.5 - openCount * 0.8;

  return spanCost + chordCost + continuityCost + comfortCost;
}

interface PreparedBeatNote {
  readonly orderIndex: number;
  readonly midi: number;
  readonly originalMidi: number;
  readonly octaveShifted: boolean;
  readonly candidates: readonly { readonly stringIndex: number; readonly fret: number }[];
}

function searchBestPlacement(
  items: readonly PreparedBeatNote[],
  tuningMidisList: readonly number[],
  handPos: number | null,
  prevSingleString: number | null
): PlacedCandidate[] | null {
  if (items.length === 0) return [];
  const ordered = [...items].sort((a, b) => a.candidates.length - b.candidates.length);
  const usedStrings = new Set<number>();
  const current: PlacedCandidate[] = [];
  let bestScore = Infinity;
  let best: PlacedCandidate[] | null = null;

  const dfs = (idx: number) => {
    if (idx === ordered.length) {
      const cost = scorePlacement(current, tuningMidisList, handPos, prevSingleString);
      if (cost < bestScore) {
        bestScore = cost;
        best = [...current];
      }
      return;
    }
    const item = ordered[idx]!;
    for (const cand of item.candidates) {
      if (usedStrings.has(cand.stringIndex)) continue;
      usedStrings.add(cand.stringIndex);
      current.push({
        orderIndex: item.orderIndex,
        stringIndex: cand.stringIndex,
        fret: cand.fret,
        midi: item.midi,
        originalMidi: item.originalMidi,
        octaveShifted: item.octaveShifted,
      });
      dfs(idx + 1);
      current.pop();
      usedStrings.delete(cand.stringIndex);
    }
  };

  dfs(0);
  return best;
}

function searchMaxCompatibleSubset(
  items: readonly PreparedBeatNote[],
  tuningMidisList: readonly number[],
  handPos: number | null,
  prevSingleString: number | null
): PlacedCandidate[] {
  const usedStrings = new Set<number>();
  const current: PlacedCandidate[] = [];
  let bestCount = 0;
  let bestScore = Infinity;
  let best: PlacedCandidate[] = [];

  const dfs = (idx: number) => {
    const remaining = items.length - idx;
    if (current.length + remaining < bestCount) return;

    if (idx === items.length) {
      if (current.length === 0) return;
      const cost = scorePlacement(current, tuningMidisList, handPos, prevSingleString);
      if (current.length > bestCount || (current.length === bestCount && cost < bestScore)) {
        bestCount = current.length;
        bestScore = cost;
        best = [...current];
      }
      return;
    }

    const item = items[idx]!;
    for (const cand of item.candidates) {
      if (usedStrings.has(cand.stringIndex)) continue;
      usedStrings.add(cand.stringIndex);
      current.push({
        orderIndex: item.orderIndex,
        stringIndex: cand.stringIndex,
        fret: cand.fret,
        midi: item.midi,
        originalMidi: item.originalMidi,
        octaveShifted: item.octaveShifted,
      });
      dfs(idx + 1);
      current.pop();
      usedStrings.delete(cand.stringIndex);
    }
    dfs(idx + 1);
  };

  dfs(0);
  return best;
}

/**
 * Asigna cuerda y traste óptimos a cada tiempo de una pista respetando la afinación,
 * la apertura de mano (<= 4 trastes cuando existe), la continuidad entre tiempos y el tope
 * de trastes, desplazando de octava u omitiendo notas excedentes cuando hace falta.
 */
export function assignFrets(
  beats: readonly FrettingInputBeat[],
  tuningMidisList: readonly number[],
  options: AssignFretsOptions = {}
): AssignFretsResult {
  const maxFret = options.maxFret ?? DEFAULT_MIDI_MAX_FRET;
  const stringCount = tuningMidisList.length;

  if (stringCount === 0) {
    return {
      beats: beats.map((b) => ({
        notes: b.notes.map((n) => ({
          stringIndex: 0,
          fret: 0,
          midi: n.midi,
          originalMidi: n.midi,
          octaveShifted: false,
        })),
      })),
      report: { octaveShiftedCount: 0, octaveShiftedBars: [], droppedCount: 0, droppedBars: [] },
    };
  }

  const minMidi = Math.min(...tuningMidisList);
  const maxMidi = Math.max(...tuningMidisList) + maxFret;
  let handPos: number | null = null;
  let prevSingleString: number | null = null;

  let octaveShiftedCount = 0;
  const octaveShiftedBars: number[] = [];
  const octaveBarsSeen = new Set<number>();
  let droppedCount = 0;
  const droppedBars: number[] = [];
  const droppedBarsSeen = new Set<number>();

  const recordBar = (list: number[], seen: Set<number>, barNumber: number) => {
    if (!seen.has(barNumber)) {
      seen.add(barNumber);
      list.push(barNumber);
    }
  };

  const results: FrettingBeatResult[] = [];

  for (const beat of beats) {
    if (beat.notes.length === 0) {
      results.push({ notes: [] });
      continue;
    }

    const { kept, dropped: capDropped } = selectNotesForStringCap(beat.notes, stringCount);
    if (capDropped > 0) {
      droppedCount += capDropped;
      recordBar(droppedBars, droppedBarsSeen, beat.barNumber);
    }

    const prepared: PreparedBeatNote[] = kept.map((n, orderIndex) => {
      const fittedMidi = fitMidiToRange(n.midi, minMidi, maxMidi);
      const octaveShifted = fittedMidi !== n.midi;
      if (octaveShifted) {
        octaveShiftedCount++;
        recordBar(octaveShiftedBars, octaveBarsSeen, beat.barNumber);
      }
      const candidates: { stringIndex: number; fret: number }[] = [];
      for (let si = 0; si < stringCount; si++) {
        const fret = fittedMidi - tuningMidisList[si]!;
        if (fret >= 0 && fret <= maxFret) {
          candidates.push({ stringIndex: si, fret });
        }
      }
      return { orderIndex, midi: fittedMidi, originalMidi: n.midi, octaveShifted, candidates };
    });

    const reachable = prepared.filter((p) => p.candidates.length > 0);
    if (prepared.length - reachable.length > 0) {
      droppedCount += prepared.length - reachable.length;
      recordBar(droppedBars, droppedBarsSeen, beat.barNumber);
    }

    let placed = searchBestPlacement(reachable, tuningMidisList, handPos, prevSingleString);
    if (!placed) {
      placed = searchMaxCompatibleSubset(reachable, tuningMidisList, handPos, prevSingleString);
      if (reachable.length - placed.length > 0) {
        droppedCount += reachable.length - placed.length;
        recordBar(droppedBars, droppedBarsSeen, beat.barNumber);
      }
    }

    const fretted = placed.filter((p) => p.fret > 0);
    if (fretted.length > 0) {
      handPos = (Math.min(...fretted.map((p) => p.fret)) + Math.max(...fretted.map((p) => p.fret))) / 2;
    } else if (placed.length > 0) {
      handPos = handPos === null ? 0 : handPos <= 4 ? Math.min(handPos, 2) : handPos;
    }
    prevSingleString = placed.length === 1 ? placed[0]!.stringIndex : null;

    results.push({
      notes: [...placed]
        .sort((a, b) => a.stringIndex - b.stringIndex)
        .map((p) => ({
          stringIndex: p.stringIndex,
          fret: p.fret,
          midi: p.midi,
          originalMidi: p.originalMidi,
          octaveShifted: p.octaveShifted,
        })),
    });
  }

  return {
    beats: results,
    report: { octaveShiftedCount, octaveShiftedBars, droppedCount, droppedBars },
  };
}
