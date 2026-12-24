// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Progresiones para acompañar (Spec 036). Núcleo 100% puro: grados ↔ cifrados, plantillas,
 * transposición, formas con capo, alturas para rasguear y el patrón de golpes de cada compás.
 */

import {
  buildBarPattern,
  classifyMeter,
  meterSpecFromSettings,
  type MetronomeSettings,
} from '../rhythm/meters';
import { parseChordSymbol, transposeChordSymbolToKey } from './capo';
import { DICTIONARY_ROOTS, chordSymbol, findQuality } from './chords';
import { chordStrumMidis, harmonizeScale, modalProgression } from './harmony';
import { interval, transpose } from './intervals';
import { enharmonicSpellingNote, simplestKeyTonic, type KeyMode } from './key-finder';
import { majorKeyFifths } from './key-signature';
import { enharmonicScaleAlternative, findScale, spellScale } from './scales';
import { formatPitchName, letterIndex, mod12, pitchClassOf, totalAccidentals, type PitchName } from './spelling';

export type ChipBars = 0.5 | 1 | 2 | 4;
export const CHIP_BARS: readonly ChipBars[] = [0.5, 1, 2, 4];

export type StrumPattern = 'bar' | 'pulse' | 'eighths';
export type StrokeDirection = 'down' | 'up';
export type ChordSize = 3 | 4;

export interface ProgressionKey {
  readonly tonic: PitchName;
  readonly mode: KeyMode;
}

export interface ProgressionChip {
  readonly symbol: string;
  readonly bars: ChipBars;
}

export interface DegreeButton {
  readonly roman: string;
  readonly symbol: string;
}

export type TemplateId = 'pop' | 'blues12' | 'ii-v-i' | 'andaluza' | 'canon';

export const TEMPLATE_LABELS: Readonly<Record<TemplateId, string>> = {
  pop: 'Pop (I–V–vi–IV)',
  blues12: 'Blues de 12 compases (I7–IV7–V7)',
  'ii-v-i': 'ii–V–I',
  andaluza: 'Andaluza (i–♭VII–♭VI–V)',
  canon: 'Canon (I–V–vi–iii–IV–I–IV–V)',
};

export const TEMPLATE_IDS: readonly TemplateId[] = ['pop', 'blues12', 'ii-v-i', 'andaluza', 'canon'];

export const MIN_TRANSPOSE = -6;
export const MAX_TRANSPOSE = 6;
export const MAX_CAPO = 12;

/** Un golpe de rasgueo dentro de un compás. */
export interface Stroke {
  readonly pulseIndex: number;
  /** Desplazamiento dentro del pulso, como fracción de su duración (0 = en el pulso). */
  readonly fraction: number;
  readonly direction: StrokeDirection;
  /** Mitad del compás a la que pertenece (para acordes de ½ compás). */
  readonly half: 0 | 1;
  /** Cuánto dura hasta el golpe siguiente, en pulsos. */
  readonly lengthPulses: number;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11] as const;

function keyScale(mode: KeyMode) {
  return findScale(mode === 'major' ? 'ionian' : 'aeolian')!;
}

/**
 * Botones por grados (Spec 036 §2.2): los 7 acordes diatónicos de la tonalidad y, en menor,
 * también el `V` (o `V7`) de la armónica después del `v`. Números romanos comparados con la mayor.
 */
export function degreeButtons(key: ProgressionKey, size: ChordSize): DegreeButton[] {
  const chords = harmonizeScale(key.tonic, keyScale(key.mode), size);
  const out: DegreeButton[] = chords.map((c) => ({ roman: c.roman, symbol: c.symbol }));
  if (key.mode === 'minor') {
    const v = harmonizeScale(key.tonic, findScale('harmonic-minor')!, size)[4]!;
    out.splice(5, 0, { roman: v.roman, symbol: v.symbol });
  }
  return out;
}

/**
 * Grado de un cifrado en la tonalidad, comparado con la escala mayor de la tónica (`♭VII`, `V7`,
 * `iiø7`), en minúscula si el acorde tiene 3.ª menor. `null` si el cifrado no se reconoce.
 */
export function chordRoman(symbol: string, key: ProgressionKey): string | null {
  const parsed = parseChordSymbol(symbol);
  if (!parsed?.quality) return null;
  const q = parsed.quality;
  const steps = (((letterIndex(parsed.root.letter) - letterIndex(key.tonic.letter)) % 7) + 7) % 7;
  const semis = mod12(pitchClassOf(parsed.root) - pitchClassOf(key.tonic));
  let diff = semis - MAJOR_STEPS[steps]!;
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;
  const prefix = diff < 0 ? '♭'.repeat(-diff) : '♯'.repeat(diff);
  const semitones = new Set(q.intervals.map((iv) => mod12(iv.semitones)));
  const minorThird = semitones.has(3) && !semitones.has(4);
  const numeral = minorThird ? ROMAN[steps]!.toLowerCase() : ROMAN[steps]!;
  const suffixById: Readonly<Record<string, string>> = {
    maj: '',
    min: '',
    dim: '°',
    aug: '+',
    '7': '7',
    maj7: 'maj7',
    m7: '7',
    m7b5: 'ø7',
    dim7: '°7',
    mMaj7: '(maj7)',
    m6: '6',
    m9: '9',
    m11: '11',
    m13: '13',
  };
  const suffix = suffixById[q.id] ?? (minorThird ? q.symbol.replace(/^m/, '') : q.symbol);
  const bass = parsed.bass ? `/${formatPitchName(parsed.bass)}` : '';
  return `${prefix}${numeral}${suffix}${bass}`;
}

/** «Am · vi»: cifrado y grado de una ficha. */
export function chipLabel(symbol: string, key: ProgressionKey): string {
  const roman = chordRoman(symbol, key);
  return roman ? `${symbol} · ${roman}` : symbol;
}

function chips(symbols: readonly string[], bars: readonly ChipBars[] = []): ProgressionChip[] {
  return symbols.map((symbol, i) => ({ symbol, bars: bars[i] ?? 1 }));
}

function dominantOn(tonic: PitchName, degree: string): string {
  return chordSymbol(transpose(tonic, interval(degree)), findQuality('7')!);
}

/** Plantilla sobre la clase de altura de la tónica actual (con la armadura más simple). */
export function templateProgression(
  id: TemplateId,
  tonicPc: number
): { key: ProgressionKey; chips: ProgressionChip[] } {
  const mode: KeyMode = id === 'andaluza' ? 'minor' : 'major';
  const tonic = simplestKeyTonic(mod12(tonicPc), mode);
  const key = { tonic, mode };
  const triads = degreeButtons(key, 3).map((d) => d.symbol);
  const tetrads = degreeButtons(key, 4).map((d) => d.symbol);
  switch (id) {
    case 'pop':
      return { key, chips: chips([triads[0]!, triads[4]!, triads[5]!, triads[3]!]) };
    case 'canon':
      return { key, chips: chips([0, 4, 5, 2, 3, 0, 3, 4].map((d) => triads[d]!)) };
    case 'ii-v-i':
      return { key, chips: chips([tetrads[1]!, tetrads[4]!, tetrads[0]!], [1, 1, 2]) };
    case 'blues12': {
      const [i7, iv7, v7] = [dominantOn(tonic, '1'), dominantOn(tonic, '4'), dominantOn(tonic, '5')];
      return { key, chips: chips([i7, iv7, i7, v7, iv7, i7, v7], [4, 2, 2, 1, 1, 1, 1]) };
    }
    case 'andaluza': {
      // En menor los botones son i ii° ♭III iv v V ♭VI ♭VII (el V de la armónica en el índice 5).
      return { key, chips: chips([triads[0]!, triads[7]!, triads[6]!, triads[5]!]) };
    }
  }
}

/**
 * Raíz del diccionario con menos alteraciones al deletrear la escala (como el Gimnasio: D♯ dórico →
 * E♭ dórico). Nunca `E♯`, `B♯`, `C♭` ni `F♭`; en el empate gana el bemol (Spec 041 §2.2).
 */
function simplestScaleRoot(pc: number, scaleId: string): PitchName {
  const scale = findScale(scaleId)!;
  let best: PitchName | null = null;
  let bestCost = Infinity;
  for (const root of DICTIONARY_ROOTS) {
    if (pitchClassOf(root) !== pc) continue;
    const cost = totalAccidentals(spellScale(root, scale));
    if (cost < bestCost || (cost === bestCost && root.accidental < best!.accidental)) {
      best = root;
      bestCost = cost;
    }
  }
  return best!;
}

/** Progresión característica del modo elegido en el Gimnasio (`modalProgression`, Spec 016 §2.5). */
export function modalTemplate(
  rootPc: number,
  scaleId: string
): { key: ProgressionKey; chips: ProgressionChip[]; root: PitchName } | null {
  const scale = findScale(scaleId);
  if (!scale || scale.isArpeggio) return null;
  const root = simplestScaleRoot(mod12(rootPc), scaleId);
  const progression = modalProgression(root, scale);
  const tonicThird = new Set(progression[0]!.quality.intervals.map((iv) => mod12(iv.semitones)));
  const mode: KeyMode = tonicThird.has(3) && !tonicThird.has(4) ? 'minor' : 'major';
  return { key: { tonic: root, mode }, chips: chips(progression.map((p) => p.symbol)), root };
}

/**
 * Mensaje del empate del modo del Gimnasio en la plantilla (`A♭ dórico` ↔ `G♯ dórico`, 6 y 6
 * alteraciones), o `null` si no empata (Spec 041 §2.2). `scaleName` es el nombre visible del modo.
 */
export function modalTemplateEnharmonicNote(root: PitchName, scaleId: string, scaleName: string): string | null {
  const scale = findScale(scaleId);
  if (!scale) return null;
  const alternative = enharmonicScaleAlternative(root, scale);
  if (!alternative) return null;
  return enharmonicSpellingNote({
    chosenName: `${formatPitchName(root)} ${scaleName}`,
    alternativeName: `${formatPitchName(alternative)} ${scaleName}`,
    chosenNotes: spellScale(root, scale),
    alternativeNotes: spellScale(alternative, scale),
    kind: 'escala',
    basis: 'app',
  });
}

/** Alteraciones de la armadura (negativo = bemoles), para escribir los cifrados transpuestos. */
export function keyFifths(key: ProgressionKey): number {
  return majorKeyFifths(key.tonic) - (key.mode === 'minor' ? 3 : 0);
}

/**
 * Tonalidad y cifrados que suenan con «Transponer» (`−6..+6`): la tónica nueva con la armadura más
 * simple y cada cifrado escrito por su grado en ella (el IV de G♭ mayor es `C♭`).
 */
export function transposeProgression(
  key: ProgressionKey,
  symbols: readonly string[],
  semitones: number
): { key: ProgressionKey; symbols: string[] } {
  const t = Math.max(MIN_TRANSPOSE, Math.min(MAX_TRANSPOSE, Math.trunc(semitones)));
  if (t === 0) return { key, symbols: [...symbols] };
  const tonic = simplestKeyTonic(mod12(pitchClassOf(key.tonic) + t), key.mode);
  const next = { tonic, mode: key.mode };
  const preferFlats = keyFifths(next) < 0;
  return {
    key: next,
    symbols: symbols.map((s) => transposeChordSymbolToKey(s, key.tonic, tonic, preferFlats)),
  };
}

/** Forma a tocar con capo, escrita por su grado en la tonalidad de las formas. */
export function capoShape(symbol: string, capo: number, key: ProgressionKey): string {
  const c = Math.max(0, Math.min(MAX_CAPO, Math.trunc(capo)));
  if (c === 0) return symbol;
  const shapeKey = { tonic: simplestKeyTonic(mod12(pitchClassOf(key.tonic) - c), key.mode), mode: key.mode };
  return transposeChordSymbolToKey(symbol, key.tonic, shapeKey.tonic, keyFifths(shapeKey) < 0);
}

/**
 * Alturas MIDI para rasguear el cifrado (`chordStrumMidis`, registro de guitarra), graves a
 * agudas; con bajo distinto, el bajo va abajo. `null` si el cifrado no se reconoce.
 */
export function strumMidisForSymbol(symbol: string): number[] | null {
  const parsed = parseChordSymbol(symbol);
  if (!parsed?.quality) return null;
  const midis = chordStrumMidis(parsed.root, parsed.quality.intervals);
  if (!parsed.bass || pitchClassOf(parsed.bass) === pitchClassOf(parsed.root)) return midis;
  let bass = 40 + mod12(pitchClassOf(parsed.bass) - 4); // E2..D♯3
  while (bass >= midis[0]!) bass -= 12;
  return [bass, ...midis.filter((m) => mod12(m) !== mod12(bass))];
}

/** Compases que dura la progresión completa. */
export function progressionBars(list: readonly ProgressionChip[]): number {
  return list.reduce((sum, c) => sum + c.bars, 0);
}

/** Ficha que suena en cada mitad de compás del bucle (índice = número de mitad). */
export function halfBarChipIndices(list: readonly ProgressionChip[]): number[] {
  const out: number[] = [];
  list.forEach((c, i) => {
    for (let k = 0; k < c.bars * 2; k++) out.push(i);
  });
  return out;
}

/** Corcheas por pulso según el compás del metrónomo (`2` en 4/4, `3` en 6/8, el grupo en 7/8). */
export function eighthsPerPulse(settings: MetronomeSettings): number[] {
  const spec = meterSpecFromSettings(settings);
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);
  const pattern = buildBarPattern({ ...settings, subdivision: 'none' });
  const perDenominatorUnit = 8 / spec.denominator;
  return pattern.pulseLengths.map((_, p) => {
    let units = 1;
    if (!spec.countSmallUnit && kind === 'compound') units = 3;
    else if (!spec.countSmallUnit && kind === 'irregular') units = spec.grouping[p] ?? 1;
    return Math.max(1, Math.round(units * perDenominatorUnit));
  });
}

/**
 * Cuántos tiempos del BPM dura cada pulso (como `unitSeconds`): `1` salvo en los compases de
 * amalgama contados por grupos (7/8 = 2+2+3, donde el BPM es la corchea).
 */
export function pulseBeats(settings: MetronomeSettings): number[] {
  const spec = meterSpecFromSettings(settings);
  const { kind } = classifyMeter(spec.numerator, spec.denominator, spec.countSmallUnit);
  const pattern = buildBarPattern({ ...settings, subdivision: 'none' });
  return pattern.pulseLengths.map((len) => (kind === 'irregular' && !spec.countSmallUnit ? len : 1));
}

/** Pulsos de la primera mitad del compás (en 3/4, los 2 primeros). */
export function firstHalfPulses(pulseCount: number): number {
  return Math.max(1, Math.ceil(pulseCount / 2));
}

/**
 * Golpes de un compás (Spec 036 §2.3): «Un golpe por compás» (más uno en la segunda mitad si el
 * acorde cambia ahí), «Uno por pulso» o «Abajo–arriba en corcheas» (alternando en todo el compás).
 */
export function barStrokes(
  strum: StrumPattern,
  pulseEighths: readonly number[],
  changesAtHalf: boolean
): Stroke[] {
  const pulses = pulseEighths.length;
  const split = firstHalfPulses(pulses);
  const halfOf = (p: number): 0 | 1 => (p < split ? 0 : 1);
  if (strum === 'bar') {
    if (!changesAtHalf || pulses < 2) {
      return [{ pulseIndex: 0, fraction: 0, direction: 'down', half: 0, lengthPulses: pulses }];
    }
    return [
      { pulseIndex: 0, fraction: 0, direction: 'down', half: 0, lengthPulses: split },
      { pulseIndex: split, fraction: 0, direction: 'down', half: 1, lengthPulses: pulses - split },
    ];
  }
  if (strum === 'pulse') {
    return pulseEighths.map((_, p) => ({ pulseIndex: p, fraction: 0, direction: 'down', half: halfOf(p), lengthPulses: 1 }));
  }
  const out: Stroke[] = [];
  let eighth = 0;
  pulseEighths.forEach((count, p) => {
    for (let k = 0; k < count; k++) {
      out.push({
        pulseIndex: p,
        fraction: k / count,
        direction: eighth % 2 === 0 ? 'down' : 'up',
        half: halfOf(p),
        lengthPulses: 1 / count,
      });
      eighth++;
    }
  });
  return out;
}
