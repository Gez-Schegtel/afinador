// SPDX-License-Identifier: GPL-3.0-or-later
/** `locatePeak`: pasadas como máximo, y corrección (en pasos de 0,25 bin) que da por centrado el pico. */
const LOCATE_MAX_PASSES = 3;
const LOCATE_CENTERED = 0.2;

/**
 * Medición fina de frecuencias sobre la ventana de análisis completa: DTFT puntual con ventana
 * Blackman–Harris de 4 términos (rechazo lateral > 92 dB) e interpolación parabólica de la
 * log-magnitud (QIFFT). Solo magnitudes, sin derivadas de fase sensibles a ecos de sala. Sin
 * asignaciones por cuadro.
 */
export class WindowedDtft {
  public readonly size: number;
  /** Último cuadro cargado × ventana Blackman–Harris. */
  public readonly windowed: Float64Array;
  private readonly window: Float64Array;

  constructor(size: number) {
    this.size = size;
    this.windowed = new Float64Array(size);
    this.window = new Float64Array(size);
    const denom = size - 1;
    for (let i = 0; i < size; i++) {
      const r = denom > 0 ? i / denom : 0;
      this.window[i] =
        0.35875 -
        0.48829 * Math.cos(2 * Math.PI * r) +
        0.14128 * Math.cos(4 * Math.PI * r) -
        0.01168 * Math.cos(6 * Math.PI * r);
    }
  }

  /** Carga un cuadro (sin componente continua) de `size` muestras. */
  public load(frame: Float64Array): void {
    const { windowed, window, size } = this;
    for (let i = 0; i < size; i++) {
      windowed[i] = frame[i]! * window[i]!;
    }
  }

  /** Logaritmo natural de |X(ω)| en la frecuencia angular `omega` (rad/muestra). */
  public logMagnitudeAt(omega: number): number {
    const n = this.size;
    const windowed = this.windowed;
    const stepCos = Math.cos(omega);
    const stepSin = Math.sin(omega);
    let c = 1;
    let s = 0;
    let re = 0;
    let im = 0;

    for (let i = 0; i < n; i++) {
      if ((i & 255) === 0 && i > 0) {
        const ang = omega * i;
        c = Math.cos(ang);
        s = Math.sin(ang);
      }
      const v = windowed[i]!;
      re += v * c;
      im -= v * s;

      const nextCos = c * stepCos - s * stepSin;
      s = s * stepCos + c * stepSin;
      c = nextCos;
    }

    return 0.5 * Math.log(re * re + im * im + 1e-30);
  }

  /**
   * Un paso de QIFFT: parábola sobre la log-magnitud a ±0,25 bin de `centerHz` (con `centerLogMag`
   * ya calculada). Devuelve la frecuencia del vértice, a lo sumo ±0,5 bin del centro.
   */
  public qifftStep(centerHz: number, centerLogMag: number, sampleRate: number): number {
    const w0 = (2 * Math.PI * centerHz) / sampleRate;
    const dw = (0.5 * Math.PI) / this.size; // 0,25 bin de la DFT
    const y1 = this.logMagnitudeAt(w0 - dw);
    const y3 = this.logMagnitudeAt(w0 + dw);
    const denom = 2 * (2 * centerLogMag - y1 - y3);
    if (denom <= 1e-12) {
      return centerHz;
    }
    const delta = Math.max(-2, Math.min(2, (y3 - y1) / denom));
    const refined = ((w0 + delta * dw) * sampleRate) / (2 * Math.PI);
    return Number.isFinite(refined) ? refined : centerHz;
  }

  /** Dos pasos de QIFFT desde `startHz` (el segundo, re-centrado en el resultado del primero). */
  public refinePeak(startHz: number, startLogMag: number, sampleRate: number): number {
    const f = this.qifftStep(startHz, startLogMag, sampleRate);
    if (Math.abs(f - startHz) <= 1e-6) return f;
    return this.qifftStep(f, this.logMagnitudeAt((2 * Math.PI * f) / sampleRate), sampleRate);
  }

  /**
   * Frecuencia del pico cercano a `startHz` (a ≤ ~1 bin), igual que `refinePeak` pero a una
   * fracción del costo: evalúa las tres frecuencias de la parábola en una sola pasada (Goertzel)
   * y repite solo si el pico quedó lejos del centro.
   */
  public locatePeak(startHz: number, sampleRate: number): number {
    const toOmega = (2 * Math.PI) / sampleRate;
    const dw = (0.5 * Math.PI) / this.size; // 0,25 bin de la DFT
    let omega = startHz * toOmega;
    for (let pass = 0; pass < LOCATE_MAX_PASSES; pass++) {
      const shift = this.parabolaVertex(omega, dw);
      omega += shift * dw;
      if (Math.abs(shift) < LOCATE_CENTERED) break;
    }
    return omega / toOmega;
  }

  /** Vértice, en pasos de `dw` desde `omega`, de la parábola sobre log|X| en ω − dw, ω y ω + dw. */
  private parabolaVertex(omega: number, dw: number): number {
    const windowed = this.windowed;
    const n = this.size;
    const c1 = 2 * Math.cos(omega - dw);
    const c2 = 2 * Math.cos(omega);
    const c3 = 2 * Math.cos(omega + dw);
    let a1 = 0;
    let b1 = 0;
    let a2 = 0;
    let b2 = 0;
    let a3 = 0;
    let b3 = 0;
    for (let i = 0; i < n; i++) {
      const v = windowed[i]!;
      const t1 = v + c1 * a1 - b1;
      b1 = a1;
      a1 = t1;
      const t2 = v + c2 * a2 - b2;
      b2 = a2;
      a2 = t2;
      const t3 = v + c3 * a3 - b3;
      b3 = a3;
      a3 = t3;
    }
    const y1 = 0.5 * Math.log(a1 * a1 + b1 * b1 - c1 * a1 * b1 + 1e-30);
    const y2 = 0.5 * Math.log(a2 * a2 + b2 * b2 - c2 * a2 * b2 + 1e-30);
    const y3 = 0.5 * Math.log(a3 * a3 + b3 * b3 - c3 * a3 * b3 + 1e-30);
    const denom = 2 * (2 * y2 - y1 - y3);
    if (denom <= 1e-12) return 0;
    const shift = Math.max(-2, Math.min(2, (y3 - y1) / denom));
    return Number.isFinite(shift) ? shift : 0;
  }
}
