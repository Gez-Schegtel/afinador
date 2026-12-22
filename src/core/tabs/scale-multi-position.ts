// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Ejercicios de escala que abarcan varias posiciones del mástil (Spec 049): encadenadas, una tras otra,
 * relativas enlazadas y diagonal. Módulo puro: arma los tramos; `scale-generator.ts` los escribe.
 */

import { relativeScales } from '../music/harmony';
import { findScale, type ScaleDefinition } from '../music/scales';
import { formatPitchName, mod12, pitchClassOf, type PitchName } from '../music/spelling';
import type { ScoreDocument } from './model';
import type { MelodicPatternId } from './scale-exercise-options';
import { isFingeringSystemAvailable, type FingeringSystem, type FrettedScaleNote, type ScalePosition } from './scale-fingering';
import { applyMelodicPattern, buildDiagonal3npsSequence, buildNeckTourSequence } from './scale-sequences';

/** Cómo se unen las posiciones elegidas. */
export type PositionJoin = 'chained' | 'one-by-one' | 'relatives' | 'diagonal';

export const POSITION_JOIN_LABELS: Readonly<Record<PositionJoin, string>> = {
  chained: 'Encadenadas',
  'one-by-one': 'Una tras otra',
  relatives: 'Relativas enlazadas',
  diagonal: 'Diagonal (3NPS)',
};

/** Una de las dos tónicas de un par de relativas: `A menor` o `C mayor`. */
export interface TonalCenter {
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly label: string;
}

/** Parte del ejercicio que empieza en un compás nuevo. */
export interface ExerciseSegment {
  readonly notes: readonly FrettedScaleNote[];
  /** Rótulo sobre la partitura («Pos. 4 · C mayor»). */
  readonly label?: string;
  /** Notas entre las que se busca la tónica de cierre, si la frase no termina en ella. */
  readonly fretted: readonly FrettedScaleNote[];
  /** En las relativas, la tónica en la que descansa el tramo. */
  readonly center?: TonalCenter;
}

/** Pares mayor–menor con exactamente las mismas notas. */
const RELATIVE_PARTNER: Readonly<Record<string, string>> = {
  aeolian: 'ionian',
  ionian: 'aeolian',
  'pentatonic-minor': 'pentatonic-major',
  'pentatonic-major': 'pentatonic-minor',
  'blues-minor': 'blues-major',
  'blues-major': 'blues-minor',
};
const MINOR_SCALE_IDS: ReadonlySet<string> = new Set(['aeolian', 'pentatonic-minor', 'blues-minor']);

function tonalCenter(root: PitchName, scale: ScaleDefinition): TonalCenter {
  return { root, scale, label: `${formatPitchName(root)} ${MINOR_SCALE_IDS.has(scale.id) ? 'menor' : 'mayor'}` };
}

/** La escala elegida y su relativa mayor o menor, o `null` si no tiene un par con las mismas notas. */
export function relativePair(
  root: PitchName,
  scale: ScaleDefinition
): readonly [TonalCenter, TonalCenter] | null {
  const partnerId = RELATIVE_PARTNER[scale.id];
  const partnerScale = partnerId ? findScale(partnerId) : undefined;
  const entry = partnerScale && relativeScales(root, scale)?.entries.find((e) => e.scaleId === partnerId);
  if (!partnerScale || !entry) return null;
  return [tonalCenter(root, scale), tonalCenter(entry.root, partnerScale)];
}

/** Uniones que se pueden ofrecer con esta escala y digitación. La diagonal abarca siempre todo el mástil. */
export function availableJoins(
  root: PitchName,
  scale: ScaleDefinition,
  system: FingeringSystem,
  wholeNeck: boolean
): PositionJoin[] {
  return [
    'chained',
    'one-by-one',
    // En sweep cada posición es una inversión del arpegio, no la escala.
    ...(system !== 'sweep' && relativePair(root, scale) ? (['relatives'] as const) : []),
    ...(wholeNeck && isFingeringSystemAvailable('3nps', scale) ? (['diagonal'] as const) : []),
  ];
}

/**
 * Relativas enlazadas: cada posición sube desde su tónica más grave hasta la nota más aguda y vuelve,
 * alternando la escala elegida y su relativa. Si a una posición le falta la tónica que le toca, usa la otra.
 */
export function buildRelativeSegments(
  positions: readonly ScalePosition[],
  pair: readonly [TonalCenter, TonalCenter]
): ExerciseSegment[] {
  const out: ExerciseSegment[] = [];
  let next = 0;
  for (const pos of positions) {
    const lowestTonic = (which: number) =>
      pos.notes.findIndex((n) => mod12(n.midi) === pitchClassOf(pair[which]!.root));
    let which = next;
    if (lowestTonic(which) < 0) which = 1 - which;
    const from = lowestTonic(which);
    if (from < 0) continue;
    const up = pos.notes.slice(from);
    const center = pair[which]!;
    out.push({
      notes: [...up, ...up.slice(0, -1).reverse()],
      label: `Pos. ${pos.index} · ${center.label}`,
      fretted: pos.notes,
      center,
    });
    next = 1 - which;
  }
  return out;
}

export interface JoinedSegmentsRequest {
  readonly join: PositionJoin;
  /** Posiciones elegidas, de la cejuela al puente. */
  readonly positions: readonly ScalePosition[];
  readonly tuning: Parameters<typeof buildDiagonal3npsSequence>[0]['tuning'];
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly maxFret?: number;
  /** Patrón que se repite en cada posición con «Una tras otra». */
  readonly pattern: MelodicPatternId;
  readonly fromRoot: boolean;
  readonly repeatTurn: boolean;
}

/** Tramos de un ejercicio de varias posiciones. Una unión que no se puede usar pasa a «Encadenadas». */
export function buildJoinedSegments(req: JoinedSegmentsRequest): ExerciseSegment[] {
  const { join, positions, root, scale, fromRoot } = req;

  if (join === 'one-by-one') {
    return positions.map((pos) => ({
      notes: applyMelodicPattern(pos.notes, req.pattern, fromRoot, req.repeatTurn),
      label: `Pos. ${pos.index} · trastes ${pos.minFret}–${pos.maxFret}`,
      fretted: pos.notes,
    }));
  }

  if (join === 'relatives') {
    const pair = relativePair(root, scale);
    if (pair) return buildRelativeSegments(positions, pair);
  }

  if (join === 'diagonal' && isFingeringSystemAvailable('3nps', scale)) {
    const up = buildDiagonal3npsSequence({ tuning: req.tuning, root, scale, maxFret: req.maxFret }, fromRoot);
    const notes = [...up, ...up.slice(0, -1).reverse()];
    return [{ notes, fretted: notes }];
  }

  const notes = buildNeckTourSequence(positions, fromRoot);
  return [{ notes, fretted: notes }];
}

/** Notas que toca el instrumento y duración del ejercicio completo a su tempo. */
export function exerciseLength(doc: ScoreDocument): { readonly notes: number; readonly seconds: number } {
  const beats = (doc.tracks[0]?.bars ?? []).flatMap((bar) => bar.voices[0]?.beats ?? []);
  const bpm = doc.masterBars[0]?.tempoChanges[0]?.bpm ?? 120;
  const quarters = doc.masterBars.reduce(
    (sum, { timeSignature: t }) => sum + (t.numerator * 4) / t.denominator,
    0
  );
  return { notes: beats.filter((b) => !b.isRest).length, seconds: (quarters * 60) / bpm };
}

/** `29` → `0:29`; `125` → `2:05`. */
export function formatExerciseSeconds(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
