// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  DetectionController,
  GATE_OVER_FLOOR,
  MIN_GATE_RMS,
  STRINGS_OCTAVE_CHECK_RATIO,
  STRING_LOCK_FRAMES,
} from './detection-controller';
import { ANALYSIS_HOP_SIZE, ANALYSIS_WINDOW_SIZE, AnalysisFrontEnd } from './frontend';
import {
  AUTO_DETECTION_OPTIONS,
  MPMDetector,
  manualDetectionOptions,
  type MPMOptions,
  type PitchResult,
} from './mpm';
import { NARROW_RANGE_MIN_CLARITY, PitchSmoother } from './smoother';

/**
 * Spec 044, enmienda del 12/12/2026: guitarra eléctrica desenchufada frente al micrófono de un
 * celular. Señal sintética: cuerpo macizo que radia poco en graves (∝ f² hasta 400 Hz), pasa-altos
 * del micrófono en 150 Hz, cuerdas inarmónicas, glisando de ataque de +8 cents y parciales agudos
 * que se apagan antes. Las cuerdas anteriores siguen sonando (nadie las apaga al afinar).
 */
const SR = 48000;
const GUITAR_HZ = [82.407, 110, 146.832, 195.998, 246.942, 329.628];
const QUIET = 0.001; // ≈ −60 dBFS: lo que llega de una eléctrica desenchufada

interface Pluck {
  readonly string: number;
  readonly at: number;
  readonly cents: number;
}

function render(plucks: readonly Pluck[], seconds: number): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  for (const pluck of plucks) {
    const f0 = GUITAR_HZ[pluck.string]! * Math.pow(2, pluck.cents / 1200);
    const inharmonicity = f0 < 120 ? 1.2e-4 : 6e-5;
    const ratios: number[] = [];
    const gains: number[] = [];
    const decayPerSample: number[] = [];
    for (let k = 1; k <= 16; k++) {
      const ratio = k * Math.sqrt(1 + inharmonicity * k * k);
      const fk = ratio * f0;
      if (fk > 5000) break;
      const x = fk / 150;
      ratios.push(ratio);
      gains.push(
        (Math.abs(Math.sin(k * Math.PI * 0.2)) / k) *
          Math.min(1, (fk / 400) ** 2) *
          ((x * x) / Math.sqrt((1 - x * x) ** 2 + 2 * x * x))
      );
      decayPerSample.push(Math.exp(-(1 + 0.15 * (k - 1)) / (3 * SR)));
    }
    const norm = QUIET / Math.sqrt(gains.reduce((acc, g) => acc + g * g, 0) / 2);
    // Osciladores por rotación (sin senos por muestra); el glisando se actualiza cada 64 muestras.
    const n = ratios.length;
    const re = ratios.map((_, k) => Math.cos(k));
    const im = ratios.map((_, k) => Math.sin(k));
    const stepRe = new Array<number>(n).fill(1);
    const stepIm = new Array<number>(n).fill(0);
    const env = gains.map((g) => g * norm);
    const start = Math.round(pluck.at * SR);
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / SR;
      if ((i - start) % 64 === 0) {
        const f = f0 * Math.pow(2, (8 * Math.exp(-t / 0.12)) / 1200);
        for (let k = 0; k < n; k++) {
          const w = (2 * Math.PI * f * ratios[k]!) / SR;
          stepRe[k] = Math.cos(w);
          stepIm[k] = Math.sin(w);
        }
      }
      let v = 0;
      for (let k = 0; k < n; k++) {
        const r = re[k]! * stepRe[k]! - im[k]! * stepIm[k]!;
        im[k] = re[k]! * stepIm[k]! + im[k]! * stepRe[k]!;
        re[k] = r;
        env[k]! *= decayPerSample[k]!;
        v += env[k]! * im[k]!;
      }
      out[i]! += v * Math.min(1, t / 0.002);
    }
  }
  let seed = 7;
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    out[i]! += 5e-5 * 1.732 * ((seed / 4294967296) * 2 - 1); // ruido de sala ≈ −86 dBFS
  }
  return out;
}

interface Frame {
  readonly t: number;
  readonly hz: number | null;
}

/** Camino completo del worklet + estabilizador. Sin controlador: las opciones fijas de antes. */
function run(signal: Float32Array, strings: readonly number[] | null, fixed?: MPMOptions): Frame[] {
  const frontEnd = new AnalysisFrontEnd(SR);
  const detector = new MPMDetector(ANALYSIS_WINDOW_SIZE);
  const smoother = new PitchSmoother();
  const controller = new DetectionController();
  if (strings) controller.setStrings(strings);
  const frames: Frame[] = [];
  for (let i = 0; i < signal.length; i++) {
    if (!frontEnd.push(signal[i]!)) continue;
    const t = (i + 1) / SR;
    const narrow = !fixed && controller.narrowRange;
    const result = detector.detect(frontEnd.frame, frontEnd.analysisRate, fixed ?? controller.options());
    if (!fixed) controller.observe(result, frontEnd.frame, ANALYSIS_HOP_SIZE);
    frames.push({ t, hz: smoother.update(result.frequency, result.clarity, result.rms, t * 1000, narrow).frequency });
  }
  return frames;
}

const nearestString = (hz: number) =>
  GUITAR_HZ.reduce((best, s, i) => (Math.abs(Math.log2(hz / s)) < Math.abs(Math.log2(hz / GUITAR_HZ[best]!)) ? i : best), 0);
const cents = (hz: number, ref: number) => 1200 * Math.log2(hz / ref);

/** Cuadros mostrados desde 0,3 s después de cada golpe: cuántos, en qué cuerda y con qué error. */
function score(frames: readonly Frame[], plucks: readonly Pluck[]) {
  let expected = 0;
  let shown = 0;
  let wrongString = 0;
  let maxCentsError = 0;
  for (const { t, hz } of frames) {
    const current = [...plucks].reverse().find((p) => t >= p.at);
    if (!current || plucks.some((p) => t >= p.at && t < p.at + 0.3)) continue;
    expected++;
    if (hz === null) continue;
    shown++;
    if (nearestString(hz) !== current.string) {
      wrongString++;
      continue;
    }
    maxCentsError = Math.max(maxCentsError, Math.abs(cents(hz, GUITAR_HZ[current.string]!) - current.cents));
  }
  return { shownRatio: shown / expected, wrongString, maxCentsError };
}

const fakeResult = (frequency: number | null, rms: number, clarity = 0.95): PitchResult => ({ frequency, clarity, rms });
const steadyFrame = (level: number) => new Float64Array(ANALYSIS_WINDOW_SIZE).fill(level);

describe('DetectionController: límite de volumen adaptativo', () => {
  it('arranca con el límite fijo y, con la sala en silencio, lo baja a +8 dB del piso sin pasar de −74 dBFS', () => {
    const controller = new DetectionController();
    expect(controller.options().minRms).toBe(AUTO_DETECTION_OPTIONS.minRms);

    controller.observe(fakeResult(null, 1e-4), steadyFrame(1e-4), ANALYSIS_HOP_SIZE);
    expect(controller.options().minRms).toBeCloseTo(1e-4 * GATE_OVER_FLOOR, 10);

    controller.observe(fakeResult(null, 1e-6), steadyFrame(1e-6), ANALYSIS_HOP_SIZE);
    expect(controller.options().minRms).toBe(MIN_GATE_RMS);

    // Con sonido fuerte el piso sube despacio (≈ 1 dB/s) y nunca supera el límite fijo.
    for (let i = 0; i < 47; i++) controller.observe(fakeResult(196, 0.05), steadyFrame(0.05), ANALYSIS_HOP_SIZE);
    expect(controller.options().minRms).toBeLessThan(MIN_GATE_RMS * 1.15);
    for (let i = 0; i < 47 * 150; i++) controller.observe(fakeResult(196, 0.05), steadyFrame(0.05), ANALYSIS_HOP_SIZE);
    expect(controller.options().minRms).toBe(AUTO_DETECTION_OPTIONS.minRms);
  });

  it('en Manual parte del límite del modo y usa su ventana', () => {
    const controller = new DetectionController();
    controller.setTarget(110);
    const manual = manualDetectionOptions(110);
    expect(controller.options()).toMatchObject({ minRms: manual.minRms, minFreq: manual.minFreq, maxFreq: manual.maxFreq });
    expect(controller.narrowRange).toBe(false);
  });

  it('una eléctrica desenchufada a −60 dBFS se lee entera (con el límite fijo no se leía nada)', () => {
    const plucks: Pluck[] = [{ string: 0, at: 0.3, cents: -30 }];
    const signal = render(plucks, 2.5);
    expect(score(run(signal, null, AUTO_DETECTION_OPTIONS), plucks).shownRatio).toBe(0);

    const chromatic = score(run(signal, null), plucks);
    expect(chromatic.shownRatio).toBeGreaterThan(0.95);
    expect(chromatic.maxCentsError).toBeLessThan(5);
  });
});

describe('DetectionController: modo Cuerdas', () => {
  it('sin cuerda enganchada busca en el rango de la afinación (±6 st) con el control de subarmónicos', () => {
    const controller = new DetectionController();
    controller.setStrings(GUITAR_HZ);
    const options = controller.options();
    expect(options.minFreq).toBeCloseTo(82.407 * Math.pow(2, -0.5), 3);
    expect(options.maxFreq).toBeCloseTo(329.628 * Math.pow(2, 0.5), 3);
    expect(options.octaveCheckRatio).toBe(STRINGS_OCTAVE_CHECK_RATIO);
    expect(Array.from(options.octaveCheckTargets ?? [])).toEqual(GUITAR_HZ);
    expect(controller.narrowRange).toBe(false);
  });

  it(`engancha la cuerda tras ${STRING_LOCK_FRAMES} lecturas y busca solo entre los puntos medios con sus vecinas`, () => {
    const controller = new DetectionController();
    controller.setStrings(GUITAR_HZ);
    const frame = steadyFrame(0.01);
    for (let i = 0; i < STRING_LOCK_FRAMES - 1; i++) controller.observe(fakeResult(111, 0.01), frame, ANALYSIS_HOP_SIZE);
    expect(controller.lockedStringHz).toBeNull();
    controller.observe(fakeResult(111, 0.01), frame, ANALYSIS_HOP_SIZE);
    expect(controller.lockedStringHz).toBe(110);
    expect(controller.narrowRange).toBe(true);

    const options = controller.options();
    expect(options.minFreq).toBeCloseTo(Math.sqrt(82.407 * 110) * Math.pow(2, -0.5 / 12), 3);
    expect(options.maxFreq).toBeCloseTo(Math.sqrt(110 * 146.832) * Math.pow(2, 0.5 / 12), 3);
    expect(options.minClarity).toBe(NARROW_RANGE_MIN_CLARITY);
    expect(options.octaveCheckRatio).toBe(0);
  });

  it('se suelta con un golpe de púa, con otra cuerda más fuerte o con silencio; no si la cuerda se apaga entre otras', () => {
    const lockOn = (controller: DetectionController, level = 0.01) => {
      for (let i = 0; i < STRING_LOCK_FRAMES; i++) controller.observe(fakeResult(111, level), steadyFrame(level), ANALYSIS_HOP_SIZE);
      expect(controller.lockedStringHz).toBe(110);
    };

    // Golpe de púa: el último salto supera ×1,8 la energía de los anteriores.
    const plucked = new DetectionController();
    plucked.setStrings(GUITAR_HZ);
    lockOn(plucked);
    const attack = steadyFrame(0.01).fill(0.03, ANALYSIS_WINDOW_SIZE - ANALYSIS_HOP_SIZE);
    plucked.observe(fakeResult(111, 0.012), attack, ANALYSIS_HOP_SIZE);
    expect(plucked.lockedStringHz).toBeNull();

    // La cuerda se apaga mientras otras suenan: sin lectura y con menos energía, sigue enganchada.
    const fading = new DetectionController();
    fading.setStrings(GUITAR_HZ);
    lockOn(fading);
    for (let i = 0; i < 30; i++) fading.observe(fakeResult(null, 0.008, 0.5), steadyFrame(0.008), ANALYSIS_HOP_SIZE);
    expect(fading.lockedStringHz).toBe(110);

    // Otra cuerda más fuerte sin golpe detectado: 3 cuadros sin lectura y con más energía.
    for (let i = 0; i < 2; i++) fading.observe(fakeResult(null, 0.02, 0.5), steadyFrame(0.0081), ANALYSIS_HOP_SIZE);
    expect(fading.lockedStringHz).toBe(110);
    fading.observe(fakeResult(null, 0.02, 0.5), steadyFrame(0.0081), ANALYSIS_HOP_SIZE);
    expect(fading.lockedStringHz).toBeNull();

    // Silencio (~340 ms por debajo del límite).
    const silent = new DetectionController();
    silent.setStrings(GUITAR_HZ);
    lockOn(silent);
    for (let i = 0; i < 15; i++) silent.observe(fakeResult(null, 0), steadyFrame(0), ANALYSIS_HOP_SIZE);
    expect(silent.lockedStringHz).toBe(110);
    silent.observe(fakeResult(null, 0), steadyFrame(0), ANALYSIS_HOP_SIZE);
    expect(silent.lockedStringHz).toBeNull();
  });

  it('setTarget sale del modo Cuerdas y setStrings(null) vuelve a Cromático', () => {
    const controller = new DetectionController();
    controller.setStrings(GUITAR_HZ);
    controller.setTarget(null);
    expect(controller.options()).toMatchObject({ minFreq: 25, maxFreq: 2000, octaveCheckRatio: 0 });

    controller.setStrings(GUITAR_HZ);
    controller.setStrings(null);
    expect(controller.options()).toMatchObject({ minFreq: 25, maxFreq: 2000, octaveCheckRatio: 0, octaveCheckTargets: null });
  });

  it('afinando de la 6.ª a la 1.ª sin apagar las cuerdas, nunca muestra otra cuerda (antes: cientos de cuadros)', () => {
    const detunes = [-30, 15, -8, 0, 25, -12];
    const plucks: Pluck[] = detunes.map((c, s) => ({ string: s, at: 0.3 + 2 * s, cents: c }));
    const signal = render(plucks, 12.5);

    const result = score(run(signal, GUITAR_HZ), plucks);
    expect(result.wrongString).toBe(0);
    expect(result.shownRatio).toBeGreaterThan(0.95);
    expect(result.maxCentsError).toBeLessThan(6);

    // Las mismas cuerdas con las opciones de antes y un nivel que pase su límite fijo: el período
    // común con la cuerda anterior ponía la nota en otra cuerda.
    const loud = signal.map((v) => v * 10);
    expect(score(run(loud, null, AUTO_DETECTION_OPTIONS), plucks).wrongString).toBeGreaterThan(50);
  }, 120_000);
});
