// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Reconocimiento de la cuerda tocada en el modo Cuerdas del afinador (Spec 044 §2.4). Puro: sin
 * APIs del navegador.
 */

/** Para pasar a otra cuerda, la nueva tiene que estar al menos esto más cerca que la actual. */
export const STRING_SWITCH_MARGIN_SEMITONES = 0.5;

/** Más lejos que esto de toda cuerda (un traste alto, otra nota) no se asigna ninguna cuerda. */
export const STRING_MAX_DISTANCE_SEMITONES = 6;

/**
 * Índice (0 = la más grave) de la cuerda más cercana a `midiFloat`, con histéresis respecto de
 * `previousIndex`. Devuelve `null` si toda cuerda queda a más de `STRING_MAX_DISTANCE_SEMITONES`.
 * Con cuerdas repetidas gana la primera (o la anterior, si es una de ellas).
 */
export function nearestStringIndex(
  midiFloat: number,
  stringMidis: readonly number[],
  previousIndex: number | null
): number | null {
  if (!Number.isFinite(midiFloat) || stringMidis.length === 0) return null;

  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < stringMidis.length; i++) {
    const distance = Math.abs(midiFloat - stringMidis[i]!);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }

  if (previousIndex !== null && previousIndex >= 0 && previousIndex < stringMidis.length && previousIndex !== best) {
    const previousDistance = Math.abs(midiFloat - stringMidis[previousIndex]!);
    if (
      previousDistance <= STRING_MAX_DISTANCE_SEMITONES &&
      previousDistance - bestDistance < STRING_SWITCH_MARGIN_SEMITONES
    ) {
      return previousIndex;
    }
  }

  return bestDistance > STRING_MAX_DISTANCE_SEMITONES ? null : best;
}
