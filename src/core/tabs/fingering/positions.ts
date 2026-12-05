// SPDX-License-Identifier: GPL-3.0-or-later
import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../../music/spelling';
import type { ScaleDefinition } from '../../music/scales';
import { buildBoxAt, listBoxPositions } from './caged';
import {
  buildPcLookup,
  defaultMaxFretForTuning,
  isFingeringSystemAvailable,
  positionBounds,
} from './fretboard-map';
import { listNpsPositions } from './nps';
import { listSingleStringPositions } from './single-string';
import { withStartRoots } from './start-root';
import { listSweepPositions } from './sweep';
import { listTwoOctavesPositions } from './two-octaves';
import type { FingeringRequest, FingeringSystem, FrettedScaleNote, ScalePosition } from './types';

/**
 * Todas las posiciones disponibles del sistema elegido a lo largo del mástil, ordenadas desde la
 * cejuela y sin duplicados (Spec 015 §2.2–§2.3).
 */
export function listScalePositions(req: Omit<FingeringRequest, 'position'>): ScalePosition[] {
  if (req.tuning.length === 0) return [];
  const maxFret = req.maxFret ?? defaultMaxFretForTuning(req.tuning);

  switch (req.system) {
    case '3nps':
      return withStartRoots(
        listNpsPositions(req.tuning, req.root, req.scale, maxFret),
        req.tuning.length
      );
    case 'two-octaves':
      return withStartRoots(
        listTwoOctavesPositions(req.tuning, req.root, req.scale, maxFret),
        req.tuning.length
      );
    case 'single-string':
      return listSingleStringPositions(
        req.tuning,
        req.root,
        req.scale,
        req.stringIndex ?? 0,
        maxFret
      );
    case 'sweep':
      return listSweepPositions(req.tuning, req.root, req.scale, req.sweepStrings, maxFret);
    case 'caged':
    default:
      return withStartRoots(
        listBoxPositions(req.tuning, req.root, req.scale, maxFret),
        req.tuning.length
      );
  }
}

/**
 * Cantidad de posiciones que ofrece cada sistema para la escala. Con `context` calcula las
 * posiciones reales sobre el mástil elegido; sin `context`, devuelve la referencia base.
 */
export function fingeringPositionCount(
  system: FingeringSystem,
  scale: ScaleDefinition,
  context?: {
    tuning: readonly SpelledNote[];
    root: PitchName;
    sweepStrings?: 3 | 4 | 5;
    maxFret?: number;
  }
): number {
  if (context) {
    const count = listScalePositions({ ...context, scale, system }).length;
    if (system === '3nps' && !isFingeringSystemAvailable('3nps', scale)) return 0;
    return Math.max(1, count);
  }
  switch (system) {
    case '3nps': {
      const n = scale.intervals.length;
      return n >= 5 && n <= 8 ? n : 5;
    }
    case 'sweep':
      return 4;
    case 'single-string':
      return 1;
    default:
      return 5;
  }
}

/** Calcula la secuencia ascendente determinística de notas digitadas sobre el mástil. */
export function computeScaleFingering(req: FingeringRequest): FrettedScaleNote[] {
  const positions = listScalePositions(req);
  if (positions.length === 0) return [];
  const idx = Math.max(0, Math.min(positions.length - 1, (req.position ?? 1) - 1));
  return [...positions[idx]!.notes];
}

/**
 * Migra una posición guardada con la numeración anterior (1..5 cajas fijas / 1..N grados) a la
 * nueva posición ordenada por traste que contiene su traste inicial (Spec 015 §2.6).
 */
export function migrateLegacyPosition(
  req: Omit<FingeringRequest, 'position'>,
  legacyPosition: number
): number {
  const positions = listScalePositions(req);
  if (positions.length === 0 || !Number.isFinite(legacyPosition) || legacyPosition < 1) return 1;
  if (req.system === 'sweep' || req.system === 'single-string') {
    return Math.max(1, Math.min(positions.length, Math.trunc(legacyPosition)));
  }

  let legacyStart: number | null = null;
  if (req.system === 'caged' && legacyPosition <= 5 && req.tuning.length > 0) {
    const rootPc = pitchClassOf(req.root);
    const lowOpen = spelledToMidi(req.tuning[0]!);
    const firstRootFret = mod12(rootPc - mod12(lowOpen));
    const clamped = Math.max(1, Math.min(5, Math.trunc(legacyPosition)));
    const anchors = [
      Math.max(0, firstRootFret - 1),
      firstRootFret + 2,
      firstRootFret + 4,
      firstRootFret + 7,
      firstRootFret + 9,
    ];
    let windowStart = anchors[clamped - 1] ?? firstRootFret;
    if (windowStart > 11) windowStart = Math.max(0, windowStart - 12);
    const boxNotes = buildBoxAt(req.tuning, windowStart, 15, buildPcLookup(req.root, req.scale));
    legacyStart = boxNotes.length > 0 ? positionBounds(boxNotes).minFret : windowStart;
  } else if (
    req.system === '3nps' &&
    isFingeringSystemAvailable('3nps', req.scale) &&
    req.tuning.length > 0
  ) {
    const n = req.scale.intervals.length;
    if (legacyPosition <= n) {
      const sortedIntervals = [...req.scale.intervals].map(mod12).sort((a, b) => a - b);
      const startDegIdx = ((Math.trunc(legacyPosition) - 1) % n + n) % n;
      const startInterval = sortedIntervals[startDegIdx]!;
      const targetStartPc = mod12(pitchClassOf(req.root) + startInterval);
      const open0 = spelledToMidi(req.tuning[0]!);
      let startFret = mod12(targetStartPc - mod12(open0));
      if (startFret === 0 && startInterval > 0) startFret = 12;
      legacyStart = startFret;
    }
  } else if (req.system === 'two-octaves' && legacyPosition <= 5) {
    legacyStart = Math.min(12, Math.max(1, (Math.trunc(legacyPosition) - 1) * 3 + 2));
  }

  if (legacyStart === null) return 1;

  const candidates = positions.filter((p) => legacyStart >= p.minFret && legacyStart <= p.maxFret);
  if (candidates.length === 0) return 1;
  candidates.sort(
    (a, b) => Math.abs(a.minFret - legacyStart!) - Math.abs(b.minFret - legacyStart!) || a.index - b.index
  );
  return candidates[0]!.index;
}
