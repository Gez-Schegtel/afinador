// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Paquete curado de fábrica: 26 ejercicios y estudios multipista determinísticos
 * generados al vuelo sobre `ScoreDocument` (Specs 010 y 020).
 */

import { findQuality, type ChordQuality } from '../music/chords';
import { harmonizeScale } from '../music/harmony';
import { findScale, spellScale, type ScaleDefinition } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../music/spelling';
import { defaultFretCount, findTuning } from '../music/tunings';
import { generateVoicings } from '../music/voicings';
import { type PickStroke, type ScoreDocument, type ScoreNote } from './model';
import {
  buildFretboardScaleMap,
  listScalePositions,
  listSweepForms,
  type FingeringSystem,
  type FrettedScaleNote,
} from './scale-fingering';
import {
  applyMelodicPattern,
  buildDroneTrackForBars,
  buildGallopBeatGroup,
  generateCustomExercise,
  generateScaleExercise,
  type CustomBeatSpec,
  type CustomNoteSpec,
  type ScaleExerciseOptions,
} from './scale-generator';

export interface FactoryPresetMeta {
  readonly id: string;
  readonly summary: string;
}

/**
 * Recursos expresivos de blues en la subida de la caja abierta de Mi:
 * - bend de tono completo en la 4.ª (La, 3.ª cuerda traste 2) hasta la 5.ª (Si), con retorno;
 * - slide de la nota *blue* (♭5, Si♭ en la 5.ª cuerda traste 1) a la 5.ª (traste 2), misma cuerda.
 */
function decorateBluesExpressive(doc: ScoreDocument): ScoreDocument {
  const tr = doc.tracks[0];
  if (!tr) return doc;
  let bendDone = false;
  let slideDone = false;
  const updatedBars = tr.bars.map((bar) => ({
    ...bar,
    voices: bar.voices.map((v, vi) => {
      if (vi !== 0) return v;
      return {
        ...v,
        beats: v.beats.map((bt) => {
          const n = bt.notes[0];
          if (!n) return bt;
          if (!bendDone && n.stringIndex === 3 && n.fret === 2) {
            bendDone = true;
            const bent: ScoreNote = {
              ...n,
              hammerOrPull: false,
              bendPoints: [
                { offset: 0, value: 0 },
                { offset: 50, value: 4 },
                { offset: 100, value: 0 },
              ],
            };
            return { ...bt, notes: [bent, ...bt.notes.slice(1)] };
          }
          if (!slideDone && n.stringIndex === 1 && n.fret === 1) {
            slideDone = true;
            const slid: ScoreNote = { ...n, hammerOrPull: false, slideOut: 'legato' };
            return { ...bt, notes: [slid, ...bt.notes.slice(1)] };
          }
          return bt;
        }),
      };
    }),
  }));
  return {
    ...doc,
    tracks: [{ ...tr, bars: updatedBars }, ...doc.tracks.slice(1)],
  };
}

/**
 * Clásico «1-2-3-4» (un dedo por traste): trastes 1-2-3-4 en cada cuerda de la 6.ª a la 1.ª y
 * vuelta 4-3-2-1 de la 1.ª a la 6.ª. 48 corcheas = 6 compases exactos, en bucle sin cortes.
 */
function buildChromaticWarmup(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const chrom = findScale('chromatic')!;
  const root = parsePitchName('E');
  const map = buildFretboardScaleMap(gtr.notes, root, chrom, 4);
  const at = (stringIndex: number, fret: number): FrettedScaleNote =>
    map.find((n) => n.stringIndex === stringIndex && n.fret === fret)!;
  const sequence: FrettedScaleNote[] = [];
  for (let s = 0; s < gtr.notes.length; s++) {
    for (let fret = 1; fret <= 4; fret++) sequence.push(at(s, fret));
  }
  for (let s = gtr.notes.length - 1; s >= 0; s--) {
    for (let fret = 4; fret >= 1; fret--) sequence.push(at(s, fret));
  }
  return generateScaleExercise({
    id: 'factory-01-chromatic',
    title: 'Calentamiento Cromático 1-2-3-4',
    subtitle: 'Un dedo por traste · Púa alterna + Batería Rock',
    bpm: 90,
    tuning: gtr.notes,
    root,
    scale: chrom,
    system: 'single-string',
    sequence,
    closeOnRoot: false,
    pattern: 'asc-desc',
    rhythm: 'eighth',
    articulation: 'alternate',
    drumStyle: 'rock',
    difficulty: 'beginner',
    tags: ['fábrica', 'calentamiento', 'púa alterna'],
  });
}

interface PositionSelector {
  readonly minFret?: number;
  readonly startString?: number;
  readonly startFret?: number;
}

function selectPositionIndex(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  system: FingeringSystem,
  maxFret: number,
  match?: PositionSelector
): number {
  if (!match) return 1;
  const positions = listScalePositions({ tuning, root, scale, system, maxFret });
  const found = positions.find((p) => {
    const first = p.notes[0];
    if (match.minFret !== undefined && p.minFret !== match.minFret) return false;
    if (match.startString !== undefined && first?.stringIndex !== match.startString) return false;
    if (match.startFret !== undefined && first?.fret !== match.startFret) return false;
    return true;
  });
  return found?.index ?? 1;
}

function buildScalePreset(spec: {
  id: string;
  title: string;
  subtitle: string;
  tuningId?: string;
  scaleId: string;
  root: string;
  bpm: number;
  system: ScaleExerciseOptions['system'];
  positionMatch?: PositionSelector;
  sweepStrings?: 3 | 4 | 5;
  pattern: ScaleExerciseOptions['pattern'];
  rhythm: ScaleExerciseOptions['rhythm'];
  articulation: ScaleExerciseOptions['articulation'];
  drumStyle: ScaleExerciseOptions['drumStyle'];
  modalDrone: boolean;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  tags: readonly string[];
}): ScoreDocument {
  const tuning = findTuning(spec.tuningId ?? 'guitar6-standard')!;
  const scale = findScale(spec.scaleId)!;
  const root = parsePitchName(spec.root);
  const maxFret = defaultFretCount(tuning.instrument);
  const position = selectPositionIndex(tuning.notes, root, scale, spec.system, maxFret, spec.positionMatch);
  return generateScaleExercise({
    id: spec.id,
    title: spec.title,
    subtitle: spec.subtitle,
    bpm: spec.bpm,
    tuning: tuning.notes,
    instrumentFamily: tuning.instrument.startsWith('bass') ? 'bass' : 'guitar',
    root,
    scale,
    system: spec.system,
    position,
    maxFret,
    sweepStrings: spec.sweepStrings,
    pattern: spec.pattern,
    rhythm: spec.rhythm,
    articulation: spec.articulation,
    drumStyle: spec.drumStyle,
    modalDrone: spec.modalDrone,
    difficulty: spec.difficulty,
    tags: ['fábrica', ...spec.tags],
  });
}

/**
 * Elige un arpegio compacto de 5 notas (1-3-5-7-8) entre `minFret` y `maxFret` sin cuerdas al aire,
 * partiendo de la fundamental más cercana a `prevEndMidi` para cuidar la conducción de voces.
 */
function buildCompactChordArpeggio(
  tuning: readonly SpelledNote[],
  chord: { readonly root: PitchName; readonly scale: ScaleDefinition },
  prevEndMidi: number | undefined,
  initialRootMidi: number,
  minFret: number = 2,
  maxFret: number = 8
): FrettedScaleNote[] {
  const map = buildFretboardScaleMap(tuning, chord.root, chord.scale, maxFret).filter(
    (n) => n.fret >= minFret && n.fret <= maxFret
  );
  const roots = map.filter((n) => n.role === 'root');
  const uniqueRootMidis = [...new Set(roots.map((n) => n.midi))];
  const startMidi =
    prevEndMidi === undefined
      ? initialRootMidi
      : uniqueRootMidis
          .filter((m) => m !== prevEndMidi)
          .sort((a, b) => Math.abs(a - prevEndMidi) - Math.abs(b - prevEndMidi) || a - b)[0] ??
        initialRootMidi;

  const intervals = [...chord.scale.intervals, 12];
  const targetMidis = intervals.slice(0, 5).map((st) => startMidi + st);
  const pools = targetMidis.map((midi) => map.filter((n) => n.midi === midi));

  let best: FrettedScaleNote[] | undefined;
  let bestScore = Number.POSITIVE_INFINITY;

  const search = (idx: number, minStr: number, acc: FrettedScaleNote[]): void => {
    if (idx === pools.length) {
      const frets = acc.map((n) => n.fret);
      const span = Math.max(...frets) - Math.min(...frets);
      const lowFret = Math.min(...frets);
      const score = span * 100 + lowFret;
      if (score < bestScore) {
        bestScore = score;
        best = [...acc];
      }
      return;
    }
    for (const cand of pools[idx]!) {
      if (cand.stringIndex < minStr) continue;
      acc.push(cand);
      search(idx + 1, cand.stringIndex, acc);
      acc.pop();
    }
  };
  search(0, 0, []);

  if (!best || best.length < 5) {
    throw new Error(`No se encontró arpegio compacto en trastes ${minFret}-${maxFret}`);
  }
  return [best[0]!, best[1]!, best[2]!, best[3]!, best[4]!, best[3]!, best[2]!, best[1]!];
}

/**
 * II–V–I en Do mayor con arpegios de cuatríada 1-3-5-7-8-7-5-3 (una corchea por nota), con
 * conducción de voces en la zona central (trastes 2–8, sin cuerdas al aire) y resolución en Do.
 */
function buildIiViProgression(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const chords = [
    { root: parsePitchName('D'), scale: findScale('arp-m7')!, name: 'Dm7' },
    { root: parsePitchName('G'), scale: findScale('arp-7')!, name: 'G7' },
    { root: parsePitchName('C'), scale: findScale('arp-maj7')!, name: 'Cmaj7' },
  ];
  const sequence: FrettedScaleNote[] = [];
  let lastChordRoot: FrettedScaleNote | undefined;
  for (let i = 0; i < chords.length; i++) {
    const chord = chords[i]!;
    const prevEnd = sequence.length > 0 ? sequence[sequence.length - 1]!.midi : undefined;
    const arp = buildCompactChordArpeggio(gtr.notes, chord, prevEnd, 50);
    if (i === 2) lastChordRoot = arp[0];
    sequence.push(...arp);
  }
  sequence.push(lastChordRoot!); // resolución: se alarga como redonda en el compás 4

  const cMajor = findScale('ionian')!;
  const doc = generateScaleExercise({
    id: 'factory-15-ii-v-i',
    title: 'Progresión II–V–I (Dm7 → G7 → Cmaj7)',
    subtitle: 'Arpegios de cuatríada 1-3-5-7 · Swing / Shuffle',
    bpm: 100,
    tuning: gtr.notes,
    root: parsePitchName('C'),
    scale: cMajor,
    system: 'two-octaves',
    sequence,
    pattern: 'asc',
    rhythm: 'eighth',
    articulation: 'alternate',
    drumStyle: 'shuffle',
    modalDrone: false,
    difficulty: 'intermediate',
    tags: ['fábrica', 'arpegios', 'ii-v-i', 'jazz'],
    origin: { kind: 'factory', sourceId: 'ii-v-i', sourceName: 'Fábrica' },
  });

  const barChords = doc.masterBars.map((_, i) => chords[Math.min(i, chords.length - 1)]!);
  return {
    ...doc,
    masterBars: doc.masterBars.map((mb, i) => ({
      ...mb,
      section: { text: barChords[i]!.name },
    })),
    tracks: [...doc.tracks, buildDroneTrackForBars(barChords)],
    // Contexto tonal: Do mayor (todas las notas de la progresión son diatónicas).
    scaleContext: { ...doc.scaleContext!, rootMidi: lastChordRoot!.midi },
  };
}

/**
 * Sweep de tríadas de La menor y La mayor en el traste 12: un ciclo cerrado de 5 cuerdas por
 * compás y luego dos ciclos de 3 cuerdas por compás (tresillos de corchea), y cierre en La.
 */
function buildSweepTriads(): ScoreDocument {
  const gtr = findTuning('guitar6-standard')!;
  const root = parsePitchName('A');
  const minor = findScale('arp-min')!;
  const major = findScale('arp-maj')!;
  // Forma desde la fundamental en la zona del traste 12 (La en la 5.ª o en la 3.ª cuerda).
  const cycle = (scale: typeof minor, sweepStrings: 3 | 5) => {
    const form = listSweepForms({ tuning: gtr.notes, root, scale, sweepStrings }).find(
      (f) => f[0]!.role === 'root' && Math.min(...f.map((n) => n.fret)) >= 12
    )!;
    return applyMelodicPattern(form, 'sweep');
  };
  const majorTop = cycle(major, 3);
  const sequence: FrettedScaleNote[] = [
    ...cycle(minor, 5),
    ...cycle(major, 5),
    ...cycle(minor, 3),
    ...cycle(minor, 3),
    ...majorTop,
    ...majorTop,
    majorTop[0]!, // cierre en La (3.ª cuerda, traste 14)
  ];
  return generateScaleExercise({
    id: 'factory-14-sweep-triads',
    title: 'Arpegios de Tríada Mayor y Menor (Sweep Picking)',
    subtitle: 'La menor / La mayor · 5 y 3 cuerdas (traste 12)',
    bpm: 100,
    tuning: gtr.notes,
    root,
    scale: minor,
    system: 'sweep',
    sequence,
    pattern: 'sweep',
    rhythm: 'triplet-eighth',
    articulation: 'legato',
    drumStyle: 'hihat',
    difficulty: 'advanced',
    tags: ['fábrica', 'arpegios', 'sweep picking'],
  });
}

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
function buildBluesBoogie12Bars(): ScoreDocument {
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
    title: 'Blues de 12 Compases en La (Shuffle Boogie)',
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
function buildBassBluesShuffle(): ScoreDocument {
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
    title: 'Línea de Bajo Shuffle sobre Blues en La',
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
function buildBassPop1585(): ScoreDocument {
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

/** #20 Walking Bass sobre II–V–I en Do con aproximación cromática marcada en el pulso 4. */
function buildBassWalkingIiVi(): ScoreDocument {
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
    title: 'Walking Bass sobre II–V–I en Do',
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

/** #21 Rasgueo Pop: I–V–vi–IV en Sol (`G – D – Em – C`) con patrón `↓ · ↓↑ · ↑↓↑`. */
function buildPopStrumG(): ScoreDocument {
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
    title: 'Rasgueo Pop: I–V–vi–IV en Sol',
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
function buildDropDGallop(): ScoreDocument {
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
function buildSevenStringRiff(): ScoreDocument {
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
    title: 'Riff de 7 Cuerdas en Si Estándar',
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
function buildCagedArpeggioC(): ScoreDocument {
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
    section: 'Do',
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
    title: 'Arpegio de Do Mayor en las 5 Formas CAGED',
    subtitle: 'Tríada Do → La → Sol → Mi → Re a lo largo del mástil (Tresillos)',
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
function buildAndalusianPhrygian(): ScoreDocument {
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

let cachedExamples: readonly ScoreDocument[] | null = null;

/** Devuelve los 26 ejercicios curados de fábrica (memorizados en memoria). */
export function getFactoryExamples(): readonly ScoreDocument[] {
  if (cachedExamples) return cachedExamples;

  cachedExamples = [
    buildChromaticWarmup(),
    buildScalePreset({
      id: 'factory-02-penta-am',
      title: 'Pentatónica Menor de La (Caja 1)',
      subtitle: 'Backing Rock 4/4',
      scaleId: 'pentatonic-minor',
      root: 'A',
      bpm: 100,
      system: 'caged',
      positionMatch: { minFret: 5 },
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'beginner',
      tags: ['pentatónica', 'rock'],
    }),
    decorateBluesExpressive(
      buildScalePreset({
        id: 'factory-03-blues-em',
        title: 'Escala de Blues de Mi Menor',
        subtitle: 'Con Bends y Slides',
        scaleId: 'blues-minor',
        root: 'E',
        bpm: 95,
        system: 'caged',
        positionMatch: { minFret: 0 },
        pattern: 'asc-desc',
        rhythm: 'eighth',
        articulation: 'legato',
        drumStyle: 'rock',
        modalDrone: true,
        difficulty: 'beginner',
        tags: ['blues', 'bends', 'slides'],
      })
    ),
    buildScalePreset({
      id: 'factory-04-ionian-c',
      title: 'Modo Jónico (Do Mayor) — 3NPS',
      subtitle: '3 Notas por Cuerda',
      scaleId: 'ionian',
      root: 'C',
      bpm: 110,
      system: '3nps',
      positionMatch: { startString: 0, startFret: 8 },
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      drumStyle: 'hihat',
      modalDrone: false,
      difficulty: 'beginner',
      tags: ['modos', 'jónico', '3nps'],
    }),
    buildScalePreset({
      id: 'factory-05-dorian-d',
      title: 'Modo Dórico en Re (Grupos de 3 + Vamp Dm7)',
      subtitle: '6ª mayor característica',
      scaleId: 'dorian',
      root: 'D',
      bpm: 105,
      system: 'caged',
      positionMatch: { minFret: 9 },
      pattern: 'groups-3',
      rhythm: 'triplet-eighth',
      articulation: 'legato',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['modos', 'dórico'],
    }),
    buildScalePreset({
      id: 'factory-06-phrygian-e',
      title: 'Modo Frigio en Mi (Terceras + Drone Em)',
      subtitle: '2ª menor característica',
      scaleId: 'phrygian',
      root: 'E',
      bpm: 110,
      system: 'caged',
      positionMatch: { minFret: 0 },
      pattern: 'thirds',
      rhythm: 'eighth',
      articulation: 'palm-mute',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['modos', 'frigio'],
    }),
    buildScalePreset({
      id: 'factory-07-lydian-f',
      title: 'Modo Lidio en Fa (+ Drone Fmaj7♯11)',
      subtitle: '4ª aumentada (♯4) característica',
      scaleId: 'lydian',
      root: 'F',
      bpm: 100,
      system: 'two-octaves',
      positionMatch: { startString: 0, startFret: 1 },
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'legato',
      drumStyle: 'ballad',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['modos', 'lidio'],
    }),
    buildScalePreset({
      id: 'factory-08-mixolydian-g',
      title: 'Modo Mixolidio en Sol (Grupos de 4 + Vamp G7)',
      subtitle: '7ª menor característica',
      scaleId: 'mixolydian',
      root: 'G',
      bpm: 115,
      system: '3nps',
      positionMatch: { startString: 0, startFret: 3 },
      pattern: 'groups-4',
      rhythm: 'sixteenth',
      articulation: 'alternate',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['modos', 'mixolidio', 'stoner'],
    }),
    buildScalePreset({
      id: 'factory-09-aeolian-am',
      title: 'Modo Eólico en La Menor (Legato 3NPS)',
      subtitle: '6ª menor característica',
      scaleId: 'aeolian',
      root: 'A',
      bpm: 120,
      system: '3nps',
      positionMatch: { startString: 0, startFret: 5 },
      pattern: 'asc-desc',
      rhythm: 'triplet-eighth',
      articulation: 'legato',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['modos', 'eólico', 'legato'],
    }),
    buildScalePreset({
      id: 'factory-10-locrian-b',
      title: 'Modo Locrio en Si (+ Drone Bm7♭5)',
      subtitle: '♭2 y ♭5 características',
      scaleId: 'locrian',
      root: 'B',
      bpm: 95,
      system: 'caged',
      positionMatch: { minFret: 7 },
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      drumStyle: 'hihat',
      modalDrone: true,
      difficulty: 'advanced',
      tags: ['modos', 'locrio'],
    }),
    buildScalePreset({
      id: 'factory-11-harmonic-minor-am',
      title: 'Menor Armónica en La (Pedal Tone Neoclásico)',
      subtitle: 'Nota pivote + 7ª mayor',
      scaleId: 'harmonic-minor',
      root: 'A',
      bpm: 125,
      system: '3nps',
      positionMatch: { startString: 0, startFret: 5 },
      pattern: 'pedal-tone',
      rhythm: 'sixteenth',
      articulation: 'alternate',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'advanced',
      tags: ['menor armónica', 'neoclásico', 'pedal tone'],
    }),
    buildScalePreset({
      id: 'factory-12-phrygian-dominant-e',
      title: 'Frigio Dominante en Mi (Posición Abierta)',
      subtitle: '5º modo menor armónica (V7♭9)',
      scaleId: 'phrygian-dominant',
      root: 'E',
      bpm: 115,
      system: 'caged',
      positionMatch: { minFret: 0 },
      pattern: 'asc-desc',
      rhythm: 'sixteenth',
      articulation: 'palm-mute',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['frigio dominante', 'metal'],
    }),
    buildScalePreset({
      id: 'factory-13-melodic-minor-c',
      title: 'Menor Melódica en Do por Terceras (Swing)',
      subtitle: 'Menor melódica de jazz: 6ª y 7ª mayores al subir y al bajar',
      scaleId: 'melodic-minor',
      root: 'C',
      bpm: 110,
      system: 'two-octaves',
      positionMatch: { startString: 1, startFret: 3 },
      pattern: 'thirds',
      rhythm: 'eighth',
      articulation: 'alternate',
      drumStyle: 'shuffle',
      modalDrone: true,
      difficulty: 'advanced',
      tags: ['menor melódica', 'jazz'],
    }),
    buildSweepTriads(),
    buildIiViProgression(),
    buildScalePreset({
      id: 'factory-16-bass-dorian',
      title: 'Modo Dórico en Mi para Bajo de 4 Cuerdas (2 Octavas)',
      subtitle: 'Bajo 4 cuerdas estándar (E1 A1 D2 G2) · 6ª mayor característica',
      tuningId: 'bass4-standard',
      scaleId: 'dorian',
      root: 'E',
      bpm: 100,
      system: 'two-octaves',
      positionMatch: { startString: 0, startFret: 0 },
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      drumStyle: 'rock',
      modalDrone: true,
      difficulty: 'intermediate',
      tags: ['bajo', 'dórico', 'groove'],
    }),
    buildBluesBoogie12Bars(),
    buildBassBluesShuffle(),
    buildBassPop1585(),
    buildBassWalkingIiVi(),
    buildPopStrumG(),
    buildDropDGallop(),
    buildSevenStringRiff(),
    buildCagedArpeggioC(),
    generateScaleExercise({
      id: 'factory-25-penta-am-neck-tour',
      title: 'Pentatónica Menor de La por Todo el Mástil',
      subtitle: 'Las 5 cajas CAGED en orden y de vuelta (Spec 015)',
      bpm: 105,
      tuning: findTuning('guitar6-standard')!.notes,
      root: parsePitchName('A'),
      scale: findScale('pentatonic-minor')!,
      system: 'caged',
      maxFret: 13,
      pattern: 'neck-tour',
      rhythm: 'eighth',
      articulation: 'alternate',
      drumStyle: 'rock',
      backing: 'pedal',
      difficulty: 'intermediate',
      tags: ['fábrica', 'pentatónica', 'caged', 'recorrido'],
    }),
    buildAndalusianPhrygian(),
  ];

  return cachedExamples;
}
