// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Motor DSP de Alta Precisión e Inmunidad Acústica (Float64) para Guitarra y Bajo:
 *
 * 1. Reconocimiento por armónicos (`HarmonicAnalyzer`, Spec 044 §9): cada armónico se compara con
 *    el ruido de su zona del espectro. Es el camino principal para cuerdas; sigue leyendo cuando el
 *    ruido grave de la sala tapa los primeros armónicos. Si no hay evidencia suficiente (tonos con
 *    menos de 3 armónicos, notas muy graves o muy agudas), siguen los pasos 2 y 3.
 *
 * 2. FFT-MPM (McLeod Pitch Method acelerado por FFT en 64 bits sobre 8192 muestras):
 *    Calcula la NSDF exacta mediante Wiener–Khinchin O(N log N) (FFT real empaquetada, la mitad
 *    del costo de una FFT compleja) + recurrencia exacta de energía. Detecta desde 25 Hz (un A0
 *    de 27.5 Hz hasta ~165 cents bajo) hasta 2000 Hz sin saltos de octava.
 *
 * 3. Refinamiento Espectral de Log-Magnitud QIFFT con Ventana Blackman–Harris de 4 términos:
 *    Opera únicamente sobre la magnitud |X(ω)| de las 8192 muestras completas (sin derivadas
 *    de fase sensibles a ecos de sala), con rechazo lateral > 92 dB. Peor error medido por la
 *    suite: < 0.03 cents en señales armónicas sin ruido (A0–B6). Refina cada armónico (hasta el
 *    8.º) que esté a <= 12 dB del más fuerte y los combina según su potencia, corrigiendo la
 *    inarmonicidad de la cuerda, que aprende en varios cuadros (Spec 044 §8). Así no depende de
 *    la fundamental ni del 2º armónico, que un micrófono de celular casi no capta.
 */

import { WindowedDtft } from './dtft';
import { RealAutocorrelator } from './fft';
import { HarmonicAnalyzer } from './harmonic';

export interface MPMOptions {
  /** Umbral mínimo de energía RMS para puerta de ruido (default: 0.0035) */
  minRms?: number;
  /** Fracción del pico NSDF máximo requerida para elegir el primer armónico (default: 0.90) */
  clarityThreshold?: number;
  /** Claridad periódica mínima aceptable en [0, 1] (default: 0.72) */
  minClarity?: number;
  /** Frecuencia mínima detectable en Hz (default: 25 Hz — A0 hasta ~165 cents bajo, sobre el pasa-altos de 24 Hz) */
  minFreq?: number;
  /** Frecuencia máxima detectable en Hz (default: 2000 Hz) */
  maxFreq?: number;
  /**
   * Control de subarmónicos (0 = apagado, el default). Si hay un key maximum en τ/2 o τ/3 (±4%)
   * con NSDF >= esta fracción de la del período elegido, se elige ese (y se repite). Corrige las
   * lecturas una o dos octavas (o una octava y una quinta) por debajo que aparecen cuando otras
   * cuerdas siguen sonando: sus armónicos coinciden con un múltiplo del período de la nota nueva.
   * Lo usa el modo Cuerdas.
   */
  octaveCheckRatio?: number;
  /**
   * Frecuencias (Hz) en las que puede terminar el control de subarmónicos: se acepta el escalón
   * más agudo que quede a <= `OCTAVE_CHECK_RADIUS_SEMITONES` de alguna; si ninguno, se conserva la
   * lectura original. `null` acepta cualquiera. El modo Cuerdas pasa las cuerdas de la afinación:
   * en un bajo con la fundamental débil, un La1 real no sube a La2 (que no es una cuerda).
   */
  octaveCheckTargets?: ArrayLike<number> | null;
  /**
   * Rango (Hz) del reconocimiento por armónicos (default: `minFreq`–`maxFreq`). El modo Cuerdas
   * pasa siempre toda la afinación: distingue solo la cuerda nueva de las que siguen sonando, así
   * que no necesita el rango angosto de la cuerda enganchada.
   */
  harmonicMinFreq?: number;
  harmonicMaxFreq?: number;
  /**
   * Energía mínima del reconocimiento por armónicos (default: `minRms`). Puede ser mucho menor:
   * compara cada armónico con el ruido de su zona, mientras que con un ruido grave parejo la nota
   * casi no cambia la energía total. Entre este límite y `minRms` se ignora el zumbido de la red
   * eléctrica (50/60 Hz y su doble).
   */
  harmonicMinRms?: number;
}

export interface PitchResult {
  frequency: number | null;
  clarity: number;
  rms: number;
}

const DEFAULT_OPTIONS: Required<MPMOptions> = {
  minRms: 0.0035,
  clarityThreshold: 0.9,
  minClarity: 0.72,
  minFreq: 25,
  maxFreq: 2000,
  octaveCheckRatio: 0,
  octaveCheckTargets: null,
  harmonicMinFreq: 25,
  harmonicMaxFreq: 2000,
  harmonicMinRms: 0.0035,
};

/** Opciones del modo Automático (las por defecto). */
export const AUTO_DETECTION_OPTIONS: Readonly<Required<MPMOptions>> = DEFAULT_OPTIONS;

/** Rango del modo Manual alrededor de la nota objetivo (Spec 001): −11.5 / +5 semitonos. */
export const MANUAL_RANGE_SEMITONES_BELOW = 11.5;
export const MANUAL_RANGE_SEMITONES_ABOVE = 5;
/** Claridad mínima del modo Manual (ventana angosta alrededor de una nota conocida). */
export const MANUAL_MIN_CLARITY = 0.58;

/**
 * Opciones del modo Manual para una nota objetivo: ventana asimétrica para cuerdas muy flojas sin
 * saltar al 2º armónico, sensibilidad aumentada y elección estricta del primer máximo.
 */
export function manualDetectionOptions(targetHz: number): Required<MPMOptions> {
  const minFreq = Math.max(25, targetHz * Math.pow(2, -MANUAL_RANGE_SEMITONES_BELOW / 12));
  const maxFreq = Math.min(2200, targetHz * Math.pow(2, MANUAL_RANGE_SEMITONES_ABOVE / 12));
  return {
    minFreq,
    maxFreq,
    minRms: 0.0025,
    minClarity: MANUAL_MIN_CLARITY,
    clarityThreshold: 0.92,
    octaveCheckRatio: 0,
    octaveCheckTargets: null,
    harmonicMinFreq: minFreq,
    harmonicMaxFreq: maxFreq,
    harmonicMinRms: 0.0025,
  };
}

/**
 * Corrección máxima del QIFFT sobre la estimación MPM. Con la fundamental débil (micrófono de
 * celular, guitarra desenchufada) y cuerdas inarmónicas, la MPM promedia parciales estirados y
 * queda ~11 cents alta en un Mi2: con el tope anterior de 10 cents se descartaba la corrección.
 */
const QIFFT_MAX_CORRECTION_CENTS = 30;

/** Tolerancia del control de subarmónicos al buscar el key maximum en τ/2 o τ/3. */
const OCTAVE_CHECK_TOLERANCE = 0.04;
/** Distancia máxima (semitonos) entre el escalón del control de subarmónicos y una frecuencia válida. */
export const OCTAVE_CHECK_RADIUS_SEMITONES = 1;

function nearAnyTarget(frequency: number, targets: ArrayLike<number> | null): boolean {
  if (targets === null) return true;
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]!;
    if (target > 0 && Math.abs(12 * Math.log2(frequency / target)) <= OCTAVE_CHECK_RADIUS_SEMITONES) {
      return true;
    }
  }
  return false;
}

/** Por debajo de esta cantidad de bins un armónico queda pegado a su imagen negativa (QIFFT sesgado). */
const MIN_REFINE_BINS = 4;
/**
 * Refinamiento sobre varios armónicos (Spec 044 §8). Con una eléctrica desenchufada frente al
 * celular, la fundamental y el 2º armónico quedan a la altura del ruido de la sala: refinar solo
 * sobre ellos hacía temblar la lectura 10–20 cents entre cuadros. Se refinan los armónicos hasta
 * el 8.º que estén a <= 12 dB del más fuerte y se combinan con peso potencia × k² (el error de
 * f_k / k baja con k).
 */
const REFINE_MAX_HARMONIC = 8;
const REFINE_RANGE_LOG = (12 / 20) * Math.log(10);
/**
 * Inarmonicidad B de la cuerda (f_k = k·f0·√(1 + B·k²)): sin corregirla, los armónicos altos dan
 * una f0 aguda (hasta ~5 cents en un Mi2 entorchado). Se ajusta en cada cuadro con al menos 4
 * armónicos y se promedia entre cuadros (es una constante de la cuerda); se olvida si la altura
 * se mueve más de 1 semitono.
 */
const INHARMONICITY_MAX = 4e-4;
const INHARMONICITY_SMOOTHING = 0.15;
const INHARMONICITY_MIN_HARMONICS = 4;
const INHARMONICITY_RESET_CENTS = 100;

/** Claridad mínima de una lectura por armónicos (ya pasó su propio control de evidencia). */
const HARMONIC_BASE_CLARITY = 0.8;

/** Zumbido de la red eléctrica (50 o 60 Hz) y de los transformadores (el doble), ± 10 cents. */
const MAINS_HUM_HZ = [50, 60, 100, 120] as const;
const MAINS_HUM_RADIUS_CENTS = 10;

function isMainsHum(hz: number): boolean {
  for (const hum of MAINS_HUM_HZ) {
    if (Math.abs(1200 * Math.log2(hz / hum)) < MAINS_HUM_RADIUS_CENTS) return true;
  }
  return false;
}

export class MPMDetector {
  private readonly bufferSize: number;
  private readonly autocorrelator: RealAutocorrelator;
  private readonly acf: Float64Array;
  private readonly centered: Float64Array;
  private readonly nsdf: Float64Array;
  private readonly peakTaus: Int32Array;
  private readonly peakValues: Float64Array;
  private readonly dtft: WindowedDtft;
  private readonly harmonics: HarmonicAnalyzer;
  /** Log-magnitud de cada armónico en el cuadro actual (índice = número de armónico). */
  private readonly harmonicLogMag = new Float64Array(REFINE_MAX_HARMONIC + 1);
  /** Inarmonicidad aprendida (< 0: todavía sin estimar) y altura a la que corresponde. */
  private inharmonicity = -1;
  private inharmonicityHz = 0;

  constructor(bufferSize: number = 8192) {
    this.bufferSize = bufferSize;
    this.autocorrelator = new RealAutocorrelator(bufferSize);
    this.acf = new Float64Array(bufferSize);

    this.centered = new Float64Array(bufferSize);
    this.nsdf = new Float64Array(bufferSize);
    this.peakTaus = new Int32Array(bufferSize >>> 1);
    this.peakValues = new Float64Array(bufferSize >>> 1);

    this.dtft = new WindowedDtft(bufferSize);
    this.harmonics = new HarmonicAnalyzer(bufferSize);
  }

  /** Olvida el estado entre cuadros (llamar al cambiar de nota objetivo o de modo). */
  public reset(): void {
    this.harmonics.reset();
    this.inharmonicity = -1;
    this.inharmonicityHz = 0;
  }

  public detect(
    input: Float32Array | Float64Array,
    sampleRate: number,
    options?: MPMOptions
  ): PitchResult {
    const n = Math.min(input.length, this.bufferSize);
    if (n < 128 || sampleRate <= 0) {
      return { frequency: null, clarity: 0, rms: 0 };
    }

    const minRms = options?.minRms ?? DEFAULT_OPTIONS.minRms;
    const clarityThreshold =
      options?.clarityThreshold ?? DEFAULT_OPTIONS.clarityThreshold;
    const minClarity = options?.minClarity ?? DEFAULT_OPTIONS.minClarity;
    const minFreq = options?.minFreq ?? DEFAULT_OPTIONS.minFreq;
    const maxFreq = options?.maxFreq ?? DEFAULT_OPTIONS.maxFreq;
    const harmonicMinFreq = options?.harmonicMinFreq ?? minFreq;
    const harmonicMaxFreq = options?.harmonicMaxFreq ?? maxFreq;
    const harmonicMinRms = Math.min(minRms, options?.harmonicMinRms ?? minRms);
    const octaveCheckRatio = options?.octaveCheckRatio ?? DEFAULT_OPTIONS.octaveCheckRatio;
    const octaveCheckTargets = options?.octaveCheckTargets ?? DEFAULT_OPTIONS.octaveCheckTargets;

    // 1. Eliminar offset DC y calcular RMS en doble precisión
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += input[i]!;
    }
    const mean = sum / n;

    let sumSq = 0;
    const centered = this.centered;
    for (let i = 0; i < n; i++) {
      const v = input[i]! - mean;
      centered[i] = v;
      sumSq += v * v;
    }

    const rms = Math.sqrt(sumSq / n);
    if (rms < harmonicMinRms) {
      this.harmonics.skipFrame();
      return { frequency: null, clarity: 0, rms };
    }

    // 2. Reconocimiento por armónicos contra el ruido de su entorno (Spec 044 §9)
    if (n === this.bufferSize) {
      this.dtft.load(centered);
      if (
        this.harmonics.analyze(this.dtft, sampleRate, harmonicMinFreq, harmonicMaxFreq) &&
        (rms >= minRms || !isMainsHum(this.harmonics.frequency))
      ) {
        return {
          frequency: this.harmonics.frequency,
          clarity: HARMONIC_BASE_CLARITY + (1 - HARMONIC_BASE_CLARITY) * this.harmonics.confidence,
          rms,
        };
      }
    }

    if (rms < minRms) {
      return { frequency: null, clarity: 0, rms };
    }

    const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
    const maxTau = Math.min(n - 2, Math.ceil(sampleRate / minFreq));
    if (minTau >= maxTau) {
      return { frequency: null, clarity: 0, rms };
    }

    // 3. Autocorrelación lineal exacta vía FFT real (Wiener–Khinchin)
    const limitTau = Math.min(n - 1, maxTau + 2);
    const acf = this.acf;
    this.autocorrelator.compute(centered, n, acf, limitTau);

    // 4. Normalización NSDF exacta con recurrencia O(N) de McLeod & Wyvill
    const nsdf = this.nsdf;
    nsdf[0] = 1;
    let mTau = 2 * sumSq;

    for (let tau = 1; tau <= limitTau; tau++) {
      const left = centered[n - tau]!;
      const right = centered[tau - 1]!;
      mTau -= left * left + right * right;
      if (mTau > 1e-18) {
        const raw = (2 * acf[tau]!) / mTau;
        nsdf[tau] = raw > 1 ? 1 : raw < -1 ? -1 : raw;
      } else {
        nsdf[tau] = 0;
      }
    }

    // 5. Extraer key maxima (máximo de cada lóbulo positivo tras el primer cruce <= 0)
    let tau = 1;
    while (tau <= maxTau && nsdf[tau]! > 0) {
      tau++;
    }

    let peakCount = 0;
    let highestPeakValue = 0;

    while (tau <= maxTau) {
      while (tau <= maxTau && nsdf[tau]! <= 0) {
        tau++;
      }
      if (tau > maxTau) break;

      let lobeMaxTau = 0;
      let lobeMaxVal = -Infinity;

      while (tau <= maxTau && nsdf[tau]! > 0) {
        const val = nsdf[tau]!;
        if (val > lobeMaxVal) {
          lobeMaxVal = val;
          lobeMaxTau = tau;
        }
        tau++;
      }

      if (lobeMaxTau >= minTau && lobeMaxTau <= maxTau && lobeMaxVal > 0) {
        this.peakTaus[peakCount] = lobeMaxTau;
        this.peakValues[peakCount] = lobeMaxVal;
        peakCount++;
        if (lobeMaxVal > highestPeakValue) {
          highestPeakValue = lobeMaxVal;
        }
      }
    }

    if (peakCount === 0 || highestPeakValue < minClarity) {
      return {
        frequency: null,
        clarity: highestPeakValue > 0 ? highestPeakValue : 0,
        rms,
      };
    }

    // 6. Seleccionar el primer key maximum que alcance clarityThreshold * highestPeakValue
    const threshold = clarityThreshold * highestPeakValue;
    let chosenTau = -1;
    let chosenVal = 0;

    for (let i = 0; i < peakCount; i++) {
      const val = this.peakValues[i]!;
      if (val >= threshold) {
        chosenTau = this.peakTaus[i]!;
        chosenVal = val;
        break;
      }
    }

    if (chosenTau < 1 || chosenTau >= limitTau) {
      return { frequency: null, clarity: 0, rms };
    }

    // 6b. Control de subarmónicos (opcional): subir mientras τ/2 o τ/3 tengan un key maximum fuerte.
    if (octaveCheckRatio > 0) {
      let stepTau = chosenTau;
      let stepVal = chosenVal;
      let climbed = true;
      while (climbed) {
        climbed = false;
        const needed = octaveCheckRatio * stepVal;
        for (let divisor = 2; divisor <= 3 && !climbed; divisor++) {
          const lo = (stepTau / divisor) * (1 - OCTAVE_CHECK_TOLERANCE);
          const hi = (stepTau / divisor) * (1 + OCTAVE_CHECK_TOLERANCE);
          for (let i = 0; i < peakCount; i++) {
            const peakTau = this.peakTaus[i]!;
            if (peakTau > hi) break;
            if (peakTau >= lo && this.peakValues[i]! >= needed) {
              stepTau = peakTau;
              stepVal = this.peakValues[i]!;
              climbed = true;
              break;
            }
          }
        }
        if (climbed && nearAnyTarget(sampleRate / stepTau, octaveCheckTargets)) {
          chosenTau = stepTau;
          chosenVal = stepVal;
        }
      }
    }

    // 7. Interpolación parabólica de 3 puntos para estimación inicial de f0 y claridad
    const y1 = nsdf[chosenTau - 1]!;
    const y2 = chosenVal;
    const y3 = nsdf[chosenTau + 1]!;
    const denom = 2 * (2 * y2 - y1 - y3);

    let refinedTau = chosenTau;
    let refinedClarity = y2;

    if (Math.abs(denom) > 1e-15) {
      const delta = (y3 - y1) / denom;
      if (delta > -1 && delta < 1) {
        refinedTau = chosenTau + delta;
        refinedClarity = Math.min(
          1,
          Math.max(0, y2 + 0.25 * (y3 - y1) * delta)
        );
      }
    }

    if (refinedClarity < minClarity || refinedTau <= 0) {
      return { frequency: null, clarity: refinedClarity, rms };
    }

    const mpmFrequency = sampleRate / refinedTau;
    if (mpmFrequency < minFreq || mpmFrequency > maxFreq) {
      return { frequency: null, clarity: refinedClarity, rms };
    }

    // 8. Refinamiento espectral QIFFT de log-magnitud sobre ventana Blackman–Harris completa
    const frequency =
      n === this.bufferSize
        ? this.refineBySpectralMagnitude(mpmFrequency, sampleRate)
        : mpmFrequency;

    return {
      frequency,
      clarity: refinedClarity,
      rms,
    };
  }

  /** Frecuencia de un armónico, o `NaN` si la corrección supera `QIFFT_MAX_CORRECTION_CENTS`. */
  private refineHarmonic(fStart: number, startLogMag: number, sampleRate: number): number {
    const f = this.dtft.refinePeak(fStart, startLogMag, sampleRate);
    return Math.abs(1200 * Math.log2(f / fStart)) > QIFFT_MAX_CORRECTION_CENTS ? Number.NaN : f;
  }

  private refineBySpectralMagnitude(
    f0Estimate: number,
    sampleRate: number
  ): number {
    const binHz = sampleRate / this.bufferSize;
    const maxHarmonic = Math.min(
      REFINE_MAX_HARMONIC,
      Math.floor((sampleRate * 0.45) / f0Estimate)
    );
    const logMag = this.harmonicLogMag;

    // 1. Log-magnitud de cada armónico en la posición que predice la MPM.
    let strongest = -Infinity;
    for (let k = 1; k <= maxHarmonic; k++) {
      if ((k * f0Estimate) / binHz < MIN_REFINE_BINS) {
        logMag[k] = -Infinity;
        continue;
      }
      const lm = this.dtft.logMagnitudeAt((2 * Math.PI * k * f0Estimate) / sampleRate);
      logMag[k] = lm;
      if (lm > strongest) strongest = lm;
    }
    if (strongest === -Infinity) {
      return f0Estimate;
    }

    // 2. Refinar los armónicos a <= 12 dB del más fuerte; acumular el ajuste ponderado de
    //    y = f_k / k = a + b·k² (a = f0, b = f0·B/2).
    const floor = strongest - REFINE_RANGE_LOG;
    let count = 0;
    let sw = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let k = 1; k <= maxHarmonic; k++) {
      const lm = logMag[k]!;
      if (!(lm >= floor)) continue;
      const fk = this.refineHarmonic(k * f0Estimate, lm, sampleRate);
      if (Number.isNaN(fk)) continue;
      const weight = Math.exp(2 * (lm - strongest)) * k * k;
      const x = k * k;
      const y = fk / k;
      count++;
      sw += weight;
      sx += weight * x;
      sy += weight * y;
      sxx += weight * x * x;
      sxy += weight * x * y;
    }
    if (!(sw > 0)) {
      return f0Estimate;
    }
    const mean = sy / sw;

    // 3. Inarmonicidad: ajuste del cuadro (con >= 4 armónicos) promediado entre cuadros.
    if (
      this.inharmonicityHz <= 0 ||
      Math.abs(1200 * Math.log2(mean / this.inharmonicityHz)) >= INHARMONICITY_RESET_CENTS
    ) {
      this.inharmonicity = -1;
    }
    if (count >= INHARMONICITY_MIN_HARMONICS) {
      const det = sw * sxx - sx * sx;
      if (det > 0) {
        const b = (sw * sxy - sx * sy) / det;
        const a = (sy - b * sx) / sw;
        if (a > 0) {
          const frame = Math.min(INHARMONICITY_MAX, Math.max(0, (2 * b) / a));
          this.inharmonicity =
            this.inharmonicity < 0
              ? frame
              : (1 - INHARMONICITY_SMOOTHING) * this.inharmonicity + INHARMONICITY_SMOOTHING * frame;
        }
      }
    }
    this.inharmonicityHz = mean;
    const inharmonicity = this.inharmonicity < 0 ? 0 : this.inharmonicity;
    // Σw·y = f0·Σw·(1 + B·k²/2)
    return sy / (sw + (inharmonicity / 2) * sx);
  }
}

/**
 * Función pura de conveniencia para tests y análisis puntual.
 */
export function detectPitchMPM(
  buffer: Float32Array | Float64Array,
  sampleRate: number,
  options?: MPMOptions
): PitchResult {
  const detector = new MPMDetector(buffer.length);
  return detector.detect(buffer, sampleRate, options);
}
