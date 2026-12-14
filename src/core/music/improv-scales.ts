// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Escalas para improvisar sobre una progresión (Spec 040). Núcleo 100% puro sobre el resultado de
 * `findKeys` (Spec 035): sugiere escalas para toda la progresión y para cada acorde, con el motivo
 * como `reason` (identificador + parámetros) y su texto fijo en `improvReasonText`.
 */

import type { ParsedChordSymbol } from './capo';
import { chordPitchClasses, requiredPitchClasses } from './chords';
import { relativeScales } from './harmony';
import { findModes, type ChordInKeyStatus, type KeyCandidate } from './key-finder';
import { SCALES_CATALOG, findScale, spellScale } from './scales';
import { formatPitchName, mod12, pitchClassOf, type PitchName } from './spelling';

/** Familia de la sugerencia en «Toda la progresión» (§2.2 a) o en «Acorde por acorde» (§2.2 b). */
export type ImprovFamily = 'key' | 'harmonic' | 'pentatonic' | 'blues' | 'mode' | 'chord';

/** Con qué nota del acorde choca una nota a evitar: `'3.ª'`, `'fundamental'` o el `'bajo'`. */
export type AvoidAgainst = string;

export interface AvoidNote {
  readonly note: PitchName;
  readonly against: AvoidAgainst;
}

export interface ProgressionAvoid extends AvoidNote {
  readonly chord: string;
}

export type ImprovReason =
  | { readonly id: 'contains'; readonly count: number; readonly total: number }
  | { readonly id: 'harmonic-for'; readonly chord: string; readonly note: PitchName; readonly base: string }
  | { readonly id: 'pentatonic'; readonly key: string; readonly omitted: readonly [string, string] }
  | { readonly id: 'blues'; readonly degree: string; readonly note: PitchName }
  | { readonly id: 'mode-on-chord'; readonly chord: string; readonly edge: 'first' | 'last' | 'both' }
  | { readonly id: 'mode-of-key'; readonly base: string; readonly chordRoot: PitchName }
  | { readonly id: 'key-pentatonic'; readonly key: string }
  | {
      readonly id: 'harmonic-mode';
      readonly ordinal: string;
      readonly parent: string;
      readonly note: PitchName;
      readonly chord: string;
    }
  | { readonly id: 'altered'; readonly chord: string; readonly key: string }
  | { readonly id: 'diminished'; readonly chord: string }
  | { readonly id: 'closest'; readonly chord: string; readonly shared: number; readonly key: string }
  | { readonly id: 'contains-chord'; readonly chord: string }
  | { readonly id: 'no-scale'; readonly chord: string }
  | { readonly id: 'avoid'; readonly note: PitchName; readonly chord: string; readonly against: AvoidAgainst };

export interface ImprovSuggestion {
  readonly scaleId: string;
  readonly root: PitchName;
  /** «A eólico», «A menor pentatónica», «E frigio dominante». */
  readonly name: string;
  readonly notes: readonly PitchName[];
  readonly family: ImprovFamily;
  readonly reason: ImprovReason;
  /** «A menor pentatónica = C mayor pentatónica» (`relativeScales`). */
  readonly relativeSummary?: string;
  /** La armónica se sugiere «para el E7». */
  readonly forChord?: string;
  /** Notas de la escala que chocan con algún acorde de la lista (solo «Toda la progresión»). */
  readonly avoid: readonly ProgressionAvoid[];
}

export interface ChordImprovRow {
  readonly symbol: string;
  readonly status: ChordInKeyStatus;
  readonly main: ImprovSuggestion | null;
  readonly alternatives: readonly ImprovSuggestion[];
  /** Notas de la escala principal que forman el acorde. */
  readonly chordTones: readonly PitchName[];
  readonly avoid: readonly AvoidNote[];
}

/** Hasta dos alternativas por acorde (Spec 040 §2.2 b). */
export const IMPROV_MAX_ALTERNATIVES = 2;

const SHORT_NAMES: Readonly<Record<string, string>> = {
  ionian: 'jónico',
  dorian: 'dórico',
  phrygian: 'frigio',
  lydian: 'lidio',
  mixolydian: 'mixolidio',
  aeolian: 'eólico',
  locrian: 'locrio',
  'harmonic-minor': 'menor armónica',
  'phrygian-dominant': 'frigio dominante',
  'lydian-sharp2': 'lidio ♯2',
  'ultralocrian-bb7': 'superlocrio 𝄫7',
  'melodic-minor': 'menor melódica',
  'dorian-b2': 'dórico ♭2',
  'lydian-augmented': 'lidio aumentado',
  'lydian-dominant': 'lidio dominante',
  'mixolydian-b6': 'mixolidio ♭6',
  'locrian-nat2': 'locrio ♮2',
  altered: 'alterada',
  'pentatonic-major': 'mayor pentatónica',
  'pentatonic-minor': 'menor pentatónica',
  'blues-minor': 'blues menor',
  'blues-major': 'blues mayor',
  'whole-tone': 'tonos enteros',
  'diminished-wh': 'disminuida tono–semitono',
  'diminished-hw': 'disminuida semitono–tono',
  hirajoshi: 'hirajoshi',
  'double-harmonic': 'doble armónica',
};

const DIATONIC_MODES = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'] as const;

/** Escalas del catálogo que se buscan para un acorde fuera de la tonalidad (sin arpegios ni cromática). */
const CHORD_SEARCH_SCALES = SCALES_CATALOG.filter((s) => !s.isArpeggio && s.id !== 'chromatic');

function scaleName(root: PitchName, scaleId: string): string {
  return `${formatPitchName(root)} ${SHORT_NAMES[scaleId] ?? findScale(scaleId)?.name ?? scaleId}`;
}

function chordPcs(chord: ParsedChordSymbol): number[] {
  const pcs = chordPitchClasses(chord.root, chord.quality!);
  return chord.bass ? [...pcs, pitchClassOf(chord.bass)] : pcs;
}

/**
 * Notas de la escala que conviene evitar sobre el acorde (Spec 040 §2.2): las que están un semitono
 * arriba de una nota del acorde y no forman parte de su cifrado (la 4.ª sobre un acorde mayor, la
 * ♭6 sobre uno menor). Sobre un dominante (3.ª mayor y 7.ª menor), la ♭9 y la ♭13 son tensiones
 * disponibles y no se marcan.
 */
export function avoidNotes(scaleNotes: readonly PitchName[], chord: ParsedChordSymbol): AvoidNote[] {
  const quality = chord.quality!;
  const rootPc = pitchClassOf(chord.root);
  const tones = new Map<number, AvoidAgainst>();
  for (const iv of quality.intervals) {
    const pc = mod12(rootPc + iv.semitones);
    if (!tones.has(pc)) tones.set(pc, iv.degree === 1 ? 'fundamental' : `${iv.degree}.ª`);
  }
  if (chord.bass && !tones.has(pitchClassOf(chord.bass))) tones.set(pitchClassOf(chord.bass), 'bajo');
  const isDominant = tones.has(mod12(rootPc + 4)) && tones.has(mod12(rootPc + 10));
  const out: AvoidNote[] = [];
  const seen = new Set<number>();
  for (const note of scaleNotes) {
    const pc = pitchClassOf(note);
    if (tones.has(pc) || seen.has(pc)) continue;
    seen.add(pc);
    const interval = mod12(pc - rootPc);
    if (isDominant && (interval === 1 || interval === 8)) continue;
    const against = tones.get(mod12(pc - 1));
    if (against) out.push({ note, against });
  }
  return out;
}

function progressionAvoid(
  notes: readonly PitchName[],
  chords: readonly ParsedChordSymbol[]
): ProgressionAvoid[] {
  const out: ProgressionAvoid[] = [];
  const seen = new Set<string>();
  for (const chord of chords) {
    if (seen.has(chord.raw)) continue;
    seen.add(chord.raw);
    for (const a of avoidNotes(notes, chord)) out.push({ ...a, chord: chord.raw });
  }
  return out;
}

function suggestion(
  root: PitchName,
  scaleId: string,
  family: ImprovFamily,
  reason: ImprovReason,
  chords: readonly ParsedChordSymbol[] | null,
  extra: Partial<Pick<ImprovSuggestion, 'relativeSummary' | 'forChord'>> = {}
): ImprovSuggestion {
  const notes = spellScale(root, findScale(scaleId)!);
  return {
    scaleId,
    root: notes[0]!,
    name: scaleName(notes[0]!, scaleId),
    notes,
    family,
    reason,
    avoid: chords ? progressionAvoid(notes, chords) : [],
    ...extra,
  };
}

function usableChords(chords: readonly ParsedChordSymbol[]): ParsedChordSymbol[] {
  return chords.filter((c) => c.quality);
}

function keyScaleNotes(key: KeyCandidate): PitchName[] {
  return spellScale(key.tonic, findScale(key.scaleId)!);
}

/** Séptima elevada de la menor armónica (G♯ en A menor). */
function raisedSeventh(key: KeyCandidate): PitchName {
  return spellScale(key.tonic, findScale('harmonic-minor')!)[6]!;
}

function bluesNote(scaleId: 'blues-minor' | 'blues-major', root: PitchName): { degree: string; note: PitchName } {
  const scale = findScale(scaleId)!;
  const degree = scaleId === 'blues-minor' ? '♭5' : '♭3';
  const idx = scale.degreeLabels.indexOf(degree);
  return { degree, note: spellScale(root, scale)[idx]! };
}

/**
 * Escalas que sirven sobre toda la progresión (Spec 040 §2.2 a), en orden: escala de la
 * tonalidad (más la menor armónica si aparece su V o V7), pentatónica, blues y los modos que
 * contienen todos los acordes con tónica en el primer o el último acorde.
 */
export function scalesForProgression(
  key: KeyCandidate,
  chords: readonly ParsedChordSymbol[]
): ImprovSuggestion[] {
  const list = usableChords(chords);
  const out: ImprovSuggestion[] = [];
  const diatonicCount = key.chords.filter((c) => c.status === 'diatonic').length;
  out.push(
    suggestion(key.tonic, key.scaleId, 'key', { id: 'contains', count: diatonicCount, total: key.chords.length }, list)
  );

  const harmonicChord = key.mode === 'minor' ? key.chords.find((c) => c.status === 'harmonic') : undefined;
  if (harmonicChord) {
    out.push(
      suggestion(
        key.tonic,
        'harmonic-minor',
        'harmonic',
        {
          id: 'harmonic-for',
          chord: harmonicChord.symbol,
          note: raisedSeventh(key),
          base: scaleName(key.tonic, key.scaleId),
        },
        list,
        { forChord: harmonicChord.symbol }
      )
    );
  }

  const pentaId = key.mode === 'minor' ? 'pentatonic-minor' : 'pentatonic-major';
  const omitted: readonly [string, string] = key.mode === 'minor' ? ['2.ª', '6.ª'] : ['4.ª', '7.ª'];
  out.push(
    suggestion(key.tonic, pentaId, 'pentatonic', { id: 'pentatonic', key: key.name, omitted }, list, {
      relativeSummary: relativeScales(key.tonic, findScale(pentaId)!)?.summary,
    })
  );

  const bluesId = key.mode === 'minor' ? 'blues-minor' : 'blues-major';
  out.push(suggestion(key.tonic, bluesId, 'blues', { id: 'blues', ...bluesNote(bluesId, key.tonic) }, list));

  const keyPc = pitchClassOf(key.tonic);
  const modes = new Map<string, { root: PitchName; scaleId: string; first: boolean; last: boolean }>();
  const addModes = (source: readonly ParsedChordSymbol[], edge: 'first' | 'last') => {
    for (const m of findModes(source)) {
      if (m.scaleId === key.scaleId && pitchClassOf(m.root) === keyPc) continue;
      const id = `${m.scaleId}-${pitchClassOf(m.root)}`;
      const entry = modes.get(id) ?? { root: m.root, scaleId: m.scaleId, first: false, last: false };
      modes.set(id, { ...entry, [edge]: true });
    }
  };
  addModes(list, 'first');
  addModes([...list].reverse(), 'last');
  for (const m of modes.values()) {
    const edge = m.first && m.last ? 'both' : m.first ? 'first' : 'last';
    const chord = edge === 'last' ? list[list.length - 1]!.raw : list[0]!.raw;
    out.push(suggestion(m.root, m.scaleId, 'mode', { id: 'mode-on-chord', chord, edge }, list));
  }
  return out;
}

function rowFor(
  chord: ParsedChordSymbol,
  status: ChordInKeyStatus,
  main: ImprovSuggestion | null,
  alternatives: ImprovSuggestion[]
): ChordImprovRow {
  const pcs = new Set(chordPcs(chord));
  return {
    symbol: chord.raw,
    status,
    main,
    alternatives: alternatives.slice(0, IMPROV_MAX_ALTERNATIVES),
    chordTones: main ? main.notes.filter((n) => pcs.has(pitchClassOf(n))) : [],
    avoid: main ? avoidNotes(main.notes, chord) : [],
  };
}

function diatonicRow(key: KeyCandidate, chord: ParsedChordSymbol): ChordImprovRow {
  const keyNotes = keyScaleNotes(key);
  const idx = keyNotes.findIndex((n) => pitchClassOf(n) === pitchClassOf(chord.root));
  const offset = key.mode === 'major' ? 0 : 5;
  const scaleId = DIATONIC_MODES[(idx + offset) % 7]!;
  const root = keyNotes[idx]!;
  const main = suggestion(root, scaleId, 'chord', {
    id: 'mode-of-key',
    base: scaleName(key.tonic, key.scaleId),
    chordRoot: root,
  }, null);
  const pentaId = key.mode === 'minor' ? 'pentatonic-minor' : 'pentatonic-major';
  const penta = suggestion(key.tonic, pentaId, 'chord', { id: 'key-pentatonic', key: key.name }, null);
  return rowFor(chord, 'diatonic', main, [penta]);
}

function harmonicRow(key: KeyCandidate, chord: ParsedChordSymbol, roman: string | null): ChordImprovRow {
  const parent = scaleName(key.tonic, 'harmonic-minor');
  const note = raisedSeventh(key);
  if (roman?.startsWith('vii')) {
    const main = suggestion(note, 'ultralocrian-bb7', 'chord', {
      id: 'harmonic-mode',
      ordinal: 'Séptimo',
      parent,
      note,
      chord: chord.raw,
    }, null);
    const alt = suggestion(chord.root, 'diminished-wh', 'chord', { id: 'diminished', chord: chord.raw }, null);
    return rowFor(chord, 'harmonic', main, [alt]);
  }
  const root = spellScale(key.tonic, findScale('harmonic-minor')!)[4]!;
  const main = suggestion(root, 'phrygian-dominant', 'chord', {
    id: 'harmonic-mode',
    ordinal: 'Quinto',
    parent,
    note,
    chord: chord.raw,
  }, null);
  const alt = suggestion(root, 'altered', 'chord', { id: 'altered', chord: chord.raw, key: key.name }, null);
  return rowFor(chord, 'harmonic', main, [alt]);
}

function outsideRow(key: KeyCandidate, chord: ParsedChordSymbol): ChordImprovRow {
  const keyPcs = new Set(keyScaleNotes(key).map(pitchClassOf));
  const pcs = chordPcs(chord);
  const searchWith = (targetPcs: readonly number[]) =>
    CHORD_SEARCH_SCALES.map((scale, order) => {
      const notes = spellScale(chord.root, scale);
      const scalePcs = new Set(notes.map(pitchClassOf));
      return {
        scale,
        order,
        contains: targetPcs.every((pc) => scalePcs.has(pc)),
        shared: [...scalePcs].filter((pc) => keyPcs.has(pc)).length,
        doubles: notes.filter((p) => Math.abs(p.accidental) >= 2).length,
      };
    })
      .filter((r) => r.contains)
      .sort((a, b) => b.shared - a.shared || a.doubles - b.doubles || a.order - b.order);

  let ranked = searchWith(pcs);
  // Si el acorde tiene 5.ª/9.ª omitible junto con alteraciones, buscar omitiéndolas antes de rendirse.
  if (ranked.length === 0 && chord.quality!.omittable.length > 0) {
    const req = requiredPitchClasses(chord.root, chord.quality!);
    const reqWithBass = chord.bass ? [...req, pitchClassOf(chord.bass)] : req;
    ranked = searchWith(reqWithBass);
  }
  const [best, ...rest] = ranked;
  if (!best) return rowFor(chord, 'outside', null, []);
  const main = suggestion(chord.root, best.scale.id, 'chord', {
    id: 'closest',
    chord: chord.raw,
    shared: best.shared,
    key: key.name,
  }, null);
  const alternatives = rest
    .slice(0, IMPROV_MAX_ALTERNATIVES)
    .map((r) => suggestion(chord.root, r.scale.id, 'chord', { id: 'contains-chord', chord: chord.raw }, null));
  return rowFor(chord, 'outside', main, alternatives);
}

/**
 * Una escala principal y hasta dos alternativas por acorde de la lista (Spec 040 §2.2 b): el modo
 * de la tonalidad sobre su fundamental si es diatónico, el frigio dominante (o el 7.º modo) de la
 * armónica para su V7 (o vii°7) y, si queda fuera, la escala del catálogo que lo contiene y comparte
 * más notas con la tonalidad.
 */
export function scalesForChords(
  key: KeyCandidate,
  chords: readonly ParsedChordSymbol[]
): ChordImprovRow[] {
  const list = usableChords(chords);
  return list.map((chord, i) => {
    const inKey = key.chords[i];
    if (inKey?.status === 'diatonic') return diatonicRow(key, chord);
    if (inKey?.status === 'harmonic') return harmonicRow(key, chord, inKey.roman);
    return outsideRow(key, chord);
  });
}

/** Alturas MIDI para escuchar la escala: sube y baja una octava con la tónica entre A3 y G♯4. */
export function scaleMidisUpDown(root: PitchName, scaleId: string): number[] {
  const scale = findScale(scaleId);
  if (!scale) return [];
  const base = 57 + mod12(pitchClassOf(root) - 9);
  const steps = [...new Set(scale.intervals.map(mod12))].sort((a, b) => a - b);
  const up = [...steps.map((s) => base + s), base + 12];
  return [...up, ...up.slice(0, -1).reverse()];
}

const EDGE_TEXT = {
  first: 'el primer acorde',
  last: 'el último acorde',
  both: 'el primer y el último acorde',
} as const;

function againstText(against: AvoidAgainst): string {
  return against === 'bajo' ? 'el bajo' : `la ${against}`;
}

/** Frase fija para cada motivo (Spec 040 §2.3). */
export function improvReasonText(reason: ImprovReason): string {
  const n = formatPitchName;
  switch (reason.id) {
    case 'contains':
      return reason.count === reason.total
        ? `Contiene las notas de los ${reason.total} acordes.`
        : `Contiene las notas de ${reason.count} de los ${reason.total} acordes.`;
    case 'harmonic-for':
      return `El ${reason.chord} tiene ${n(reason.note)}, que no está en ${reason.base}: sobre ese acorde usá la armónica.`;
    case 'pentatonic':
      return `Es la escala de ${reason.key} sin la ${reason.omitted[0]} ni la ${reason.omitted[1]}: sin semitonos, choca mucho menos.`;
    case 'blues':
      return `Suma la ${reason.degree} (${n(reason.note)}): queda fuera de la tonalidad, usala de paso.`;
    case 'mode-on-chord':
      return `Modo con tónica en ${EDGE_TEXT[reason.edge]} (${reason.chord}).`;
    case 'mode-of-key':
      return reason.base.startsWith(`${n(reason.chordRoot)} `)
        ? `Es la escala de la tonalidad, con centro en su tónica.`
        : `Mismas notas que ${reason.base}, con centro en ${n(reason.chordRoot)}.`;
    case 'key-pentatonic':
      return `La pentatónica de ${reason.key} sirve sobre toda la progresión.`;
    case 'harmonic-mode':
      return `${reason.ordinal} modo de ${reason.parent}: tiene el ${n(reason.note)} del ${reason.chord}.`;
    case 'altered':
      return `Tensiona el ${reason.chord} con ♭9, ♯9, ♭5 y ♯5 antes de resolver a ${reason.key}.`;
    case 'diminished':
      return `Simétrica: alterna tono y semitono alrededor de las notas del ${reason.chord}.`;
    case 'closest':
      return `Contiene las notas del ${reason.chord} y comparte ${reason.shared} notas con ${reason.key}.`;
    case 'contains-chord':
      return `También contiene las notas del ${reason.chord}.`;
    case 'no-scale':
      return `Ninguna escala del catálogo contiene las notas del ${reason.chord}.`;
    case 'avoid':
      return `Evitá ${n(reason.note)}: choca con ${againstText(reason.against)} de ${reason.chord}.`;
  }
}
