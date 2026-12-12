// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Ritmo y acompañamiento de los ejercicios: figuras, silencios de relleno, swing, batería, acorde
 * pedal, drone modal, progresión y grafía cromática (Specs 010, 016 y 020).
 */

import { findQuality, spellChord, type ChordQuality } from '../music/chords';
import { modalProgression } from '../music/harmony';
import { interval, transpose } from '../music/intervals';
import type { ScaleDefinition } from '../music/scales';
import {
  defaultFlatPitchName,
  defaultSharpPitchName,
  mod12,
  pitchClassOf,
  spelledToMidi,
  type Accidental,
  type PitchName,
  type SpelledNote,
} from '../music/spelling';
import { PPQ, WHOLE_TICKS, type BaseDuration, type DotCount, type TupletRatio } from './rhythm';
import type { ScoreBar, ScoreBeat, ScoreNote, ScoreTrack, TrackFamily, TripletFeel } from './model';
import type { FrettedScaleNote } from './scale-fingering';
import type { ScaleRhythmFigure, DrumBackingStyle } from './scale-exercise-options';

export function makeNote(
  id: string,
  n: FrettedScaleNote,
  palmMute: boolean
): ScoreNote {
  return {
    id,
    stringIndex: n.stringIndex,
    fret: n.fret,
    midi: n.midi,
    spelledAccidental: n.pitch.accidental,
    tieDestination: false,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none',
    palmMute,
    letRing: false,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none',
  };
}

export function rhythmSpec(fig: ScaleRhythmFigure): {
  duration: BaseDuration;
  dots: DotCount;
  tuplet?: TupletRatio;
  ticks: number;
} {
  switch (fig) {
    case 'quarter':
      return { duration: 4, dots: 0, ticks: PPQ };
    case 'eighth':
      return { duration: 8, dots: 0, ticks: PPQ / 2 };
    case 'triplet-eighth':
      return { duration: 8, dots: 0, tuplet: { enter: 3, in: 2 }, ticks: 320 };
    case 'sixteenth':
      return { duration: 16, dots: 0, ticks: PPQ / 4 };
  }
}

export function fillTrailingRestBeats(
  ticksRemaining: number,
  barPrefix: string,
  startBeatIndex: number,
  closingNote?: FrettedScaleNote,
  palmMute: boolean = false
): ScoreBeat[] {
  const beats: ScoreBeat[] = [];
  let rem = ticksRemaining;
  let beatIdx = startBeatIndex;

  // Cerrar primero con una nota final de tónica en el primer hueco grande si cabe una figura exacta
  const baseChoices: readonly BaseDuration[] = [1, 2, 4, 8, 16];
  if (closingNote && rem > 0) {
    for (const dur of baseChoices) {
      const t = WHOLE_TICKS / dur;
      if (t <= rem) {
        beats.push({
          id: `${barPrefix}-bt${beatIdx++}`,
          duration: dur,
          dots: 0,
          isRest: false,
          ...(palmMute ? { palmMute: true } : {}),
          notes: [makeNote(`${barPrefix}-bt${beatIdx - 1}-n1`, closingNote, palmMute)],
        });
        rem -= t;
        break;
      }
    }
  }

  while (rem > 0) {
    const dur = baseChoices.find((d) => WHOLE_TICKS / d <= rem);
    if (!dur) {
      throw new Error(`No se pudo descomponer residuo de compás: ${rem} ticks`);
    }
    beats.push({
      id: `${barPrefix}-bt${beatIdx++}`,
      duration: dur,
      dots: 0,
      isRest: true,
      notes: [],
    });
    rem -= WHOLE_TICKS / dur;
  }

  return beats;
}

/**
 * *Swing* que se escribe en los compases: con batería *shuffle* y figuras rectas, las corcheas (o
 * las semicorcheas) suenan en tresillo, así melodía y batería caen juntas. Con tresillos reales
 * no hace falta: la batería se escribe directamente en tresillos.
 */
export function swingFeelFor(
  drumStyle: DrumBackingStyle | undefined,
  rhythm: ScaleRhythmFigure
): TripletFeel | undefined {
  if (drumStyle !== 'shuffle' || rhythm === 'triplet-eighth') return undefined;
  return rhythm === 'sixteenth' ? 'triplet-16th' : 'triplet-8th';
}

function buildDrumBar(
  barIndex: number,
  style: Exclude<DrumBackingStyle, 'none'>,
  feel?: TripletFeel
): ScoreBar {
  const barId = `drums-b-${barIndex + 1}`;
  const drumNote = (beatId: string, idx: number, gm: number): ScoreNote => ({
    id: `${beatId}-n${idx}`,
    stringIndex: 0,
    fret: 0,
    midi: gm,
    percussionArticulation: gm,
    tieDestination: false,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none',
    palmMute: false,
    letRing: false,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none',
  });

  const beats: ScoreBeat[] = [];
  const straightPattern = (pattern: readonly (readonly number[])[], duration: BaseDuration) => {
    pattern.forEach((gms, i) => {
      const id = `${barId}-bt${i + 1}`;
      beats.push({
        id,
        duration,
        dots: 0,
        isRest: gms.length === 0,
        notes: gms.map((gm, ni) => drumNote(id, ni + 1, gm)),
      });
    });
  };
  if (style === 'shuffle' && feel === 'triplet-8th') {
    // Shuffle escrito en corcheas rectas (suena en tresillo por el swing del compás).
    straightPattern(
      [[36, 51], [51], [38, 51], [51], [36, 51], [51], [38, 51], [51]],
      8
    );
  } else if (style === 'shuffle' && feel === 'triplet-16th') {
    // Shuffle de semicorcheas (half-time shuffle): hi-hat en semicorcheas con swing.
    straightPattern(
      Array.from({ length: 16 }, (_, i) =>
        i === 0 || i === 8 ? [36, 42] : i === 4 || i === 12 ? [38, 42] : [42]
      ),
      16
    );
  } else if (style === 'hihat') {
    for (let i = 0; i < 4; i++) {
      const id = `${barId}-bt${i + 1}`;
      beats.push({
        id,
        duration: 4,
        dots: 0,
        isRest: false,
        notes: [drumNote(id, 1, 42)],
      });
    }
  } else if (style === 'shuffle') {
    // 4 grupos de tresillo de corchea (12 × 320 = 3840 ticks exactos)
    const tup: TupletRatio = { enter: 3, in: 2 };
    for (let beat = 0; beat < 4; beat++) {
      const hits = beat % 2 === 0 ? [36, 51] : [38, 51];
      const b1 = `${barId}-bt${beat * 3 + 1}`;
      beats.push({
        id: b1,
        duration: 8,
        dots: 0,
        tuplet: tup,
        isRest: false,
        notes: hits.map((gm, ni) => drumNote(b1, ni + 1, gm)),
      });
      beats.push({
        id: `${barId}-bt${beat * 3 + 2}`,
        duration: 8,
        dots: 0,
        tuplet: tup,
        isRest: true,
        notes: [],
      });
      const b3 = `${barId}-bt${beat * 3 + 3}`;
      beats.push({
        id: b3,
        duration: 8,
        dots: 0,
        tuplet: tup,
        isRest: false,
        notes: [drumNote(b3, 1, 51)],
      });
    }
  } else if (style === 'ballad') {
    // Half-time: bombo en 1 (y en el «y» del 4 como anticipo), redoble solo en el 3.
    straightPattern(
      [[36, 42], [42], [42], [42], [38, 42], [42], [42], [36, 42]],
      8
    );
  } else {
    // 'rock'
    const pattern: readonly (readonly number[])[] = [
      [36, 42],
      [42],
      [38, 42],
      [42],
      [36, 42],
      [42],
      [38, 42],
      [42],
    ];
    pattern.forEach((gms, i) => {
      const id = `${barId}-bt${i + 1}`;
      beats.push({
        id,
        duration: 8,
        dots: 0,
        isRest: false,
        notes: gms.map((gm, ni) => drumNote(id, ni + 1, gm)),
      });
    });
  }

  return {
    id: barId,
    voices: [{ id: `${barId}-v1`, beats }],
  };
}

interface PadChordSpec {
  readonly root: PitchName;
  readonly quality: ChordQuality;
  readonly tensions: readonly string[];
}

function buildPadTrackFromSpecs(
  specs: readonly PadChordSpec[],
  trackName: string = 'Acompañamiento Modal'
): ScoreTrack {
  const bars: ScoreBar[] = [];
  for (let b = 0; b < specs.length; b++) {
    const { root, quality, tensions: extraTensions } = specs[b]!;
    const rootPc = pitchClassOf(root);
    const chordPitches = spellChord(root, quality);
    const bass = { midi: 36 + rootPc, accidental: root.accidental }; // C2..B2
    const pad = chordPitches.map((p, idx) => ({
      midi: 48 + rootPc + quality.intervals[idx]!.semitones,
      accidental: p.accidental,
    }));
    // Bajo + todas las notas del acorde (extensiones 9, 11, 13 una octava arriba) y las
    // tensiones características adicionales del modo (p. ej. ♯11 en Lidio/Lidio Aumentado, ♭9 en Frigio Dominante).
    const tensions = extraTensions.map((tok) => {
      const p = transpose(root, interval(tok));
      return { midi: 60 + rootPc + mod12(pitchClassOf(p) - rootPc), accidental: p.accidental };
    });
    const allNotes: { midi: number; accidental: Accidental }[] = [bass, ...pad, ...tensions];
    const barId = `drone-b-${b + 1}`;
    const beatId = `${barId}-bt1`;
    bars.push({
      id: barId,
      voices: [
        {
          id: `${barId}-v1`,
          beats: [
            {
              id: beatId,
              duration: 1,
              dots: 0,
              isRest: false,
              dynamic: 'mp',
              notes: allNotes.map(({ midi, accidental }, idx) => ({
                id: `${beatId}-n${idx + 1}`,
                stringIndex: 0,
                fret: 0,
                midi,
                spelledAccidental: accidental,
                tieDestination: false,
                hammerOrPull: false,
                bendPoints: [],
                vibrato: 'none',
                palmMute: false,
                letRing: true,
                deadNote: false,
                ghostNote: false,
                leftHandTapped: false,
                slap: false,
                pop: false,
                staccato: false,
                accent: 'none',
              })),
            },
          ],
        },
      ],
    });
  }

  return {
    id: 'track-drone',
    name: trackName,
    shortName: 'Pad',
    family: 'keyboard',
    midiProgram: 89, // Pad 2 (warm)
    isPercussion: false,
    tuning: [],
    capo: 0,
    mix: { volume: 0.65, pan: 0, mute: false, solo: false },
    bars,
  };
}

export function buildDroneTrack(
  barCount: number,
  root: PitchName,
  scale: ScaleDefinition
): ScoreTrack {
  return buildDroneTrackForBars(Array.from({ length: barCount }, () => ({ root, scale })));
}

export interface PadChordInput {
  readonly root: PitchName;
  readonly qualityId: string;
  readonly tensions?: readonly string[];
}

/** Genera la pista de acompañamiento modal o progresión a partir de cifrados explícitos por compás. */
export function buildPadTrackFromChords(
  chords: readonly PadChordInput[],
  trackName: string = 'Acompañamiento Modal'
): ScoreTrack {
  const specs: PadChordSpec[] = chords.map(({ root, qualityId, tensions }) => ({
    root,
    quality: findQuality(qualityId) ?? findQuality('maj')!,
    tensions: tensions ?? [],
  }));
  return buildPadTrackFromSpecs(specs, trackName);
}

/** Pista de acompañamiento con un acorde por compás (p. ej. una progresión II–V–I). */
export function buildDroneTrackForBars(
  chords: readonly { readonly root: PitchName; readonly scale: ScaleDefinition }[]
): ScoreTrack {
  return buildPadTrackFromChords(
    chords.map(({ root, scale }) => ({
      root,
      qualityId: scale.droneQualityId,
      tensions: scale.droneTensions,
    })),
    'Acompañamiento Modal'
  );
}

export function buildProgressionTrack(
  barCount: number,
  root: PitchName,
  scale: ScaleDefinition
): ScoreTrack {
  const prog = modalProgression(root, scale);
  const specs: PadChordSpec[] = Array.from({ length: barCount }, (_, b) => {
    const entry = b === barCount - 1 ? prog[0]! : prog[b % prog.length]!;
    return {
      root: entry.root,
      quality: entry.quality,
      tensions: entry.tensions,
    };
  });
  return buildPadTrackFromSpecs(
    specs,
    prog.length > 1 ? 'Progresión del Modo' : 'Acompañamiento Modal'
  );
}

/**
 * Ortografía cromática direccional (Spec 020 §2.3): sostenidos al subir, bemoles al bajar,
 * preservando la tónica y las notas naturales.
 */
export function applyChromaticSpelling(
  sequence: readonly FrettedScaleNote[],
  root: PitchName
): FrettedScaleNote[] {
  const rootPc = pitchClassOf(root);
  return sequence.map((note, idx) => {
    const pc = mod12(note.midi);
    if (pc === rootPc) {
      return { ...note, pitch: root };
    }
    const sharp = defaultSharpPitchName(pc);
    if (sharp.accidental === 0) {
      return { ...note, pitch: sharp };
    }
    const prev = idx > 0 ? sequence[idx - 1]! : undefined;
    const next = idx + 1 < sequence.length ? sequence[idx + 1]! : undefined;
    const descending = prev
      ? note.midi < prev.midi || (note.midi === prev.midi && next !== undefined && next.midi < note.midi)
      : next !== undefined && next.midi < note.midi;
    return {
      ...note,
      pitch: descending ? defaultFlatPitchName(pc) : sharp,
    };
  });
}

export function resolveFamily(
  tuning: readonly SpelledNote[],
  explicit?: TrackFamily
): TrackFamily {
  return (
    explicit ??
    (tuning.length > 0 && spelledToMidi(tuning[0]!) <= 31 ? 'bass' : 'guitar')
  );
}

export function buildDrumTrack(
  barCount: number,
  drumStyle: Exclude<DrumBackingStyle, 'none'>,
  feel?: TripletFeel
): ScoreTrack {
  return {
    id: 'track-drums',
    name: 'Batería',
    shortName: 'Bat',
    family: 'drums',
    midiProgram: 0,
    isPercussion: true,
    tuning: [],
    capo: 0,
    mix: { volume: 0.78, pan: 0, mute: false, solo: false },
    bars: Array.from({ length: barCount }, (_, bi) => buildDrumBar(bi, drumStyle, feel)),
  };
}
