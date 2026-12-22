// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Ejercicios escritos nota por nota (estudios de fábrica a medida): compases, pulsos y notas con
 * batería y acordes de fondo (Specs 010 y 020).
 */

import { keySignatureForScale } from '../music/key-signature';
import type { ScaleDefinition } from '../music/scales';
import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../music/spelling';
import type { BaseDuration, DotCount, TupletRatio } from './rhythm';
import type { AccentType, BrushType, DynamicLevel, KeySignature, MasterBar, PickStroke, ScoreBar, ScoreBeat, ScoreDocument, ScoreNote, ScoreOrigin, ScoreTrack, TrackFamily, TripletFeel } from './model';
import type { DrumBackingStyle } from './scale-exercise-options';
import { buildPadTrackFromChords, resolveFamily, buildDrumTrack, type PadChordInput } from './scale-backing';

export interface CustomNoteSpec {
  readonly stringIndex: number;
  readonly fret: number;
  readonly pitch?: PitchName;
  readonly accent?: AccentType;
  readonly palmMute?: boolean;
  readonly letRing?: boolean;
  readonly chromaticApproach?: boolean;
}

export interface CustomBeatSpec {
  readonly duration: BaseDuration;
  readonly dots?: DotCount;
  readonly tuplet?: TupletRatio;
  readonly isRest?: boolean;
  readonly pickStroke?: PickStroke;
  readonly brush?: BrushType;
  readonly dynamic?: DynamicLevel;
  readonly palmMute?: boolean;
  readonly letRing?: boolean;
  readonly chordSymbol?: string;
  readonly notes?: readonly CustomNoteSpec[];
}

export interface CustomBarSpec {
  readonly section?: string;
  readonly keySignature?: KeySignature;
  readonly tripletFeel?: TripletFeel;
  readonly beats: readonly CustomBeatSpec[];
}

export interface CustomExerciseOptions {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly bpm: number;
  readonly tuning: readonly SpelledNote[];
  readonly instrumentFamily?: TrackFamily;
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly keySignature?: KeySignature;
  readonly tripletFeel?: TripletFeel;
  readonly drumStyle?: DrumBackingStyle;
  readonly bars: readonly CustomBarSpec[];
  readonly accompanimentChords?: readonly PadChordInput[];
  readonly accompanimentName?: string;
  readonly difficulty?: 'beginner' | 'intermediate' | 'advanced';
  readonly tags?: readonly string[];
  readonly origin?: ScoreOrigin;
}

/** Construye un pulso completo de galope (corchea + 2 semicorcheas = 960 ticks). */
export function buildGallopBeatGroup(
  notes: readonly CustomNoteSpec[],
  options: {
    readonly palmMute?: boolean;
    readonly accent?: AccentType;
    readonly dynamic?: DynamicLevel;
  } = {}
): CustomBeatSpec[] {
  const { palmMute = false, accent, dynamic } = options;
  const beatNotes: CustomNoteSpec[] = accent
    ? notes.map((n) => ({ ...n, accent: n.accent ?? accent, palmMute: n.palmMute ?? palmMute }))
    : notes.map((n) => ({ ...n, palmMute: n.palmMute ?? palmMute }));

  const strokes: readonly PickStroke[] = ['down', 'down', 'up'];
  const durations: readonly BaseDuration[] = [8, 16, 16];
  return durations.map((duration, i) => ({
    duration,
    pickStroke: strokes[i]!,
    ...(palmMute ? { palmMute: true } : {}),
    ...(dynamic ? { dynamic } : {}),
    notes: beatNotes,
  }));
}

/** Genera un estudio curado o rítmico multipista en `PPQ = 960` (rasgueos, galopes, blues, walking). */
export function generateCustomExercise(options: CustomExerciseOptions): ScoreDocument {
  const family = resolveFamily(options.tuning, options.instrumentFamily);
  const baseKeySig = options.keySignature ?? keySignatureForScale(options.root, options.scale);
  const defaultFeel = options.tripletFeel;

  const bars: ScoreBar[] = options.bars.map((barSpec, bi) => {
    const barId = `t1-b-${bi + 1}`;
    const beats: ScoreBeat[] = barSpec.beats.map((bt, btIdx) => {
      const beatId = `${barId}-bt${btIdx + 1}`;
      const rawNotes = bt.isRest ? [] : (bt.notes ?? []);
      const notes: ScoreNote[] = rawNotes.map((n, nIdx) => {
        const openNote = options.tuning[n.stringIndex];
        if (!openNote) {
          throw new Error(`Índice de cuerda fuera de rango en ${options.id}: ${n.stringIndex}`);
        }
        const midi = spelledToMidi(openNote) + n.fret;
        const palmMute = Boolean(n.palmMute ?? bt.palmMute);
        const letRing = Boolean(n.letRing ?? bt.letRing);
        return {
          id: `${beatId}-n${nIdx + 1}`,
          stringIndex: n.stringIndex,
          fret: n.fret,
          midi,
          ...(n.pitch ? { spelledAccidental: n.pitch.accidental } : {}),
          ...(n.chromaticApproach ? { chromaticApproach: true } : {}),
          tieDestination: false,
          hammerOrPull: false,
          bendPoints: [],
          vibrato: 'none',
          palmMute,
          letRing,
          deadNote: false,
          ghostNote: false,
          leftHandTapped: false,
          slap: false,
          pop: false,
          staccato: false,
          accent: n.accent ?? 'none',
        };
      });

      return {
        id: beatId,
        duration: bt.duration,
        dots: bt.dots ?? 0,
        ...(bt.tuplet ? { tuplet: bt.tuplet } : {}),
        isRest: Boolean(bt.isRest || notes.length === 0),
        ...(bt.pickStroke ? { pickStroke: bt.pickStroke } : {}),
        ...(bt.brush ? { brush: bt.brush } : {}),
        ...(bt.dynamic ? { dynamic: bt.dynamic } : {}),
        ...(bt.palmMute ? { palmMute: true } : {}),
        ...(bt.letRing ? { letRing: true } : {}),
        ...(bt.chordSymbol ? { chordSymbol: bt.chordSymbol } : {}),
        notes,
      };
    });
    return {
      id: barId,
      voices: [{ id: `${barId}-v1`, beats }],
    };
  });

  const masterBars: MasterBar[] = options.bars.map((barSpec, bi) => {
    const feel = barSpec.tripletFeel ?? defaultFeel;
    return {
      id: `mb-${bi + 1}`,
      timeSignature: { numerator: 4, denominator: 4 },
      tempoChanges: bi === 0 ? [{ tickOffset: 0, bpm: options.bpm }] : [],
      keySignature: barSpec.keySignature ?? baseKeySig,
      ...(feel ? { tripletFeel: feel } : {}),
      repeatStart: false,
      repeatEndCount: 0,
      alternateEndings: [],
      ...(barSpec.section ? { section: { text: barSpec.section } } : {}),
    };
  });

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
  if (options.drumStyle && options.drumStyle !== 'none') {
    tracks.push(buildDrumTrack(bars.length, options.drumStyle, defaultFeel));
  }
  if (options.accompanimentChords && options.accompanimentChords.length === bars.length) {
    tracks.push(
      buildPadTrackFromChords(
        options.accompanimentChords,
        options.accompanimentName ?? 'Acompañamiento Modal'
      )
    );
  }

  const rootPc = mod12(pitchClassOf(options.root));
  const openMidis = options.tuning.map(spelledToMidi);
  const firstRootFret = openMidis.length > 0 ? mod12(rootPc - mod12(openMidis[0]!)) : 0;
  const baseRootMidi =
    openMidis.length > 0 ? openMidis[0]! + firstRootFret : 48 + rootPc;

  return {
    schemaVersion: 1,
    id: options.id,
    title: options.title,
    artist: 'Gimnasio Endurend',
    album: 'Fábrica / Práctica',
    subtitle: options.subtitle,
    copyright: '',
    license: 'GPL-3.0-or-later',
    ...(options.difficulty ? { difficulty: options.difficulty } : {}),
    tags: options.tags ?? ['fábrica', options.scale.category],
    origin: options.origin ?? { kind: 'factory', sourceId: options.id, sourceName: 'Fábrica' },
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
