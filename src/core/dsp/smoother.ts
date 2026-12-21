// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Estabilizador de tono estilo pedal de escenario (Boss TU-3 / Korg Pitchblack):
 *
 * 1. Supresión de ataque de púa (Attack Blanking): ignora los primeros ~45 ms cuando la
 *    energía RMS salta bruscamente al golpear la cuerda (donde la tensión transitoria
 *    sube artificialmente el tono y la onda es caótica).
 * 2. Histéresis de claridad (modo Automático): exige claridad >= 0.75 para enganchar una nota
 *    nueva desde silencio y la sostiene mientras el detector la entregue (>= 0.72, su umbral
 *    mínimo). En modo Manual ambos umbrales valen 0.58, igual que el detector.
 * 3. Media Recortada Intercuartil (12 cuadros ≈ 255 ms): ordena las últimas lecturas,
 *    descarta el 25% inferior y superior de picos/batidos acústicos y promedia el centro.
 * 4. Filtro EMA de doble velocidad: firme y sedoso dentro de la misma nota (< 18 cents)
 *    para clavar la aguja sin oscilación, y ágil al girar la clavija o cambiar de cuerda.
 * 5. Modo seguimiento (Spec 044 §2.1): sobre los últimos 20 cuadros (≈ 430 ms) se ajusta una
 *    recta; si su recorrido supera 3 × el residuo + 1,5 cents (tendencia sostenida, no temblor),
 *    la salida sigue la mediana de 3 cuadros con factor 0,5. Tras 4 cuadros sin tendencia vuelve
 *    al modo calmo arrancando desde las últimas lecturas. Así la aguja no llega tarde al girar la
 *    clavija (atraso de 8,6 a ~2,5 cents a 20 ct/s) sin temblar más con la nota quieta.
 */

export interface SmoothedPitch {
  frequency: number | null;
  clarity: number;
  rms: number;
  isHolding: boolean;
}

export interface PitchSmootherOptions {
  /** Factor EMA calmo cuando la nota está cerca del reposo (< 18 cents) (default: 0.085) */
  steadyAlpha?: number;
  /** Factor EMA ágil al girar activamente la clavija (18..65 cents) (default: 0.30) */
  tuningAlpha?: number;
  /** Umbral en semitonos para considerar cambio a otra nota/cuerda (default: 0.65) */
  jumpSemitones?: number;
  /** Tiempo en ms que se retiene la nota clavada tras apagar la cuerda (default: 650) */
  holdMs?: number;
}

const HISTORY_SIZE = 12;
/**
 * Claridad exigida con `narrowRange` (modo Cuerdas con la cuerda ya reconocida): el detector solo
 * busca entre los puntos medios con las cuerdas vecinas. Con otras cuerdas sonando, la cuerda
 * reconocida queda en ~0,70 (con 0,72 la 2.ª y la 1.ª tardaban casi 2 s en aparecer). Con una
 * eléctrica desenchufada grabada con el celular, el ruido de la sala la baja a 0,5–0,65 mientras
 * la nota se apaga y todavía se oye: con 0,65 la aguja se congelaba (Spec 044 §8).
 */
export const NARROW_RANGE_MIN_CLARITY = 0.5;
/** Cuadros sobre los que se busca una tendencia (recta) en el modo seguimiento. */
export const TREND_WINDOW_FRAMES = 20;
/** Cuadros mínimos para estimar una tendencia. */
const TREND_MIN_FRAMES = 6;
/** La tendencia es real si su recorrido supera `TREND_RESIDUAL_FACTOR × residuo + TREND_MIN_TRAVEL`. */
const TREND_RESIDUAL_FACTOR = 3;
const TREND_MIN_TRAVEL_SEMITONES = 0.015;
/** Factor del suavizado en el modo seguimiento (sobre la mediana de 3 cuadros). */
const TRACKING_ALPHA = 0.5;
/** Cuadros seguidos sin tendencia para volver al modo calmo. */
const TRACKING_EXIT_FRAMES = 4;

function freqToLogSemitones(freq: number): number {
  return 12 * Math.log2(freq);
}

function logSemitonesToFreq(semi: number): number {
  return Math.pow(2, semi / 12);
}

function interquartileTrimmedMean(values: readonly number[]): number {
  const n = values.length;
  if (n === 1) return values[0]!;
  const sorted = values.slice().sort((a, b) => a - b);
  if (n <= 4) {
    const mid = n >>> 1;
    return n % 2 === 1
      ? sorted[mid]!
      : 0.5 * (sorted[mid - 1]! + sorted[mid]!);
  }
  const trim = Math.floor(n * 0.25);
  let sum = 0;
  let count = 0;
  for (let i = trim; i < n - trim; i++) {
    sum += sorted[i]!;
    count++;
  }
  return sum / count;
}

export class PitchSmoother {
  private readonly steadyAlpha: number;
  private readonly tuningAlpha: number;
  private readonly jumpSemitones: number;
  private readonly holdMs: number;

  private readonly history: number[] = [];
  private readonly jumpCandidates: number[] = [];
  private smoothedSemi: number | null = null;
  private lastClarity = 0;
  private lastValidTimestamp = 0;
  private prevRms = 0;
  private attackBlankFrames = 0;
  private manualMode = false;
  /** Últimas 3 lecturas crudas (mediana) y ventana circular de medianas para la tendencia. */
  private readonly recent = new Float64Array(3);
  private recentCount = 0;
  private readonly trendWindow = new Float64Array(TREND_WINDOW_FRAMES);
  private trendCount = 0;
  private trendHead = 0;
  private tracking = false;
  private calmFrames = 0;

  constructor(options?: PitchSmootherOptions) {
    this.steadyAlpha = options?.steadyAlpha ?? 0.085;
    this.tuningAlpha = options?.tuningAlpha ?? 0.3;
    this.jumpSemitones = options?.jumpSemitones ?? 0.65;
    this.holdMs = options?.holdMs ?? 650;
  }

  public setManualMode(enabled: boolean): void {
    this.manualMode = enabled;
  }

  public reset(): void {
    this.history.length = 0;
    this.jumpCandidates.length = 0;
    this.smoothedSemi = null;
    this.lastClarity = 0;
    this.lastValidTimestamp = 0;
    this.prevRms = 0;
    this.attackBlankFrames = 0;
    this.resetTrend();
  }

  private resetTrend(): void {
    this.recentCount = 0;
    this.trendCount = 0;
    this.trendHead = 0;
    this.tracking = false;
    this.calmFrames = 0;
  }

  /** Mediana de las últimas (hasta) 3 lecturas crudas, ya incluida `rawSemi`. */
  private pushRecent(rawSemi: number): number {
    const r = this.recent;
    if (this.recentCount < 3) {
      r[this.recentCount++] = rawSemi;
    } else {
      r[0] = r[1]!;
      r[1] = r[2]!;
      r[2] = rawSemi;
    }
    if (this.recentCount === 1) return r[0]!;
    if (this.recentCount === 2) return 0.5 * (r[0]! + r[1]!);
    const a = r[0]!;
    const b = r[1]!;
    const c = r[2]!;
    return Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  }

  /** Agrega la mediana a la ventana y dice si hay una tendencia sostenida (recta). */
  private pushTrend(value: number): boolean {
    const w = this.trendWindow;
    w[this.trendHead] = value;
    this.trendHead = (this.trendHead + 1) % TREND_WINDOW_FRAMES;
    if (this.trendCount < TREND_WINDOW_FRAMES) this.trendCount++;
    const n = this.trendCount;
    if (n < TREND_MIN_FRAMES) return false;

    const start = (this.trendHead - n + TREND_WINDOW_FRAMES) % TREND_WINDOW_FRAMES;
    let sumT = 0;
    let sumY = 0;
    let sumTT = 0;
    let sumTY = 0;
    for (let i = 0; i < n; i++) {
      const y = w[(start + i) % TREND_WINDOW_FRAMES]!;
      sumT += i;
      sumY += y;
      sumTT += i * i;
      sumTY += i * y;
    }
    const den = n * sumTT - sumT * sumT;
    const slope = den > 0 ? (n * sumTY - sumT * sumY) / den : 0;
    const intercept = (sumY - slope * sumT) / n;
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const e = w[(start + i) % TREND_WINDOW_FRAMES]! - (intercept + slope * i);
      sq += e * e;
    }
    const residual = Math.sqrt(sq / n);
    const travel = Math.abs(slope) * (n - 1);
    return travel > TREND_RESIDUAL_FACTOR * residual + TREND_MIN_TRAVEL_SEMITONES;
  }

  /** Al volver al modo calmo, la historia arranca desde las últimas medianas (sin lecturas viejas). */
  private seedHistoryFromTrend(): void {
    this.history.length = 0;
    const n = Math.min(3, this.trendCount);
    for (let i = n; i >= 1; i--) {
      this.history.push(this.trendWindow[(this.trendHead - i + TREND_WINDOW_FRAMES) % TREND_WINDOW_FRAMES]!);
    }
  }

  /**
   * `narrowRange`: el detector buscó solo alrededor de una cuerda ya reconocida (modo Cuerdas con
   * cuerda enganchada); se exige `NARROW_RANGE_MIN_CLARITY`.
   */
  public update(
    frequency: number | null,
    clarity: number,
    rms: number,
    nowMs: number,
    narrowRange: boolean = false
  ): SmoothedPitch {
    // Detectar golpe brusco de púa/dedo cuando ya había una nota sonando
    if (
      this.smoothedSemi !== null &&
      this.prevRms > 0.008 &&
      rms > this.prevRms * 2.6
    ) {
      this.attackBlankFrames = 2;
    }
    this.prevRms = rms;

    if (this.attackBlankFrames > 0) {
      this.attackBlankFrames--;
      if (this.smoothedSemi !== null) {
        return {
          frequency: logSemitonesToFreq(this.smoothedSemi),
          clarity: this.lastClarity,
          rms,
          isHolding: false,
        };
      }
    }

    const requiredClarity = this.manualMode
      ? 0.58
      : narrowRange
        ? NARROW_RANGE_MIN_CLARITY
        : this.smoothedSemi === null
          ? 0.75
          : 0.72;

    if (
      frequency !== null &&
      frequency > 0 &&
      Number.isFinite(frequency) &&
      clarity >= requiredClarity
    ) {
      const rawSemi = freqToLogSemitones(frequency);

      // Si salta a otra cuerda/nota (> 65 cents), confirmar rápido en modo Manual (2 cuadros) o estricto en Auto (3)
      if (
        this.smoothedSemi !== null &&
        Math.abs(rawSemi - this.smoothedSemi) > this.jumpSemitones
      ) {
        this.jumpCandidates.push(rawSemi);
        if (this.manualMode) {
          if (this.jumpCandidates.length >= 2) {
            const prev = this.jumpCandidates[this.jumpCandidates.length - 2]!;
            if (Math.abs(rawSemi - prev) < 0.5) {
              this.history.length = 0;
              this.jumpCandidates.length = 0;
              this.resetTrend();
              this.smoothedSemi = 0.5 * (prev + rawSemi);
            } else if (this.jumpCandidates.length > 3) {
              this.jumpCandidates.shift();
            }
          }
        } else if (this.jumpCandidates.length >= 3) {
          const first = this.jumpCandidates[this.jumpCandidates.length - 3]!;
          const second = this.jumpCandidates[this.jumpCandidates.length - 2]!;
          if (
            Math.abs(rawSemi - second) < 0.25 &&
            Math.abs(second - first) < 0.25
          ) {
            // Nueva nota confirmada: salto limpio sin arrastrar el promedio anterior
            this.history.length = 0;
            this.jumpCandidates.length = 0;
            this.resetTrend();
            this.smoothedSemi = interquartileTrimmedMean([
              first,
              second,
              rawSemi,
            ]);
          } else if (this.jumpCandidates.length > 4) {
            this.jumpCandidates.shift();
          }
        }
        // Mientras no se confirme el cambio de nota, mantener lectura previa sin sacudir la aguja
        if (this.jumpCandidates.length > 0) {
          this.lastValidTimestamp = nowMs;
          return {
            frequency: logSemitonesToFreq(this.smoothedSemi),
            clarity: this.lastClarity,
            rms,
            isHolding: false,
          };
        }
      } else {
        this.jumpCandidates.length = 0;
      }

      const medianSemi = this.pushRecent(rawSemi);
      const trending = this.pushTrend(medianSemi);
      if (trending) {
        this.tracking = true;
        this.calmFrames = 0;
      } else if (this.tracking && ++this.calmFrames >= TRACKING_EXIT_FRAMES) {
        this.tracking = false;
        this.seedHistoryFromTrend();
      }

      this.history.push(rawSemi);
      if (this.history.length > HISTORY_SIZE) {
        this.history.shift();
      }

      const trimmedSemi = interquartileTrimmedMean(this.history);

      if (this.smoothedSemi === null) {
        this.smoothedSemi = trimmedSemi;
      } else if (this.tracking) {
        // Clavija girando: seguir la tendencia sin el atraso del modo calmo.
        this.smoothedSemi += TRACKING_ALPHA * (medianSemi - this.smoothedSemi);
      } else {
        const diffSemitones = Math.abs(trimmedSemi - this.smoothedSemi);
        // < 18 cents (0.18 semitonos): modo ultra-estable para clavar la nota;
        // >= 18 cents: seguimiento fluido al girar la clavija.
        const baseAlpha =
          diffSemitones > 0.18 ? this.tuningAlpha : this.steadyAlpha;
        this.smoothedSemi += baseAlpha * (trimmedSemi - this.smoothedSemi);
      }

      this.lastClarity = clarity;
      this.lastValidTimestamp = nowMs;

      return {
        frequency: logSemitonesToFreq(this.smoothedSemi),
        clarity,
        rms,
        isHolding: false,
      };
    }

    if (
      this.smoothedSemi !== null &&
      nowMs - this.lastValidTimestamp <= this.holdMs
    ) {
      return {
        frequency: logSemitonesToFreq(this.smoothedSemi),
        clarity: this.lastClarity * 0.85,
        rms,
        isHolding: true,
      };
    }

    this.history.length = 0;
    this.jumpCandidates.length = 0;
    this.smoothedSemi = null;
    this.resetTrend();
    return {
      frequency: null,
      clarity: 0,
      rms,
      isHolding: false,
    };
  }
}
