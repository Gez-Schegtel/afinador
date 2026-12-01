// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Armaduras de clave para partituras generadas (Spec 010). Núcleo 100% puro.
 *
 * Elige la armadura (−7..+7 en el círculo de quintas) que escribe más notas de la escala sin
 * alteraciones accidentales: los modos griegos usan la armadura de su escala mayor madre (Re
 * dórico → sin alteraciones) y las escalas menores o pentatónicas, la de su tonalidad
 * (La menor armónica → sin alteraciones, Mi blues → 1 sostenido).
 */

import { spellScale, type ScaleDefinition } from './scales';
import type { Accidental, Letter, PitchName } from './spelling';

/** Orden de los sostenidos y de los bemoles en la armadura. */
const SHARP_ORDER: readonly Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER: readonly Letter[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

/** Posición de cada letra natural en el círculo de quintas respecto de Do. */
const LETTER_FIFTHS: Readonly<Record<Letter, number>> = {
  F: -1,
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
};

export interface ScaleKeySignature {
  readonly fifths: number;
  readonly mode: 'major' | 'minor';
}

/** Alteración que la armadura `fifths` le aplica a la letra `letter`. */
export function keySignatureAccidental(fifths: number, letter: Letter): Accidental {
  if (fifths > 0) return SHARP_ORDER.indexOf(letter) < fifths ? 1 : 0;
  if (fifths < 0) return FLAT_ORDER.indexOf(letter) < -fifths ? -1 : 0;
  return 0;
}

/** Armadura de la tonalidad mayor de `tonic` (puede salir de −7..+7, p. ej. Sol♯ = +8). */
export function majorKeyFifths(tonic: PitchName): number {
  return LETTER_FIFTHS[tonic.letter] + 7 * tonic.accidental;
}

function hasInterval(scale: ScaleDefinition, semitones: number): boolean {
  return scale.intervals.includes(semitones);
}

/**
 * Armadura para una escala o arpegio escrito sobre `root`. Desempata por la tonalidad propia de
 * la escala (mayor si tiene 3.ª mayor, menor si tiene 3.ª menor) y luego por menos alteraciones.
 */
export function keySignatureForScale(root: PitchName, scale: ScaleDefinition): ScaleKeySignature {
  // La cromática no tiene tonalidad: se escribe sin armadura.
  if (scale.intervals.length >= 12) return { fifths: 0, mode: 'major' };
  const spelled = spellScale(root, scale);
  const isMinor = hasInterval(scale, 3) && !hasInterval(scale, 4);
  const spelledRoot = spelled[0] ?? root;
  const home = majorKeyFifths(spelledRoot) - (isMinor ? 3 : 0);

  // Spec 020 §2.3.2: la menor melódica usa la armadura de su tonalidad menor paralela
  // (p. ej. Do menor melódica → 3♭ con La♮ y Si♮); sus modos siguen la regla de menos alteraciones.
  if (scale.id === 'melodic-minor' && home >= -7 && home <= 7) {
    return { fifths: home, mode: 'minor' };
  }

  let best = 0;
  let bestScore = -1;
  for (let ks = -7; ks <= 7; ks++) {
    const score = spelled.filter((p) => keySignatureAccidental(ks, p.letter) === p.accidental).length;
    const better =
      score > bestScore ||
      (score === bestScore &&
        (ks === home ||
          (best !== home && Math.abs(ks) < Math.abs(best)) ||
          (best !== home && Math.abs(ks) === Math.abs(best) && Math.abs(ks - home) < Math.abs(best - home))));
    if (better) {
      best = ks;
      bestScore = score;
    }
  }
  return { fifths: best, mode: isMinor && best === home ? 'minor' : 'major' };
}
