// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Recolector del registro de práctica (Spec 037 §3). Recibe avisos «empezó / terminó» del
 * metrónomo, de Práctica y de Oído, acumula en memoria y escribe cada 30 s mientras se practica y
 * enseguida al ocultar la página. No corre por cuadro de audio ni dispara re-renders.
 * Todo queda en el dispositivo.
 */

import {
  EAR_GAP_MS,
  EMPTY_PRACTICE_LOG,
  MIN_SPAN_MS,
  addSpan,
  mergeLogs,
  recordEarAnswer,
  recordMetronomeBpm,
  recordScoreSpeed,
  type EarExerciseId,
  type PracticeActivity,
  type PracticeLog,
  type SpanScore,
} from '../core/practice/practice-log';
import { INITIAL_BAR_RUN, stepBarRun, type BarRun } from '../core/practice/speed-round';

export interface PracticeLogStore {
  load(): Promise<PracticeLog>;
  save(log: PracticeLog): Promise<void>;
  clear(): Promise<void>;
}

export const STORAGE_PRACTICE_TRACKING = 'endurend_practice_tracking';
export const PRACTICE_FLUSH_MS = 30_000;
export const PRACTICE_QUOTA_WARNING =
  'No hay espacio para guardar el registro de práctica: dejó de registrarse. Liberá espacio borrando partituras o catálogos.';

export type PracticeSource = 'metronome' | 'tabs';

interface OpenSpan {
  readonly activity: PracticeActivity;
  readonly score?: SpanScore;
  startMs: number;
  committedUntil: number;
  qualified: boolean;
}

function isQuotaError(err: unknown): boolean {
  const e = err as { name?: string } | null;
  return e?.name === 'StorageQuotaError' || e?.name === 'QuotaExceededError';
}

/**
 * La misma base que la Biblioteca, sin cargar la Biblioteca: `tabs-db` arrastra el motor de
 * partituras (~1,4 MB) y el registro se usa también desde el metrónomo y el oído.
 */
async function defaultStore(): Promise<PracticeLogStore> {
  const [{ defaultTabsBackend }, ops] = await Promise.all([
    import('../storage/default-backend'),
    import('../storage/practice-log-store'),
  ]);
  const backend = defaultTabsBackend();
  return {
    load: () => ops.loadPracticeLog(backend),
    save: (log) => ops.savePracticeLog(backend, log),
    clear: () => ops.clearPracticeLog(backend),
  };
}

export class PracticeTracker {
  private log: PracticeLog = EMPTY_PRACTICE_LOG;
  private loading: Promise<void> | null = null;
  private loaded = false;
  private pending: ((log: PracticeLog) => PracticeLog)[] = [];
  private readonly open = new Map<PracticeSource, OpenSpan>();
  private ear: OpenSpan & { last: number } = { activity: 'ear', startMs: 0, committedUntil: 0, qualified: false, last: -Infinity };
  private barRun: BarRun = INITIAL_BAR_RUN;
  private timer: ReturnType<typeof setInterval> | null = null;
  private dirty = false;
  private saving: Promise<void> = Promise.resolve();
  private quotaFull = false;
  private readonly subscribers = new Set<() => void>();
  private store: PracticeLogStore | null = null;

  constructor(
    private readonly getStore: () => Promise<PracticeLogStore> = defaultStore,
    private readonly now: () => number = () => Date.now()
  ) {}

  // --- Ajuste «Registrar mi práctica» ---

  public isEnabled(): boolean {
    try {
      return localStorage.getItem(STORAGE_PRACTICE_TRACKING) !== '0';
    } catch {
      return true;
    }
  }

  public setEnabled(enabled: boolean): void {
    if (!enabled) {
      this.commitAll(this.now());
      this.open.clear();
      void this.flush();
    }
    try {
      localStorage.setItem(STORAGE_PRACTICE_TRACKING, enabled ? '1' : '0');
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
    this.emit();
  }

  /** Aviso de cuota llena (una vez por sesión) o `null`. */
  public getWarning(): string | null {
    return this.quotaFull ? PRACTICE_QUOTA_WARNING : null;
  }

  public subscribe(cb: () => void): () => void {
    this.subscribers.add(cb);
    return () => this.subscribers.delete(cb);
  }

  private emit(): void {
    for (const cb of this.subscribers) cb();
  }

  // --- Carga y mutaciones (se encolan hasta tener el registro guardado) ---

  private async ensureStore(): Promise<PracticeLogStore> {
    if (!this.store) this.store = await this.getStore();
    return this.store;
  }

  private ensureLoaded(): Promise<void> {
    if (!this.loading) {
      this.loading = (async () => {
        try {
          const stored = await (await this.ensureStore()).load();
          this.log = mergeLogs(stored, this.log);
        } catch {
          // Sin base de datos (modo privado, etc.): se registra solo en memoria.
        }
        this.loaded = true;
        for (const fn of this.pending) this.log = fn(this.log);
        this.pending = [];
      })();
    }
    return this.loading;
  }

  private mutate(fn: (log: PracticeLog) => PracticeLog): void {
    this.dirty = true;
    if (this.loaded) {
      this.log = fn(this.log);
    } else {
      this.pending.push(fn);
      void this.ensureLoaded();
    }
  }

  private commit(span: OpenSpan, until: number): void {
    if (!span.qualified) {
      if (until - span.startMs < MIN_SPAN_MS) return;
      span.qualified = true;
    }
    const from = span.committedUntil;
    if (until <= from) return;
    const { activity, score } = span;
    this.mutate((log) => addSpan(log, activity, from, until, { minMs: 0, ...(score ? { score } : {}) }));
    span.committedUntil = until;
  }

  private commitAll(until: number): void {
    for (const span of this.open.values()) this.commit(span, until);
  }

  // --- Avisos de las fuentes ---

  /** Empezó a sonar el metrónomo o una partitura. */
  public start(source: PracticeSource, score?: SpanScore): void {
    if (!this.isEnabled()) return;
    const t = this.now();
    const previous = this.open.get(source);
    if (previous) this.commit(previous, t);
    this.open.set(source, {
      activity: source,
      ...(score ? { score } : {}),
      startMs: t,
      committedUntil: t,
      qualified: false,
    });
    if (source === 'metronome') this.barRun = INITIAL_BAR_RUN;
    void this.ensureLoaded();
    this.ensureTimer();
  }

  /** Dejó de sonar: cuenta el tramo (si llega a 10 s) y lo guarda. */
  public stop(source: PracticeSource): void {
    const span = this.open.get(source);
    if (!span) return;
    this.commit(span, this.now());
    this.open.delete(source);
    void this.flush();
  }

  /** Comienzo de compás del metrónomo (BPM sostenido 4 compases y máximo del entrenador). */
  public metronomeBar(bpm: number, trainer: boolean): void {
    if (!this.isEnabled() || !this.open.has('metronome')) return;
    const step = stepBarRun(this.barRun, bpm);
    this.barRun = step.run;
    const t = this.now();
    if (step.sustainedBpm !== null) {
      const sustained = step.sustainedBpm;
      this.mutate((log) => recordMetronomeBpm(log, t, sustained, false));
    }
    if (trainer && step.completedBpm !== null) {
      const completed = step.completedBpm;
      this.mutate((log) => recordMetronomeBpm(log, t, completed, true));
    }
  }

  /** Vuelta completa de una partitura a `pct` (BPM efectivo `bpm`). */
  public scoreSpeed(score: SpanScore, pct: number, bpm: number): void {
    if (!this.isEnabled()) return;
    const t = this.now();
    this.mutate((log) => recordScoreSpeed(log, t, score, pct, bpm));
  }

  /** Respuesta en «Oído»: suma el acierto y el tiempo desde la respuesta anterior (cortes > 2 min). */
  public earAnswer(exercise: EarExerciseId, correct: boolean): void {
    if (!this.isEnabled()) return;
    const t = this.now();
    this.mutate((log) => recordEarAnswer(log, t, exercise, correct));
    if (t - this.ear.last > EAR_GAP_MS) {
      this.ear = { activity: 'ear', startMs: t, committedUntil: t, qualified: false, last: t };
    } else {
      this.ear.last = t;
      this.commit(this.ear, t);
    }
    void this.flush();
  }

  // --- Escritura ---

  private ensureTimer(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => {
      if (this.open.size === 0) {
        clearInterval(this.timer!);
        this.timer = null;
      }
      void this.flush();
    }, PRACTICE_FLUSH_MS);
  }

  /** Cuenta lo que está sonando hasta ahora y lo escribe si cambió algo. */
  public flush(): Promise<void> {
    this.commitAll(this.now());
    if (!this.dirty || this.quotaFull) return this.saving;
    this.saving = this.saving.then(async () => {
      await this.ensureLoaded();
      if (!this.dirty || this.quotaFull) return;
      this.dirty = false;
      try {
        await (await this.ensureStore()).save(this.log);
      } catch (err) {
        if (isQuotaError(err)) this.quotaFull = true;
        else this.dirty = true;
      }
      this.emit();
    });
    return this.saving;
  }

  /** Registro al día (con lo que está sonando ahora), para «Mi práctica». */
  public async getLog(): Promise<PracticeLog> {
    this.commitAll(this.now());
    await this.ensureLoaded();
    return this.log;
  }

  /** «Borrar registro»: vacía lo guardado; lo que siga sonando cuenta desde ahora. */
  public async clear(): Promise<void> {
    await this.ensureLoaded();
    const t = this.now();
    for (const span of this.open.values()) {
      span.startMs = t;
      span.committedUntil = t;
      span.qualified = false;
    }
    this.ear.last = -Infinity;
    this.log = EMPTY_PRACTICE_LOG;
    this.dirty = false;
    try {
      await (await this.ensureStore()).clear();
    } catch {
      // Ignorar: el registro en memoria ya quedó vacío
    }
    this.emit();
  }

  /** Después de restaurar un backup: junta lo guardado (ya unido con el backup) con lo de memoria. */
  public async reload(): Promise<void> {
    await this.ensureLoaded();
    try {
      const stored = await (await this.ensureStore()).load();
      this.log = mergeLogs(stored, this.log);
      this.dirty = true;
    } catch {
      // Ignorar
    }
    await this.flush();
    this.emit();
  }

  /** Guardado inmediato al ocultar la página (mismo criterio que el autoguardado de Spec 023). */
  public attachPageLifecycle(): () => void {
    if (typeof document === 'undefined') return () => undefined;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void this.flush();
    };
    const onPageHide = () => void this.flush();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }
}

export const practiceTracker = new PracticeTracker();
