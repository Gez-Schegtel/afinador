// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Síntesis de cuerda pulsada sobre Web Audio (Specs 012 y 036): parciales calculados desde
 * `midiToFrequency(midi, a4Hz)`, un pasabajos que se cierra y una envolvente de ataque corto.
 * La usan el tono de referencia del afinador y el bajo, y reemplaza a la guitarra grabada
 * (`guitar-sampler.ts`, Spec 048) cuando no está disponible.
 */

import { midiToFrequency } from '../core/music/notes';

export interface HarmonicPartial {
  readonly freqHz: number;
  readonly gain: number;
  readonly type: OscillatorType;
}

export interface PluckNode {
  stop?: () => void;
  disconnect: () => void;
}

const PLUCK_WEIGHTS: ReadonlyArray<{ ratio: number; gain: number; type: OscillatorType }> = [
  { ratio: 1, gain: 0.62, type: 'triangle' },
  { ratio: 2, gain: 0.24, type: 'sine' },
  { ratio: 3, gain: 0.10, type: 'sine' },
  { ratio: 4, gain: 0.04, type: 'sine' },
];

export function computePluckedStringHarmonics(
  midi: number,
  a4Hz: number
): {
  readonly fundamentalHz: number;
  readonly partials: readonly HarmonicPartial[];
} {
  const fundamentalHz = midiToFrequency(midi, a4Hz);
  return {
    fundamentalHz,
    partials: PLUCK_WEIGHTS.map((w) => ({
      freqHz: fundamentalHz * w.ratio,
      gain: w.gain,
      type: w.type,
    })),
  };
}

/**
 * Programa una nota pulsada en `when` (segundos de `ctx.currentTime`) hacia `destination`.
 * Devuelve los nodos creados (pasabajos, ganancia y osciladores) para poder cortarlos antes.
 */
export function schedulePluck(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  a4Hz: number,
  when: number,
  durationSec: number,
  gain: number
): PluckNode[] {
  const { fundamentalHz, partials } = computePluckedStringHarmonics(midi, a4Hz);
  const masterGain = ctx.createGain();
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(Math.min(5200, Math.max(600, fundamentalHz * 7.5)), when);
  lowpass.frequency.exponentialRampToValueAtTime(
    Math.min(2800, Math.max(260, fundamentalHz * 2.5)),
    when + durationSec
  );

  masterGain.gain.setValueAtTime(0.0001, when);
  masterGain.gain.linearRampToValueAtTime(gain, when + 0.015);
  masterGain.gain.exponentialRampToValueAtTime(0.0008, when + durationSec);

  lowpass.connect(masterGain);
  masterGain.connect(destination);

  const nodes: PluckNode[] = [lowpass, masterGain];
  let last: OscillatorNode | null = null;
  for (const p of partials) {
    if (p.freqHz >= ctx.sampleRate * 0.45) continue;
    const osc = ctx.createOscillator();
    const pGain = ctx.createGain();
    osc.type = p.type;
    osc.frequency.setValueAtTime(p.freqHz, when);
    pGain.gain.setValueAtTime(p.gain, when);
    osc.connect(pGain);
    pGain.connect(lowpass);
    osc.start(when);
    osc.stop(when + durationSec + 0.03);
    nodes.push(osc, pGain);
    last = osc;
  }
  // Al terminar, se desconecta la nota entera para que no se acumulen nodos en un bucle largo.
  if (last) {
    last.onended = () => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Ya desconectado
        }
      }
    };
  }
  return nodes;
}
