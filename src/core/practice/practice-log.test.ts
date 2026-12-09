// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  EMPTY_PRACTICE_LOG,
  addSpan,
  formatPracticeTime,
  lastDays,
  localDateKey,
  mergeLogs,
  metronomeProgress,
  recordEarAnswer,
  recordMetronomeBpm,
  recordScoreSpeed,
  sanitizePracticeLog,
  scoreProgress,
  summarize,
} from './practice-log';
import { INITIAL_BAR_RUN, INITIAL_ROUND, stepBarRun, stepRound, type RoundEvent } from './speed-round';

/** Hora local: 9 de diciembre de 2026 (miércoles). */
const at = (day: number, h: number, m = 0, s = 0) => new Date(2026, 11, day, h, m, s).getTime();
const score = { key: 'doc-1', title: 'Ejercicio de alternada' };

describe('practice-log (Spec 037 §2.1)', () => {
  it('no cuenta tramos de menos de 10 s y suma los demás por actividad', () => {
    let log = addSpan(EMPTY_PRACTICE_LOG, 'tabs', at(9, 10), at(9, 10, 0, 9));
    expect(log.days).toEqual({});
    log = addSpan(log, 'tabs', at(9, 10), at(9, 10, 0, 40), { score });
    log = addSpan(log, 'metronome', at(9, 11), at(9, 11, 0, 40));
    const day = log.days['2026-12-09']!;
    expect(day.seconds).toEqual({ tabs: 40, metronome: 40, ear: 0 });
    expect(day.scores['doc-1']).toEqual({ title: 'Ejercicio de alternada', seconds: 40 });
    // La continuación de un tramo que ya contó se suma aunque sea corta.
    log = addSpan(log, 'tabs', at(9, 10, 0, 40), at(9, 10, 0, 45), { minMs: 0 });
    expect(log.days['2026-12-09']!.seconds.tabs).toBe(45);
    expect(summarize(log, at(9, 12)).todaySec).toBe(85);
  });

  it('parte el tramo que cruza la medianoche local', () => {
    const log = addSpan(EMPTY_PRACTICE_LOG, 'metronome', at(9, 23, 59), at(10, 0, 1));
    expect(log.days['2026-12-09']!.seconds.metronome).toBe(60);
    expect(log.days['2026-12-10']!.seconds.metronome).toBe(60);
    expect(localDateKey(at(10, 0, 0))).toBe('2026-12-10');
  });

  it('racha con días salteados y resumen de la semana (de lunes a hoy)', () => {
    let log = EMPTY_PRACTICE_LOG;
    for (const d of [3, 4, 6, 7, 8, 9]) log = addSpan(log, 'tabs', at(d, 18), at(d, 18, 10));
    // Hoy (9) practicó: 6, 7, 8, 9 → 4 días; el 5 quedó vacío.
    expect(summarize(log, at(9, 20)).streak).toBe(4);
    // Todavía sin práctica hoy (10): la racha cuenta hasta ayer.
    expect(summarize(log, at(10, 8)).streak).toBe(4);
    // Lunes 7 a miércoles 9 = 3 días × 10 min.
    expect(summarize(log, at(9, 20)).weekSec).toBe(1800);
    expect(summarize(log, at(12, 9)).streak).toBe(0);
    const bars = lastDays(log, at(9, 20), 7);
    expect(bars.map((b) => b.date.slice(8))).toEqual(['03', '04', '05', '06', '07', '08', '09']);
    expect(bars.map((b) => b.totalSec)).toEqual([600, 600, 0, 600, 600, 600, 600]);
  });

  it('velocidad máxima por día y progreso; BPM del metrónomo; aciertos de Oído', () => {
    let log = recordScoreSpeed(EMPTY_PRACTICE_LOG, at(7, 10), score, 60, 72);
    log = recordScoreSpeed(log, at(8, 10), score, 75, 90);
    log = recordScoreSpeed(log, at(8, 11), score, 70, 84);
    log = recordScoreSpeed(log, at(9, 10), score, 85, 102);
    expect(scoreProgress(log)).toEqual([
      {
        key: 'doc-1',
        title: 'Ejercicio de alternada',
        points: [
          { date: '2026-12-07', pct: 60, bpm: 72 },
          { date: '2026-12-08', pct: 75, bpm: 90 },
          { date: '2026-12-09', pct: 85, bpm: 102 },
        ],
      },
    ]);
    log = recordMetronomeBpm(log, at(9, 10), 120, false);
    log = recordMetronomeBpm(log, at(9, 11), 110, false);
    log = recordMetronomeBpm(log, at(9, 11), 140, true);
    expect(metronomeProgress(log)).toEqual([{ date: '2026-12-09', bpm: 120, trainerBpm: 140 }]);
    log = recordEarAnswer(log, at(9, 12), 'intervals', true);
    log = recordEarAnswer(log, at(9, 12), 'intervals', false);
    expect(log.days['2026-12-09']!.ear).toEqual({ intervals: { answered: 2, correct: 1 } });
  });

  it('mergeLogs suma días nuevos y en los repetidos se queda con el mayor (sin duplicar)', () => {
    const a = recordScoreSpeed(addSpan(EMPTY_PRACTICE_LOG, 'tabs', at(8, 10), at(8, 10, 20), { score }), at(8, 10), score, 70, 84);
    const b = recordScoreSpeed(
      addSpan(addSpan(EMPTY_PRACTICE_LOG, 'tabs', at(8, 10), at(8, 10, 15), { score }), 'ear', at(9, 9), at(9, 9, 5)),
      at(8, 10),
      score,
      80,
      96
    );
    const merged = mergeLogs(a, b);
    expect(merged.days['2026-12-08']!.seconds.tabs).toBe(1200);
    expect(merged.days['2026-12-08']!.scores['doc-1']).toEqual({ title: score.title, seconds: 1200, maxPct: 80, maxBpm: 96 });
    expect(merged.days['2026-12-09']!.seconds.ear).toBe(300);
    expect(mergeLogs(merged, b)).toEqual(merged);
  });

  it('formato de tiempos y saneo de lo guardado', () => {
    expect(formatPracticeTime(0)).toBe('0 min');
    expect(formatPracticeTime(59)).toBe('menos de 1 min');
    expect(formatPracticeTime(80)).toBe('1 min');
    expect(formatPracticeTime(25 * 60 + 59)).toBe('25 min');
    expect(formatPracticeTime(130 * 60)).toBe('2 h 10 min');
    expect(formatPracticeTime(120 * 60)).toBe('2 h');
    const log = addSpan(EMPTY_PRACTICE_LOG, 'tabs', at(9, 10), at(9, 10, 1), { score });
    expect(sanitizePracticeLog(JSON.parse(JSON.stringify(log)))).toEqual(log);
    expect(sanitizePracticeLog({ days: { nada: {}, '2026-12-09': { seconds: { tabs: -5, ear: 'x' } } } })).toEqual({
      v: 1,
      days: { '2026-12-09': { date: '2026-12-09', seconds: { tabs: 0, metronome: 0, ear: 0 }, scores: {}, ear: {} } },
    });
    expect(sanitizePracticeLog(null)).toEqual(EMPTY_PRACTICE_LOG);
  });
});

describe('vueltas completas (Spec 037 §2.1)', () => {
  const pos = (tick: number, pct: number, rangeEnd: number | null = 9600, rangeStart = 0): RoundEvent => ({
    kind: 'position',
    tick,
    pct,
    rangeStart,
    rangeEnd,
  });

  function run(events: RoundEvent[]) {
    let state = INITIAL_ROUND;
    const done: number[] = [];
    for (const e of events) {
      const r = stepRound(state, e);
      state = r.state;
      if (r.completedPct !== null) done.push(r.completedPct);
    }
    return done;
  }

  it('una vuelta del bucle cuenta con la velocidad más baja usada en ella', () => {
    expect(run([pos(0, 60), pos(4000, 60), pos(9500, 60), pos(100, 65)])).toEqual([60]);
    expect(run([pos(0, 60), pos(4000, 70), pos(9500, 70), pos(100, 70), pos(5000, 70), pos(9400, 70), pos(50, 70)])).toEqual([60, 70]);
  });

  it('empezar a mitad del bucle o saltar con el cursor no cuenta', () => {
    expect(run([pos(5000, 80), pos(9500, 80), pos(100, 80)])).toEqual([]);
    expect(run([pos(0, 80), pos(2000, 80), pos(12000, 80), pos(9500, 80), pos(100, 80)])).toEqual([]);
    expect(run([pos(0, 80), pos(6000, 80), pos(3000, 80), pos(9500, 80), pos(100, 80)])).toEqual([]);
  });

  it('sin bucle: la vuelta es la partitura entera, hasta el final', () => {
    const whole = [0, 5000, 10000, 15000, 20000].map((t) => pos(t, 100, null));
    expect(run([...whole, { kind: 'finished' }])).toEqual([100]);
    expect(run([pos(20000, 100, null), { kind: 'finished' }])).toEqual([]);
  });

  it('BPM sostenido 4 compases', () => {
    let state = INITIAL_BAR_RUN;
    const sustained: (number | null)[] = [];
    for (const bpm of [100, 100, 100, 100, 100, 110, 110]) {
      const r = stepBarRun(state, bpm);
      state = r.run;
      sustained.push(r.sustainedBpm);
    }
    // En el 5.º comienzo de compás ya se completaron 4 a 100.
    expect(sustained).toEqual([null, null, null, null, 100, 100, null]);
  });
});
