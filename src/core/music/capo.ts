// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Cálculo puro de transposición y cejilla matemática (Capo 0–12) para cifrados de acordes (Spec 012).
 * Conecta directamente con `chords.ts` y `spelling.ts` para preservar calidad, bajo invertido y
 * generar posiciones interactivas en `ChordDiagram.tsx`.
 */

import { parseComplexChordQuality } from './chord-parser';
import { type ChordQuality } from './chords';
import {
  LETTERS,
  defaultSharpPitchName,
  formatPitchName,
  letterIndex,
  letterPitchClass,
  mod12,
  parsePitchName,
  pitchClassOf,
  type Accidental,
  type PitchName,
} from './spelling';

export interface ParsedChordSymbol {
  readonly raw: string;
  readonly root: PitchName;
  readonly qualityRaw: string;
  readonly quality: ChordQuality | null;
  readonly bass: PitchName | null;
}

const FLAT_ROOTS: readonly PitchName[] = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
].map(parsePitchName);

function spellTransposedRoot(pc: number, preferFlats: boolean): PitchName {
  if (preferFlats) return FLAT_ROOTS[mod12(pc)]!;
  return defaultSharpPitchName(mod12(pc));
}

export function parseChordSymbol(symbol: string): ParsedChordSymbol | null {
  const trimmed = symbol.trim();
  const m = /^([A-Ga-g](?:[#♯b♭]{1,2})?)(.*?)(?:\/([A-Ga-g](?:[#♯b♭]{1,2})?))?$/.exec(trimmed);
  if (!m) return null;

  let root: PitchName;
  let bass: PitchName | null = null;
  try {
    root = parsePitchName(m[1]!.replace(/♯/g, '#').replace(/♭/g, 'b'));
    if (m[3]) {
      bass = parsePitchName(m[3].replace(/♯/g, '#').replace(/♭/g, 'b'));
    }
  } catch {
    return null;
  }

  const qualityRaw = m[2] ?? '';
  const quality = parseComplexChordQuality(qualityRaw);
  return {
    raw: trimmed,
    root,
    qualityRaw,
    quality,
    bass,
  };
}

export function transposeChordSymbol(
  symbol: string,
  semitones: number,
  preferFlats?: boolean
): string {
  const parsed = parseChordSymbol(symbol);
  if (!parsed || semitones === 0) return symbol;

  const useFlats =
    preferFlats ?? (parsed.root.accidental < 0 || semitones < 0);
  const newRootPc = mod12(pitchClassOf(parsed.root) + semitones);
  const newRoot = spellTransposedRoot(newRootPc, useFlats);
  const rootStr = formatPitchName(newRoot);

  let bassStr = '';
  if (parsed.bass) {
    const newBassPc = mod12(pitchClassOf(parsed.bass) + semitones);
    const newBass = spellTransposedRoot(newBassPc, useFlats);
    bassStr = `/${formatPitchName(newBass)}`;
  }

  return `${rootStr}${parsed.qualityRaw}${bassStr}`;
}

/** Escribe `pitch` por su grado: la misma letra y distancia respecto de `to` que tenía de `from`. */
function moveByDegree(pitch: PitchName, from: PitchName, to: PitchName): PitchName | null {
  const letter = LETTERS[(letterIndex(pitch.letter) - letterIndex(from.letter) + letterIndex(to.letter) + 7) % 7]!;
  const pc = mod12(pitchClassOf(pitch) - pitchClassOf(from) + pitchClassOf(to));
  let accidental = mod12(pc - letterPitchClass(letter));
  if (accidental > 6) accidental -= 12;
  return Math.abs(accidental) <= 1 ? { letter, accidental: accidental as Accidental } : null;
}

/**
 * Lleva un cifrado de una tonalidad a otra conservando su grado: el IV de C mayor en G♭ mayor es
 * `C♭`, no `B`. Si por su grado necesitara una doble alteración, usa el nombre simple.
 */
export function transposeChordSymbolToKey(
  symbol: string,
  from: PitchName,
  to: PitchName,
  preferFlats: boolean
): string {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) return symbol;
  const move = (p: PitchName) =>
    moveByDegree(p, from, to) ??
    spellTransposedRoot(pitchClassOf(p) - pitchClassOf(from) + pitchClassOf(to), preferFlats);
  const bass = parsed.bass ? `/${formatPitchName(move(parsed.bass))}` : '';
  return `${formatPitchName(move(parsed.root))}${parsed.qualityRaw}${bass}`;
}

/**
 * Dado un acorde real que suena (`soundingChord`) y la posición de cejilla (`capo` 0–12),
 * calcula el acorde de postura relativa (`sounding - capo` semitonos) que el guitarrista pisa.
 */
export function computeShapeChordForCapo(
  soundingChord: string,
  capo: number,
  preferFlats?: boolean
): string {
  const clamped = Math.max(0, Math.min(12, Math.trunc(capo)));
  if (clamped === 0) return soundingChord;
  return transposeChordSymbol(soundingChord, -clamped, preferFlats);
}

export function describeCapoEffect(soundingKey: string, capo: number): string {
  const clamped = Math.max(0, Math.min(12, Math.trunc(capo)));
  if (clamped === 0) return soundingKey ? `Sin cejilla · Tonalidad ${soundingKey}` : 'Sin cejilla (Capo 0)';
  if (!soundingKey) return `Formas con Capo ${clamped}`;
  const shapeKey = computeShapeChordForCapo(soundingKey, clamped);
  return `Sonando en ${soundingKey} · Formas en ${shapeKey} con Capo ${clamped}`;
}
