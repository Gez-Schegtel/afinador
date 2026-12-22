// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Genera `public/sonidos/guitarra-limpia.sf3` (Spec 048) a partir del banco CC0
 * «EGuitarFSBS-clean bridge small» de FreePats:
 *
 *   https://github.com/freepats/electric-guitar-FSBS-clean/releases/download/2026-08-07/EGuitarFSBS-clean-bridge-small-SF2-20260807.7z
 *
 *   node scripts/generar-guitarra.mjs "<ruta al .sf2 descomprimido>"
 *
 * Por cada muestra: recorta el silencio inicial, limita la duración con un final suave, corrige la
 * afinación medida, iguala el volumen y comprime en Vorbis. Necesita `ffmpeg` con `libvorbis`.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = new URL('../public/sonidos/guitarra-limpia.sf3', import.meta.url);
const RATE = 44100;
/** Programa GM que reemplaza en alphaTab: 27 · Guitarra Eléctrica Clean. */
const PROGRAM = 27;
/** Desvío medido de cada muestra original (cents, con la corrección que ya traía el banco). */
const MEASURED_CENTS = { 36: -8, 41: -2, 45: 3, 48: -2, 52: 3, 55: -9, 59: -1, 64: -2, 67: 0, 71: -1, 74: 4, 80: -2, 85: -2 };
/** Las graves suenan más tiempo: una redonda a 40 BPM dura 6 s. */
const LONG_UP_TO_MIDI = 60;
const LONG_SEC = 6;
const SHORT_SEC = 4;
/** Volumen RMS de los primeros 250 ms de cada nota, igual para todas. */
const TARGET_RMS_DB = -15;

const [, , source] = process.argv;
if (!source) {
  console.error('Uso: node scripts/generar-guitarra.mjs "<archivo .sf2 de FreePats>"');
  process.exit(1);
}

const sf2 = readFileSync(source);
function findChunk(tag) {
  const at = sf2.indexOf(tag);
  if (at < 0) throw new Error(`El banco no tiene el bloque «${tag}».`);
  return { start: at + 8, size: sf2.readUInt32LE(at + 4) };
}

const smplIn = findChunk('smpl');
const shdrIn = findChunk('shdr');
const samples = [];
for (let k = 0; k < shdrIn.size / 46 - 1; k++) {
  const o = shdrIn.start + k * 46;
  const start = sf2.readUInt32LE(o + 20);
  const end = sf2.readUInt32LE(o + 24);
  const root = sf2.readUInt8(o + 40);
  const measured = MEASURED_CENTS[root];
  if (measured === undefined || sf2.readUInt32LE(o + 36) !== RATE) throw new Error(`Muestra inesperada: raíz ${root}.`);
  const pcm = new Float64Array(end - start);
  for (let i = 0; i < pcm.length; i++) pcm[i] = sf2.readInt16LE(smplIn.start + 2 * (start + i));
  samples.push({ root, correction: sf2.readInt8(o + 41) - measured, pcm });
}
samples.sort((a, b) => a.root - b.root);

function processSample({ root, pcm }) {
  let peak = 0;
  for (let i = 0; i < Math.min(pcm.length, RATE); i++) peak = Math.max(peak, Math.abs(pcm[i]));
  let onset = 0;
  while (Math.abs(pcm[onset]) <= peak * 0.05) onset++;
  const from = Math.max(0, onset - 44);
  const seconds = root <= LONG_UP_TO_MIDI ? LONG_SEC : SHORT_SEC;
  const out = pcm.slice(from, from + seconds * RATE);

  const window = Math.round(0.25 * RATE);
  let energy = 0;
  for (let i = 0; i < window; i++) energy += out[i] ** 2;
  let gain = (32768 * 10 ** (TARGET_RMS_DB / 20)) / Math.sqrt(energy / window);
  let outPeak = 0;
  for (const v of out) outPeak = Math.max(outPeak, Math.abs(v));
  gain = Math.min(gain, (32768 * 0.97) / outPeak);

  const fadeOut = Math.min(out.length, RATE);
  for (let i = 0; i < out.length; i++) {
    const left = out.length - 1 - i;
    const tail = left < fadeOut ? Math.sin(((left / fadeOut) * Math.PI) / 2) ** 2 : 1;
    const head = i < 22 ? i / 22 : 1;
    out[i] *= gain * tail * head;
  }
  return out;
}

function encodeVorbis(pcm) {
  const raw = Buffer.alloc(pcm.length * 2);
  for (let i = 0; i < pcm.length; i++) raw.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(pcm[i]))), i * 2);
  const run = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', '-'],
    { input: raw, maxBuffer: 1 << 26 }
  );
  if (run.status !== 0) throw new Error(`ffmpeg: ${run.stderr}`);
  return run.stdout;
}

const chunk = (tag, body) => {
  const head = Buffer.alloc(8);
  head.write(tag, 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  // Todos los bloques tienen largo par: alphaTab no salta el byte de relleno de RIFF y descarta el banco.
  if (body.length % 2 !== 0) throw new Error(`Bloque «${tag}» de largo impar.`);
  return Buffer.concat([head, body]);
};
const list = (tag, ...chunks) => chunk('LIST', Buffer.concat([Buffer.from(tag, 'latin1'), ...chunks]));
const text = (s) => Buffer.from(s.length % 2 === 0 ? `${s}\0\0` : `${s}\0`, 'latin1');
const words = (...values) => {
  const b = Buffer.alloc(values.length * 2);
  values.forEach((v, i) => b.writeUInt16LE(v & 0xffff, i * 2));
  return b;
};
const named = (name, size, write) => {
  const b = Buffer.alloc(size);
  b.write(name, 0, 19, 'latin1');
  write?.(b);
  return b;
};

const encoded = [];
const headers = [];
let offset = 0;
for (const s of samples) {
  const pcm = processSample(s);
  const ogg = encodeVorbis(pcm);
  encoded.push(ogg);
  const start = offset;
  offset += ogg.length;
  headers.push(
    named(`clean-${s.root}`, 46, (b) => {
      b.writeUInt32LE(start, 20);
      b.writeUInt32LE(offset, 24);
      b.writeUInt32LE(0, 28);
      b.writeUInt32LE(pcm.length - 1, 32);
      b.writeUInt32LE(RATE, 36);
      b.writeUInt8(s.root, 40);
      b.writeInt8(s.correction, 41);
      b.writeUInt16LE(0x11, 44); // mono + Vorbis (SF3)
    })
  );
}
if (offset % 2 !== 0) encoded.push(Buffer.alloc(1));
headers.push(named('EOS', 46));

const generators = [];
const bags = [];
samples.forEach((s, i) => {
  const low = i === 0 ? 0 : Math.floor((samples[i - 1].root + s.root) / 2) + 1;
  const high = i === samples.length - 1 ? 127 : Math.floor((s.root + samples[i + 1].root) / 2);
  bags.push(words(generators.length, 0));
  generators.push(
    words(43, low | (high << 8)), // rango de teclas
    words(38, -3600), // apagado: 0,125 s
    words(53, i) // muestra
  );
});
bags.push(words(generators.length, 0));

const preset = (name, program, bag) => named(name, 38, (b) => {
  b.writeUInt16LE(program, 20);
  b.writeUInt16LE(bag, 24);
});
const instrument = (name, bag) => named(name, 22, (b) => b.writeUInt16LE(bag, 20));

const body = Buffer.concat([
  Buffer.from('sfbk', 'latin1'),
  list(
    'INFO',
    chunk('ifil', words(3, 1)),
    chunk('isng', text('EMU8000')),
    chunk('INAM', text('Guitarra limpia (Endurend)')),
    chunk('ICOP', text('CC0 1.0 - FreePats, EGuitarFSBS-clean 2026-08-07'))
  ),
  list('sdta', chunk('smpl', Buffer.concat(encoded))),
  list(
    'pdta',
    chunk('phdr', Buffer.concat([preset('Guitarra limpia', PROGRAM, 0), preset('EOP', 0, 1)])),
    chunk('pbag', words(0, 0, 1, 0)),
    chunk('pmod', Buffer.alloc(10)),
    chunk('pgen', words(41, 0, 0, 0)),
    chunk('inst', Buffer.concat([instrument('Guitarra limpia', 0), instrument('EOI', samples.length)])),
    chunk('ibag', Buffer.concat(bags)),
    chunk('imod', Buffer.alloc(10)),
    chunk('igen', Buffer.concat([...generators, words(0, 0)])),
    chunk('shdr', Buffer.concat(headers))
  ),
]);
const riff = Buffer.alloc(8);
riff.write('RIFF', 0, 'latin1');
riff.writeUInt32LE(body.length, 4);
writeFileSync(OUT, Buffer.concat([riff, body]));
console.log(`${samples.length} muestras · ${Math.round((body.length + 8) / 1024)} KB → ${OUT.pathname}`);
