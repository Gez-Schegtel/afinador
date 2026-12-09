// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Vueltas completas para la velocidad máxima (Spec 037 §2.1). Núcleo puro.
 *
 * - **Partitura:** una vuelta empieza cuando el cursor pasa por el comienzo del bucle (o de la
 *   partitura) y termina al volver a él o al llegar al final. Un salto del cursor la anula. Cuenta la
 *   velocidad más baja usada durante la vuelta.
 * - **Metrónomo:** un BPM cuenta como sostenido cuando completó 4 compases seguidos.
 */

/** Distancia al comienzo en la que el cursor todavía cuenta como «al principio» (2 negras). */
export const ROUND_START_TOLERANCE_TICKS = 1920;
/** Un avance mayor entre dos avisos de posición es un salto, no reproducción (8 negras). */
export const ROUND_SEEK_TICKS = 7680;
/** Mismas tolerancias que la detección de vuelta del Entrenador de velocidad. */
const WRAP_END_MARGIN_TICKS = 360;
const WRAP_BACK_TICKS = 480;

export interface RoundState {
  readonly active: boolean;
  readonly minPct: number;
  readonly lastTick: number;
}

export const INITIAL_ROUND: RoundState = { active: false, minPct: 0, lastTick: -1 };

export type RoundEvent =
  | {
      readonly kind: 'position';
      readonly tick: number;
      readonly pct: number;
      readonly rangeStart: number;
      /** Fin del bucle A–B; `null` = toda la partitura (la vuelta termina con `finished`). */
      readonly rangeEnd: number | null;
    }
  | { readonly kind: 'finished' }
  | { readonly kind: 'reset' };

export function stepRound(
  state: RoundState,
  event: RoundEvent
): { readonly state: RoundState; readonly completedPct: number | null } {
  if (event.kind === 'reset') return { state: INITIAL_ROUND, completedPct: null };
  if (event.kind === 'finished') {
    return { state: INITIAL_ROUND, completedPct: state.active ? state.minPct : null };
  }
  const { tick, pct, rangeStart, rangeEnd } = event;
  let active = state.active;
  let minPct = state.minPct;
  let completedPct: number | null = null;
  if (state.lastTick >= 0) {
    const wrapped =
      rangeEnd !== null && state.lastTick > rangeEnd - WRAP_END_MARGIN_TICKS && tick < state.lastTick - WRAP_BACK_TICKS;
    if (wrapped) {
      if (active) completedPct = Math.min(minPct, pct);
      active = false;
    } else if (tick < state.lastTick - WRAP_BACK_TICKS || tick > state.lastTick + ROUND_SEEK_TICKS) {
      active = false;
    }
  }
  if (!active && tick >= rangeStart && tick <= rangeStart + ROUND_START_TOLERANCE_TICKS) {
    active = true;
    minPct = pct;
  } else if (active) {
    minPct = Math.min(minPct, pct);
  }
  return { state: { active, minPct, lastTick: tick }, completedPct };
}

export interface BarRun {
  readonly prevBpm: number | null;
  readonly runBpm: number | null;
  readonly runBars: number;
}

export const INITIAL_BAR_RUN: BarRun = { prevBpm: null, runBpm: null, runBars: 0 };
export const SUSTAINED_BARS = 4;

/**
 * Comienzo de un compás a `bpm`: el anterior quedó completo. Devuelve el BPM de ese compás
 * (`completedBpm`) y, si ya lleva 4 compases seguidos a ese BPM, `sustainedBpm`.
 */
export function stepBarRun(
  run: BarRun,
  bpm: number
): { readonly run: BarRun; readonly completedBpm: number | null; readonly sustainedBpm: number | null } {
  const completed = run.prevBpm;
  if (completed === null) return { run: { ...run, prevBpm: bpm }, completedBpm: null, sustainedBpm: null };
  const runBars = completed === run.runBpm ? run.runBars + 1 : 1;
  return {
    run: { prevBpm: bpm, runBpm: completed, runBars },
    completedBpm: completed,
    sustainedBpm: runBars >= SUSTAINED_BARS ? completed : null,
  };
}
