// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ANALYSIS_WINDOW_SIZE, AnalysisFrontEnd } from './frontend';
import { AUTO_DETECTION_OPTIONS, MPMDetector } from './mpm';
import { NARROW_RANGE_MIN_CLARITY, PitchSmoother } from './smoother';

/**
 * Respuesta en el tiempo de la aguja (Spec 044 §2.1 y §5): secuencias sintéticas de cents a la
 * cadencia real del worklet (un cuadro cada 1024 muestras a 48 kHz ≈ 21,3 ms).
 */
const FRAME_MS = (1024 / 48000) * 1000;
const CENTER_HZ = 110;
const toHz = (cents: number) => CENTER_HZ * Math.pow(2, cents / 1200);
const toCents = (hz: number) => 1200 * Math.log2(hz / CENTER_HZ);

function drive(centsAt: (frame: number) => number, frames: number): number[] {
  const smoother = new PitchSmoother();
  const out: number[] = [];
  for (let i = 0; i < frames; i++) {
    const reading = smoother.update(toHz(centsAt(i)), 0.95, 0.08, i * FRAME_MS);
    out.push(toCents(reading.frequency!));
  }
  return out;
}

/** Primer instante (ms desde `fromMs`) desde el que la salida queda dentro de ±`tol` cents. */
function settleMs(out: readonly number[], tol: number, fromMs: number): number {
  let last = -1;
  for (let i = out.length - 1; i >= 0; i--) {
    if (Math.abs(out[i]!) > tol) {
      last = i;
      break;
    }
  }
  return (last + 1) * FRAME_MS - fromMs;
}

function seededGauss(seed: number): () => number {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next());
}

function rms(values: readonly number[]): number {
  return Math.sqrt(values.reduce((acc, v) => acc + v * v, 0) / values.length);
}

describe('PitchSmoother: aguja rápida y estable (Spec 044 §2.1)', () => {
  it('al corregir 10 o 4 cents de golpe entra a ±1 cent en menos de 250 ms (antes 771 y 536 ms)', () => {
    for (const step of [10, 4]) {
      // El detector crudo pasa de −step a 0 en ~170 ms (lo que tarda en renovarse su ventana).
      const out = drive((i) => {
        const t = (i * FRAME_MS) / 1000;
        const progress = Math.min(1, Math.max(0, (t - 1) / 0.17));
        return -step * (1 - progress);
      }, 150);
      expect(settleMs(out, 1, 1000)).toBeLessThan(250);
      // Sin pasarse del centro.
      expect(Math.max(...out)).toBeLessThan(0.5);
    }
  });

  it('al girar la clavija a 20 ct/s queda menos de 3 cents atrás (antes 8,6)', () => {
    // El detector crudo ya va ~1,7 ct atrás (su ventana de 170 ms); se mide el atraso total.
    const out = drive((i) => -30 + (20 * i * FRAME_MS) / 1000 - 1.7, 120);
    const lags: number[] = [];
    out.forEach((value, i) => {
      const t = (i * FRAME_MS) / 1000;
      if (t > 1 && t < 2.2) lags.push(-30 + 20 * t - value);
    });
    const meanLag = lags.reduce((a, b) => a + b, 0) / lags.length;
    expect(meanLag).toBeLessThan(3);
  });

  it('con la nota quieta no tiembla más que antes: ruido de σ 1 y 3 cents queda en ≤ 0,25 y ≤ 0,55', () => {
    for (const [sigma, limit] of [
      [1, 0.25],
      [3, 0.55],
    ] as const) {
      const gauss = seededGauss(sigma === 1 ? 7 : 9);
      const out = drive(() => sigma * gauss(), 400);
      expect(rms(out.slice(51))).toBeLessThan(limit);
    }
  });

  it('un batido rápido de ±4 cents sigue clavado en menos de ±0,6 cents', () => {
    const out = drive((i) => 4 * Math.sin((2 * Math.PI * i) / 8), 40);
    expect(Math.max(...out.slice(24).map(Math.abs))).toBeLessThan(0.6);
  });

  it('una cuerda pulsada desde silencio con ataque agudo (+8 ct) queda a ±1 ct antes de 0,4 s (antes 0,51 s)', () => {
    const sampleRate = 48000;
    const e2 = 82.4069;
    const frontEnd = new AnalysisFrontEnd(sampleRate);
    const detector = new MPMDetector(ANALYSIS_WINDOW_SIZE);
    const smoother = new PitchSmoother();
    const harmonics = [1, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12, 0.08];
    const phases = new Float64Array(harmonics.length);
    const readings: { t: number; cents: number | null }[] = [];

    for (let i = 0; i < sampleRate * 1.5; i++) {
      const t = i / sampleRate;
      // Ataque: +8 cents que decaen con τ = 60 ms; amplitud con τ = 2,5 s.
      const f = e2 * Math.pow(2, (8 * Math.exp(-t / 0.06)) / 1200);
      let sample = 0;
      for (let h = 0; h < harmonics.length; h++) {
        const k = h + 1;
        phases[h]! += (2 * Math.PI * k * f * Math.sqrt(1 + 0.00008 * k * k)) / sampleRate;
        sample += harmonics[h]! * Math.sin(phases[h]!);
      }
      sample *= 0.3 * Math.exp(-t / 2.5) * Math.min(1, t / 0.003);
      if (frontEnd.push(sample)) {
        const raw = detector.detect(frontEnd.frame, frontEnd.analysisRate, AUTO_DETECTION_OPTIONS);
        const out = smoother.update(raw.frequency, raw.clarity, raw.rms, (i + 1) / sampleRate * 1000);
        readings.push({
          t: (i + 1) / sampleRate,
          cents: out.frequency === null ? null : 1200 * Math.log2(out.frequency / e2),
        });
      }
    }

    let settledAt = Number.NaN;
    for (let i = readings.length - 1; i >= 0; i--) {
      const r = readings[i]!;
      if (r.cents === null || Math.abs(r.cents) > 1) break;
      settledAt = r.t;
    }
    expect(settledAt).toBeLessThan(0.4);
  });
});

describe('PitchSmoother: cuerda reconocida en el modo Cuerdas (Spec 044, enmienda del 12/12/2026)', () => {
  it('con narrowRange acepta la claridad de una cuerda entre otras que suenan (~0,70); sin él, no', () => {
    const clarity = NARROW_RANGE_MIN_CLARITY + 0.04;
    expect(clarity).toBeLessThan(0.72);

    const strict = new PitchSmoother();
    expect(strict.update(110, clarity, 0.01, 0).frequency).toBeNull();

    const narrow = new PitchSmoother();
    expect(narrow.update(110, clarity, 0.01, 0, true).frequency).toBeCloseTo(110, 6);
    expect(narrow.update(110, NARROW_RANGE_MIN_CLARITY - 0.01, 0.01, 21, true).isHolding).toBe(true);
  });

  it('sigue la eléctrica desenchufada grabada con el celular mientras la nota se apaga (claridad 0,5–0,65; enmienda del 20/12/2026)', () => {
    const narrow = new PitchSmoother();
    let t = 0;
    for (const clarity of [0.74, 0.7, 0.62, 0.58, 0.55, 0.57, 0.53]) {
      const reading = narrow.update(110, clarity, 0.01, t, true);
      expect(reading.frequency).toBeCloseTo(110, 6);
      expect(reading.isHolding).toBe(false);
      t += 21.3;
    }
  });
});
