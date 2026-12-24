// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Sonidos de prueba para el micrófono simulado de Chromium (Spec 028 §2.3).
 *
 * Se generan al iniciar las pruebas (nunca se suben binarios al repositorio, `GEMINI.md` §4.3):
 * WAV PCM de 16 bits, mono, 48 kHz, con la fundamental y dos armónicos para parecerse a una cuerda.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { midiToFrequency } from '../../src/core/music/notes';

const SAMPLE_RATE = 48_000;
const DURATION_S = 4;

export const GENERATED_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.generated');

export interface TestTone {
  /** Nombre del archivo sin extensión. */
  readonly id: string;
  /** Nota MIDI (69 = A4); `null` = silencio. */
  readonly midi: number | null;
  /** Desafinación en cents respecto de la nota. */
  readonly cents: number;
}

export const TEST_TONES = {
  a2: { id: 'a2-110hz', midi: 45, cents: 0 },
  e2: { id: 'e2-82hz', midi: 40, cents: 0 },
  a2Sharp15: { id: 'a2-mas-15-cents', midi: 45, cents: 15 },
  e2Sharp3: { id: 'e2-mas-3-5-cents', midi: 40, cents: 3.5 },
  silence: { id: 'silencio', midi: null, cents: 0 },
} as const satisfies Record<string, TestTone>;

export function toneFrequency(tone: TestTone): number | null {
  if (tone.midi === null) return null;
  return midiToFrequency(tone.midi, 440) * 2 ** (tone.cents / 1200);
}

/** Muestras del tono: fundamental + 2.º y 3.er armónico (amplitudes 0,5 / 0,25 / 0,12). */
export function synthesizeTone(tone: TestTone): Float32Array {
  const samples = new Float32Array(SAMPLE_RATE * DURATION_S);
  const freq = toneFrequency(tone);
  if (freq === null) return samples;
  const partials: readonly (readonly [number, number])[] = [
    [1, 0.5],
    [2, 0.25],
    [3, 0.12],
  ];
  for (let i = 0; i < samples.length; i++) {
    const t = i / SAMPLE_RATE;
    let v = 0;
    for (const [mult, amp] of partials) v += amp * Math.sin(2 * Math.PI * freq * mult * t);
    samples[i] = v;
  }
  return samples;
}

/** Codifica muestras `[-1, 1]` como WAV PCM 16 bits mono. */
export function encodeWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Buffer {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

export function tonePath(tone: TestTone): string {
  return path.join(GENERATED_DIR, `${tone.id}.wav`);
}

export function writeTestTones(): void {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  for (const tone of Object.values(TEST_TONES)) {
    fs.writeFileSync(tonePath(tone), encodeWav(synthesizeTone(tone)));
  }
}

/** Argumentos de Chromium que reemplazan el micrófono por `tone` y aceptan el permiso solos. */
export function fakeMicArgs(tone: TestTone): string[] {
  return [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${tonePath(tone)}`,
    '--autoplay-policy=no-user-gesture-required',
  ];
}
