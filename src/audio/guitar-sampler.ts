// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Guitarra eléctrica limpia grabada (Spec 048) sobre Web Audio. El banco se descarga del propio sitio
 * y se decodifica una sola vez; mientras no esté listo, o si el navegador no puede decodificarlo,
 * cada nota suena con la síntesis de `pluck-synth.ts`.
 */

import { midiToFrequency } from '../core/music/notes';
import { schedulePluck, type PluckNode } from './pluck-synth';
import { nearestSampleIndex, readSf3Bank } from './sf3-bank';

/** Volumen de la guitarra grabada respecto del que se pide, para que suene igual de fuerte que la síntesis. */
export const GUITAR_GAIN = 1.35;
/** Cola de cada nota al apagarla; se suma a su duración. */
export const GUITAR_RELEASE_SEC = 0.25;

const ATTACK_SEC = 0.002;

interface LoadedSample {
  readonly rootMidi: number;
  readonly correctionCents: number;
  readonly buffer: AudioBuffer;
}

let bytesPromise: Promise<ArrayBuffer | null> | null = null;
let samplesPromise: Promise<boolean> | null = null;
let samples: readonly LoadedSample[] | null = null;

export function guitarBankUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}sonidos/guitarra-limpia.sf3`;
}

/**
 * Bytes del banco, ya validados, o `null` si no se pudieron obtener (se reintenta la próxima vez).
 * Los comparten «Escuchar» y el reproductor de partituras.
 */
export function loadGuitarBankBytes(): Promise<ArrayBuffer | null> {
  bytesPromise ??= (async () => {
    try {
      const response = await fetch(guitarBankUrl());
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.arrayBuffer();
      readSf3Bank(data);
      return data;
    } catch {
      bytesPromise = null;
      return null;
    }
  })();
  return bytesPromise;
}

/** Descarga y decodifica las muestras. Devuelve si la guitarra grabada quedó lista para sonar. */
export function preloadGuitar(): Promise<boolean> {
  if (typeof OfflineAudioContext !== 'function') return Promise.resolve(false);
  samplesPromise ??= (async () => {
    try {
      const data = await loadGuitarBankBytes();
      if (!data) throw new Error('Sin banco');
      const decoder = new OfflineAudioContext(1, 1, 44100);
      samples = await Promise.all(
        readSf3Bank(data).map(async ({ rootMidi, correctionCents, ogg }) => ({
          rootMidi,
          correctionCents,
          buffer: await decoder.decodeAudioData(ogg.buffer),
        }))
      );
      return true;
    } catch {
      samplesPromise = null;
      return false;
    }
  })();
  return samplesPromise;
}

export function isGuitarReady(): boolean {
  return samples !== null;
}

/** Espera a la guitarra grabada, como mucho `maxMs`, para no demorar el primer «Escuchar». */
export async function waitForGuitar(maxMs: number): Promise<boolean> {
  if (samples) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), maxMs);
  });
  const ready = await Promise.race([preloadGuitar(), timeout]);
  clearTimeout(timer);
  return ready;
}

/** Olvida el banco cargado (solo para pruebas). */
export function resetGuitarForTests(): void {
  bytesPromise = null;
  samplesPromise = null;
  samples = null;
}

/**
 * Programa una nota de guitarra en `when`, con la misma firma que `schedulePluck`. La nota suena
 * `durationSec` y después se apaga; las grabaciones ya decaen solas.
 */
export function scheduleGuitarNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  a4Hz: number,
  when: number,
  durationSec: number,
  gain: number
): PluckNode[] {
  if (!samples) return schedulePluck(ctx, destination, midi, a4Hz, when, durationSec, gain);

  const sample = samples[nearestSampleIndex(samples, midi)]!;
  const source = ctx.createBufferSource();
  const envelope = ctx.createGain();
  source.buffer = sample.buffer;
  source.playbackRate.value =
    (midiToFrequency(midi, a4Hz) / midiToFrequency(sample.rootMidi, 440)) * 2 ** (sample.correctionCents / 1200);

  const level = gain * GUITAR_GAIN;
  const releaseAt = when + durationSec;
  envelope.gain.setValueAtTime(0, when);
  envelope.gain.linearRampToValueAtTime(level, when + ATTACK_SEC);
  envelope.gain.setValueAtTime(level, releaseAt);
  envelope.gain.linearRampToValueAtTime(level * 0.12, releaseAt + GUITAR_RELEASE_SEC * 0.4);
  envelope.gain.linearRampToValueAtTime(0, releaseAt + GUITAR_RELEASE_SEC);

  source.connect(envelope);
  envelope.connect(destination);
  const nodes: PluckNode[] = [source, envelope];
  // Al terminar, se desconecta la nota para que no se acumulen nodos en un bucle largo.
  source.onended = () => {
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        // Ya desconectado
      }
    }
  };
  source.start(when);
  source.stop(releaseAt + GUITAR_RELEASE_SEC);
  return nodes;
}
