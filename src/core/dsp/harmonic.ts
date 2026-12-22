// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Reconocimiento de la nota por sus armónicos, medidos contra el ruido que los rodea (Spec 044 §9).
 *
 * La autocorrelación (MPM) mira toda la señal junta: con una eléctrica desenchufada frente al
 * celular, el ruido grave de la sala (debajo de ~400 Hz) tapa una nota cuyos armónicos agudos
 * están 20–35 dB por encima de su propio entorno. Acá cada armónico se compara con el ruido de su
 * zona del espectro, así que el ruido grave no afecta a los agudos:
 *
 * 1. Espectro y picos con su distancia al ruido cercano (`SpectralPeaks`).
 * 2. Candidatas: cada pico destacado dividido por 1…12. El puntaje es la fracción de la calidad
 *    total que la candidata explica, menos los armónicos que deberían verse y no están: así
 *    pierden tanto la octava de arriba (explica la mitad) como la de abajo (le faltan la mitad).
 * 3. Seguimiento: con la nota reconocida alcanza menos evidencia para seguirla mientras se apaga.
 * 4. Altura: ajuste ponderado de los armónicos con la inarmonicidad de la cuerda.
 *
 * Puro y sin asignaciones por cuadro.
 */

import { WindowedDtft } from './dtft';
import { MAX_PARTIAL_HZ, SpectralPeaks } from './spectral-peaks';

/** Armónico más alto que se busca. */
const MAX_HARMONIC = 24;
/** Divisor máximo de los picos destacados al generar candidatas. */
const CANDIDATE_MAX_DIVISOR = 12;
/** Tolerancia al buscar un armónico: 0,8 bins o 0,6 % (lo mayor), hasta el 15 % de f0. */
const MATCH_TOLERANCE_BINS = 0.8;
const MATCH_TOLERANCE_RATIO = 0.006;
const MATCH_TOLERANCE_MAX_F0 = 0.15;
/** Peso de los armónicos que faltan en el puntaje. */
const MISSING_WEIGHT = 0.6;
/** Tope de un hueco de varios armónicos seguidos (una púa cerca de un nodo borra algunos). */
const MISSING_GAP_CAP = 1.5;
/** Para reconocer una nota: puntaje, calidad acumulada y armónicos mínimos. */
const RECOGNIZE_MIN_SCORE = 0.4;
const RECOGNIZE_MIN_QUALITY = 1;
const MIN_HARMONICS = 3;
/** Debajo de esta f0 los armónicos están tan juntos que el ruido acierta algunos: se piden más (1 cada 10 Hz). */
const DENSE_HARMONICS_BELOW_HZ = 70;
/** Para seguir una nota ya reconocida (con menos castigo por los que faltan). */
const TRACK_MIN_SCORE = 0.25;
const TRACK_MIN_QUALITY = 0.6;
const TRACK_MISSING_WEIGHT = 0.25;
/** La nota seguida se conserva si su puntaje no baja del 80 % del de la mejor candidata. */
const TRACK_PREFERENCE = 0.8;
/**
 * Premio por cada duplicación de la fuerza de la nota (suma de amplitudes sobre el ruido): con dos
 * cuerdas sonando gana la más fuerte, no la que tiene más armónicos.
 */
const STRENGTH_WEIGHT = 0.15;
/**
 * Otra nota reconocida la reemplaza si sus armónicos sobresalen ×1,4 (3 dB) más del ruido: se tocó
 * otra cuerda con la anterior todavía sonando. Una octava de más o de menos no llega a eso (sus
 * armónicos son los mismos, o parte de ellos).
 */
const SWITCH_STRENGTH_RATIO = 1.4;
/** Fracción de la fuerza de la nota seguida que tiene que juntar un múltiplo suyo para reemplazarla. */
const SHARED_STRENGTH_RATIO = 0.8;
/** Cuadros sin nota (~250 ms) que terminan el seguimiento. */
const TRACK_LOST_FRAMES = 12;
/** La nota seguida es la misma si se movió menos de esto entre cuadros. */
const TRACK_RADIUS_CENTS = 60;

/** Inarmonicidad máxima B de la cuerda (f_k = k·f0·√(1 + B·k²)). */
const INHARMONICITY_MAX = 6e-4;
/** Inarmonicidad aprendida entre cuadros (es una constante de la cuerda). */
const INHARMONICITY_SMOOTHING = 0.15;
const INHARMONICITY_RESET_CENTS = 100;
/** Armónicos usados para la altura y error supuesto de cada uno (ver `fitPitch`). */
const FIT_MAX_HARMONIC = 16;
const FIT_MAX_PARTIALS = 10;
const FIT_NOISE_HZ_AT_20_DB = 0.3;
const FIT_MODEL_CENTS_PER_K2 = 0.03;

const CENTS_PER_RATIO = 1200 / Math.LN2;

/** Resultado de evaluar una candidata (preasignado). */
class Hypothesis {
  public frequency = 0;
  public score = -Infinity;
  /** Puntaje más el premio por fuerza: ordena las candidatas. */
  public rank = -Infinity;
  public explained = 0;
  public missing = 0;
  public quality = 0;
  /** Suma de amplitudes de sus armónicos sobre el ruido que los rodea. */
  public strength = 0;
  public count = 0;
  public inharmonicity = 0;
  public readonly partials = new Int16Array(MAX_HARMONIC + 1);

  public clear(): void {
    this.frequency = 0;
    this.score = -Infinity;
    this.rank = -Infinity;
    this.explained = 0;
    this.missing = 0;
    this.quality = 0;
    this.strength = 0;
    this.count = 0;
    this.inharmonicity = 0;
  }

  public copyFrom(other: Hypothesis): void {
    this.frequency = other.frequency;
    this.score = other.score;
    this.rank = other.rank;
    this.explained = other.explained;
    this.missing = other.missing;
    this.quality = other.quality;
    this.strength = other.strength;
    this.count = other.count;
    this.inharmonicity = other.inharmonicity;
    this.partials.set(other.partials);
  }
}

function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

export class HarmonicAnalyzer {
  /** Altura reconocida en el último `analyze()` que devolvió `true`. */
  public frequency = 0;
  /** Confianza de esa lectura, de 0 a 1. */
  public confidence = 0;

  private readonly peaks: SpectralPeaks;
  private readonly trial = new Hypothesis();
  private readonly best = new Hypothesis();
  private readonly tracked = new Hypothesis();

  private trackedHz = 0;
  private lostFrames = 0;
  private stringInharmonicity = -1;
  private inharmonicityHz = 0;

  private readonly fitK2 = new Float64Array(FIT_MAX_HARMONIC);
  private readonly fitHz = new Float64Array(FIT_MAX_HARMONIC);
  private readonly fitWeight = new Float64Array(FIT_MAX_HARMONIC);

  constructor(size: number) {
    this.peaks = new SpectralPeaks(size);
  }

  /** Olvida la nota seguida, el espectro suavizado y la cuerda (cambio de modo o de objetivo). */
  public reset(): void {
    this.peaks.reset();
    this.trackedHz = 0;
    this.lostFrames = 0;
    this.stringInharmonicity = -1;
    this.inharmonicityHz = 0;
  }

  /** Cuadro sin señal: el próximo no se mezcla con el espectro anterior y el seguimiento se agota. */
  public skipFrame(): void {
    this.peaks.reset();
    this.loseTrack();
  }

  /**
   * Busca una nota entre `minHz` y `maxHz` en el cuadro cargado en `dtft`. Devuelve `true` si hay
   * evidencia suficiente (al menos 3 armónicos); `frequency` y `confidence` quedan actualizadas.
   */
  public analyze(dtft: WindowedDtft, sampleRate: number, minHz: number, maxHz: number): boolean {
    const peaks = this.peaks;
    peaks.update(dtft.windowed, sampleRate);
    const binHz = peaks.binHz;

    const best = this.best;
    best.clear();
    if (peaks.strongestDb > -Infinity) {
      const lowest = Math.max(minHz, 3.5 * binHz);
      const top = peaks.selectTop();
      for (let i = 0; i < top; i++) {
        const peak = peaks.topPeaks[i]!;
        for (let d = 1; d <= CANDIDATE_MAX_DIVISOR; d++) {
          const candidate = peaks.peakHz[peak]! / d;
          if (candidate > maxHz) continue;
          if (candidate < lowest) break;
          this.evaluate(candidate, d, peak);
          if (this.trial.rank > best.rank) best.copyFrom(this.trial);
        }
      }
    }
    const recognized =
      best.score >= RECOGNIZE_MIN_SCORE &&
      best.quality >= RECOGNIZE_MIN_QUALITY &&
      best.count >= this.minHarmonics(best.frequency) &&
      best.frequency >= minHz &&
      best.frequency <= maxHz;

    let result = recognized ? best : null;
    if (this.trackedHz >= minHz && this.trackedHz <= maxHz && peaks.strongestDb > -Infinity) {
      this.evaluate(this.trackedHz, 0, -1);
      this.tracked.copyFrom(this.trial);
      if (this.keepsTrack(this.tracked, recognized)) result = this.tracked;
    }
    if (result === null) {
      this.loseTrack();
      return false;
    }

    this.trackedHz = result.frequency;
    this.lostFrames = 0;
    this.frequency = this.fitPitch(result, dtft, sampleRate);
    this.confidence = clamp(result.score, 0, 1);
    return true;
  }

  private loseTrack(): void {
    if (this.trackedHz > 0 && ++this.lostFrames > TRACK_LOST_FRAMES) this.trackedHz = 0;
  }

  private minHarmonics(hz: number): number {
    return MIN_HARMONICS + Math.max(0, Math.ceil((DENSE_HARMONICS_BELOW_HZ - hz) / 10));
  }

  /** La nota que se venía siguiendo se conserva salvo que otra explique claramente mejor el cuadro. */
  private keepsTrack(track: Hypothesis, recognized: boolean): boolean {
    const best = this.best;
    if (
      track.count < this.minHarmonics(track.frequency) ||
      track.quality < TRACK_MIN_QUALITY ||
      track.explained - TRACK_MISSING_WEIGHT * track.missing < TRACK_MIN_SCORE ||
      Math.abs(CENTS_PER_RATIO * Math.log(track.frequency / this.trackedHz)) > TRACK_RADIUS_CENTS
    ) {
      return false;
    }
    if (!recognized) return true;
    const ratio = best.frequency / this.trackedHz;
    if (Math.abs(ratio - 1) < 0.03) return true;
    if (best.strength > SWITCH_STRENGTH_RATIO * track.strength) return false;
    const isMultiple = ratio > 1.5 && Math.abs(ratio - Math.round(ratio)) < 0.02 * ratio;
    // Dos cuerdas a la vez comparten un período más largo: esa nota grave sobra si casi toda su
    // fuerza es de la de arriba.
    if (isMultiple && best.score > track.score && best.strength >= SHARED_STRENGTH_RATIO * track.strength) {
      return false;
    }
    if (track.score >= TRACK_PREFERENCE * best.score) return true;
    // Un múltiplo de la nota seguida (3.º armónico, etc.) no la reemplaza si explica menos.
    return isMultiple && track.quality >= 1.2 * best.quality;
  }

  /**
   * Evalúa la candidata `f0` en `trial`. `anchor` es el pico del que salió (armónico `anchorK`):
   * fija la altura inicial para que un pico de ruido grave no la desvíe. Con `anchor` −1 (nota
   * seguida) la altura inicial es la del cuadro anterior.
   */
  private evaluate(f0: number, anchorK: number, anchor: number): void {
    const { trial, peaks } = this;
    const { binHz, peakHz, peakDb, peakPower, peakAmplitude, peakQuality } = peaks;
    const partials = trial.partials;
    partials.fill(-1);
    // Ajuste ponderado de f_k / k = a·(1 + B·k²/2), actualizado con cada armónico encontrado.
    const w0 = anchor >= 0 ? anchorK * anchorK * peakPower[anchor]! : 2000;
    const x0 = anchorK * anchorK;
    let sw = w0;
    let sx = w0 * x0;
    let sy = w0 * f0;
    let sxx = w0 * x0 * x0;
    let sxy = w0 * x0 * f0;
    let a = f0;
    let b = 0;
    let count = 0;
    let quality = 0;
    let strength = 0;
    let last = 0;
    const limitHz = MAX_PARTIAL_HZ - 2 * binHz;
    for (let k = 1; k <= MAX_HARMONIC; k++) {
      const x = k * k;
      const expected = k * a * (1 + (b * x) / 2);
      if (expected > limitHz) break;
      const tolerance = Math.min(
        MATCH_TOLERANCE_MAX_F0 * a,
        Math.max(MATCH_TOLERANCE_BINS * binHz, MATCH_TOLERANCE_RATIO * expected)
      );
      const p = peaks.nearest(expected, tolerance);
      if (p < 0) continue;
      partials[k] = p;
      last = k;
      count++;
      quality += peakQuality[p]!;
      strength += peakAmplitude[p]!;
      if (p === anchor) continue;
      const w = x * peakPower[p]!;
      const y = peakHz[p]! / k;
      sw += w;
      sx += w * x;
      sy += w * y;
      sxx += w * x * x;
      sxy += w * x * y;
      if (count >= 5) {
        const det = sw * sxx - sx * sx;
        if (det > 0) {
          const slope = (sw * sxy - sx * sy) / det;
          b = clamp((2 * slope * sw) / (sy - slope * sx), 0, INHARMONICITY_MAX);
        }
      }
      a = sy / (sw + (b / 2) * sx);
    }

    // Armónicos que faltan entre los encontrados (y debajo del primero): cuánto se tendrían que ver.
    let missing = 0;
    let prev = 0;
    for (let k = 1; k <= last; k++) {
      if (partials[k]! >= 0) {
        prev = k;
        continue;
      }
      let next = k + 1;
      while (partials[next]! < 0) next++;
      const nextDb = peakDb[partials[next]!]!;
      const prevDb = prev > 0 ? peakDb[partials[prev]!]! : 0;
      let gap = 0;
      let worst = 0;
      for (let m = k; m < next; m++) {
        const db = prev > 0 ? prevDb + ((nextDb - prevDb) * (m - prev)) / (next - prev) : nextDb - 6;
        const q = peaks.quality(db, db - peaks.baseline[Math.round((m * a) / binHz)]!);
        const distance = prev > 0 ? Math.min(next - m, m - prev) : next - m;
        gap += q * Math.pow(0.5, distance - 1);
        if (q > worst) worst = q;
      }
      missing += Math.min(gap, MISSING_GAP_CAP * worst);
      k = next - 1;
    }

    // Calidad total de los picos que esta candidata podría explicar (hasta su armónico 24).
    let end = peaks.count;
    const reach = (MAX_HARMONIC + 0.5) * a;
    while (end > 0 && peakHz[end - 1]! > reach) end--;
    const total = Math.max(1e-9, peaks.qualityUpTo[end]!);
    trial.frequency = a;
    trial.inharmonicity = b;
    trial.count = count;
    trial.quality = quality;
    trial.strength = strength;
    trial.explained = quality / total;
    trial.missing = missing / total;
    trial.score = trial.explained - MISSING_WEIGHT * trial.missing;
    trial.rank = trial.score + STRENGTH_WEIGHT * Math.log2(Math.max(1, strength));
  }

  /**
   * Altura a partir de los armónicos de `h`, medidos con QIFFT en el cuadro actual. El error
   * supuesto de cada f_k / k combina el ruido (baja con k y con la relación señal/ruido) y el
   * modelo de la cuerda (crece con k²: las entorchadas tienen armónicos dobles, unos cents más
   * graves que los que predice la inarmonicidad). Descarta los que se apartan y repite.
   */
  private fitPitch(h: Hypothesis, dtft: WindowedDtft, sampleRate: number): number {
    const { fitK2, fitHz, fitWeight } = this;
    const f0 = h.frequency;
    const { binHz, peakHz, peakSnr } = this.peaks;
    let n = 0;
    for (let k = 1; k <= FIT_MAX_HARMONIC && n < FIT_MAX_PARTIALS; k++) {
      const p = h.partials[k]!;
      if (p < 0 || k * f0 < 4 * binHz) continue;
      const start = peakHz[p]!;
      const hz = dtft.locatePeak(start, sampleRate);
      if (Math.abs(hz - start) > binHz) continue;
      const noise =
        (CENTS_PER_RATIO * FIT_NOISE_HZ_AT_20_DB * Math.pow(10, (20 - peakSnr[p]!) / 20)) / (k * f0);
      const model = FIT_MODEL_CENTS_PER_K2 * k * k;
      fitK2[n] = k * k;
      fitHz[n] = hz / k;
      fitWeight[n] = 1 / (noise * noise + model * model);
      n++;
    }
    if (n === 0) return f0;

    if (
      this.inharmonicityHz <= 0 ||
      Math.abs(CENTS_PER_RATIO * Math.log(f0 / this.inharmonicityHz)) >= INHARMONICITY_RESET_CENTS
    ) {
      this.stringInharmonicity = -1;
    }
    this.inharmonicityHz = f0;

    let pitch = f0;
    let b = this.stringInharmonicity;
    for (let pass = 0; pass < 2; pass++) {
      let sw = 0;
      let sx = 0;
      let sy = 0;
      let sxx = 0;
      let sxy = 0;
      let used = 0;
      for (let i = 0; i < n; i++) {
        const w = fitWeight[i]!;
        if (w <= 0) continue;
        const x = fitK2[i]!;
        const y = fitHz[i]! - f0;
        sw += w;
        sx += w * x;
        sy += w * y;
        sxx += w * x * x;
        sxy += w * x * y;
        used++;
      }
      if (sw <= 0) return pitch;
      const det = sw * sxx - sx * sx;
      let frame = b < 0 ? 0 : b;
      if (used >= 4 && det > 0) {
        const slope = (sw * sxy - sx * sy) / det;
        frame = clamp((2 * slope) / (f0 + (sy - slope * sx) / sw), 0, INHARMONICITY_MAX);
      }
      const known = this.stringInharmonicity;
      b = known < 0 ? frame : known + INHARMONICITY_SMOOTHING * (frame - known);
      // Σw·(f_k/k) = f0·Σw·(1 + B·k²/2)
      pitch = (f0 * sw + sy) / (sw + (b / 2) * sx);
      if (pass === 0) {
        for (let i = 0; i < n; i++) {
          const residual = CENTS_PER_RATIO * Math.log(fitHz[i]! / (pitch * (1 + (b * fitK2[i]!) / 2)));
          if (n > 3 && Math.abs(residual) > 1 + 2.5 / Math.sqrt(fitWeight[i]!)) fitWeight[i] = 0;
        }
      } else if (used >= 4) {
        this.stringInharmonicity = b;
      }
    }
    return pitch;
  }
}
