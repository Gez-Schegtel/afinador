// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Elige, cuadro a cuadro, las opciones del detector MPM (Spec 044, enmienda del 12/12/2026). Puro:
 * sin APIs del navegador, sin asignaciones por cuadro (las opciones son un objeto preasignado).
 *
 * Los puntos 1 a 3 rigen el método de respaldo (MPM). El reconocimiento por armónicos (Spec 044 §9)
 * no los necesita: compara cada armónico con el ruido que lo rodea y distingue solo la cuerda nueva
 * de las que siguen sonando, así que busca en toda la afinación desde `HARMONIC_MIN_RMS`.
 *
 * 1. Límite de volumen adaptativo: sigue el piso de ruido (mínimo de la energía, que sube 1 dB/s)
 *    y exige estar ~8 dB por encima, entre `MIN_GATE_RMS` (−74 dBFS) y el límite fijo de antes
 *    (`0.0035` / `0.0025`). Una guitarra eléctrica desenchufada frente al micrófono de un celular
 *    llega a −50…−66 dBFS: con el límite fijo no se leía.
 * 2. Modo Cuerdas: sin cuerda enganchada busca solo en el rango de la afinación (±6 st alrededor
 *    de sus cuerdas). Tras 3 lecturas seguidas en la misma cuerda, la engancha y busca solo entre
 *    los puntos medios con sus vecinas: las otras cuerdas que siguen sonando (por simpatía o porque
 *    se tocaron antes), sus períodos combinados y la octava quedan fuera. Se suelta con un golpe de
 *    púa nuevo (la energía del último salto de 21 ms supera ×1,8 la menor de los 3 anteriores), con
 *    3 cuadros seguidos sin altura en su rango y con más energía que su última lectura (sonó otra
 *    cuerda) o con ~340 ms de silencio. Si la cuerda se apaga entre otras que siguen sonando, queda
 *    enganchada (sin lectura) en vez de leer el acorde que forman las demás.
 *    Con la cuerda enganchada, detector y estabilizador exigen `NARROW_RANGE_MIN_CLARITY` (0,5):
 *    con otras cuerdas sonando la reconocida queda en ~0,70, y con el ruido de la sala de una
 *    eléctrica desenchufada, en 0,5–0,65 mientras la nota se apaga (salvo debajo de 35 Hz, ver `RELAXED_CLARITY_MIN_HZ`).
 * 3. Sin cuerda enganchada, el control de subarmónicos del detector (`octaveCheckRatio`) evita que
 *    la nota nueva se lea una o dos octavas abajo por los armónicos de las cuerdas que suenan. Solo
 *    acepta subir si llega cerca de una cuerda de la afinación (`octaveCheckTargets`).
 */

import { AUTO_DETECTION_OPTIONS, manualDetectionOptions, type MPMOptions, type PitchResult } from './mpm';
import { NARROW_RANGE_MIN_CLARITY } from './smoother';

/** Límite de volumen mínimo (≈ −74 dBFS): por debajo, ni con la sala en silencio. */
export const MIN_GATE_RMS = 0.0002;
/**
 * Energía mínima (≈ −90 dBFS) para el reconocimiento por armónicos (Spec 044 §9): no usa el piso de
 * ruido porque, con un ruido grave parejo, una nota casi no cambia la energía total.
 */
export const HARMONIC_MIN_RMS = 3e-5;
/** Distancia exigida sobre el piso de ruido (×2,5 ≈ +8 dB). */
export const GATE_OVER_FLOOR = 2.5;
/** Subida del piso de ruido por cuadro (≈ 1 dB/s a 46,9 cuadros/s). */
const FLOOR_RISE_PER_FRAME = 1.0025;

/**
 * Control de octava inferior del modo Cuerdas sin cuerda enganchada (ver `MPMOptions`): con otra
 * cuerda sonando, la nota nueva se leía una o dos octavas abajo y caía en otra cuerda.
 */
export const STRINGS_OCTAVE_CHECK_RATIO = 0.6;
/**
 * Claridad mínima del detector al reconocer la cuerda (modo Cuerdas sin cuerda enganchada): con la
 * cuerda anterior sonando, la nueva queda en ~0,70. Estas lecturas solo cuentan para enganchar la
 * cuerda; el estabilizador sigue exigiendo su claridad normal hasta que la cuerda queda enganchada.
 */
export const STRINGS_IDENTIFY_MIN_CLARITY = 0.6;
/**
 * Debajo de esta frecuencia (el Si0 de los bajos de 5 y 6 cuerdas) la cuerda enganchada no relaja
 * la claridad: el micrófono del celular casi no capta sus primeros armónicos y, con menos claridad,
 * pasaban lecturas 1,5 semitonos altas (la MPM elige un ciclo del grupo de armónicos agudos).
 */
export const RELAXED_CLARITY_MIN_HZ = 35;
/** Margen del rango de la afinación sin cuerda enganchada (semitonos alrededor de sus cuerdas). */
export const STRINGS_RANGE_MARGIN_SEMITONES = 6;
/** Lecturas seguidas en la misma cuerda para engancharla. */
export const STRING_LOCK_FRAMES = 3;
/** Solapamiento de la ventana enganchada más allá del punto medio con la cuerda vecina. */
const LOCK_OVERLAP_SEMITONES = 0.5;
/** Golpe de púa: la energía del último salto supera ×1,8 (+5 dB) la menor de los 3 anteriores. */
export const ONSET_RATIO = 1.8;
/** Saltos anteriores con los que se compara el último. */
const ONSET_LOOKBACK_HOPS = 3;
/** Cuadros que se esperan tras un golpe antes de volver a identificar (la ventana se renueva). */
const ONSET_SETTLE_FRAMES = 4;
/** Cuadros de silencio (~340 ms) que sueltan la cuerda. */
const RELEASE_SILENT_FRAMES = 16;
/** Cuadros seguidos con más energía que la última lectura pero sin altura en el rango enganchado. */
const RELEASE_FOREIGN_FRAMES = 3;
/** Energía que delata otra cuerda: ×1,25 (+2 dB) la de la última lectura de la cuerda enganchada. */
const FOREIGN_RMS_RISE = 1.25;

type Mode = 'auto' | 'manual' | 'strings';

const semitonesFrom = (hz: number, refHz: number) => 12 * Math.log2(hz / refHz);
const shift = (hz: number, semitones: number) => hz * Math.pow(2, semitones / 12);

export class DetectionController {
  private mode: Mode = 'auto';
  private base: Readonly<Required<MPMOptions>> = AUTO_DETECTION_OPTIONS;
  /** Opciones vigentes (se reescriben en el lugar). */
  private readonly current: Required<MPMOptions> = { ...AUTO_DETECTION_OPTIONS };

  private noiseFloor = -1;

  /** Cuerdas (Hz) ordenadas sin repetir, y su rango sin enganchar. */
  private strings: number[] = [];
  /** Las mismas cuerdas como destinos del control de subarmónicos (sin asignar por cuadro). */
  private stringTargets: Float64Array = new Float64Array(0);
  private rangeMin = 0;
  private rangeMax = 0;
  private lockedIndex = -1;
  private candidateIndex = -1;
  private candidateCount = 0;
  private settleFrames = 0;
  private silentFrames = 0;
  private foreignFrames = 0;
  /** Energía del último cuadro con lectura. */
  private lastReadingRms = 0;
  /** Energía de los últimos saltos (anillo), para detectar el golpe de púa. */
  private readonly hopHistory = new Float64Array(ONSET_LOOKBACK_HOPS);
  private hopCount = 0;

  /** Modo Cromático (`null`) o Manual (nota objetivo en Hz). Sale del modo Cuerdas. */
  public setTarget(targetHz: number | null): void {
    if (targetHz !== null && targetHz > 0) {
      this.mode = 'manual';
      this.base = manualDetectionOptions(targetHz);
    } else {
      this.mode = 'auto';
      this.base = AUTO_DETECTION_OPTIONS;
    }
    this.strings = [];
    this.release();
  }

  /** Modo Cuerdas con las frecuencias de las cuerdas de la afinación (o `null` para salir). */
  public setStrings(stringsHz: readonly number[] | null): void {
    const valid = (stringsHz ?? []).filter((hz) => Number.isFinite(hz) && hz > 0);
    if (valid.length === 0) {
      if (this.mode === 'strings') this.setTarget(null);
      return;
    }
    const sorted = [...valid].sort((a, b) => a - b);
    this.strings = sorted.filter((hz, i) => i === 0 || semitonesFrom(hz, sorted[i - 1]!) > 0.01);
    this.stringTargets = Float64Array.from(this.strings);
    this.mode = 'strings';
    this.base = AUTO_DETECTION_OPTIONS;
    this.rangeMin = Math.max(AUTO_DETECTION_OPTIONS.minFreq, shift(this.strings[0]!, -STRINGS_RANGE_MARGIN_SEMITONES));
    this.rangeMax = Math.min(AUTO_DETECTION_OPTIONS.maxFreq, shift(this.strings[this.strings.length - 1]!, STRINGS_RANGE_MARGIN_SEMITONES));
    this.release();
  }

  /** Frecuencia de la cuerda enganchada, o `null`. */
  public get lockedStringHz(): number | null {
    return this.lockedIndex >= 0 ? this.strings[this.lockedIndex]! : null;
  }

  /**
   * Las opciones del próximo cuadro buscan solo alrededor de una cuerda (modo Cuerdas enganchado,
   * desde `RELAXED_CLARITY_MIN_HZ`): el detector y el estabilizador exigen `NARROW_RANGE_MIN_CLARITY`.
   */
  public get narrowRange(): boolean {
    return (
      this.mode === 'strings' &&
      this.lockedIndex >= 0 &&
      this.strings[this.lockedIndex]! >= RELAXED_CLARITY_MIN_HZ
    );
  }

  /** Opciones para el próximo cuadro. */
  public options(): Required<MPMOptions> {
    const c = this.current;
    const base = this.base;
    c.clarityThreshold = base.clarityThreshold;
    c.minClarity =
      this.mode !== 'strings'
        ? base.minClarity
        : this.lockedIndex < 0
          ? STRINGS_IDENTIFY_MIN_CLARITY
          : this.narrowRange
            ? NARROW_RANGE_MIN_CLARITY
            : base.minClarity;
    const identifying = this.mode === 'strings' && this.lockedIndex < 0;
    c.octaveCheckRatio = identifying ? STRINGS_OCTAVE_CHECK_RATIO : base.octaveCheckRatio;
    c.octaveCheckTargets = identifying ? this.stringTargets : base.octaveCheckTargets;
    const floorGate = this.noiseFloor < 0 ? base.minRms : this.noiseFloor * GATE_OVER_FLOOR;
    c.minRms = Math.min(base.minRms, Math.max(MIN_GATE_RMS, floorGate));
    c.harmonicMinRms = HARMONIC_MIN_RMS;
    c.harmonicMinFreq = this.mode === 'strings' ? this.rangeMin : base.harmonicMinFreq;
    c.harmonicMaxFreq = this.mode === 'strings' ? this.rangeMax : base.harmonicMaxFreq;
    if (this.mode !== 'strings') {
      c.minFreq = base.minFreq;
      c.maxFreq = base.maxFreq;
    } else if (this.lockedIndex < 0) {
      c.minFreq = this.rangeMin;
      c.maxFreq = this.rangeMax;
    } else {
      const s = this.strings;
      const i = this.lockedIndex;
      const hz = s[i]!;
      c.minFreq =
        i > 0
          ? shift(Math.sqrt(s[i - 1]! * hz), -LOCK_OVERLAP_SEMITONES)
          : Math.max(AUTO_DETECTION_OPTIONS.minFreq, shift(hz, -STRINGS_RANGE_MARGIN_SEMITONES));
      c.maxFreq =
        i < s.length - 1
          ? shift(Math.sqrt(s[i + 1]! * hz), LOCK_OVERLAP_SEMITONES)
          : Math.min(AUTO_DETECTION_OPTIONS.maxFreq, shift(hz, STRINGS_RANGE_MARGIN_SEMITONES));
    }
    return c;
  }

  /**
   * Registra el resultado del cuadro. `frame` es el cuadro analizado (en orden temporal) y
   * `hopSize` la cantidad de muestras nuevas: su energía detecta el golpe de púa.
   */
  public observe(result: PitchResult, frame: ArrayLike<number>, hopSize: number): void {
    // Piso de ruido: baja enseguida, sube despacio.
    const rms = result.rms;
    if (this.noiseFloor < 0 || rms < this.noiseFloor) {
      this.noiseFloor = rms;
    } else {
      this.noiseFloor *= FLOOR_RISE_PER_FRAME;
    }

    if (this.mode !== 'strings') return;

    let sum = 0;
    const n = frame.length;
    const start = Math.max(0, n - hopSize);
    for (let i = start; i < n; i++) {
      const v = frame[i]!;
      sum += v * v;
    }
    const hopRms = n > start ? Math.sqrt(sum / (n - start)) : 0;
    let quietest = Infinity;
    const known = Math.min(this.hopCount, ONSET_LOOKBACK_HOPS);
    for (let i = 0; i < known; i++) quietest = Math.min(quietest, this.hopHistory[i]!);
    const onset =
      known === ONSET_LOOKBACK_HOPS && hopRms > quietest * ONSET_RATIO && hopRms > this.current.minRms;
    this.hopHistory[this.hopCount % ONSET_LOOKBACK_HOPS] = hopRms;
    this.hopCount++;

    if (onset) {
      // Cuerda nueva: volver al rango de la afinación y esperar a que la ventana se renueve.
      this.lockedIndex = -1;
      this.candidateIndex = -1;
      this.candidateCount = 0;
      this.settleFrames = ONSET_SETTLE_FRAMES;
      this.silentFrames = 0;
      this.foreignFrames = 0;
      return;
    }

    if (result.frequency === null) {
      if (rms < this.current.minRms) {
        this.silentFrames++;
      } else if (this.lockedIndex >= 0 && rms > this.lastReadingRms * FOREIGN_RMS_RISE) {
        this.foreignFrames++;
      }
      if (this.foreignFrames >= RELEASE_FOREIGN_FRAMES || this.silentFrames >= RELEASE_SILENT_FRAMES) {
        this.release();
      }
      if (this.settleFrames > 0) this.settleFrames--;
      return;
    }
    this.silentFrames = 0;
    this.foreignFrames = 0;
    this.lastReadingRms = rms;
    if (this.settleFrames > 0) {
      this.settleFrames--;
      return;
    }

    const nearest = this.nearestString(result.frequency);
    if (nearest < 0) return;
    if (nearest === this.lockedIndex) {
      this.candidateIndex = -1;
      this.candidateCount = 0;
      return;
    }
    if (nearest === this.candidateIndex) {
      this.candidateCount++;
    } else {
      this.candidateIndex = nearest;
      this.candidateCount = 1;
    }
    if (this.candidateCount >= STRING_LOCK_FRAMES) {
      this.lockedIndex = nearest;
      this.candidateIndex = -1;
      this.candidateCount = 0;
    }
  }

  private nearestString(hz: number): number {
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < this.strings.length; i++) {
      const d = Math.abs(semitonesFrom(hz, this.strings[i]!));
      if (d < bestDistance) {
        best = i;
        bestDistance = d;
      }
    }
    return bestDistance <= STRINGS_RANGE_MARGIN_SEMITONES ? best : -1;
  }

  private release(): void {
    this.lockedIndex = -1;
    this.candidateIndex = -1;
    this.candidateCount = 0;
    this.settleFrames = 0;
    this.silentFrames = 0;
    this.foreignFrames = 0;
  }
}
