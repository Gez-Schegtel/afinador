// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Entrenamiento auditivo (Spec 034). Núcleo 100% puro: niveles, preguntas con un `rng` inyectado,
 * corrección, puntaje de la sesión y la línea de tiempo de notas que toca el motor de tonos.
 */

import { DICTIONARY_ROOTS, findQuality, spellChord } from './chords';
import { harmonizeScale } from './harmony';
import { interval, transpose } from './intervals';
import { findScale, spellScale } from './scales';
import { formatPitchName, pitchClassOf, totalAccidentals, type PitchName } from './spelling';

export type EarExercise = 'intervals' | 'chords' | 'modes';
export type IntervalPlayback = 'ascending' | 'descending' | 'harmonic';
export type ChordPlayback = 'strum' | 'arpeggio';

export interface EarOption {
  readonly id: string;
  readonly label: string;
}

export interface EarPlaybackSettings {
  readonly intervalPlayback: IntervalPlayback;
  readonly chordPlayback: ChordPlayback;
}

/** Una nota de la línea de tiempo: altura MIDI, inicio relativo y duración, en segundos. */
export interface ToneEvent {
  readonly midi: number;
  readonly atSec: number;
  readonly durationSec: number;
}

export interface EarQuestion {
  readonly exercise: EarExercise;
  readonly answerId: string;
  readonly rootPc: number;
  readonly root: PitchName;
  /** Notas escritas de la respuesta (intervalo: las dos; acorde: el acorde; modo: la escala). */
  readonly notes: readonly PitchName[];
  readonly timeline: readonly ToneEvent[];
  /** Nota más grave sola («Tocar la referencia»); solo intervalos y acordes. */
  readonly referenceMidi: number | null;
}

export interface EarOptionScore {
  readonly correct: number;
  readonly total: number;
}

export interface EarScore {
  readonly asked: number;
  readonly correct: number;
  readonly streak: number;
  readonly perOption: Readonly<Record<string, EarOptionScore>>;
}

export const EAR_EXERCISES: readonly EarExercise[] = ['intervals', 'chords', 'modes'];

export const EAR_EXERCISE_LABELS: Readonly<Record<EarExercise, string>> = {
  intervals: 'Intervalos',
  chords: 'Acordes',
  modes: 'Modos',
};

/** Mínimo de opciones de un conjunto personalizado (Spec 034 §2.2). */
export const EAR_MIN_OPTIONS = 2;

interface IntervalDef extends EarOption {
  readonly formula: string;
}

const INTERVAL_DEFS: readonly IntervalDef[] = [
  { id: 'm2', label: '2ª menor', formula: 'b2' },
  { id: 'M2', label: '2ª mayor', formula: '2' },
  { id: 'm3', label: '3ª menor', formula: 'b3' },
  { id: 'M3', label: '3ª mayor', formula: '3' },
  { id: 'P4', label: '4ª justa', formula: '4' },
  { id: 'TT', label: 'Tritono', formula: '#4' },
  { id: 'P5', label: '5ª justa', formula: '5' },
  { id: 'm6', label: '6ª menor', formula: 'b6' },
  { id: 'M6', label: '6ª mayor', formula: '6' },
  { id: 'm7', label: '7ª menor', formula: 'b7' },
  { id: 'M7', label: '7ª mayor', formula: '7' },
  { id: 'P8', label: 'Octava', formula: '8' },
];

const CHORD_OPTIONS: readonly EarOption[] = [
  { id: 'maj', label: 'Mayor' },
  { id: 'min', label: 'Menor' },
  { id: 'dim', label: 'Disminuido' },
  { id: 'aug', label: 'Aumentado' },
  { id: 'maj7', label: 'Séptima mayor (maj7)' },
  { id: '7', label: 'Dominante (7)' },
  { id: 'm7', label: 'Menor séptima (m7)' },
  { id: 'm7b5', label: 'Semidisminuido (m7♭5)' },
  { id: 'dim7', label: 'Disminuido (°7)' },
  { id: 'sus2', label: 'sus2' },
  { id: 'sus4', label: 'sus4' },
];

const MODE_OPTIONS: readonly EarOption[] = [
  { id: 'ionian', label: 'Jónico' },
  { id: 'dorian', label: 'Dórico' },
  { id: 'phrygian', label: 'Frigio' },
  { id: 'lydian', label: 'Lidio' },
  { id: 'mixolydian', label: 'Mixolidio' },
  { id: 'aeolian', label: 'Eólico' },
  { id: 'locrian', label: 'Locrio' },
];

/** Todas las opciones de cada ejercicio, en el orden en que se muestran. */
export const EAR_OPTIONS: Readonly<Record<EarExercise, readonly EarOption[]>> = {
  intervals: INTERVAL_DEFS.map(({ id, label }) => ({ id, label })),
  chords: CHORD_OPTIONS,
  modes: MODE_OPTIONS,
};

/** Niveles acumulativos de Spec 034 §2.2 (cada nivel suma opciones al anterior). */
export const EAR_LEVELS: Readonly<Record<EarExercise, readonly (readonly string[])[]>> = {
  intervals: [
    ['m3', 'M3'],
    ['m3', 'M3', 'P4', 'P5', 'P8'],
    ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'P8'],
    INTERVAL_DEFS.map((d) => d.id),
  ],
  chords: [
    ['maj', 'min'],
    ['maj', 'min', 'dim', 'aug'],
    ['maj', 'min', 'dim', 'aug', 'maj7', '7', 'm7'],
    CHORD_OPTIONS.map((o) => o.id),
  ],
  modes: [
    ['ionian', 'aeolian'],
    ['ionian', 'dorian', 'mixolydian', 'aeolian'],
    ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian'],
    MODE_OPTIONS.map((o) => o.id),
  ],
};

export const EAR_LEVEL_COUNT = 4;

/** Tiempos de la línea de tiempo (s). */
const INTERVAL_GAP_SEC = 0.75;
const INTERVAL_NOTE_SEC = 1.3;
const HARMONIC_SEC = 1.8;
const STRUM_STEP_SEC = 0.03;
const CHORD_SEC = 1.8;
const ARPEGGIO_STEP_SEC = 0.38;
const SCALE_STEP_SEC = 0.34;
const SCALE_NOTE_SEC = 0.5;
const MODE_CHORD_PAUSE_SEC = 0.35;

/** Raíces en registro medio de guitarra: C3 (48) a B3 (59). */
const ROOT_BASE_MIDI = 48;

export function optionLabel(exercise: EarExercise, id: string): string {
  return EAR_OPTIONS[exercise].find((o) => o.id === id)?.label ?? id;
}

/** Opciones válidas del ejercicio, sin repetir y en el orden del catálogo. */
export function sanitizeOptionIds(exercise: EarExercise, ids: readonly string[]): string[] {
  const wanted = new Set(ids);
  return EAR_OPTIONS[exercise].filter((o) => wanted.has(o.id)).map((o) => o.id);
}

function spelledAnswer(exercise: EarExercise, answerId: string, root: PitchName): PitchName[] {
  if (exercise === 'intervals') {
    const def = INTERVAL_DEFS.find((d) => d.id === answerId)!;
    return [root, transpose(root, interval(def.formula))];
  }
  if (exercise === 'chords') return spellChord(root, findQuality(answerId)!);
  return spellScale(root, findScale(answerId)!);
}

/** La ortografía de la raíz con menos alteraciones en la respuesta (D♭–E♭ y no C♯–D♯ si empata, la primera). */
function simplestRoot(exercise: EarExercise, answerId: string, rootPc: number): PitchName {
  let best: PitchName | null = null;
  let bestCost = Infinity;
  for (const r of DICTIONARY_ROOTS) {
    if (pitchClassOf(r) !== rootPc) continue;
    const notes = spelledAnswer(exercise, answerId, r);
    const cost = totalAccidentals(notes) + 10 * notes.filter((n) => Math.abs(n.accidental) >= 2).length;
    if (cost < bestCost) {
      best = r;
      bestCost = cost;
    }
  }
  return best!;
}

function stacked(base: number, semitones: readonly number[]): number[] {
  return semitones.map((s) => base + s);
}

function chordTimeline(midis: readonly number[], playback: ChordPlayback): ToneEvent[] {
  const step = playback === 'strum' ? STRUM_STEP_SEC : ARPEGGIO_STEP_SEC;
  return midis.map((midi, i) => ({ midi, atSec: i * step, durationSec: CHORD_SEC }));
}

/**
 * Arma la pregunta para una respuesta y una clase de altura de la raíz, sin azar. La usa
 * `createQuestion` y sirve para tocar la opción elegida sobre la misma raíz cuando hay un error.
 */
export function buildQuestion(
  exercise: EarExercise,
  answerId: string,
  rootPc: number,
  settings: EarPlaybackSettings
): EarQuestion {
  const root = simplestRoot(exercise, answerId, rootPc);
  const notes = spelledAnswer(exercise, answerId, root);
  const base = ROOT_BASE_MIDI + rootPc;
  let timeline: ToneEvent[];
  let referenceMidi: number | null = base;

  if (exercise === 'intervals') {
    const def = INTERVAL_DEFS.find((d) => d.id === answerId)!;
    const top = base + interval(def.formula).semitones;
    if (settings.intervalPlayback === 'harmonic') {
      timeline = [base, top].map((midi) => ({ midi, atSec: 0, durationSec: HARMONIC_SEC }));
    } else {
      const order = settings.intervalPlayback === 'ascending' ? [base, top] : [top, base];
      timeline = order.map((midi, i) => ({ midi, atSec: i * INTERVAL_GAP_SEC, durationSec: INTERVAL_NOTE_SEC }));
    }
  } else if (exercise === 'chords') {
    const quality = findQuality(answerId)!;
    timeline = chordTimeline(stacked(base, quality.intervals.map((iv) => iv.semitones)), settings.chordPlayback);
  } else {
    const scale = findScale(answerId)!;
    const scaleMidis = [...stacked(base, scale.intervals), base + 12];
    timeline = scaleMidis.map((midi, i) => ({ midi, atSec: i * SCALE_STEP_SEC, durationSec: SCALE_NOTE_SEC }));
    const tonicChord = harmonizeScale(root, scale, 3)[0]!;
    const chordStart = scaleMidis.length * SCALE_STEP_SEC + MODE_CHORD_PAUSE_SEC;
    const chordMidis = stacked(base, tonicChord.quality!.intervals.map((iv) => iv.semitones));
    timeline.push(...chordTimeline(chordMidis, 'strum').map((e) => ({ ...e, atSec: e.atSec + chordStart })));
    referenceMidi = null;
  }

  return { exercise, answerId, rootPc, root, notes, timeline, referenceMidi };
}

/**
 * Pregunta al azar entre `optionIds` (respuesta y raíz con `rng`, que devuelve `[0, 1)`). Si se
 * pasa la pregunta anterior, no repite la misma respuesta sobre la misma raíz.
 */
export function createQuestion(
  exercise: EarExercise,
  optionIds: readonly string[],
  settings: EarPlaybackSettings,
  rng: () => number,
  previous?: Pick<EarQuestion, 'answerId' | 'rootPc'> | null
): EarQuestion {
  const ids = sanitizeOptionIds(exercise, optionIds);
  if (ids.length === 0) throw new Error('Sin opciones para la pregunta');
  const pick = (n: number) => Math.min(n - 1, Math.floor(rng() * n));
  const answerId = ids[pick(ids.length)]!;
  let rootPc = pick(12);
  if (previous && previous.answerId === answerId && previous.rootPc === rootPc) {
    rootPc = (rootPc + 1 + pick(11)) % 12;
  }
  return buildQuestion(exercise, answerId, rootPc, settings);
}

export function checkAnswer(question: Pick<EarQuestion, 'answerId'>, choiceId: string): boolean {
  return question.answerId === choiceId;
}

/** «3ª mayor · C–E». */
export function answerText(question: EarQuestion): string {
  return `${optionLabel(question.exercise, question.answerId)} · ${question.notes.map(formatPitchName).join('–')}`;
}

export const EMPTY_EAR_SCORE: EarScore = { asked: 0, correct: 0, streak: 0, perOption: {} };

/** Suma una pregunta resuelta al puntaje (cuenta una sola vez por pregunta, Spec 034 §2.4). */
export function recordAnswer(score: EarScore, answerId: string, correct: boolean): EarScore {
  const prev = score.perOption[answerId] ?? { correct: 0, total: 0 };
  return {
    asked: score.asked + 1,
    correct: score.correct + (correct ? 1 : 0),
    streak: correct ? score.streak + 1 : 0,
    perOption: {
      ...score.perOption,
      [answerId]: { correct: prev.correct + (correct ? 1 : 0), total: prev.total + 1 },
    },
  };
}
