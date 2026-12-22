// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Espectro de un cuadro y sus picos, medidos contra el ruido que los rodea (Spec 044 §9): potencia
 * suavizada entre cuadros, línea de base local (percentil bajo de los bins cercanos) y máximos que
 * la superan, con una calidad de 0 a 1. Puro y sin asignaciones por cuadro.
 */

import { FFT64 } from './fft';

/** Frecuencia máxima en la que se buscan armónicos (Hz). */
export const MAX_PARTIAL_HZ = 4200;
/** Tope de picos por cuadro (el buffer; en la práctica hay menos de 100). */
const MAX_PEAKS = 400;
/** Suavizado exponencial del espectro entre cuadros (peso del cuadro nuevo). */
const SPECTRUM_SMOOTHING = 0.4;
/** El espectro suavizado no supera al del cuadro en más de esto (×4 = 6 dB): una nota que se corta no perdura. */
const SMOOTHED_CEILING = 4;
/** Línea de base: percentil 40 de los ±20 bins (~±117 Hz) alrededor, cada 8 bins, + 1,5 dB ≈ mediana del ruido. */
const BASELINE_HALF_BINS = 20;
const BASELINE_STEP_BINS = 8;
const BASELINE_PERCENTILE = 0.4;
const BASELINE_OFFSET_DB = 1.5;
/** Un pico cuenta desde 7 dB sobre la línea de base; su calidad llega al máximo a los 20 dB. */
const PEAK_MIN_SNR_DB = 7;
const PEAK_QUALITY_SPAN_DB = 15;
/** Un pico deja de contar 55 dB por debajo del más fuerte (cuerdas que vibran por simpatía). */
const PEAK_LEVEL_SPAN_DB = 55;
/** Picos destacados que generan candidatas. */
export const TOP_PEAKS = 10;

export class SpectralPeaks {
  private readonly size: number;
  private readonly fft: FFT64;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly cosN: Float64Array;
  private readonly sinN: Float64Array;
  /** Potencia suavizada, nivel (dB) y línea de base (dB) por bin. */
  private readonly power: Float64Array;
  private readonly level: Float64Array;
  public readonly baseline: Float64Array;
  private readonly sorted = new Float64Array(2 * BASELINE_HALF_BINS + 1);
  private hasSpectrum = false;

  /** Ancho de un bin (Hz) y cantidad de picos del último cuadro. */
  public binHz = 0;
  public count = 0;
  /** Nivel del pico más fuerte (−Infinity: no hay ninguno destacado). */
  public strongestDb = -Infinity;
  /** Por pico, en orden de frecuencia: Hz, nivel, distancia al ruido (dB; como potencia y como amplitud) y calidad. */
  private readonly peakBin = new Int16Array(MAX_PEAKS);
  public readonly peakHz = new Float64Array(MAX_PEAKS);
  public readonly peakDb = new Float64Array(MAX_PEAKS);
  public readonly peakSnr = new Float64Array(MAX_PEAKS);
  public readonly peakPower = new Float64Array(MAX_PEAKS);
  public readonly peakAmplitude = new Float64Array(MAX_PEAKS);
  public readonly peakQuality = new Float64Array(MAX_PEAKS);
  /** Calidad acumulada de los picos anteriores a cada índice. */
  public readonly qualityUpTo = new Float64Array(MAX_PEAKS + 1);
  /** Índice del pico de cada bin (−1: no hay). */
  private readonly peakAtBin: Int16Array;
  public readonly topPeaks = new Int16Array(TOP_PEAKS);


  constructor(size: number) {
    this.size = size;
    const half = size >>> 1;
    this.fft = new FFT64(half);
    this.re = new Float64Array(half);
    this.im = new Float64Array(half);
    this.cosN = new Float64Array(half + 1);
    this.sinN = new Float64Array(half + 1);
    for (let k = 0; k <= half; k++) {
      this.cosN[k] = Math.cos((2 * Math.PI * k) / size);
      this.sinN[k] = Math.sin((2 * Math.PI * k) / size);
    }
    this.power = new Float64Array(half + 1);
    this.level = new Float64Array(half + 1);
    this.baseline = new Float64Array(half + 1);
    this.peakAtBin = new Int16Array(half + 1);
  }

  /** El próximo cuadro no se mezcla con el espectro anterior. */
  public reset(): void {
    this.hasSpectrum = false;
  }

  /** Espectro, línea de base y picos del cuadro ya multiplicado por la ventana. */
  public update(windowed: Float64Array, sampleRate: number): void {
    this.binHz = sampleRate / this.size;
    const bins = Math.min((this.size >>> 1) - 2, Math.ceil(MAX_PARTIAL_HZ / this.binHz));
    this.computeSpectrum(windowed, bins + 1);
    this.computeBaseline(bins);
    this.findPeaks(bins, this.binHz);
  }

  /** Pico más cercano a `hz` dentro de la tolerancia (uno 6 dB más débil no desplaza a otro), o −1. */
  public nearest(hz: number, tolerance: number): number {
    const binHz = this.binHz;
    const center = Math.round(hz / binHz);
    const radius = Math.ceil(tolerance / binHz) + 1;
    let found = -1;
    let distance = tolerance;
    for (let i = Math.max(0, center - radius); i <= center + radius; i++) {
      const p = this.peakAtBin[i]!;
      if (p < 0) continue;
      const d = Math.abs(this.peakHz[p]! - hz);
      if (d <= distance && (found < 0 || this.peakDb[p]! > this.peakDb[found]! - 6)) {
        found = p;
        distance = d;
      }
    }
    return found;
  }

  /** FFT real de N puntos empaquetada en N/2 complejos; potencia suavizada y nivel en dB. */
  private computeSpectrum(windowed: Float64Array, lastBin: number): void {
    const { re, im, cosN, sinN, power, level } = this;
    const half = this.size >>> 1;
    for (let m = 0; m < half; m++) {
      re[m] = windowed[2 * m]!;
      im[m] = windowed[2 * m + 1]!;
    }
    this.fft.transform(re, im, false);
    const keep = this.hasSpectrum ? 1 - SPECTRUM_SMOOTHING : 0;
    for (let k = 0; k <= lastBin; k++) {
      const j = k === 0 ? 0 : half - k;
      const evenRe = 0.5 * (re[k]! + re[j]!);
      const evenIm = 0.5 * (im[k]! - im[j]!);
      const oddRe = 0.5 * (im[k]! + im[j]!);
      const oddIm = -0.5 * (re[k]! - re[j]!);
      const c = cosN[k]!;
      const s = sinN[k]!;
      const xr = evenRe + c * oddRe + s * oddIm;
      const xi = evenIm + c * oddIm - s * oddRe;
      const p = xr * xr + xi * xi;
      const smooth = Math.min(keep * power[k]! + (1 - keep) * p, SMOOTHED_CEILING * p);
      power[k] = smooth;
      level[k] = 10 * Math.log10(smooth + 1e-20);
    }
    this.hasSpectrum = true;
  }

  private computeBaseline(bins: number): void {
    const { level, baseline, sorted } = this;
    let prevCenter = -1;
    let prevValue = 0;
    for (let center = BASELINE_STEP_BINS >> 1; ; center += BASELINE_STEP_BINS) {
      const lo = Math.max(3, center - BASELINE_HALF_BINS);
      const hi = Math.min(bins, center + BASELINE_HALF_BINS);
      let count = 0;
      for (let i = lo; i <= hi; i++) {
        const v = level[i]!;
        let j = count++;
        while (j > 0 && sorted[j - 1]! > v) {
          sorted[j] = sorted[j - 1]!;
          j--;
        }
        sorted[j] = v;
      }
      const value = sorted[Math.floor(count * BASELINE_PERCENTILE)]! + BASELINE_OFFSET_DB;
      const last = Math.min(center, bins);
      if (prevCenter < 0) {
        for (let i = 0; i <= last; i++) baseline[i] = value;
      } else {
        const slope = (value - prevValue) / (center - prevCenter);
        for (let i = prevCenter; i <= last; i++) baseline[i] = prevValue + slope * (i - prevCenter);
      }
      prevCenter = center;
      prevValue = value;
      if (center >= bins) break;
    }
  }

  private findPeaks(bins: number, binHz: number): void {
    const { level, baseline, peakAtBin } = this;
    peakAtBin.fill(-1, 0, bins + 2);
    let count = 0;
    let strongest = -Infinity;
    for (let i = 3; i < bins && count < MAX_PEAKS; i++) {
      const y = level[i]!;
      const left = level[i - 1]!;
      const right = level[i + 1]!;
      if (y <= left || y < right) continue;
      const snr = y - baseline[i]!;
      if (snr < PEAK_MIN_SNR_DB) continue;
      this.peakHz[count] = (i + (0.5 * (left - right)) / (left - 2 * y + right)) * binHz;
      this.peakDb[count] = y;
      this.peakSnr[count] = snr;
      this.peakAmplitude[count] = Math.pow(10, snr / 20);
      this.peakPower[count] = Math.pow(10, Math.min(30, snr) / 10);
      this.peakBin[count] = i;
      count++;
      if (snr >= PEAK_MIN_SNR_DB + 3 && y > strongest) strongest = y;
    }
    this.count = count;
    this.strongestDb = strongest;
    this.qualityUpTo[0] = 0;
    for (let p = 0; p < count; p++) {
      const q = this.quality(this.peakDb[p]!, this.peakSnr[p]!);
      this.peakQuality[p] = q;
      // Los insignificantes (55 dB bajo el más fuerte) no se usan como armónicos.
      if (q > 0) peakAtBin[this.peakBin[p]!] = p;
      this.qualityUpTo[p + 1] = this.qualityUpTo[p]! + q;
    }
  }

  /** Calidad (0 a 1) de un armónico según cuánto supera al ruido y su nivel frente al más fuerte. */
  public quality(db: number, snr: number): number {
    const overNoise = Math.min(1, (snr - PEAK_MIN_SNR_DB + 2) / PEAK_QUALITY_SPAN_DB);
    const overLevel = Math.min(1, 1 + (db - this.strongestDb) / PEAK_LEVEL_SPAN_DB);
    return overNoise > 0 && overLevel > 0 ? overNoise * overLevel : 0;
  }

  /** Deja en `topPeaks` los picos de mayor calidad, en orden. Devuelve cuántos hay. */
  public selectTop(): number {
    const { topPeaks, peakQuality } = this;
    let count = 0;
    for (let p = 0; p < this.count; p++) {
      const q = peakQuality[p]!;
      if (q <= 0) continue;
      if (count === TOP_PEAKS && peakQuality[topPeaks[count - 1]!]! >= q) continue;
      let j = count < TOP_PEAKS ? count++ : count - 1;
      while (j > 0 && peakQuality[topPeaks[j - 1]!]! < q) {
        topPeaks[j] = topPeaks[j - 1]!;
        j--;
      }
      topPeaks[j] = p;
    }
    return count;
  }

}
