// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generador procedimental determinístico de ejercicios de escalas, modos y arpegios en
 * formato `ScoreDocument` (Spec 010). Usa aritmética exacta PPQ = 960 y cero IA.
 */

import { keySignatureForScale } from '../music/key-signature';
import { mod12, pitchClassOf, spelledToMidi } from '../music/spelling';
import { rational } from './rhythm';
import type { ScoreBar, ScoreDocument, ScoreTrack, TrackFamily } from './model';
import {
  computeScaleFingering,
  isFingeringSystemAvailable,
  listScalePositions,
} from './scale-fingering';
import { buildJoinedSegments, type ExerciseSegment } from './scale-multi-position';
import { buildPhraseBars } from './scale-phrase';
import type { ScaleBackingMode, ScaleExerciseOptions } from './scale-exercise-options';
import {
  swingFeelFor,
  buildDroneTrack,
  buildDroneTrackForBars,
  buildProgressionTrack,
  applyChromaticSpelling,
  buildDrumTrack,
} from './scale-backing';
import {
  applyMelodicPattern,
  buildNeckTourSequence,
  buildDiagonal3npsSequence,
  closingRootFor,
} from './scale-sequences';

export {
  MELODIC_PATTERN_LABELS,
  SCALE_RHYTHM_LABELS,
  SCALE_ARTICULATION_LABELS,
  DRUM_BACKING_LABELS,
  SCALE_BACKING_LABELS,
} from './scale-exercise-options';
export type {
  MelodicPatternId,
  ScaleRhythmFigure,
  ScaleArticulation,
  DrumBackingStyle,
  ScaleBackingMode,
  ScaleExerciseOptions,
} from './scale-exercise-options';
export {
  applyMelodicPattern,
  buildNeckTourSegments,
  buildNeckTourSequence,
  buildDiagonal3npsSequence,
  economyPickStrokes,
} from './scale-sequences';
export type { NeckTourSegment } from './scale-sequences';
export { swingFeelFor, buildPadTrackFromChords, buildDroneTrackForBars } from './scale-backing';
export type { PadChordInput } from './scale-backing';
export { buildGallopBeatGroup, generateCustomExercise } from './custom-exercise';
export type { CustomNoteSpec, CustomBeatSpec, CustomBarSpec, CustomExerciseOptions } from './custom-exercise';

/** Genera un `ScoreDocument` rítmicamente exacto (`PPQ = 960`) listo para Práctica o Edición. */
export function generateScaleExercise(options: ScaleExerciseOptions): ScoreDocument {
  const family: TrackFamily =
    options.instrumentFamily ??
    (options.tuning.length > 0 && spelledToMidi(options.tuning[0]!) <= 31 ? 'bass' : 'guitar');

  const isJoined = !options.sequence && options.join !== undefined;
  const isTour = !options.sequence && !isJoined && options.pattern === 'neck-tour';
  const useDiagonal = isTour && Boolean(options.diagonal3nps) && isFingeringSystemAvailable('3nps', options.scale);
  // En sweep la forma (y su inversión) es la unidad: no se recorta de tónica a tónica.
  const fromRoot = options.system === 'sweep' ? false : (options.fromRoot ?? true);
  const fingering = {
    tuning: options.tuning,
    root: options.root,
    scale: options.scale,
    system: options.system,
    maxFret: options.maxFret,
    stringIndex: options.stringIndex,
    sweepStrings: options.sweepStrings,
  };

  let segments: ExerciseSegment[];
  if (options.sequence) {
    segments = [{ notes: options.sequence, fretted: options.sequence }];
  } else if (isJoined) {
    const all = listScalePositions(fingering);
    const chosen = options.positions ? all.filter((p) => options.positions!.includes(p.index)) : all;
    segments = buildJoinedSegments({
      join: options.join!,
      positions: chosen.length > 0 ? chosen : all.slice(0, 1),
      tuning: options.tuning,
      root: options.root,
      scale: options.scale,
      maxFret: options.maxFret,
      pattern: options.pattern,
      fromRoot,
      repeatTurn: options.repeatTurn ?? true,
    });
  } else if (useDiagonal) {
    const notes = buildDiagonal3npsSequence(
      {
        tuning: options.tuning,
        root: options.root,
        scale: options.scale,
        maxFret: options.maxFret,
      },
      fromRoot
    );
    segments = [{ notes, fretted: notes }];
  } else if (isTour) {
    const notes = buildNeckTourSequence(listScalePositions(fingering), fromRoot);
    segments = [{ notes, fretted: notes }];
  } else {
    const fretted = computeScaleFingering({ ...fingering, position: options.position });
    const notes = applyMelodicPattern(fretted, options.pattern, fromRoot, options.repeatTurn ?? true);
    segments = [{ notes, fretted }];
  }
  if (segments.length === 0) segments = [{ notes: [], fretted: [] }];
  if (options.scale.id === 'chromatic') {
    segments = segments.map((s) => ({ ...s, notes: applyChromaticSpelling(s.notes, options.root) }));
  }
  const allNotes = segments.flatMap((s) => s.notes);
  const rootAnchor = allNotes.find((n) => n.role === 'root') ?? allNotes[0];

  const feel = swingFeelFor(options.drumStyle, options.rhythm);
  const keySignature = keySignatureForScale(options.root, options.scale);
  const usesPattern = !isJoined || options.join === 'one-by-one';
  const style = {
    rhythm: options.rhythm,
    articulation: options.articulation,
    // Sweep: púa económica (en el sentido del cambio de cuerda); si no, púa alterna estricta.
    economyPicking: options.system === 'sweep' || (usesPattern && options.pattern === 'sweep'),
  };

  const bars: ScoreBar[] = [];
  /** Rótulo y tónica de cada tramo, por compás. */
  const sections = new Map<number, string>([[0, options.scale.name]]);
  const barCenters: ExerciseSegment['center'][] = [];
  for (const segment of segments) {
    if (segment.label) sections.set(bars.length, segment.label);
    // Cierre: nota larga en la tónica (en las relativas, la del tramo, que es su última nota).
    const closing =
      options.closeOnRoot === false
        ? undefined
        : segment.center
          ? segment.notes[segment.notes.length - 1]
          : closingRootFor(segment.notes, segment.fretted);
    for (const bar of buildPhraseBars(segment.notes, closing, style, bars.length + 1)) {
      bars.push(bar);
      barCenters.push(segment.center);
    }
  }

  const masterBars = bars.map((_, i) => ({
    id: `mb-${i + 1}`,
    timeSignature: { numerator: 4, denominator: 4 },
    tempoChanges: i === 0 ? [{ tickOffset: 0, bpm: options.bpm ?? 100 }] : [],
    keySignature,
    ...(feel ? { tripletFeel: feel } : {}),
    repeatStart: false,
    repeatEndCount: 0,
    alternateEndings: [] as readonly number[],
    ...(sections.has(i) ? { section: { text: sections.get(i)! } } : {}),
  }));

  const leadTrack: ScoreTrack = {
    id: 'track-1',
    name: family === 'bass' ? 'Bajo' : 'Guitarra',
    shortName: family === 'bass' ? 'Bajo' : 'Gtr',
    family,
    midiProgram: family === 'bass' ? 34 : 27, // Bajo con púa / guitarra eléctrica limpia (grabada, Spec 048)
    isPercussion: false,
    tuning: options.tuning,
    capo: 0,
    mix: { volume: 1, pan: 0, mute: false, solo: false },
    bars,
  };

  const tracks: ScoreTrack[] = [leadTrack];

  const drumStyle = options.drumStyle;
  if (drumStyle && drumStyle !== 'none') {
    tracks.push(buildDrumTrack(bars.length, drumStyle, feel));
  }

  const backing: ScaleBackingMode = options.backing ?? (options.modalDrone ? 'pedal' : 'none');
  const [firstCenter] = barCenters;
  if (backing !== 'none' && firstCenter) {
    // Relativas enlazadas: el acorde cambia con la tónica de cada tramo.
    tracks.push(buildDroneTrackForBars(barCenters.map((c) => c ?? firstCenter)));
  } else if (backing === 'progression') {
    tracks.push(buildProgressionTrack(bars.length, options.root, options.scale));
  } else if (backing === 'pedal') {
    tracks.push(buildDroneTrack(bars.length, options.root, options.scale));
  }

  const baseRootMidi = rootAnchor?.midi ?? 48 + mod12(pitchClassOf(options.root));

  return {
    schemaVersion: 1,
    id: options.id ?? `scale-${options.scale.id}-${options.system}`,
    title: options.title ?? `${options.scale.name} (${options.root.letter}${options.root.accidental === -1 ? '♭' : options.root.accidental === 1 ? '♯' : ''})`,
    artist: 'Gimnasio Endurend',
    album: 'Fábrica / Práctica',
    subtitle: options.subtitle ?? `${options.scale.displayDegreeLabels.join(' - ')}`,
    copyright: '',
    license: 'GPL-3.0-or-later',
    ...(options.difficulty ? { difficulty: options.difficulty } : {}),
    tags: options.tags ?? ['escala', 'fábrica', options.scale.category],
    origin: options.origin ?? { kind: 'factory', sourceId: options.scale.id, sourceName: 'Fábrica' },
    masterBars,
    tracks,
    scaleContext: {
      rootMidi: baseRootMidi,
      intervals: options.scale.intervals,
      degreeLabels: options.scale.displayDegreeLabels,
      characteristicDegrees: options.scale.characteristicDegrees,
    },
  };
}

export { rational };
