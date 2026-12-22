// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as alphaTab from '@coderline/alphatab/core';
import { MPMDetector } from '../core/dsp/mpm';
import { midiToFrequency } from '../core/music/notes';
import { nearestSampleIndex, readSf3Bank } from './sf3-bank';

const GUITAR = 'public/sonidos/guitarra-limpia.sf3';
const SONIVOX = 'node_modules/@coderline/alphatab/dist/soundfont/sonivox.sf2';
const SR = 44100;
/** Decodificar el banco en Node tarda ~1 s, y unas 10 veces más con la cobertura activada. */
const SLOW_MS = 120_000;

const load = (path: string) => {
  const file = readFileSync(path);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

const silent = () => ({ on: () => () => {}, off: () => {} });

/**
 * Toca las notas, una por segundo, con el motor real de alphaTab y sin navegador; devuelve el audio en
 * mono. Van todas en una partitura: cada partitura vuelve a decodificar el banco entero.
 */
function render(program: number, midis: readonly number[], banks: ArrayBuffer[]): Float32Array {
  const output = {
    sampleRate: SR,
    open() {},
    play() {},
    pause() {},
    destroy() {},
    addSamples() {},
    resetSamples() {},
    activate() {},
    ready: silent(),
    samplesPlayed: silent(),
    sampleRequest: silent(),
  } as unknown as ConstructorParameters<typeof alphaTab.synth.AlphaSynth>[0];
  const settings = new alphaTab.Settings();
  // Dos cuerdas (E4 y B1) alcanzan para llegar a cualquier nota de la guitarra.
  const beats = midis.map((midi) => (midi >= 64 ? `${midi - 64}.1.4` : `${midi - 35}.2.4`)).join(' ');
  const score = alphaTab.importer.ScoreLoader.loadAlphaTex(
    `\\tempo 60 . \\track "G" \\instrument ${program} \\tuning (E4 B1) \\ts (${midis.length} 4) ${beats}`,
    settings
  );
  const file = new alphaTab.midi.MidiFile();
  const generator = new alphaTab.midi.MidiFileGenerator(
    score,
    settings,
    new alphaTab.midi.AlphaSynthMidiFileHandler(file, true)
  );
  generator.generate();
  const options = new alphaTab.synth.AudioExportOptions();
  options.sampleRate = SR;
  options.soundFonts = banks.map((b) => new Uint8Array(b));
  const exporter = new alphaTab.synth.AlphaSynth(output, 500).exportAudio(
    options,
    file,
    [],
    generator.transpositionPitches
  );
  const mono = new Float32Array(Math.round(midis.length * SR));
  let at = 0;
  while (at < mono.length) {
    const chunk = exporter.render(500);
    if (!chunk) break;
    for (let i = 0; i + 1 < chunk.samples.length && at < mono.length; i += 2) {
      mono[at++] = (chunk.samples[i]! + chunk.samples[i + 1]!) / 2;
    }
  }
  return mono;
}

function rmsDb(x: Float32Array, atSec: number): number {
  let energy = 0;
  const n = Math.round(0.2 * SR);
  for (let i = 0; i < n; i++) energy += x[Math.round(atSec * SR) + i]! ** 2;
  return 10 * Math.log10(energy / n + 1e-12);
}

describe('banco de guitarra grabada (Spec 048)', () => {
  const guitar = load(GUITAR);
  const sonivox = load(SONIVOX);

  it('trae 13 muestras Vorbis ordenadas, pesa menos de 450 KB y lleva su licencia CC0', () => {
    const bank = readSf3Bank(guitar);
    expect(bank.map((s) => s.rootMidi)).toEqual([36, 41, 45, 48, 52, 55, 59, 64, 67, 71, 74, 80, 85]);
    for (const s of bank) expect(String.fromCharCode(...s.ogg.slice(0, 4))).toBe('OggS');
    expect(guitar.byteLength).toBeLessThan(450 * 1024);
    expect(readFileSync('public/sonidos/LICENCIA-guitarra-limpia.txt', 'utf8')).toMatch(/CC0 1\.0 Universal/);
  });

  it('elige la muestra grabada más cercana a cada nota (en un empate, la más grave)', () => {
    const bank = readSf3Bank(guitar);
    const rootFor = (midi: number) => bank[nearestSampleIndex(bank, midi)]!.rootMidi;
    expect([30, 40, 43, 57, 62, 69, 90].map(rootFor)).toEqual([36, 41, 41, 55, 64, 67, 85]);
  });

  it('rechaza un archivo que no es un SoundFont, cortado o con el bloque de audio de largo impar', () => {
    expect(() => readSf3Bank(new TextEncoder().encode('<!doctype html><html></html>').buffer)).toThrow('no es un SoundFont');
    expect(() => readSf3Bank(guitar.slice(0, 200_000))).toThrow('cortado');
    const odd = guitar.slice(0);
    const bytes = new Uint8Array(odd);
    const at = new TextDecoder('latin1').decode(bytes).indexOf('smpl') + 4;
    const view = new DataView(odd);
    view.setUint32(at, view.getUint32(at, true) - 1, true);
    expect(() => readSf3Bank(odd)).toThrow('largo impar');
  });

  it('en alphaTab reemplaza el programa 27, deja igual el 29 y suena igual de fuerte', { timeout: SLOW_MS }, () => {
    const overdrive = render(29, [55], [sonivox]);
    expect(render(29, [55], [sonivox, guitar])).toEqual(overdrive);
    const recorded = render(27, [55], [sonivox, guitar]);
    expect(recorded).not.toEqual(render(27, [55], [sonivox]));
    for (const t of [0.1, 0.4, 0.7]) {
      expect(Math.abs(rmsDb(recorded, t) - rmsDb(overdrive, t)), `volumen a ${t} s`).toBeLessThan(2);
    }
  });

  it('cada nota de la guitarra suena afinada a ±3 cents', { timeout: SLOW_MS }, () => {
    const midis = [40, 45, 50, 55, 57, 60, 64, 67, 69, 76, 81, 86];
    const audio = render(27, midis, [guitar]);
    const detector = new MPMDetector(8192);
    midis.forEach((midi, i) => {
      // Mediana de tres momentos: una cuerda real varía unos cents mientras se apaga.
      const cents = [9000, 14000, 20000]
        .map((at) => {
          detector.reset();
          const from = i * SR + at;
          const { frequency } = detector.detect(audio.subarray(from, from + 8192), SR);
          return frequency ? 1200 * Math.log2(frequency / midiToFrequency(midi, 440)) : NaN;
        })
        .sort((x, y) => x - y);
      expect(Math.abs(cents[1]!), `nota ${midi}: ${cents.join(', ')} cents`).toBeLessThan(3);
    });
  });
});
