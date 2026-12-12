// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Ejercicios de fábrica escritos nota por nota: blues, bajo, rasgueo, drop D, 7 cuerdas, CAGED y
 * frigio andaluz (Specs 010 y 020). La lista completa está en `factory-examples.ts`.
 */

import { findQuality, type ChordQuality } from '../music/chords';
import { harmonizeScale } from '../music/harmony';
import { findScale, spellScale } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf, spelledToMidi, type PitchName } from '../music/spelling';
import { findTuning } from '../music/tunings';
import { generateVoicings } from '../music/voicings';
import type { PickStroke, ScoreDocument } from './model';
import { listScalePositions } from './scale-fingering';
import {
  buildGallopBeatGroup,
  generateCustomExercise,
  type CustomBeatSpec,
  type CustomNoteSpec,
} from './scale-generator';

function voicingToNotes(frets: readonly (number | null)[], letRing: boolean = false): CustomNoteSpec[] {
  const notes: CustomNoteSpec[] = [];
  frets.forEach((fret, stringIndex) => {
    if (fret !== null) {
      notes.push({ stringIndex, fret, ...(letRing ? { letRing: true } : {}) });
    }
  });
  return notes;
}

function alternatingBeats(
  groups: readonly (readonly CustomNoteSpec[])[],
  duration: CustomBeatSpec['duration'] = 8,
  tuplet?: CustomBeatSpec['tuplet']
): CustomBeatSpec[] {
  return groups.map((notes, idx) => ({
    duration,
    ...(tuplet ? { tuplet } : {}),
    pickStroke: idx % 2 === 0 ? ('down' as const) : ('up' as const),
    notes,
  }));
}

/** #17 Blues de 12 compases en La con shuffle boogie (5.ª–6.ª–♭7.ª–6.ª en power chords). */
export function buildBluesBoogie12Bars(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const aMixo = findScale('mixolydian')!;
  const form = ['A', 'A', 'A', 'A', 'D', 'D', 'A', 'A', 'E', 'D', 'A', 'E'] as const;
  const shapes: Readonly<Record<(typeof form)[number], number>> = { A: 1, D: 2, E: 0 };
  const bars = form.map((ch) => {
    const s = shapes[ch];
    const frets = [2, 2, 4, 4, 5, 5, 4, 4];
    const chordPitchMap = new Map<number, PitchName>();
    const sp = spellScale(parsePitchName(ch), aMixo);
    aMixo.intervals.forEach((st, i) => chordPitchMap.set(mod12(pitchClassOf(parsePitchName(ch)) + st), sp[i]!));
    const atPitch = (stringIndex: number, fret: number): CustomNoteSpec => {
      const midi = spelledToMidi(gtr.notes[stringIndex]!) + fret;
      return { stringIndex, fret, pitch: chordPitchMap.get(mod12(midi)) };
    };
    return {
      section: `${ch}7`,
      beats: alternatingBeats(frets.map((f) => [atPitch(s, 0), atPitch(s + 1, f)])),
    };
  });
  bars.push({
    section: 'A7',
    beats: [
      {
        duration: 1,
        pickStroke: 'down',
        brush: 'brushDown',
        letRing: true,
        notes: [
          { stringIndex: 1, fret: 0 },
          { stringIndex: 2, fret: 2 },
        ],
      },
    ],
  });
  return generateCustomExercise({
    id: 'factory-17-blues-12-bars-a',
    title: 'Blues de 12 Compases en A (Shuffle Boogie)',
    subtitle: 'Forma A7–D7–E7 · Patrón boogie 5.ª–6.ª–♭7.ª–6.ª con swing',
    bpm: 105,
    tuning: gtr.notes,
    root: parsePitchName('A'),
    scale: aMixo,
    tripletFeel: 'triplet-8th',
    drumStyle: 'shuffle',
    difficulty: 'beginner',
    tags: ['fábrica', 'blues', 'shuffle', 'ritmo'],
    bars,
  });
}

/** #18 Línea de bajo shuffle (1-3-5-6-♭7-6-5-3) sobre el blues de 12 compases en La. */
export function buildBassBluesShuffle(): ScoreDocument {
  const bass = findTuning('bass4-standard')!;
  const mixo = findScale('mixolydian')!;
  const form = ['A', 'A', 'A', 'A', 'D', 'D', 'A', 'A', 'E', 'D', 'A', 'E'] as const;
  const riffs: Readonly<Record<(typeof form)[number], readonly [number, number][]>> = {
    A: [[1, 0], [1, 4], [2, 2], [2, 4], [3, 0], [2, 4], [2, 2], [1, 4]],
    D: [[1, 5], [2, 4], [3, 2], [3, 4], [3, 5], [3, 4], [3, 2], [2, 4]],
    E: [[0, 0], [0, 4], [1, 2], [1, 4], [2, 0], [1, 4], [1, 2], [0, 4]],
  };
  const pitchMaps = new Map<string, Map<number, PitchName>>();
  for (const ch of ['A', 'D', 'E'] as const) {
    const root = parsePitchName(ch);
    const sp = spellScale(root, mixo);
    const m = new Map<number, PitchName>();
    mixo.intervals.forEach((st, i) => m.set(mod12(pitchClassOf(root) + st), sp[i]!));
    pitchMaps.set(ch, m);
  }
  const bars = form.map((ch) => ({
    section: `${ch}7`,
    beats: alternatingBeats(
      riffs[ch].map(([stringIndex, fret]) => {
        const midi = spelledToMidi(bass.notes[stringIndex]!) + fret;
        return [{ stringIndex, fret, pitch: pitchMaps.get(ch)!.get(mod12(midi)) }];
      })
    ),
  }));
  bars.push({
    section: 'A7',
    beats: [{ duration: 1, notes: [{ stringIndex: 1, fret: 0 }] }],
  });
  return generateCustomExercise({
    id: 'factory-18-bass-blues-shuffle-a',
    title: 'Línea de Bajo Shuffle sobre Blues en A',
    subtitle: 'Bajo 4 cuerdas · Línea 1-3-5-6-♭7-6-5-3 sobre forma de 12 compases',
    bpm: 105,
    tuning: bass.notes,
    instrumentFamily: 'bass',
    root: parsePitchName('A'),
    scale: mixo,
    tripletFeel: 'triplet-8th',
    drumStyle: 'shuffle',
    difficulty: 'intermediate',
    tags: ['fábrica', 'bajo', 'blues', 'shuffle'],
    bars,
    accompanimentChords: [...form, 'A'].map((ch) => ({
      root: parsePitchName(ch),
      qualityId: '7',
    })),
  });
}

/** #19 Bajo: tónica, quinta y octava (1-5-8-5) sobre progresión I–V–vi–IV en Do. */
export function buildBassPop1585(): ScoreDocument {
  const bass = findTuning('bass4-standard')!;
  const ionian = findScale('ionian')!;
  const triads = harmonizeScale(parsePitchName('C'), ionian, 3);
  const steps: Array<{
    chord: (typeof triads)[number];
    pattern: readonly (readonly [number, number])[];
  }> = [
    { chord: triads[0]!, pattern: [[1, 3], [2, 5], [3, 5], [2, 5]] },
    { chord: triads[4]!, pattern: [[0, 3], [1, 5], [2, 5], [1, 5]] },
    { chord: triads[5]!, pattern: [[1, 0], [2, 2], [3, 2], [2, 2]] },
    { chord: triads[3]!, pattern: [[0, 1], [1, 3], [2, 3], [1, 3]] },
  ];
  const bars = steps.map(({ chord, pattern }) => ({
    section: chord.symbol,
    beats: alternatingBeats(
      pattern.map(([stringIndex, fret]) => [{ stringIndex, fret }]),
      4
    ),
  }));
  bars.push({
    section: triads[0]!.symbol,
    beats: [{ duration: 1, notes: [{ stringIndex: 3, fret: 5 }] }],
  });
  const accChords = [...steps.map((s) => s.chord), triads[0]!];
  return generateCustomExercise({
    id: 'factory-19-bass-pop-1585',
    title: 'Bajo: Tónica, Quinta y Octava sobre I–V–vi–IV',
    subtitle: 'Bajo 4 cuerdas · C – G – Am – F con patrón de negras 1-5-8-5',
    bpm: 105,
    tuning: bass.notes,
    instrumentFamily: 'bass',
    root: parsePitchName('C'),
    scale: ionian,
    drumStyle: 'rock',
    difficulty: 'beginner',
    tags: ['fábrica', 'bajo', 'pop', 'rock'],
    bars,
    accompanimentChords: accChords.map((c) => ({ root: c.root, qualityId: c.quality!.id })),
  });
}

/** #20 Walking Bass sobre II–V–I en C con aproximación cromática marcada en el pulso 4. */
export function buildBassWalkingIiVi(): ScoreDocument {
  const bass = findTuning('bass4-standard')!;
  const ionian = findScale('ionian')!;
  const sevenths = harmonizeScale(parsePitchName('C'), ionian, 4);
  const walkBars: Array<{
    chord: (typeof sevenths)[number];
    notes: CustomNoteSpec[];
  }> = [
    {
      chord: sevenths[1]!, // Dm7: D F A A♭
      notes: [
        { stringIndex: 2, fret: 0 },
        { stringIndex: 2, fret: 3 },
        { stringIndex: 1, fret: 0 },
        { stringIndex: 0, fret: 4, pitch: parsePitchName('Ab'), chromaticApproach: true },
      ],
    },
    {
      chord: sevenths[4]!, // G7: G B D D♭
      notes: [
        { stringIndex: 0, fret: 3 },
        { stringIndex: 1, fret: 2 },
        { stringIndex: 1, fret: 5 },
        { stringIndex: 1, fret: 4, pitch: parsePitchName('Db'), chromaticApproach: true },
      ],
    },
    {
      chord: sevenths[0]!, // Cmaj7: C E G B
      notes: [
        { stringIndex: 1, fret: 3 },
        { stringIndex: 2, fret: 2 },
        { stringIndex: 3, fret: 0 },
        { stringIndex: 3, fret: 4, pitch: parsePitchName('B'), chromaticApproach: true },
      ],
    },
  ];
  const bars = walkBars.map(({ chord, notes }) => ({
    section: chord.symbol,
    beats: alternatingBeats(notes.map((n) => [n]), 4),
  }));
  bars.push({
    section: sevenths[0]!.symbol,
    beats: [{ duration: 1, notes: [{ stringIndex: 3, fret: 5 }] }],
  });
  const chords = [...walkBars.map((b) => b.chord), sevenths[0]!];
  return generateCustomExercise({
    id: 'factory-20-bass-walking-ii-v-i',
    title: 'Walking Bass sobre II–V–I en C',
    subtitle: 'Bajo 4 cuerdas · Dm7 – G7 – Cmaj7 con aproximación cromática al pulso 1',
    bpm: 105,
    tuning: bass.notes,
    instrumentFamily: 'bass',
    root: parsePitchName('C'),
    scale: ionian,
    tripletFeel: 'triplet-8th',
    drumStyle: 'shuffle',
    difficulty: 'intermediate',
    tags: ['fábrica', 'bajo', 'jazz', 'walking bass'],
    bars,
    accompanimentChords: chords.map((c) => ({ root: c.root, qualityId: c.quality!.id })),
  });
}

/** #21 Rasgueo Pop: I–V–vi–IV en G (`G – D – Em – C`) con patrón `↓ · ↓↑ · ↑↓↑`. */
export function buildPopStrumG(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const gIonian = findScale('ionian')!;
  const triads = harmonizeScale(parsePitchName('G'), gIonian, 3);
  const gtrMidis = gtr.notes.map(spelledToMidi);
  const progChords = [triads[0]!, triads[4]!, triads[5]!, triads[3]!, triads[0]!];
  const voicings = progChords.map(
    (ch) => generateVoicings(gtrMidis, ch.root, ch.quality!, { zone: 'open', maxResults: 1 })[0]!
  );

  const strumPattern: ReadonlyArray<{
    readonly duration: CustomBeatSpec['duration'];
    readonly pickStroke: PickStroke;
    readonly brush: CustomBeatSpec['brush'];
  }> = [
    { duration: 4, pickStroke: 'down', brush: 'brushDown' }, // 1
    { duration: 8, pickStroke: 'down', brush: 'brushDown' }, // 2
    { duration: 4, pickStroke: 'up', brush: 'brushUp' },     // 2y (ligado en 3)
    { duration: 8, pickStroke: 'up', brush: 'brushUp' },     // 3y
    { duration: 8, pickStroke: 'down', brush: 'brushDown' }, // 4
    { duration: 8, pickStroke: 'up', brush: 'brushUp' },     // 4y
  ];

  const bars = progChords.slice(0, 4).map((ch, idx) => {
    const notes = voicingToNotes(voicings[idx]!.frets, true);
    return {
      section: ch.symbol,
      beats: strumPattern.map((st) => ({ ...st, letRing: true, notes })),
    };
  });
  bars.push({
    section: progChords[4]!.symbol,
    beats: [
      {
        duration: 1,
        pickStroke: 'down',
        brush: 'brushDown',
        letRing: true,
        notes: voicingToNotes(voicings[4]!.frets, true),
      },
    ],
  });

  return generateCustomExercise({
    id: 'factory-21-pop-strum-g',
    title: 'Rasgueo Pop: I–V–vi–IV en G',
    subtitle: 'G – D – Em – C abierto · Patrón ↓ · ↓↑ · ↑↓↑ (1, 2, 2y, 3y, 4, 4y)',
    bpm: 92,
    tuning: gtr.notes,
    root: parsePitchName('G'),
    scale: gIonian,
    drumStyle: 'ballad',
    difficulty: 'beginner',
    tags: ['fábrica', 'rasgueo', 'acordes', 'pop'],
    bars,
  });
}

/** #22 Galope en Drop D con palm mute (`D5`) y cortes acentuados en `F5` y `G5`. */
export function buildDropDGallop(): ScoreDocument {
  const dropD = findTuning('guitar6-drop-d')!;
  const dAeolian = findScale('aeolian')!;
  const power = (fret: number, extra: Partial<CustomNoteSpec> = {}): CustomNoteSpec[] =>
    [0, 1, 2].map((stringIndex) => ({ stringIndex, fret, ...extra }));

  const d5Mute = power(0);
  const f5Hit: CustomBeatSpec = {
    duration: 4,
    pickStroke: 'down',
    notes: power(3, { accent: 'heavy' }),
  };
  const g5Hit: CustomBeatSpec = {
    duration: 4,
    pickStroke: 'down',
    notes: power(5, { accent: 'heavy' }),
  };
  const g = () => buildGallopBeatGroup(d5Mute, { palmMute: true });

  return generateCustomExercise({
    id: 'factory-22-drop-d-gallop',
    title: 'Galope en Drop D (Palm Mute)',
    subtitle: 'D2 A2 D3 G3 B3 E4 · Galope corchea + 2 semicorcheas con D5, F5 y G5',
    bpm: 120,
    tuning: dropD.notes,
    root: parsePitchName('D'),
    scale: dAeolian,
    drumStyle: 'rock',
    difficulty: 'intermediate',
    tags: ['fábrica', 'drop d', 'galope', 'metal', 'palm mute'],
    bars: [
      { section: 'D5 – F5', beats: [...g(), ...g(), ...g(), f5Hit] },
      { section: 'D5 – G5', beats: [...g(), ...g(), ...g(), g5Hit] },
      { section: 'D5 – F5 – G5', beats: [...g(), ...g(), f5Hit, g5Hit] },
      {
        section: 'D5',
        beats: [
          ...g(),
          ...g(),
          { duration: 2, pickStroke: 'down', letRing: true, notes: power(0, { accent: 'heavy', letRing: true }) },
        ],
      },
    ],
  });
}

/** #23 Riff de 7 cuerdas en Si estándar (`B1` al aire con palm mute y acordes `C5`/`D5`/`B5`). */
export function buildSevenStringRiff(): ScoreDocument {
  const gtr7 = findTuning('guitar7-standard')!;
  const bPhrygian = findScale('phrygian')!;
  const pedal16 = (count: number): CustomBeatSpec[] =>
    alternatingBeats(
      Array.from({ length: count }, () => [{ stringIndex: 0, fret: 0, palmMute: true }]),
      16
    ).map((bt) => ({ ...bt, palmMute: true }));
  const power7 = (baseFret: number, duration: CustomBeatSpec['duration'] = 4, letRing = false): CustomBeatSpec => ({
    duration,
    pickStroke: 'down',
    ...(letRing ? { letRing: true } : {}),
    notes: [
      { stringIndex: 0, fret: baseFret, accent: 'heavy', letRing },
      { stringIndex: 1, fret: baseFret + 2, accent: 'heavy', letRing },
    ],
  });

  return generateCustomExercise({
    id: 'factory-23-seven-string-b-riff',
    title: 'Riff de 7 Cuerdas en B Estándar',
    subtitle: 'B1 E2 A2 D3 G3 B3 E4 · Semicorcheas palm mute sobre 7.ª + C5 y D5',
    bpm: 110,
    tuning: gtr7.notes,
    root: parsePitchName('B'),
    scale: bPhrygian,
    drumStyle: 'rock',
    difficulty: 'intermediate',
    tags: ['fábrica', '7 cuerdas', 'metal', 'palm mute', 'frigio'],
    bars: [
      { section: 'B5 – C5', beats: [...pedal16(12), power7(1)] },
      { section: 'B5 – D5', beats: [...pedal16(12), power7(3)] },
      { section: 'D5 – C5', beats: [...pedal16(8), power7(3), power7(1)] },
      { section: 'B5', beats: [...pedal16(8), power7(0, 2, true)] },
    ],
  });
}

/** #24 Arpegio de Do mayor en las 5 formas CAGED (Do → La → Sol → Mi → Re) en tresillos. */
export function buildCagedArpeggioC(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const c = parsePitchName('C');
  const arpMaj = findScale('arp-maj')!;
  const positions = listScalePositions({
    tuning: gtr.notes,
    root: c,
    scale: arpMaj,
    system: 'caged',
    maxFret: 22,
  }).slice(0, 5);

  const triplet = { enter: 3, in: 2 } as const;
  const bars = positions.map((pos) => {
    const firstRoot = Math.max(0, pos.notes.findIndex((n) => n.role === 'root'));
    const cycle = [
      ...pos.notes.slice(firstRoot),
      ...pos.notes.slice(0, -1).reverse(),
      ...pos.notes.slice(1),
    ];
    const twelve = cycle.slice(0, 12);
    return {
      section: `Forma de ${pos.shapeName ?? 'CAGED'}`,
      beats: alternatingBeats(
        twelve.map((n) => [{ stringIndex: n.stringIndex, fret: n.fret, pitch: n.pitch }]),
        8,
        triplet
      ),
    };
  });
  const closingRoot = positions[4]!.notes.find((n) => n.role === 'root') ?? positions[4]!.notes[0]!;
  bars.push({
    section: 'C',
    beats: [
      {
        duration: 1,
        pickStroke: 'down',
        letRing: true,
        notes: [{ stringIndex: closingRoot.stringIndex, fret: closingRoot.fret, pitch: closingRoot.pitch }],
      },
    ],
  });

  return generateCustomExercise({
    id: 'factory-24-caged-arpeggio-c',
    title: 'Arpegio de C Mayor en las 5 Formas CAGED',
    subtitle: 'Tríada C → A → G → E → D a lo largo del mástil (Tresillos)',
    bpm: 95,
    tuning: gtr.notes,
    root: c,
    scale: arpMaj,
    keySignature: { fifths: 0, mode: 'major' },
    drumStyle: 'hihat',
    difficulty: 'intermediate',
    tags: ['fábrica', 'arpegios', 'caged'],
    bars,
  });
}

/** #26 Cadencia andaluza (`Am – G – F – E`) con frase de frigio dominante abierto sobre E. */
export function buildAndalusianPhrygian(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const gtrMidis = gtr.notes.map(spelledToMidi);
  const aeolian = findScale('aeolian')!;
  const aAeol = harmonizeScale(parsePitchName('A'), aeolian, 3);
  const phrygDom = findScale('phrygian-dominant')!;
  const eRoot = parsePitchName('E');
  const eMaj: ChordQuality = findQuality('maj')!;

  const barChords = [aAeol[0]!, aAeol[6]!, aAeol[5]!];
  const arpeggiate16 = (chordRoot: PitchName, q: ChordQuality): CustomBeatSpec[] => {
    const v = generateVoicings(gtrMidis, chordRoot, q, { maxResults: 1 })[0]!;
    const rawNotes = voicingToNotes(v.frets);
    const seq =
      rawNotes.length >= 6
        ? [0, 1, 2, 3, 4, 5, 4, 3]
        : rawNotes.length === 5
          ? [0, 1, 2, 3, 4, 3, 2, 1]
          : [0, 1, 2, 3, 2, 1, 2, 3];
    const sixteen = [...seq, ...seq].map((idx) => [rawNotes[idx % rawNotes.length]!]);
    return alternatingBeats(sixteen, 16);
  };

  const bars = barChords.map((ch) => ({
    section: ch.symbol,
    beats: arpeggiate16(ch.root, ch.quality!),
  }));

  const openPhryg = listScalePositions({
    tuning: gtr.notes,
    root: eRoot,
    scale: phrygDom,
    system: 'caged',
    maxFret: 22,
  })[0]!;
  const phrygRun = [
    ...openPhryg.notes,
    ...openPhryg.notes.slice(0, -1).reverse(),
  ].slice(0, 16);
  bars.push({
    section: 'E',
    beats: alternatingBeats(
      phrygRun.map((n) => [{ stringIndex: n.stringIndex, fret: n.fret, pitch: n.pitch }]),
      16
    ),
  });

  const openE = generateVoicings(gtrMidis, eRoot, eMaj, { zone: 'open', maxResults: 1 })[0]!;
  bars.push({
    section: 'E',
    beats: [
      {
        duration: 1,
        pickStroke: 'down',
        brush: 'brushDown',
        letRing: true,
        notes: voicingToNotes(openE.frets, true),
      },
    ],
  });

  return generateCustomExercise({
    id: 'factory-26-andalusian-phrygian',
    title: 'Cadencia Andaluza con Frigio Dominante',
    subtitle: 'Am – G – F arpegiados → E frigio dominante abierto (Semicorcheas)',
    bpm: 85,
    tuning: gtr.notes,
    root: eRoot,
    scale: phrygDom,
    keySignature: { fifths: 0, mode: 'minor' },
    drumStyle: 'ballad',
    difficulty: 'intermediate',
    tags: ['fábrica', 'flamenco', 'frigio dominante', 'arpegios'],
    bars,
    accompanimentChords: [
      { root: aAeol[0]!.root, qualityId: aAeol[0]!.quality!.id },
      { root: aAeol[6]!.root, qualityId: aAeol[6]!.quality!.id },
      { root: aAeol[5]!.root, qualityId: aAeol[5]!.quality!.id },
      { root: eRoot, qualityId: eMaj.id },
      { root: eRoot, qualityId: eMaj.id },
    ],
  });
}
