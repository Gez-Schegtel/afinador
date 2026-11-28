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
  /** Posición elegida (1..7 según sistema). */
  readonly position?: number;
  /** Índice de cuerda (0 = más grave) para `single-string`. */
  readonly stringIndex?: number;
  /** Cantidad de cuerdas agudas a barrer en `sweep` (3, 4 o 5). */
  readonly sweepStrings?: 3 | 4 | 5;
  readonly maxFret?: number;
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

function generateBoxFingering(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  position: number,
  maxFret: number
): FrettedScaleNote[] {
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const lowOpen = spelledToMidi(tuning[0]!);

  // Encontrar trastes de partida naturales basados en la tónica sobre la cuerda más grave.
  const firstRootFret = mod12(rootPc - mod12(lowOpen));
  const clampedPos = Math.max(1, Math.min(5, position));
  const anchors = [
    Math.max(0, firstRootFret - 1),
    firstRootFret + 2,
    firstRootFret + 4,
    firstRootFret + 7,
    firstRootFret + 9,
  ];
  let windowStart = anchors[clampedPos - 1] ?? firstRootFret;
  if (windowStart > maxFret - 4) windowStart = Math.max(0, windowStart - 12);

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

/**
 * Notas por cuerda fijas: 3 en escalas de 6 a 8 notas (3NPS) y 2 en pentatónicas (2NPS, las 5
 * cajas clásicas). Los arpegios y la cromática usan cajas. Si la forma abre más de 6 trastes
 * (afinaciones abiertas, Drop), también se usa la caja de la posición.
 */
function generateNpsFingering(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  position: number,
  maxFret: number
): FrettedScaleNote[] {
  const n = scale.intervals.length;
  if (n < 5 || n > 8) {
    return generateBoxFingering(tuning, root, scale, position, maxFret);
  }
  const perString = n >= 6 ? 3 : 2;
  const sortedIntervals = [...scale.intervals].map(mod12).sort((a, b) => a - b);
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const startDegIdx = (((position - 1) % n) + n) % n;
  const startInterval = sortedIntervals[startDegIdx]!;
  const targetStartPc = mod12(rootPc + startInterval);

  const open0 = spelledToMidi(tuning[0]!);
  let startFret = mod12(targetStartPc - mod12(open0));
  if (startFret === 0 && startInterval > 0) startFret = 12;

  interface Attempt {
    readonly notes: FrettedScaleNote[];
    readonly maxSpan: number;
    readonly totalSpan: number;
  }
  const failed: Attempt = { notes: [], maxSpan: 99, totalSpan: 99 };
  const attempt = (initialMidi: number): Attempt => {
    const notes: FrettedScaleNote[] = [];
    let degIdx = startDegIdx;
    let prevMidi = initialMidi - 1;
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
        if (fret < 0 || fret > maxFret) return failed;
        stringNotes.push(makeNote(stringIndex, fret, midi, info));
        prevMidi = midi;
        degIdx++;
      }
      const span = stringNotes[perString - 1]!.fret - stringNotes[0]!.fret;
      if (span > maxSpan) maxSpan = span;
      notes.push(...stringNotes);
    }
    const fretted = notes.filter((x) => x.fret > 0).map((x) => x.fret);
    const totalSpan = fretted.length > 0 ? Math.max(...fretted) - Math.min(...fretted) : 0;
    return { notes, maxSpan, totalSpan };
  };

  const better = (a: Attempt, b: Attempt) =>
    a.maxSpan < b.maxSpan || (a.maxSpan === b.maxSpan && a.totalSpan < b.totalSpan);
  let best = attempt(open0 + startFret);
  if (best.notes.length === 0 || best.maxSpan > 5 || best.totalSpan > 6) {
    const octaveUp = attempt(open0 + startFret + 12);
    if (octaveUp.notes.length > 0 && (best.notes.length === 0 || better(octaveUp, best))) {
      best = octaveUp;
    }
  }
  if (best.notes.length > 0 && best.maxSpan <= 6 && best.totalSpan <= 6) {
    return best.notes;
  }
  return generateBoxFingering(tuning, root, scale, position, maxFret);
}

/**
 * Dos octavas completas desde la tónica (en la 6.ª o la 5.ª cuerda, la más cercana a la zona de
 * la posición) más la tónica final. Solo se aceptan recorridos que entren completos en el
 * mástil; la cuerda al aire solo es barata con la mano en los primeros trastes, y saltear una
 * cuerda o abrir más de 4 trastes en la misma cuerda se penaliza.
 */
function generateTwoOctavesFingering(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  position: number,
  maxFret: number
): FrettedScaleNote[] {
  const lookup = buildPcLookup(root, scale);
  const rootPc = pitchClassOf(root);
  const preferredCenterFret = Math.min(12, Math.max(1, (position - 1) * 3 + 2));
  const sortedIntervals = [...scale.intervals].map(mod12).sort((a, b) => a - b);
  const expected = sortedIntervals.length * 2 + 1;

  const walk = (startString: number, startFret: number) => {
    const startMidi = spelledToMidi(tuning[startString]!) + startFret;
    const targetMidis: number[] = [];
    for (let oct = 0; oct < 2; oct++) {
      for (const st of sortedIntervals) targetMidis.push(startMidi + oct * 12 + st);
    }
    targetMidis.push(startMidi + 24);

    const notes: FrettedScaleNote[] = [];
    let minString = startString;
    let prevFret = startFret;
    let handCenter = Math.max(2, startFret);
    let total = 0;
    for (const targetMidi of targetMidis) {
      let chosen: { stringIndex: number; fret: number; cost: number } | null = null;
      for (let sIdx = minString; sIdx < tuning.length; sIdx++) {
        const fret = targetMidi - spelledToMidi(tuning[sIdx]!);
        if (fret < 0 || fret > maxFret) continue;
        const stretch = fret === 0 ? (handCenter <= 4 ? 0.5 : handCenter) : Math.abs(fret - handCenter);
        const jump = sIdx - minString;
        const skipPenalty = jump > 1 ? 4 * (jump - 1) : 0;
        const sameStringShift =
          notes.length > 0 && sIdx === minString && Math.abs(fret - prevFret) > 4 ? 3 : 0;
        const cost = stretch + jump * 0.4 + skipPenalty + sameStringShift;
        if (!chosen || cost < chosen.cost) chosen = { stringIndex: sIdx, fret, cost };
      }
      if (!chosen) break;
      notes.push(makeNote(chosen.stringIndex, chosen.fret, targetMidi, lookup.get(mod12(targetMidi))!));
      total += chosen.cost;
      minString = chosen.stringIndex;
      prevFret = chosen.fret;
      if (chosen.fret > 0) handCenter = 0.7 * handCenter + 0.3 * chosen.fret;
    }
    return { notes, cost: total, startFret };
  };

  const candidateStrings = tuning.length >= 2 ? [0, 1] : [0];
  let best: ReturnType<typeof walk> | null = null;
  let longest: ReturnType<typeof walk> | null = null;
  for (const sIdx of candidateStrings) {
    const openMidi = spelledToMidi(tuning[sIdx]!);
    for (const shift of [0, 12]) {
      const f = mod12(rootPc - mod12(openMidi)) + shift;
      if (f > maxFret) continue;
      const plan = walk(sIdx, f);
      if (!longest || plan.notes.length > longest.notes.length) longest = plan;
      if (plan.notes.length < expected) continue;
      const dist = Math.abs(f - preferredCenterFret);
      const bestDist = best ? Math.abs(best.startFret - preferredCenterFret) : Infinity;
      if (!best || dist < bestDist || (dist === bestDist && plan.cost < best.cost)) best = plan;
    }
  }

  if (best) return best.notes;
  if (longest && longest.notes.length > 0) return longest.notes;
  return generateBoxFingering(tuning, root, scale, position, maxFret);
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

/** Forma de *sweep* de la posición pedida (1 = la más grave del mástil). */
function generateSweepFingering(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  position: number,
  sweepStrings: 3 | 4 | 5,
  maxFret: number
): FrettedScaleNote[] {
  const forms = listSweepForms({ tuning, root, scale, sweepStrings, maxFret });
  if (forms.length === 0) return generateBoxFingering(tuning, root, scale, position, maxFret);
  return forms[Math.max(0, Math.min(forms.length - 1, position - 1))]!;
}

/**
 * Cantidad de posiciones que ofrece cada sistema para la escala: 5 cajas; en 3NPS una por grado
 * (7 en los modos, 8 en las octatónicas, 5 en pentatónicas con 2NPS) y en sweep, las formas reales
 * del arpegio sobre el mástil.
 */
export function fingeringPositionCount(
  system: FingeringSystem,
  scale: ScaleDefinition,
  context?: { tuning: readonly SpelledNote[]; root: PitchName; sweepStrings?: 3 | 4 | 5 }
): number {
  switch (system) {
    case '3nps': {
      const n = scale.intervals.length;
      return n >= 5 && n <= 8 ? n : 5;
    }
    case 'sweep':
      return context ? Math.max(1, listSweepForms({ ...context, scale }).length) : 4;
    case 'single-string':
      return 1;
    default:
      return 5;
  }
}

/** Sistemas que tienen sentido para la escala (3NPS no se ofrece con la cromática). */
export function isFingeringSystemAvailable(system: FingeringSystem, scale: ScaleDefinition): boolean {
  return !(system === '3nps' && scale.intervals.length > 8);
}

/** Calcula la secuencia ascendente determinística de notas digitadas sobre el mástil. */
export function computeScaleFingering(req: FingeringRequest): FrettedScaleNote[] {
  // Las formas de sweep, las 2 octavas y la cuerda única suben por encima del traste 15.
  const maxFret =
    req.maxFret ??
    (req.system === 'single-string' || req.system === 'sweep' || req.system === 'two-octaves'
      ? 22
      : 15);
  const position = req.position ?? 1;

  if (req.tuning.length === 0) return [];

  switch (req.system) {
    case '3nps':
      return generateNpsFingering(req.tuning, req.root, req.scale, position, maxFret);
    case 'two-octaves':
      return generateTwoOctavesFingering(req.tuning, req.root, req.scale, position, maxFret);
    case 'single-string':
      return generateSingleStringFingering(
        req.tuning,
        req.root,
        req.scale,
        req.stringIndex ?? 0,
        maxFret
      );
    case 'sweep':
      return generateSweepFingering(
        req.tuning,
        req.root,
        req.scale,
        position,
        req.sweepStrings ?? (req.tuning.length >= 5 ? 5 : 3),
        maxFret
      );
    case 'caged':
    default:
      return generateBoxFingering(req.tuning, req.root, req.scale, position, maxFret);
  }
}
