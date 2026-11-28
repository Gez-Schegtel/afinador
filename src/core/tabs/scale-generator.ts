// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generador procedimental determinístico de ejercicios de escalas, modos y arpegios en
 * formato `ScoreDocument` (Spec 010). Usa aritmética exacta PPQ = 960 y cero IA.
 */

import { findQuality, spellChord } from '../music/chords';
import { interval, transpose } from '../music/intervals';
import { keySignatureForScale } from '../music/key-signature';
import { type ScaleDefinition } from '../music/scales';
import {
  mod12,
  pitchClassOf,
  spelledToMidi,
  type Accidental,
  type PitchName,
  type SpelledNote,
} from '../music/spelling';
import {
  PPQ,
  WHOLE_TICKS,
  barCapacityTicks,
  rational,
  ticksToNumberFloor,
  type BaseDuration,
  type DotCount,
  type TupletRatio,
} from './rhythm';
import {
  type PickStroke,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
  type ScoreOrigin,
  type ScoreTrack,
  type TrackFamily,
  type TripletFeel,
} from './model';
import {
  computeScaleFingering,
  type FingeringSystem,
  type FrettedScaleNote,
} from './scale-fingering';

export type MelodicPatternId =
  | 'asc-desc'
  | 'asc'
  | 'desc'
  | 'thirds'
  | 'groups-3'
  | 'groups-4'
  | 'pedal-tone'
  | 'string-skipping'
  | 'sweep';

export const MELODIC_PATTERN_LABELS: Readonly<Record<MelodicPatternId, string>> = {
  'asc-desc': 'Ascendente y descendente',
  asc: 'Solo ascendente',
  desc: 'Solo descendente',
  thirds: 'Por terceras diatónicas',
  'groups-3': 'Grupos de 3 notas (1-2-3, 2-3-4…)',
  'groups-4': 'Grupos de 4 notas (1-2-3-4…)',
  'pedal-tone': 'Pedal Tone (nota pivote)',
  'string-skipping': 'String Skipping (salto de cuerda)',
  sweep: 'Sweep Picking (ciclo cerrado)',
};

export type ScaleRhythmFigure =
  | 'quarter'
  | 'eighth'
  | 'triplet-eighth'
  | 'sixteenth';

export const SCALE_RHYTHM_LABELS: Readonly<Record<ScaleRhythmFigure, string>> = {
  quarter: 'Negras (1/4)',
  eighth: 'Corcheas (1/8)',
  'triplet-eighth': 'Tresillos de corchea (3)',
  sixteenth: 'Semicorcheas (1/16)',
};

export type ScaleArticulation = 'alternate' | 'legato' | 'palm-mute';

export const SCALE_ARTICULATION_LABELS: Readonly<Record<ScaleArticulation, string>> = {
  alternate: 'Púa alterna',
  legato: 'Legato (Hammer / Pull)',
  'palm-mute': 'Palm Mute',
};

export type DrumBackingStyle = 'none' | 'rock' | 'ballad' | 'shuffle' | 'hihat';

export const DRUM_BACKING_LABELS: Readonly<Record<DrumBackingStyle, string>> = {
  none: 'Sin batería',
  rock: 'Rock 4/4',
  ballad: 'Balada (half-time)',
  shuffle: 'Shuffle / Swing',
  hihat: 'Clic de Hi-Hat',
};

export interface ScaleExerciseOptions {
  readonly id?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly bpm?: number;
  readonly tuning: readonly SpelledNote[];
  readonly instrumentFamily?: TrackFamily;
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly system: FingeringSystem;
  readonly position?: number;
  readonly maxFret?: number;
  readonly stringIndex?: number;
  readonly sweepStrings?: 3 | 4 | 5;
  readonly pattern: MelodicPatternId;
  /**
   * Empieza (y termina) el ejercicio en la tónica aunque la posición elegida tenga notas más
   * graves que ella. Por defecto `true`. Con `false` se recorre la posición desde su nota más grave.
   */
  readonly fromRoot?: boolean;
  /** Secuencia ya digitada (omite digitación y patrón): estudios de fábrica hechos a medida. */
  readonly sequence?: readonly FrettedScaleNote[];
  /** Cierra con una nota larga en la tónica (por defecto `true`). */
  readonly closeOnRoot?: boolean;
  readonly rhythm: ScaleRhythmFigure;
  readonly articulation: ScaleArticulation;
  readonly drumStyle?: DrumBackingStyle;
  readonly modalDrone?: boolean;
  readonly origin?: ScoreOrigin;
  readonly tags?: readonly string[];
  readonly difficulty?: 'beginner' | 'intermediate' | 'advanced';
}

function makeNote(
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

/**
 * Aplica el patrón melódico determinístico sobre la lista ordenada (ascendente) de notas digitadas.
 *
 * Con `fromRoot`, el ejercicio arranca en la tónica más grave de la posición:
 * - `asc-desc` recorre igual la posición completa (tónica → nota más aguda → nota más grave →
 *   tónica), como se estudian las posiciones y cajas;
 * - el resto de los patrones trabaja de tónica a tónica.
 */
export function applyMelodicPattern(
  notes: readonly FrettedScaleNote[],
  pattern: MelodicPatternId,
  fromRoot: boolean = false
): FrettedScaleNote[] {
  if (notes.length === 0) return [];

  const firstRoot = fromRoot ? notes.findIndex((n) => n.role === 'root') : -1;
  if (firstRoot > 0 && pattern === 'asc-desc') {
    const k = notes.length;
    return [
      ...notes.slice(firstRoot),
      ...notes.slice(0, k - 1).reverse(),
      ...notes.slice(1, firstRoot + 1),
    ];
  }
  if (firstRoot >= 0) {
    let lastRoot = -1;
    for (let i = notes.length - 1; i >= 0; i--) {
      if (notes[i]!.role === 'root') {
        lastRoot = i;
        break;
      }
    }
    // Con una sola tónica en la posición se sube desde ella hasta la nota más aguda.
    notes = notes.slice(firstRoot, lastRoot > firstRoot ? lastRoot + 1 : undefined);
  }

  const k = notes.length;
  if (k === 1) return [...notes];

  switch (pattern) {
    case 'asc':
      return [...notes];
    case 'desc':
      return [...notes].reverse();
    case 'asc-desc':
      return [...notes, ...notes.slice(0, -1).reverse()];
    case 'sweep': {
      const down = notes.slice(1, -1).reverse();
      return [...notes, ...down];
    }
    case 'thirds': {
      if (k < 3) return [...notes];
      const out: FrettedScaleNote[] = [];
      for (let i = 0; i + 2 < k; i++) {
        out.push(notes[i]!, notes[i + 2]!);
      }
      for (let i = k - 1; i >= 2; i--) {
        out.push(notes[i]!, notes[i - 2]!);
      }
      return out;
    }
    case 'groups-3': {
      if (k < 3) return [...notes];
      const out: FrettedScaleNote[] = [];
      for (let i = 0; i + 2 < k; i++) {
        out.push(notes[i]!, notes[i + 1]!, notes[i + 2]!);
      }
      for (let i = k - 1; i >= 2; i--) {
        out.push(notes[i]!, notes[i - 1]!, notes[i - 2]!);
      }
      return out;
    }
    case 'groups-4': {
      if (k < 4) return [...notes];
      const out: FrettedScaleNote[] = [];
      for (let i = 0; i + 3 < k; i++) {
        out.push(notes[i]!, notes[i + 1]!, notes[i + 2]!, notes[i + 3]!);
      }
      for (let i = k - 1; i >= 3; i--) {
        out.push(notes[i]!, notes[i - 1]!, notes[i - 2]!, notes[i - 3]!);
      }
      return out;
    }
    case 'pedal-tone': {
      // Pedal en la tónica de la octava en curso: al subir, la última tónica por la que se pasó
      // (la de abajo); al bajar, la de arriba. La mano no salta de la 6.ª a la 1.ª cuerda y el
      // cambio de octava nunca supera una 10.ª, como en las secuencias neoclásicas de pedal.
      const rootIdx = notes.flatMap((n, i) => (n.role === 'root' ? [i] : []));
      if (rootIdx.length === 0) return [...notes];
      const below = (i: number) => notes[[...rootIdx].reverse().find((r) => r <= i) ?? rootIdx[0]!]!;
      const above = (i: number) => {
        const r = rootIdx.find((x) => x >= i);
        return r === undefined ? below(i) : notes[r]!;
      };
      const out: FrettedScaleNote[] = [];
      for (let i = 1; i < k; i++) {
        const pedal = below(i);
        if (notes[i] !== pedal) out.push(pedal, notes[i]!);
      }
      for (let i = k - 2; i >= 1; i--) {
        const pedal = above(i);
        if (notes[i] !== pedal) out.push(pedal, notes[i]!);
      }
      out.push(notes[0]!);
      return out;
    }
    case 'string-skipping': {
      // Cuerdas 1-3, 2-4, 3-5… (saltando una) y de vuelta: 6.ª, 4.ª, 5.ª, 3.ª, 4.ª, 2.ª…
      // Empieza en la cuerda de la primera nota (la tónica) y termina en ella.
      const strings = [...new Set(notes.map((n) => n.stringIndex))];
      if (strings.length < 3) return [...notes, ...notes.slice(0, -1).reverse()];
      const onString = (s: number) => notes.filter((n) => n.stringIndex === s);
      const up: FrettedScaleNote[] = [];
      for (let j = 0; j + 2 < strings.length; j++) {
        up.push(...onString(strings[j]!), ...onString(strings[j + 2]!));
      }
      return [...up, ...up.slice(0, -1).reverse()];
    }
  }
}

/**
 * Púa económica para sweep: al pasar a una cuerda más aguda, hacia abajo; a una más grave, hacia
 * arriba; en la misma cuerda, alterna.
 */
export function economyPickStrokes(sequence: readonly FrettedScaleNote[]): PickStroke[] {
  const out: PickStroke[] = [];
  sequence.forEach((n, i) => {
    const ref = i === 0 ? sequence[1] : sequence[i - 1];
    const delta = !ref ? 0 : i === 0 ? ref.stringIndex - n.stringIndex : n.stringIndex - ref.stringIndex;
    if (delta > 0) out.push('down');
    else if (delta < 0) out.push('up');
    else out.push(i === 0 || out[i - 1] === 'up' ? 'down' : 'up');
  });
  return out;
}

/**
 * Tónica de cierre: la última nota si ya es tónica; si no, la tónica digitada más cercana en
 * altura a la última nota (nunca un salto a la tónica del otro extremo del mástil).
 */
function closingRootFor(
  sequence: readonly FrettedScaleNote[],
  fretted: readonly FrettedScaleNote[]
): FrettedScaleNote | undefined {
  const last = sequence[sequence.length - 1];
  if (!last) return undefined;
  if (last.role === 'root') return last;
  let best: FrettedScaleNote | undefined;
  for (const n of [...sequence, ...fretted]) {
    if (n.role !== 'root') continue;
    if (!best || Math.abs(n.midi - last.midi) < Math.abs(best.midi - last.midi)) best = n;
  }
  return best;
}

function rhythmSpec(fig: ScaleRhythmFigure): {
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

function fillTrailingRestBeats(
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

function buildDroneTrack(
  barCount: number,
  root: PitchName,
  scale: ScaleDefinition
): ScoreTrack {
  return buildDroneTrackForBars(Array.from({ length: barCount }, () => ({ root, scale })));
}

/** Pista de acompañamiento con un acorde por compás (p. ej. una progresión II–V–I). */
export function buildDroneTrackForBars(
  chords: readonly { readonly root: PitchName; readonly scale: ScaleDefinition }[]
): ScoreTrack {
  const bars: ScoreBar[] = [];
  for (let b = 0; b < chords.length; b++) {
    const { root, scale } = chords[b]!;
    const rootPc = pitchClassOf(root);
    const quality = findQuality(scale.droneQualityId) ?? findQuality('maj')!;
    const chordPitches = spellChord(root, quality);
    const bass = { midi: 36 + rootPc, accidental: root.accidental }; // C2..B2
    const pad = chordPitches.map((p, idx) => ({
      midi: 48 + rootPc + quality.intervals[idx]!.semitones,
      accidental: p.accidental,
    }));
    // Bajo + todas las notas del acorde (extensiones 9, 11, 13 una octava arriba) y las
    // tensiones características adicionales del modo (p. ej. ♯11 en Lidio/Lidio Aumentado, ♭9 en Frigio Dominante).
    const tensions = scale.droneTensions.map((tok) => {
      const p = transpose(root, interval(tok));
      return { midi: 60 + rootPc + mod12(pitchClassOf(p) - rootPc), accidental: p.accidental };
    });
    const allNotes: { midi: number; accidental: Accidental }[] = [
      bass,
      ...pad,
      ...tensions,
    ];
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
    name: 'Acompañamiento Modal',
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

/** Genera un `ScoreDocument` rítmicamente exacto (`PPQ = 960`) listo para Práctica o Edición. */
export function generateScaleExercise(options: ScaleExerciseOptions): ScoreDocument {
  const family: TrackFamily =
    options.instrumentFamily ??
    (options.tuning.length > 0 && spelledToMidi(options.tuning[0]!) <= 31 ? 'bass' : 'guitar');

  const fretted =
    options.sequence ??
    computeScaleFingering({
      tuning: options.tuning,
      root: options.root,
      scale: options.scale,
      system: options.system,
      position: options.position,
      maxFret: options.maxFret,
      stringIndex: options.stringIndex,
      sweepStrings: options.sweepStrings,
    });

  // En sweep la forma (y su inversión) es la unidad: no se recorta de tónica a tónica.
  const fromRoot = options.system === 'sweep' ? false : (options.fromRoot ?? true);
  const sequence = options.sequence
    ? [...options.sequence]
    : applyMelodicPattern(fretted, options.pattern, fromRoot);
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
    midiProgram: family === 'bass' ? 34 : 29, // Picked Bass / Overdriven Guitar
    isPercussion: false,
    tuning: options.tuning,
    capo: 0,
    mix: { volume: 1, pan: 0, mute: false, solo: false },
    bars,
  };

  const tracks: ScoreTrack[] = [leadTrack];

  const drumStyle = options.drumStyle;
  if (drumStyle && drumStyle !== 'none') {
    tracks.push({
      id: 'track-drums',
      name: 'Batería',
      shortName: 'Bat',
      family: 'drums',
      midiProgram: 0,
      isPercussion: true,
      tuning: [],
      capo: 0,
      mix: { volume: 0.78, pan: 0, mute: false, solo: false },
      bars: bars.map((_, bi) => buildDrumBar(bi, drumStyle, feel)),
    });
  }

  if (options.modalDrone) {
    tracks.push(buildDroneTrack(bars.length, options.root, options.scale));
  }

  const baseRootMidi = rootAnchor?.midi ?? 48 + mod12(pitchClassOf(options.root));

  return {
    schemaVersion: 1,
    id: options.id ?? `scale-${options.scale.id}-${options.system}`,
    title: options.title ?? `${options.scale.name} (${options.root.letter}${options.root.accidental === -1 ? '♭' : options.root.accidental === 1 ? '♯' : ''})`,
    artist: 'Gimnasio Endurend',
    album: 'Fábrica / Práctica',
    subtitle: options.subtitle ?? `${options.scale.degreeLabels.join(' - ')}`,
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
      degreeLabels: options.scale.degreeLabels,
      characteristicDegrees: options.scale.characteristicDegrees,
    },
  };
}

export { rational };
