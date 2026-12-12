// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Ejercicios de fábrica armados con el generador de escalas: escalas por posición, cromático,
 * arpegios, ii–V–I y sweep (Specs 010 y 020). La lista completa está en `factory-examples.ts`.
 */

import { findScale, type ScaleDefinition } from '../music/scales';
import { parsePitchName, type PitchName, type SpelledNote } from '../music/spelling';
import { defaultFretCount, findTuning } from '../music/tunings';
import type { ScoreDocument, ScoreNote } from './model';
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
  generateScaleExercise,
  type ScaleExerciseOptions,
} from './scale-generator';

/**
 * Recursos expresivos de blues en la subida de la caja abierta de Mi:
 * - bend de tono completo en la 4.ª (La, 3.ª cuerda traste 2) hasta la 5.ª (Si), con retorno;
 * - slide de la nota *blue* (♭5, Si♭ en la 5.ª cuerda traste 1) a la 5.ª (traste 2), misma cuerda.
 */
export function decorateBluesExpressive(doc: ScoreDocument): ScoreDocument {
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
export function buildChromaticWarmup(): ScoreDocument {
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

export function buildScalePreset(spec: {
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
export function buildIiViProgression(): ScoreDocument {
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
export function buildSweepTriads(): ScoreDocument {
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
    subtitle: 'A menor / A mayor · 5 y 3 cuerdas (traste 12)',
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
