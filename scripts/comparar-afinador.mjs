// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Compara el afinador actual con el último punto de retorno (etiqueta `checkpoint-afinador-*`)
 * usando grabaciones de guitarras reales, cuadro a cuadro, en los tres modos (Cuerdas, Cromático y
 * Manual) y también a bajo volumen. Repite el camino de la app: filtro y decimación,
 * `DetectionController`, `MPMDetector`, `PitchSmoother` y `TunerReadingResolver` (ver
 * `src/audio/pitch-worklet.ts` y `tuner-engine.ts`).
 *
 * Las grabaciones están solo en la computadora de quien mantiene el proyecto y no se versionan
 * (`.gitignore`). El código de referencia sale de git, así que tampoco se guardan mediciones.
 *
 * Uso:
 *   npm run afinador:comparar                    contra el checkpoint más nuevo
 *   npm run afinador:comparar -- --contra=<ref>  contra otra etiqueta o commit
 *
 * Termina con 0 si todo es idéntico, con 1 si algo cambió (muestra si mejora o empeora) y con 2 si
 * no se pudo comparar (faltan las grabaciones, `ffmpeg` o la etiqueta). Necesita `ffmpeg`.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const RECORDINGS_DIR = path.join(ROOT_DIR, 'sonidos guitarras');
const SAMPLE_RATE = 48000;
const A4_HZ = 440;
const TUNING_ID = 'guitar6-standard';
const MODES = ['strings', 'chromatic', 'manual'];
/** Volúmenes de cada modo: como se grabó y 40 dB más bajo (guitarra lejos o micrófono flojo). */
const GAINS = { strings: [1, 0.01], chromatic: [1, 0.01], manual: [1] };
const MODE_NAMES = { strings: 'Cuerdas', chromatic: 'Cromático', manual: 'Manual' };
/** Cuerda al aire de cada grabación, según el comienzo del nombre del archivo (`e2 - acústica.ogg`). */
const OPEN_STRING_MIDI = { e2: 40, a2: 45, d3: 50, g3: 55, b3: 59, e4: 64 };

class CannotCompare extends Error {}

// ---------------------------------------------------------------------------------------------
// Hilo de trabajo: pasa una grabación por el afinador de una de las dos versiones
// ---------------------------------------------------------------------------------------------

async function loadTuner(coreDir) {
  const load = (file) => import(pathToFileURL(path.join(coreDir, file)).href);
  const [mpm, frontend, controller, smoother, tunings, notes, reading] = await Promise.all(
    [
      'dsp/mpm.ts',
      'dsp/frontend.ts',
      'dsp/detection-controller.ts',
      'dsp/smoother.ts',
      'music/tunings.ts',
      'music/notes.ts',
      'music/tuner-reading.ts',
    ].map(load)
  );
  return { ...mpm, ...frontend, ...controller, ...smoother, ...tunings, ...notes, ...reading };
}

/** Lo que el afinador muestra en cada cuadro: `null` sin lectura. */
function readRecording(tuner, samples, { mode, targetMidi, gain }) {
  const tuning = tuner.findTuning(TUNING_ID);
  const frontEnd = new tuner.AnalysisFrontEnd(SAMPLE_RATE);
  const detector = new tuner.MPMDetector(tuner.ANALYSIS_WINDOW_SIZE);
  const controller = new tuner.DetectionController();
  const smoother = new tuner.PitchSmoother();
  const resolver = new tuner.TunerReadingResolver();
  const config = { mode, targetMidi: targetMidi ?? 40, targetSpelling: null, tuning };

  // Igual que `applyDetectionConfig` + `TunerEngine`.
  smoother.setManualMode(mode === 'manual');
  controller.setTarget(mode === 'manual' ? tuner.midiToFrequency(config.targetMidi, A4_HZ) : null);
  if (mode === 'strings') {
    controller.setStrings(tuner.tuningMidis(tuning).map((midi) => tuner.midiToFrequency(midi, A4_HZ)));
  }

  const frames = [];
  for (let i = 0; i < samples.length; i++) {
    if (!frontEnd.push(samples[i] * gain)) continue;
    const narrowRange = controller.narrowRange;
    const raw = detector.detect(frontEnd.frame, frontEnd.analysisRate, controller.options());
    raw.narrowRange = narrowRange;
    controller.observe(raw, frontEnd.frame, tuner.ANALYSIS_HOP_SIZE);
    const now = (i / SAMPLE_RATE) * 1000;
    const reading = smoother.update(raw.frequency, raw.clarity, raw.rms, now, narrowRange === true);
    if (reading.frequency === null) {
      resolver.reset();
      frames.push(null);
      continue;
    }
    const { match } = resolver.resolve(
      reading.frequency,
      A4_HZ,
      config,
      now,
      reading.isHolding
    );
    frames.push({
      note: match.note.fullName,
      midi: match.note.midi,
      string: match.stringNumber ?? 0,
      cents: match.cents,
      direction: match.direction,
      holding: reading.isHolding,
    });
  }
  return frames;
}

async function runWorker() {
  // Los imports de `src/` no llevan extensión (los resuelve Vite).
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const needsExtension = specifier.startsWith('.') && !/\.(ts|mjs|js|json)$/.test(specifier);
      return nextResolve(needsExtension ? `${specifier}.ts` : specifier, context);
    },
  });
  const tuners = {
    before: await loadTuner(workerData.beforeDir),
    now: await loadTuner(workerData.nowDir),
  };
  parentPort.on('message', (job) => {
    const samples = new Float32Array(job.samples);
    parentPort.postMessage({
      id: job.id,
      frames: readRecording(tuners[job.version], samples, job),
    });
  });
  parentPort.postMessage('ready');
}

// ---------------------------------------------------------------------------------------------
// Hilo principal: grabaciones, reparto del trabajo e informe
// ---------------------------------------------------------------------------------------------

function listRecordings() {
  const audio = fs.existsSync(RECORDINGS_DIR)
    ? fs
        .readdirSync(RECORDINGS_DIR)
        .filter((file) => file.endsWith('.ogg'))
        .map((file) => path.join(RECORDINGS_DIR, file))
    : [];
  const videos = fs
    .readdirSync(ROOT_DIR)
    .filter((file) => /^screen-.*\.mp4$/.test(file))
    .map((file) => path.join(ROOT_DIR, file));
  return [...audio, ...videos].map((file) => {
    const name = path.basename(file, path.extname(file));
    return { file, name, targetMidi: OPEN_STRING_MIDI[name.slice(0, 2).toLowerCase()] ?? null };
  });
}

function decode(file) {
  const pcm = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 'f32le', '-'],
    { maxBuffer: 1 << 30 }
  );
  const shared = new SharedArrayBuffer(pcm.length - (pcm.length % 4));
  new Uint8Array(shared).set(pcm.subarray(0, shared.byteLength));
  return shared;
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT_DIR, maxBuffer: 1 << 28 });
}

function resolveReference() {
  const arg = process.argv.find((value) => value.startsWith('--contra='));
  if (arg) return arg.slice('--contra='.length);
  const tags = git('tag', '--list', 'checkpoint-afinador-*', '--sort=-creatordate').toString().trim();
  if (!tags) {
    throw new CannotCompare(
      'No hay ninguna etiqueta checkpoint-afinador-* (probá con: git fetch --tags).'
    );
  }
  return tags.split('\n')[0];
}

/** Copia `src/core` de la versión de referencia a una carpeta temporal. */
function extractCore(ref, dir) {
  let archive;
  try {
    archive = git('archive', '--format=tar', ref, 'src/core');
  } catch {
    throw new CannotCompare(`No existe la versión «${ref}» en git.`);
  }
  execFileSync('tar', ['-x', '-C', dir], { input: archive });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  return path.join(dir, 'src', 'core');
}

/** Reparte los trabajos entre varios hilos y devuelve los cuadros de cada uno. */
function runJobs(jobs, beforeDir) {
  const threads = Math.min(jobs.length, Math.max(1, Math.min(6, os.availableParallelism() - 2)));
  const queue = jobs.map((job, id) => ({ ...job, id })).sort((a, b) => b.samples.byteLength - a.samples.byteLength);
  const results = Array.from({ length: jobs.length });
  return new Promise((resolve, reject) => {
    let pending = jobs.length;
    const workers = Array.from({ length: threads }, () => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { beforeDir, nowDir: path.join(ROOT_DIR, 'src', 'core') },
      });
      worker.on('error', reject);
      worker.on('message', (message) => {
        if (message !== 'ready') {
          results[message.id] = message.frames;
          pending--;
        }
        if (pending === 0) {
          for (const other of workers) void other.terminate();
          resolve(results);
          return;
        }
        const job = queue.shift();
        if (job) worker.postMessage(job);
      });
      return worker;
    });
  });
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Resumen de una pasada: qué tan bien se lee, sin comparar con nada. */
function measure(frames, targetMidi) {
  const live = frames.filter((frame) => frame && !frame.holding);
  const jumps = [];
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    if (a && b && !a.holding && !b.holding && a.midi === b.midi && a.string === b.string) {
      jumps.push(Math.abs(b.cents - a.cents));
    }
  }
  const percent = (count, total) => (total === 0 ? 0 : (100 * count) / total);
  return {
    live: percent(live.length, frames.length),
    rightNote:
      targetMidi === null
        ? null
        : percent(live.filter((frame) => frame.midi === targetMidi).length, live.length),
    jump: median(jumps),
    green: percent(live.filter((frame) => frame.direction === 'in-tune').length, live.length),
  };
}

function diff(before, now) {
  const result = { note: 0, cents: 0, greenLost: 0, greenGained: 0, reading: 0 };
  for (let i = 0; i < Math.max(before.length, now.length); i++) {
    const a = before[i];
    const b = now[i];
    if (!a && !b) continue;
    if (!a || !b || a.holding !== b.holding) {
      result.reading++;
      continue;
    }
    if (a.note !== b.note || a.string !== b.string) result.note++;
    else if (a.cents !== b.cents) result.cents++;
    if (a.direction === 'in-tune' && b.direction !== 'in-tune') result.greenLost++;
    if (a.direction !== 'in-tune' && b.direction === 'in-tune') result.greenGained++;
  }
  return result;
}

const isSame = (d) => d.reading + d.note + d.cents + d.greenLost + d.greenGained === 0;

function printChange(label, before, now, d) {
  const line = (name, a, b, digits, unit) => {
    if (a === null || Math.abs(a - b) < 10 ** -digits / 2) return;
    console.log(`      ${name}: ${a.toFixed(digits)} → ${b.toFixed(digits)} ${unit}`);
  };
  console.log(`  ${label}`);
  console.log(
    `      cuadros distintos: ${d.reading} con o sin lectura, ${d.note} de nota o cuerda, ` +
      `${d.cents} de cents; verde: ${d.greenLost} perdidos, ${d.greenGained} ganados`
  );
  line('con lectura en vivo', before.live, now.live, 1, '%');
  line('en la nota correcta', before.rightNote, now.rightNote, 1, '%');
  line('salto entre cuadros (menos es mejor)', before.jump, now.jump, 2, 'cents');
  line('en verde', before.green, now.green, 1, '%');
}

async function main() {
  const recordings = listRecordings();
  if (recordings.length === 0) {
    throw new CannotCompare('No están las grabaciones («sonidos guitarras/» y «screen-*.mp4» en la raíz).');
  }
  const ref = resolveReference();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'afinador-checkpoint-'));
  try {
    const beforeDir = extractCore(ref, tempDir);
    const passes = [];
    for (const recording of recordings) {
      const samples = decode(recording.file);
      for (const mode of MODES) {
        // Sin una cuerda en el nombre (los videos) no hay nota objetivo para el modo Manual.
        if (mode === 'manual' && recording.targetMidi === null) continue;
        for (const gain of GAINS[mode]) passes.push({ ...recording, samples, mode, gain });
      }
    }
    const jobs = passes.flatMap((pass) =>
      ['before', 'now'].map((version) => ({
        version,
        samples: pass.samples,
        mode: pass.mode,
        targetMidi: pass.targetMidi,
        gain: pass.gain,
      }))
    );
    const started = performance.now();
    const results = await runJobs(jobs, beforeDir);

    let frameCount = 0;
    let liveCount = 0;
    const changed = [];
    passes.forEach((pass, i) => {
      const before = results[i * 2];
      const now = results[i * 2 + 1];
      frameCount += now.length;
      liveCount += before.filter((frame) => frame && !frame.holding).length;
      const d = diff(before, now);
      if (!isSame(d)) changed.push({ pass, before, now, d });
    });
    if (liveCount === 0) {
      throw new CannotCompare('El checkpoint no leyó ninguna nota: revisá las grabaciones.');
    }

    const seconds = ((performance.now() - started) / 1000).toFixed(0);
    console.log(
      `Afinador contra ${ref}: ${recordings.length} grabaciones, ${passes.length} pasadas, ` +
        `${frameCount} cuadros (${liveCount} con lectura en vivo), ${seconds} s.`
    );
    if (changed.length === 0) {
      console.log('✓ Idéntico: misma nota, cuerda, cents y verde en todos los cuadros.');
      return 0;
    }
    console.log(`✗ Cambió en ${changed.length} de ${passes.length} pasadas (${ref} → ahora):`);
    for (const { pass, before, now, d } of changed) {
      printChange(
        `${pass.name} · ${MODE_NAMES[pass.mode]}${pass.gain === 1 ? '' : ' · volumen bajo'}`,
        measure(before, pass.targetMidi),
        measure(now, pass.targetMidi),
        d
      );
    }
    console.log('Si el cambio es buscado, tiene que mejorar o empatar en todas las pasadas.');
    return 1;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

if (isMainThread) {
  try {
    process.exitCode = await main();
  } catch (error) {
    if (!(error instanceof CannotCompare) && error?.code !== 'ENOENT') throw error;
    console.error(`No se pudo comparar: ${error.message}`);
    process.exitCode = 2;
  }
} else {
  await runWorker();
}
