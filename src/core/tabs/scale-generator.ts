// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generador procedimental determinístico de ejercicios de escalas, modos y arpegios en
 * formato `ScoreDocument` (Spec 010). Usa aritmética exacta PPQ = 960 y cero IA.
 */

import { keySignatureForScale } from '../music/key-signature';
import { mod12, pitchClassOf, spelledToMidi } from '../music/spelling';
import { barCapacityTicks, rational, ticksToNumberFloor } from './rhythm';
import type { PickStroke, ScoreBar, ScoreBeat, ScoreDocument, ScoreTrack, TrackFamily } from './model';
import {
  computeScaleFingering,
  isFingeringSystemAvailable,
  listScalePositions,
  type FrettedScaleNote,
} from './scale-fingering';
import type { ScaleBackingMode, ScaleExerciseOptions } from './scale-exercise-options';
import {
  makeNote,
  rhythmSpec,
  fillTrailingRestBeats,
  swingFeelFor,
  buildDroneTrack,
  buildProgressionTrack,
  applyChromaticSpelling,
  buildDrumTrack,
} from './scale-backing';
import {
  applyMelodicPattern,
  buildNeckTourSequence,
  buildDiagonal3npsSequence,
  economyPickStrokes,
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

  const isTour = !options.sequence && options.pattern === 'neck-tour';
  const useDiagonal = isTour && Boolean(options.diagonal3nps) && isFingeringSystemAvailable('3nps', options.scale);
  // En sweep la forma (y su inversión) es la unidad: no se recorta de tónica a tónica.
  const fromRoot = options.system === 'sweep' ? false : (options.fromRoot ?? true);

  let fretted: FrettedScaleNote[];
  let sequence: FrettedScaleNote[];
  if (options.sequence) {
    fretted = [...options.sequence];
    sequence = [...options.sequence];
  } else if (useDiagonal) {
    sequence = buildDiagonal3npsSequence(
      {
        tuning: options.tuning,
        root: options.root,
        scale: options.scale,
        maxFret: options.maxFret,
      },
      fromRoot
    );
    fretted = sequence;
  } else if (isTour) {
    const positions = listScalePositions({
      tuning: options.tuning,
      root: options.root,
      scale: options.scale,
      system: options.system,
      maxFret: options.maxFret,
      stringIndex: options.stringIndex,
      sweepStrings: options.sweepStrings,
    });
    sequence = buildNeckTourSequence(positions, fromRoot);
    fretted = sequence;
  } else {
    fretted = computeScaleFingering({
      tuning: options.tuning,
      root: options.root,
      scale: options.scale,
      system: options.system,
      position: options.position,
      maxFret: options.maxFret,
      stringIndex: options.stringIndex,
      sweepStrings: options.sweepStrings,
    });
    sequence = applyMelodicPattern(fretted, options.pattern, fromRoot, options.repeatTurn ?? true);
  }
  if (options.scale.id === 'chromatic') {
    sequence = applyChromaticSpelling(sequence, options.root);
  }
  const rootAnchor = sequence.find((n) => n.role === 'root') ?? sequence[0];
  const isTriplet = options.rhythm === 'triplet-eighth';

  // Cierre: nota larga en la tónica. Si la secuencia ya termina en la tónica, esa misma nota se
  // alarga (no se repite). En tresillos solo se puede alargar si deja grupos completos de 3.
  let closingNote =
    options.closeOnRoot === false ? undefined : closingRootFor(sequence, fretted);
  const endsOnRoot = closingNote !== undefined && closingNote === sequence[sequence.length - 1];
  if (endsOnRoot && sequence.length > 1) {
    if (!isTriplet || (sequence.length - 1) % 3 === 0) {
      sequence.pop();
    } else {
      closingNote = undefined;
    }
  }

  // Sweep: púa económica (en el sentido del cambio de cuerda); si no, púa alterna estricta.
  const isSweep = options.system === 'sweep' || options.pattern === 'sweep';
  const strokes: PickStroke[] = isSweep
    ? economyPickStrokes(sequence)
    : sequence.map((_, i) => (i % 2 === 0 ? 'down' : 'up'));
  const feel = swingFeelFor(options.drumStyle, options.rhythm);
  const keySignature = keySignatureForScale(options.root, options.scale);

  const rSpec = rhythmSpec(options.rhythm);
  const barTicks = ticksToNumberFloor(barCapacityTicks(4, 4)); // 3840 exacto
  const bars: ScoreBar[] = [];
  let seqIdx = 0;

  let closingPending = closingNote !== undefined;
  while (seqIdx < sequence.length || bars.length === 0 || closingPending) {
    const barNumber = bars.length + 1;
    const barPrefix = `t1-b-${barNumber}`;
    const beats: ScoreBeat[] = [];
    let used = 0;

    while (seqIdx < sequence.length && used + rSpec.ticks <= barTicks) {
      const noteData = sequence[seqIdx]!;
      const beatId = `${barPrefix}-bt${beats.length + 1}`;
      const isPalm = options.articulation === 'palm-mute';
      const beat: ScoreBeat = {
        id: beatId,
        duration: rSpec.duration,
        dots: rSpec.dots,
        ...(rSpec.tuplet ? { tuplet: rSpec.tuplet } : {}),
        isRest: false,
        ...(options.articulation === 'alternate' ? { pickStroke: strokes[seqIdx]! } : {}),
        ...(isPalm ? { palmMute: true } : {}),
        notes: [makeNote(`${beatId}-n1`, noteData, isPalm)],
      };

      // Ligado automático en notas contiguas sobre la misma cuerda (también entre compases)
      if (options.articulation === 'legato') {
        const prevBar = bars[bars.length - 1];
        const prevBeats = beats.length > 0 ? beats : (prevBar?.voices[0]?.beats ?? []);
        const prevBeat = prevBeats[prevBeats.length - 1];
        const prevNote = prevBeat?.notes[0];
        if (
          prevBeat &&
          prevNote &&
          prevNote.stringIndex === noteData.stringIndex &&
          prevNote.fret !== noteData.fret
        ) {
          const linked: ScoreBeat = {
            ...prevBeat,
            notes: [{ ...prevNote, hammerOrPull: true }, ...prevBeat.notes.slice(1)],
          };
          if (beats.length > 0) {
            beats[beats.length - 1] = linked;
          } else if (prevBar) {
            bars[bars.length - 1] = {
              ...prevBar,
              voices: [
                { ...prevBar.voices[0]!, beats: [...prevBeats.slice(0, -1), linked] },
                ...prevBar.voices.slice(1),
              ],
            };
          }
        }
      }

      beats.push(beat);
      used += rSpec.ticks;
      seqIdx++;
    }

    // Completa el último grupo de tresillo con silencios del mismo valor.
    if (isTriplet && seqIdx >= sequence.length) {
      while (used % (rSpec.ticks * 3) !== 0) {
        beats.push({
          id: `${barPrefix}-bt${beats.length + 1}`,
          duration: rSpec.duration,
          dots: rSpec.dots,
          ...(rSpec.tuplet ? { tuplet: rSpec.tuplet } : {}),
          isRest: true,
          notes: [],
        });
        used += rSpec.ticks;
      }
    }

    if (seqIdx >= sequence.length && used < barTicks) {
      beats.push(
        ...fillTrailingRestBeats(
          barTicks - used,
          barPrefix,
          beats.length + 1,
          closingPending ? closingNote : undefined,
          options.articulation === 'palm-mute'
        )
      );
      closingPending = false;
    }

    bars.push({
      id: barPrefix,
      voices: [{ id: `${barPrefix}-v1`, beats }],
    });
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
    ...(i === 0 ? { section: { text: options.scale.name } } : {}),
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
  if (backing === 'progression') {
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
