// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tónica de partida de cada posición (Spec 029): la tónica más grave de la posición, la misma desde
 * la que arranca el ejercicio con «Empezar y terminar en la tónica».
 */
import { formatPositionLabel } from './fretboard-map';
import type { FrettedScaleNote, ScalePosition, StartRoot } from './types';

/**
 * Índice de la primera tónica (la más grave) en una lista ascendente de notas digitadas, o `-1`.
 * Es la única fuente de esta regla: la usan `applyMelodicPattern`, el recorrido por el mástil y
 * `startRoot`, así el nombre de la posición y el ejercicio generado no pueden divergir.
 */
export function firstRootIndex(notes: readonly FrettedScaleNote[]): number {
  return notes.findIndex((n) => n.role === 'root');
}

/** «5.ª cuerda, traste 7» o «6.ª cuerda al aire» (la 1.ª cuerda es la más aguda). */
export function formatStartRoot(root: StartRoot, stringCount: number): string {
  const stringNumber = stringCount - root.stringIndex;
  return root.fret === 0
    ? `${stringNumber}.ª cuerda al aire`
    : `${stringNumber}.ª cuerda, traste ${root.fret}`;
}

/** Suma `startRoot` a cada posición y la incluye en su nombre (Spec 029 §2.1). */
export function withStartRoots(
  positions: readonly ScalePosition[],
  stringCount: number
): ScalePosition[] {
  return positions.map((p) => {
    const idx = firstRootIndex(p.notes);
    if (idx < 0) return p;
    const note = p.notes[idx]!;
    const startRoot: StartRoot = { stringIndex: note.stringIndex, fret: note.fret };
    return {
      ...p,
      startRoot,
      label: formatPositionLabel(
        p.index,
        p.minFret,
        p.maxFret,
        p.shapeName,
        formatStartRoot(startRoot, stringCount)
      ),
    };
  });
}

/**
 * Posición desde la que se empieza al tocar una tónica del mástil (Spec 029 §2.2): primero la que
 * la tiene como tónica de partida; si no hay, la de número más bajo que la contiene; si tampoco,
 * `undefined`.
 *
 * Si varias posiciones empiezan en la misma tónica (p. ej. las formas de Dom y de Lam de Mi blues
 * desde la 5.ª cuerda, traste 7), gana la que tiene la tónica más cerca de su traste más bajo
 * —la tónica bajo el dedo índice— y, a igual distancia, la de número más bajo.
 */
export function findPositionStartingAt(
  positions: readonly ScalePosition[],
  stringIndex: number,
  fret: number
): ScalePosition | undefined {
  let exact: ScalePosition | undefined;
  for (const p of positions) {
    if (p.startRoot?.stringIndex !== stringIndex || p.startRoot.fret !== fret) continue;
    if (
      !exact ||
      fret - p.minFret < fret - exact.minFret ||
      (fret - p.minFret === fret - exact.minFret && p.index < exact.index)
    ) {
      exact = p;
    }
  }
  if (exact) return exact;
  let best: ScalePosition | undefined;
  for (const p of positions) {
    if (!p.notes.some((n) => n.stringIndex === stringIndex && n.fret === fret)) continue;
    if (!best || p.index < best.index) best = p;
  }
  return best;
}
