// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Algoritmos determinísticos de digitación sobre el diapasón para escalas, modos y arpegios
 * (Spec 010). Cero tablas rígidas: funciona sobre cualquier afinación de 4 a 8 cuerdas.
 */

import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../music/spelling';
import { spellScale, type ScaleDefinition } from '../music/scales';

export type FingeringSystem =
  | '3nps'
  | 'caged'
  | 'two-octaves'
  | 'single-string'
  | 'sweep';

export const FINGERING_SYSTEM_LABELS: Readonly<Record<FingeringSystem, string>> = {
  caged: 'Caja / Posición fija (CAGED)',
  '3nps': '3 Notas por Cuerda (3NPS · 2NPS en pentatónicas)',
  'two-octaves': '2 Octavas desde tónica',
  'single-string': 'Horizontal en 1 cuerda',
  sweep: 'Sweep Picking (Arpegio)',
};

export type FretboardNoteRole = 'root' | 'chord' | 'characteristic' | 'scale';

export interface FrettedScaleNote {
  readonly stringIndex: number;
  readonly fret: number;
  readonly midi: number;
  readonly pitch: PitchName;
  readonly degreeLabel: string;
  readonly role: FretboardNoteRole;
}

export interface FingeringRequest {
  readonly tuning: readonly SpelledNote[];
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly system: FingeringSystem;
  /** Posición elegida (1..N según sistema y cantidad de trastes). */
  readonly position?: number;
  /** Índice de cuerda (0 = más grave) para `single-string`. */
  readonly stringIndex?: number;
  /** Cantidad de cuerdas agudas a barrer en `sweep` (3, 4 o 5). */
  readonly sweepStrings?: 3 | 4 | 5;
  readonly maxFret?: number;
}

export interface ScalePosition {
  /** Número de posición 1-based en orden desde la cejuela. */
  readonly index: number;
  readonly minFret: number;
  readonly maxFret: number;
  /** Nombre CAGED de la forma (p. ej. `Do`, `Mim`), solo donde aplica (Spec 015 §2.3). */
  readonly shapeName?: string;
  readonly label: string;
  readonly notes: readonly FrettedScaleNote[];
}

interface ScaleDegreeInfo {
  readonly degreeIndex: number;
  readonly pitch: PitchName;
  readonly degreeLabel: string;
  readonly role: FretboardNoteRole;
}

function buildPcLookup(root: PitchName, scale: ScaleDefinition): Map<number, ScaleDegreeInfo> {
  const spelled = spellScale(root, scale);
  const rootPc = pitchClassOf(root);
  const chordIndices = new Set(scale.chordDegreeIndices);
  const charSet = new Set(scale.characteristicDegrees);
  const map = new Map<number, ScaleDegreeInfo>();

  scale.intervals.forEach((semi, idx) => {
    const pc = mod12(rootPc + semi);
    if (map.has(pc)) return;
    const label = scale.degreeLabels[idx]!;
    let role: FretboardNoteRole = 'scale';
    if (idx === 0) role = 'root';
    else if (charSet.has(label)) role = 'characteristic';
    else if (chordIndices.has(idx)) role = 'chord';
    map.set(pc, {
      degreeIndex: idx,
      pitch: spelled[idx]!,
      degreeLabel: label,
      role,
    });
  });

  return map;
}

function makeNote(
  stringIndex: number,
  fret: number,
  midi: number,
  info: ScaleDegreeInfo
): FrettedScaleNote {
  return {
    stringIndex,
    fret,
    midi,
    pitch: info.pitch,
    degreeLabel: info.degreeLabel,
    role: info.role,
  };
}

/** Mapa completo de notas válidas de la escala en todo el diapasón (para diagrama de vista previa). */
export function buildFretboardScaleMap(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number = 15
): FrettedScaleNote[] {
  const lookup = buildPcLookup(root, scale);
  const out: FrettedScaleNote[] = [];
  tuning.forEach((openNote, stringIndex) => {
    const openMidi = spelledToMidi(openNote);
    for (let fret = 0; fret <= maxFret; fret++) {
      const midi = openMidi + fret;
      const info = lookup.get(mod12(midi));
      if (info) out.push(makeNote(stringIndex, fret, midi, info));
    }
  });
  return out;
}

function findWindowFretsForString(
  openMidi: number,
  lookup: Map<number, ScaleDegreeInfo>,
  minFret: number,
  maxFret: number,
  preferOpenInFirstPos: boolean
): Array<{ fret: number; midi: number; info: ScaleDegreeInfo }> {
  const hits: Array<{ fret: number; midi: number; info: ScaleDegreeInfo }> = [];
  if (preferOpenInFirstPos && minFret <= 1) {
    const openInfo = lookup.get(mod12(openMidi));
    if (openInfo) hits.push({ fret: 0, midi: openMidi, info: openInfo });
  }
  for (let fret = Math.max(preferOpenInFirstPos && minFret <= 1 ? 1 : 0, minFret); fret <= maxFret; fret++) {
    const midi = openMidi + fret;
    const info = lookup.get(mod12(midi));
    if (info) hits.push({ fret, midi, info });
  }
  return hits;
}

const STANDARD_GUITAR6_DIFFS: readonly number[] = [5, 5, 5, 4, 5];

function isStandardGuitar6Tuning(tuning: readonly SpelledNote[]): boolean {
  if (tuning.length !== 6) return false;
  const midis = tuning.map(spelledToMidi);
  return STANDARD_GUITAR6_DIFFS.every((diff, i) => midis[i + 1]! - midis[i]! === diff);
}

function cagedQuality(scale: ScaleDefinition): 'major' | 'minor' | null {
  if (scale.id === 'chromatic') return null;
  if (scale.degreeLabels.includes('3')) return 'major';
  if (scale.degreeLabels.includes('♭3')) return 'minor';
  return null;
}

const CAGED_ANCHORS: ReadonlyArray<{
  readonly offset: number;
  readonly major: string;
  readonly minor: string;
}> = [
  { offset: -1, major: 'Mi', minor: 'Mim' },
  { offset: 2, major: 'Re', minor: 'Rem' },
  { offset: 4, major: 'Do', minor: 'Dom' },
  { offset: 7, major: 'La', minor: 'Lam' },
  { offset: 9, major: 'Sol', minor: 'Solm' },
];

function defaultMaxFretForTuning(tuning: readonly SpelledNote[]): number {
  if (tuning.length === 4) return 20;
  if (tuning.length === 5) return 24;
  if (tuning.length === 6 && spelledToMidi(tuning[0]!) <= 28) return 24;
  return 22;
}

function noteSignature(notes: readonly FrettedScaleNote[]): string {
  return notes.map((n) => `${n.stringIndex}:${n.fret}`).join(',');
}

function positionBounds(notes: readonly FrettedScaleNote[]): { minFret: number; maxFret: number } {
  if (notes.length === 0) return { minFret: 0, maxFret: 0 };
  let minFret = Infinity;
  let maxFret = -Infinity;
  for (const n of notes) {
    if (n.fret < minFret) minFret = n.fret;
    if (n.fret > maxFret) maxFret = n.fret;
  }
  return { minFret, maxFret };
}

function formatPositionLabel(
  index: number,
  minFret: number,
  maxFret: number,
  shapeName?: string
): string {
  const base = `Posición ${index} · trastes ${minFret}–${maxFret}`;
  return shapeName ? `${base} · forma de ${shapeName}` : base;
}

function buildBoxAt(
  tuning: readonly SpelledNote[],
  windowStart: number,
  maxFret: number,
  lookup: Map<number, ScaleDegreeInfo>
): FrettedScaleNote[] {
  const windowEnd = Math.min(maxFret, windowStart + 4);
  const preferOpen = windowStart === 0;
  const result: FrettedScaleNote[] = [];
  let minAllowedMidi = -1;

  tuning.forEach((openNote, stringIndex) => {
    const openMidi = spelledToMidi(openNote);
    const nextString = tuning[stringIndex + 1];
    const nextOpenMidi = nextString ? spelledToMidi(nextString) : Infinity;
    // En posición abierta, una nota pisada que ya suena al aire en la cuerda siguiente se toca
    // al aire (p. ej. el Si del 4.º traste de la 3.ª cuerda pasa a la 2.ª al aire): así lo
    // digitan las cajas abiertas habituales y se evita el estiramiento al 4.º traste.
    const keep = (h: { fret: number; midi: number }) =>
      h.midi > minAllowedMidi && !(preferOpen && h.fret > 0 && h.midi >= nextOpenMidi);
    let hits = findWindowFretsForString(openMidi, lookup, windowStart, windowEnd, preferOpen)
      .filter(keep);

    // Tolerancia de extensión de 1 traste si una cuerda queda vacía
    if (hits.length === 0 && windowEnd + 1 <= maxFret) {
      hits = findWindowFretsForString(openMidi, lookup, windowStart, windowEnd + 1, preferOpen)
        .filter(keep);
    }
    if (hits.length === 0 && windowStart > 0) {
      hits = findWindowFretsForString(openMidi, lookup, windowStart - 1, windowEnd, preferOpen)
        .filter(keep);
    }

    for (const h of hits) {
      result.push(makeNote(stringIndex, h.fret, h.midi, h.info));
      minAllowedMidi = h.midi;
    }
  });

  return result;
}

function listBoxPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number
): ScalePosition[] {
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const lowOpen = spelledToMidi(tuning[0]!);
  const firstRootFret = mod12(rootPc - mod12(lowOpen));
  const quality = isStandardGuitar6Tuning(tuning) ? cagedQuality(scale) : null;

  const seen = new Set<string>();
  const raw: Array<{
    start: number;
    minFret: number;
    maxFret: number;
    shapeName?: string;
    notes: FrettedScaleNote[];
  }> = [];

  for (const anchor of CAGED_ANCHORS) {
    const starts: number[] = [];
    if (anchor.offset === -1 && firstRootFret === 0) {
      starts.push(0);
      for (let s = 11; s <= maxFret; s += 12) starts.push(s);
    } else {
      const first = mod12(firstRootFret + anchor.offset);
      for (let s = first; s <= maxFret; s += 12) starts.push(s);
    }

    for (const start of starts) {
      const notes = buildBoxAt(tuning, start, start + 5, lookup);
      if (notes.length === 0) continue;
      const bounds = positionBounds(notes);
      if (bounds.maxFret > maxFret) continue;
      const sig = noteSignature(notes);
      if (seen.has(sig)) continue;
      seen.add(sig);
      raw.push({
        start,
        minFret: bounds.minFret,
        maxFret: bounds.maxFret,
        ...(quality ? { shapeName: anchor[quality] } : {}),
        notes,
      });
    }
  }

  raw.sort((a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret || a.start - b.start);
  return raw.map((p, i) => ({
    index: i + 1,
    minFret: p.minFret,
    maxFret: p.maxFret,
    ...(p.shapeName ? { shapeName: p.shapeName } : {}),
    label: formatPositionLabel(i + 1, p.minFret, p.maxFret, p.shapeName),
    notes: p.notes,
  }));
}

/**
 * Notas por cuerda fijas a lo largo de todo el mástil: 3 en escalas de 6 a 8 notas (3NPS) y 2 en
 * pentatónicas (2NPS). Si una forma no entra o excede la apertura ergonómica, se descarta (nunca
 * se reemplaza en silencio por una caja, Spec 015 §2.2).
 */
function listNpsPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number
): ScalePosition[] {
  if (!isFingeringSystemAvailable('3nps', scale)) return [];
  const n = scale.intervals.length;
  const perString = n >= 6 ? 3 : 2;
  const sortedIntervals = [...scale.intervals].map(mod12).sort((a, b) => a - b);
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const open0 = spelledToMidi(tuning[0]!);

  const seen = new Set<string>();
  const raw: Array<{
    minFret: number;
    maxFret: number;
    notes: FrettedScaleNote[];
  }> = [];

  for (let startDegIdx = 0; startDegIdx < n; startDegIdx++) {
    const targetStartPc = mod12(rootPc + sortedIntervals[startDegIdx]!);
    const baseFret = mod12(targetStartPc - mod12(open0));

    for (let shift = 0; baseFret + shift <= maxFret; shift += 12) {
      const notes: FrettedScaleNote[] = [];
      let degIdx = startDegIdx;
      let prevMidi = open0 + baseFret + shift - 1;
      let ok = true;
      let maxSpan = 0;

      for (let stringIndex = 0; stringIndex < tuning.length; stringIndex++) {
        const openMidi = spelledToMidi(tuning[stringIndex]!);
        const stringNotes: FrettedScaleNote[] = [];
        for (let count = 0; count < perString; count++) {
          const pc = mod12(rootPc + sortedIntervals[degIdx % n]!);
          const info = lookup.get(pc)!;
          let midi = prevMidi + 1;
          while (mod12(midi) !== pc) midi++;
          const fret = midi - openMidi;
          if (fret < 0 || fret > maxFret) {
            ok = false;
            break;
          }
          stringNotes.push(makeNote(stringIndex, fret, midi, info));
          prevMidi = midi;
          degIdx++;
        }
        if (!ok) break;
        const span = stringNotes[perString - 1]!.fret - stringNotes[0]!.fret;
        if (span > maxSpan) maxSpan = span;
        notes.push(...stringNotes);
      }

      if (!ok || maxSpan > 6) continue;
      const sig = noteSignature(notes);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const bounds = positionBounds(notes);
      raw.push({ minFret: bounds.minFret, maxFret: bounds.maxFret, notes });
    }
  }

  raw.sort((a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret || a.notes[0]!.fret - b.notes[0]!.fret);
  return raw.map((p, i) => ({
    index: i + 1,
    minFret: p.minFret,
    maxFret: p.maxFret,
    label: formatPositionLabel(i + 1, p.minFret, p.maxFret),
    notes: p.notes,
  }));
}

/**
 * Dos octavas completas desde la tónica (en la 6.ª o la 5.ª cuerda, en cada octava donde entren
 * completas hasta `maxFret`), ordenadas por traste y sin repetidas (Spec 015 §2.2).
 */
function listTwoOctavesPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  maxFret: number
): ScalePosition[] {
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const sortedIntervals = [...scale.intervals].map(mod12).sort((a, b) => a - b);
  const expected = sortedIntervals.length * 2 + 1;

  const openMidis = tuning.map(spelledToMidi);
  const walk = (startString: number, startFret: number) => {
    const startMidi = openMidis[startString]! + startFret;
    const targetMidis: number[] = [];
    for (let oct = 0; oct < 2; oct++) {
      for (const st of sortedIntervals) targetMidis.push(startMidi + oct * 12 + st);
    }
    targetMidis.push(startMidi + 24);

    // Alcanzabilidad hacia atrás sin saltear cuerdas para no encerrar el recorrido en el tope del mástil.
    const lastIdx = targetMidis.length - 1;
    const canFinish: boolean[][] = Array.from({ length: targetMidis.length }, () =>
      Array<boolean>(tuning.length).fill(false)
    );
    for (let s = 0; s < tuning.length; s++) {
      const f = targetMidis[lastIdx]! - openMidis[s]!;
      canFinish[lastIdx]![s] = f >= 0 && f <= maxFret;
    }
    for (let i = lastIdx - 1; i >= 0; i--) {
      for (let s = 0; s < tuning.length; s++) {
        const f = targetMidis[i]! - openMidis[s]!;
        if (f < 0 || f > maxFret) continue;
        const maxNext = Math.min(tuning.length - 1, s + 1);
        for (let ns = s; ns <= maxNext; ns++) {
          if (canFinish[i + 1]![ns]) {
            canFinish[i]![s] = true;
            break;
          }
        }
      }
    }

    const notes: FrettedScaleNote[] = [];
    let minString = startString;
    let prevFret = startFret;
    let handCenter = Math.max(2, startFret);
    for (let idx = 0; idx < targetMidis.length; idx++) {
      const targetMidi = targetMidis[idx]!;
      let chosen: { stringIndex: number; fret: number; cost: number } | null = null;
      for (let sIdx = minString; sIdx < tuning.length; sIdx++) {
        const fret = targetMidi - openMidis[sIdx]!;
        if (fret < 0 || fret > maxFret) continue;
        const stretch = fret === 0 ? (handCenter <= 4 ? 0.5 : handCenter) : Math.abs(fret - handCenter);
        const jump = sIdx - minString;
        const skipPenalty = jump > 1 ? 1000 * (jump - 1) : 0;
        const sameStringShift =
          notes.length > 0 && sIdx === minString && Math.abs(fret - prevFret) > 4 ? 3 : 0;
        const deadEndPenalty = canFinish[idx]![sIdx] ? 0 : 1000;
        const cost = stretch + jump * 0.4 + skipPenalty + sameStringShift + deadEndPenalty;
        if (!chosen || cost < chosen.cost) chosen = { stringIndex: sIdx, fret, cost };
      }
      if (!chosen) break;
      notes.push(makeNote(chosen.stringIndex, chosen.fret, targetMidi, lookup.get(mod12(targetMidi))!));
      minString = chosen.stringIndex;
      prevFret = chosen.fret;
      if (chosen.fret > 0) handCenter = 0.7 * handCenter + 0.3 * chosen.fret;
    }
    return notes;
  };

  const candidateStrings = tuning.length >= 2 ? [0, 1] : [0];
  const seen = new Set<string>();
  const raw: Array<{
    minFret: number;
    maxFret: number;
    notes: FrettedScaleNote[];
  }> = [];

  for (const sIdx of candidateStrings) {
    const openMidi = spelledToMidi(tuning[sIdx]!);
    const baseFret = mod12(rootPc - mod12(openMidi));
    for (let f = baseFret; f <= maxFret; f += 12) {
      const notes = walk(sIdx, f);
      if (notes.length < expected) continue;
      const sig = noteSignature(notes);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const bounds = positionBounds(notes);
      raw.push({ minFret: bounds.minFret, maxFret: bounds.maxFret, notes });
    }
  }

  raw.sort(
    (a, b) =>
      a.minFret - b.minFret ||
      a.maxFret - b.maxFret ||
      a.notes[0]!.fret - b.notes[0]!.fret ||
      a.notes[0]!.stringIndex - b.notes[0]!.stringIndex
  );

  return raw.map((p, i) => ({
    index: i + 1,
    minFret: p.minFret,
    maxFret: p.maxFret,
    label: formatPositionLabel(i + 1, p.minFret, p.maxFret),
    notes: p.notes,
  }));
}

function generateSingleStringFingering(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  stringIndex: number,
  maxFret: number
): FrettedScaleNote[] {
  const safeIdx = Math.max(0, Math.min(tuning.length - 1, stringIndex));
  const openMidi = spelledToMidi(tuning[safeIdx]!);
  const lookup = buildPcLookup(root, scale);
  const limit = Math.max(15, maxFret);
  const out: FrettedScaleNote[] = [];
  let started = false;

  for (let fret = 0; fret <= limit; fret++) {
    const midi = openMidi + fret;
    const info = lookup.get(mod12(midi));
    if (!info) continue;
    if (!started && info.role === 'root') started = true;
    if (started) {
      out.push(makeNote(safeIdx, fret, midi, info));
    }
  }
  if (out.length < 4) {
    // Fallback si la tónica recién aparece muy arriba del diapasón
    return buildFretboardScaleMap([tuning[safeIdx]!], root, scale, limit).map((n) => ({
      ...n,
      stringIndex: safeIdx,
    }));
  }
  return out;
}

/** Notas del arpegio que se barren: el arpegio entero, o la cuatríada de la escala (1-3-5-7). */
function sweepLookup(root: PitchName, scale: ScaleDefinition): Map<number, ScaleDegreeInfo> {
  const full = buildPcLookup(root, scale);
  if (scale.isArpeggio) return full;
  const rootPc = pitchClassOf(root);
  const chordPcs = new Set(scale.chordDegreeIndices.map((i) => mod12(rootPc + scale.intervals[i]!)));
  return new Map([...full].filter(([pc]) => chordPcs.has(pc)));
}

export interface SweepFormRequest {
  readonly tuning: readonly SpelledNote[];
  readonly root: PitchName;
  readonly scale: ScaleDefinition;
  readonly sweepStrings?: 3 | 4 | 5;
  readonly maxFret?: number;
}

/**
 * Todas las formas de *sweep* del arpegio a lo largo del mástil, ordenadas del traste más grave al
 * más agudo: una por inversión (desde la fundamental, la 3.ª, la 5.ª…) y octava. Cada forma usa
 * notas **consecutivas** del arpegio, una por cuerda en las cuerdas internas y dos (ligadas) en la
 * cuerda aguda y, con 5 cuerdas, también en la grave (p. ej. La menor: 12–15 en la 5.ª … 12–17 en
 * la 1.ª). Si una nota no entra en la cuerda siguiente sin abrir más de 5 trastes, se toca en la
 * misma cuerda (cuatríadas como maj7). Se descartan las formas con cuerdas al aire, difíciles de
 * apagar al barrer, salvo que no exista ninguna otra.
 */
export function listSweepForms(req: SweepFormRequest): FrettedScaleNote[][] {
  const { tuning, root, scale } = req;
  if (tuning.length === 0) return [];
  const maxFret = req.maxFret ?? 22;
  const lookup = sweepLookup(root, scale);
  const count = Math.min(req.sweepStrings ?? (tuning.length >= 5 ? 5 : 3), tuning.length);
  const startString = tuning.length - count;
  const topString = tuning.length - 1;
  const startOpen = spelledToMidi(tuning[startString]!);
  const openOf = (sIdx: number) => spelledToMidi(tuning[sIdx]!);
  const quota = (sIdx: number) =>
    sIdx === topString || (sIdx === startString && count >= 5) ? 2 : 1;
  const nextChordTone = (midi: number) => {
    let m = midi + 1;
    while (!lookup.has(mod12(m))) m++;
    return m;
  };

  const buildForm = (startFret: number): FrettedScaleNote[] | null => {
    const form: FrettedScaleNote[] = [];
    let minFret = Infinity;
    let maxUsed = -Infinity;
    const fits = (fret: number) => {
      if (fret < 0 || fret > maxFret) return false;
      if (fret === 0) return true;
      return Math.max(maxUsed, fret) - Math.min(minFret, fret) <= 5;
    };
    const place = (sIdx: number, fret: number, midi: number) => {
      form.push(makeNote(sIdx, fret, midi, lookup.get(mod12(midi))!));
      if (fret > 0) {
        minFret = Math.min(minFret, fret);
        maxUsed = Math.max(maxUsed, fret);
      }
    };

    let sIdx = startString;
    let onString = 1;
    let midi = startOpen + startFret;
    place(sIdx, startFret, midi);
    while (!(sIdx === topString && onString >= quota(sIdx))) {
      midi = nextChordTone(midi);
      const here = midi - openOf(sIdx);
      const next = sIdx < topString ? midi - openOf(sIdx + 1) : -1;
      const wantsNext = onString >= quota(sIdx);
      if (sIdx < topString && (wantsNext || !fits(here)) && fits(next)) {
        sIdx++;
        onString = 1;
        place(sIdx, next, midi);
      } else if (fits(here)) {
        onString++;
        place(sIdx, here, midi);
      } else {
        return null;
      }
      if (form.length > 12) return null;
    }
    // Forma completa: sin cuota cumplida en la cuerda grave (p. ej. cortada por el último traste)
    // sería una copia parcial de la forma anterior.
    const onStart = form.filter((n) => n.stringIndex === startString).length;
    return onStart >= quota(startString) ? form : null;
  };

  const forms: FrettedScaleNote[][] = [];
  const startPcs = [...lookup.keys()];
  for (const pc of startPcs) {
    for (let fret = mod12(pc - mod12(startOpen)); fret <= maxFret; fret += 12) {
      const form = buildForm(fret);
      if (form) forms.push(form);
    }
  }
  const lowest = (f: readonly FrettedScaleNote[]) =>
    Math.min(...f.map((n) => (n.fret > 0 ? n.fret : 0)));
  // Arpegios de 5 notas en 3 cuerdas no entran completos: se quedan las formas con fundamental.
  const withRoot = forms.filter((f) => f.some((n) => n.role === 'root'));
  const candidates = withRoot.length > 0 ? withRoot : forms;
  const withoutOpen = candidates.filter((f) => f.every((n) => n.fret > 0));
  const pool = withoutOpen.length > 0 ? withoutOpen : candidates;
  return [...pool].sort((a, b) => lowest(a) - lowest(b) || a[0]!.midi - b[0]!.midi);
}

/**
 * Todas las posiciones disponibles del sistema elegido a lo largo del mástil, ordenadas desde la
 * cejuela y sin duplicados (Spec 015 §2.2–§2.3).
 */
export function listScalePositions(req: Omit<FingeringRequest, 'position'>): ScalePosition[] {
  if (req.tuning.length === 0) return [];
  const maxFret = req.maxFret ?? defaultMaxFretForTuning(req.tuning);

  switch (req.system) {
    case '3nps':
      return listNpsPositions(req.tuning, req.root, req.scale, maxFret);
    case 'two-octaves':
      return listTwoOctavesPositions(req.tuning, req.root, req.scale, maxFret);
    case 'single-string': {
      const notes = generateSingleStringFingering(
        req.tuning,
        req.root,
        req.scale,
        req.stringIndex ?? 0,
        maxFret
      );
      if (notes.length === 0) return [];
      const bounds = positionBounds(notes);
      return [
        {
          index: 1,
          minFret: bounds.minFret,
          maxFret: bounds.maxFret,
          label: formatPositionLabel(1, bounds.minFret, bounds.maxFret),
          notes,
        },
      ];
    }
    case 'sweep': {
      const sweepStrings = req.sweepStrings ?? (req.tuning.length >= 5 ? 5 : 3);
      const forms = listSweepForms({
        tuning: req.tuning,
        root: req.root,
        scale: req.scale,
        sweepStrings,
        maxFret,
      });
      return forms.map((notes, i) => {
        const bounds = positionBounds(notes);
        return {
          index: i + 1,
          minFret: bounds.minFret,
          maxFret: bounds.maxFret,
          label: `Posición ${i + 1} · traste ${bounds.minFret} (desde ${notes[0]!.degreeLabel})`,
          notes,
        };
      });
    }
    case 'caged':
    default:
      return listBoxPositions(req.tuning, req.root, req.scale, maxFret);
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

/** Sistemas que tienen sentido para la escala (3NPS solo en escalas de 5 a 8 notas, no arpegios). */
export function isFingeringSystemAvailable(system: FingeringSystem, scale: ScaleDefinition): boolean {
  if (system === '3nps') {
    return !scale.isArpeggio && scale.intervals.length >= 5 && scale.intervals.length <= 8;
  }
  return true;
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
  } else if (req.system === '3nps' && isFingeringSystemAvailable('3nps', req.scale) && req.tuning.length > 0) {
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
