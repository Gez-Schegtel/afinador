// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Registro de práctica local (Spec 037). Núcleo puro: totales por día (no eventos sueltos),
 * tramos que cruzan la medianoche, racha, resumen semanal, progreso de velocidad y unión de
 * registros sin duplicar minutos. El día es el del reloj local.
 */

export type PracticeActivity = 'tabs' | 'metronome' | 'ear';
export const PRACTICE_ACTIVITIES: readonly PracticeActivity[] = ['tabs', 'metronome', 'ear'];
export const PRACTICE_ACTIVITY_LABELS: Readonly<Record<PracticeActivity, string>> = {
  tabs: 'Tablaturas',
  metronome: 'Metrónomo',
  ear: 'Oído',
};

/** Un tramo más corto que esto no se cuenta (§2.1). */
export const MIN_SPAN_MS = 10_000;
/** En «Oído», más de esto sin responder corta la sesión (§2.1). */
export const EAR_GAP_MS = 2 * 60_000;

export type EarExerciseId = 'intervals' | 'chords' | 'modes';
const EAR_EXERCISE_IDS: readonly EarExerciseId[] = ['intervals', 'chords', 'modes'];

export interface ScoreDay {
  readonly title: string;
  readonly seconds: number;
  /** Velocidad máxima con una vuelta completa (`%`) y su BPM efectivo. */
  readonly maxPct?: number;
  readonly maxBpm?: number;
}

export interface EarDayStats {
  readonly answered: number;
  readonly correct: number;
}

export interface PracticeDay {
  readonly date: string;
  readonly seconds: Readonly<Record<PracticeActivity, number>>;
  readonly scores: Readonly<Record<string, ScoreDay>>;
  /** BPM sostenido 4 compases o más, y el máximo alcanzado con el entrenador de tempo. */
  readonly metronomeMaxBpm?: number;
  readonly trainerMaxBpm?: number;
  readonly ear: Readonly<Partial<Record<EarExerciseId, EarDayStats>>>;
}

export interface PracticeLog {
  readonly v: 1;
  readonly days: Readonly<Record<string, PracticeDay>>;
}

export const EMPTY_PRACTICE_LOG: PracticeLog = { v: 1, days: {} };

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` del día local de `ms`. */
export function localDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

/** Clave del día `offset` días antes (negativo) o después de `key`. */
export function shiftDateKey(key: string, offset: number): string {
  const d = dateFromKey(key);
  d.setDate(d.getDate() + offset);
  return localDateKey(d.getTime());
}

function nextLocalMidnight(ms: number): number {
  const d = new Date(ms);
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}

function emptyDay(date: string): PracticeDay {
  return { date, seconds: { tabs: 0, metronome: 0, ear: 0 }, scores: {}, ear: {} };
}

function withDay(log: PracticeLog, date: string, fn: (day: PracticeDay) => PracticeDay): PracticeLog {
  const day = log.days[date] ?? emptyDay(date);
  return { ...log, days: { ...log.days, [date]: fn(day) } };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export interface SpanScore {
  readonly key: string;
  readonly title: string;
}

/**
 * Suma un tramo de práctica, partido en la medianoche local. Tramos de menos de `minMs` (10 s por
 * defecto) no cuentan; el recolector pasa `0` para la continuación de un tramo que ya contó.
 */
export function addSpan(
  log: PracticeLog,
  activity: PracticeActivity,
  startMs: number,
  endMs: number,
  options: { readonly score?: SpanScore; readonly minMs?: number } = {}
): PracticeLog {
  const minMs = options.minMs ?? MIN_SPAN_MS;
  if (!(endMs > startMs) || endMs - startMs < minMs) return log;
  let out = log;
  let from = startMs;
  while (from < endMs) {
    const to = Math.min(endMs, nextLocalMidnight(from));
    const sec = (to - from) / 1000;
    const score = options.score;
    out = withDay(out, localDateKey(from), (day) => {
      const seconds = { ...day.seconds, [activity]: round1(day.seconds[activity] + sec) };
      if (!score) return { ...day, seconds };
      const prev = day.scores[score.key];
      return {
        ...day,
        seconds,
        scores: {
          ...day.scores,
          [score.key]: { ...prev, title: score.title, seconds: round1((prev?.seconds ?? 0) + sec) },
        },
      };
    });
    from = to;
  }
  return out;
}

/** Velocidad máxima de una partitura en el día (solo tras una vuelta completa, ver `speed-round.ts`). */
export function recordScoreSpeed(
  log: PracticeLog,
  atMs: number,
  score: SpanScore,
  pct: number,
  bpm: number
): PracticeLog {
  return withDay(log, localDateKey(atMs), (day) => {
    const prev = day.scores[score.key];
    if (prev?.maxPct !== undefined && prev.maxPct >= pct) return day;
    return {
      ...day,
      scores: { ...day.scores, [score.key]: { seconds: 0, ...prev, title: score.title, maxPct: pct, maxBpm: bpm } },
    };
  });
}

export function recordMetronomeBpm(log: PracticeLog, atMs: number, bpm: number, trainer: boolean): PracticeLog {
  return withDay(log, localDateKey(atMs), (day) => {
    const field = trainer ? 'trainerMaxBpm' : 'metronomeMaxBpm';
    if ((day[field] ?? 0) >= bpm) return day;
    return { ...day, [field]: bpm };
  });
}

export function recordEarAnswer(
  log: PracticeLog,
  atMs: number,
  exercise: EarExerciseId,
  correct: boolean
): PracticeLog {
  return withDay(log, localDateKey(atMs), (day) => {
    const prev = day.ear[exercise] ?? { answered: 0, correct: 0 };
    return {
      ...day,
      ear: { ...day.ear, [exercise]: { answered: prev.answered + 1, correct: prev.correct + (correct ? 1 : 0) } },
    };
  });
}

export function dayTotalSeconds(day: PracticeDay | undefined): number {
  if (!day) return 0;
  return PRACTICE_ACTIVITIES.reduce((sum, a) => sum + day.seconds[a], 0);
}

export interface PracticeSummary {
  readonly todaySec: number;
  /** De lunes a hoy. */
  readonly weekSec: number;
  /** Días seguidos con práctica hasta hoy (o hasta ayer, si hoy todavía no hay nada). */
  readonly streak: number;
}

export function summarize(log: PracticeLog, nowMs: number): PracticeSummary {
  const today = localDateKey(nowMs);
  const todaySec = dayTotalSeconds(log.days[today]);
  const weekday = (new Date(nowMs).getDay() + 6) % 7; // lunes = 0
  let weekSec = 0;
  for (let i = 0; i <= weekday; i++) weekSec += dayTotalSeconds(log.days[shiftDateKey(today, -i)]);
  let cursor = todaySec > 0 ? today : shiftDateKey(today, -1);
  let streak = 0;
  while (dayTotalSeconds(log.days[cursor]) > 0) {
    streak++;
    cursor = shiftDateKey(cursor, -1);
  }
  return { todaySec, weekSec, streak };
}

export interface DayBar {
  readonly date: string;
  readonly totalSec: number;
  readonly seconds: Readonly<Record<PracticeActivity, number>>;
}

/** Los últimos `n` días (el último es hoy), con cero en los días sin práctica. */
export function lastDays(log: PracticeLog, nowMs: number, n: number): DayBar[] {
  const today = localDateKey(nowMs);
  const out: DayBar[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = shiftDateKey(today, -i);
    const day = log.days[date];
    out.push({ date, totalSec: dayTotalSeconds(day), seconds: day?.seconds ?? { tabs: 0, metronome: 0, ear: 0 } });
  }
  return out;
}

export interface SpeedPoint {
  readonly date: string;
  readonly pct: number;
  readonly bpm: number;
}

export interface ScoreProgress {
  readonly key: string;
  readonly title: string;
  readonly points: readonly SpeedPoint[];
}

/** Velocidad máxima por día de cada partitura practicada (la más reciente primero). */
export function scoreProgress(log: PracticeLog): ScoreProgress[] {
  const byKey = new Map<string, { title: string; points: SpeedPoint[] }>();
  for (const date of Object.keys(log.days).sort()) {
    for (const [key, s] of Object.entries(log.days[date]!.scores)) {
      if (s.maxPct === undefined) continue;
      const entry = byKey.get(key) ?? { title: s.title, points: [] };
      entry.title = s.title;
      entry.points.push({ date, pct: s.maxPct, bpm: s.maxBpm ?? 0 });
      byKey.set(key, entry);
    }
  }
  return [...byKey.entries()]
    .map(([key, v]) => ({ key, title: v.title, points: v.points }))
    .sort((a, b) => b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date) || a.title.localeCompare(b.title));
}

/** BPM máximo del metrónomo por día (sostenido y con el entrenador). */
export function metronomeProgress(log: PracticeLog): { date: string; bpm?: number; trainerBpm?: number }[] {
  return Object.keys(log.days)
    .sort()
    .map((date) => log.days[date]!)
    .filter((d) => d.metronomeMaxBpm !== undefined || d.trainerMaxBpm !== undefined)
    .map((d) => ({ date: d.date, bpm: d.metronomeMaxBpm, trainerBpm: d.trainerMaxBpm }));
}

const maxOpt = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));

function mergeDay(a: PracticeDay, b: PracticeDay): PracticeDay {
  const seconds = { tabs: 0, metronome: 0, ear: 0 };
  for (const act of PRACTICE_ACTIVITIES) seconds[act] = Math.max(a.seconds[act], b.seconds[act]);
  const scores: Record<string, ScoreDay> = { ...a.scores };
  for (const [key, s] of Object.entries(b.scores)) {
    const prev = scores[key];
    if (!prev) {
      scores[key] = s;
      continue;
    }
    const pctFromB = (s.maxPct ?? -1) > (prev.maxPct ?? -1);
    const maxPct = maxOpt(prev.maxPct, s.maxPct);
    scores[key] = {
      title: prev.title,
      seconds: Math.max(prev.seconds, s.seconds),
      ...(maxPct !== undefined ? { maxPct, maxBpm: pctFromB ? s.maxBpm : prev.maxBpm } : {}),
    };
  }
  const ear: Partial<Record<EarExerciseId, EarDayStats>> = { ...a.ear };
  for (const ex of EAR_EXERCISE_IDS) {
    const x = a.ear[ex];
    const y = b.ear[ex];
    if (x && y) ear[ex] = { answered: Math.max(x.answered, y.answered), correct: Math.max(x.correct, y.correct) };
    else if (y) ear[ex] = y;
  }
  const metronomeMaxBpm = maxOpt(a.metronomeMaxBpm, b.metronomeMaxBpm);
  const trainerMaxBpm = maxOpt(a.trainerMaxBpm, b.trainerMaxBpm);
  return {
    date: a.date,
    seconds,
    scores,
    ear,
    ...(metronomeMaxBpm !== undefined ? { metronomeMaxBpm } : {}),
    ...(trainerMaxBpm !== undefined ? { trainerMaxBpm } : {}),
  };
}

/**
 * Une dos registros (§2.4): suma los días que faltan y, en los repetidos, se queda con el mayor
 * de cada total. Importar dos veces el mismo backup no duplica minutos.
 */
export function mergeLogs(a: PracticeLog, b: PracticeLog): PracticeLog {
  const days: Record<string, PracticeDay> = { ...a.days };
  for (const [date, day] of Object.entries(b.days)) {
    const prev = days[date];
    days[date] = prev ? mergeDay(prev, day) : day;
  }
  return { v: 1, days };
}

/** «menos de 1 min», «25 min», «2 h 10 min» (minutos enteros, redondeando hacia abajo). */
export function formatPracticeTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return seconds > 0 ? 'menos de 1 min' : '0 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

const num = (v: unknown, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, v) : undefined;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_SECONDS = 86_400;

/** Registro válido a partir de lo guardado o de un backup; descarta lo que no entiende. */
export function sanitizePracticeLog(raw: unknown): PracticeLog {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawDays = r.days && typeof r.days === 'object' ? (r.days as Record<string, unknown>) : {};
  const days: Record<string, PracticeDay> = {};
  for (const [date, value] of Object.entries(rawDays)) {
    if (!DATE_RE.test(date) || !value || typeof value !== 'object') continue;
    const d = value as Record<string, unknown>;
    const rs = d.seconds && typeof d.seconds === 'object' ? (d.seconds as Record<string, unknown>) : {};
    const seconds = { tabs: 0, metronome: 0, ear: 0 };
    for (const act of PRACTICE_ACTIVITIES) seconds[act] = num(rs[act], DAY_SECONDS) ?? 0;
    const scores: Record<string, ScoreDay> = {};
    const rawScores = d.scores && typeof d.scores === 'object' ? (d.scores as Record<string, unknown>) : {};
    for (const [key, sv] of Object.entries(rawScores).slice(0, 200)) {
      const s = sv && typeof sv === 'object' ? (sv as Record<string, unknown>) : null;
      if (!s || typeof s.title !== 'string' || key.length > 200) continue;
      const maxPct = num(s.maxPct, 1000);
      const maxBpm = num(s.maxBpm, 10_000);
      scores[key] = {
        title: s.title.slice(0, 200),
        seconds: num(s.seconds, DAY_SECONDS) ?? 0,
        ...(maxPct !== undefined ? { maxPct, ...(maxBpm !== undefined ? { maxBpm } : {}) } : {}),
      };
    }
    const ear: Partial<Record<EarExerciseId, EarDayStats>> = {};
    const rawEar = d.ear && typeof d.ear === 'object' ? (d.ear as Record<string, unknown>) : {};
    for (const ex of EAR_EXERCISE_IDS) {
      const e = rawEar[ex] && typeof rawEar[ex] === 'object' ? (rawEar[ex] as Record<string, unknown>) : null;
      const answered = num(e?.answered, 100_000);
      if (answered === undefined) continue;
      ear[ex] = { answered, correct: Math.min(answered, num(e?.correct, 100_000) ?? 0) };
    }
    const metronomeMaxBpm = num(d.metronomeMaxBpm, 1000);
    const trainerMaxBpm = num(d.trainerMaxBpm, 1000);
    days[date] = {
      date,
      seconds,
      scores,
      ear,
      ...(metronomeMaxBpm !== undefined ? { metronomeMaxBpm } : {}),
      ...(trainerMaxBpm !== undefined ? { trainerMaxBpm } : {}),
    };
  }
  return { v: 1, days };
}
