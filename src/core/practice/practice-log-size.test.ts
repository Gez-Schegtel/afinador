// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  EMPTY_PRACTICE_LOG,
  addSpan,
  recordEarAnswer,
  recordMetronomeBpm,
  recordScoreSpeed,
  type PracticeLog,
} from './practice-log';

/**
 * Tamaño del registro por año de uso (Spec 037 §2.4, dato del README): todos los días del año con
 * las 3 actividades, 3 partituras con velocidad, BPM del metrónomo y los 3 ejercicios de Oído.
 */
function simulatedYear(): PracticeLog {
  let log = EMPTY_PRACTICE_LOG;
  const titles = ['Ejercicio de alternada en A menor', 'Blues en E con shuffle', 'Escala mayor de C · 3 notas por cuerda'];
  for (let d = 0; d < 365; d++) {
    const t = new Date(2026, 0, 1 + d, 18).getTime();
    titles.forEach((title, i) => {
      const score = { key: `local-${i}-0f3c9a7e-5b1d-4c2e-9a8f-${String(i).padStart(12, '0')}`, title };
      log = addSpan(log, 'tabs', t + i * 600_000, t + i * 600_000 + 540_000, { score });
      log = recordScoreSpeed(log, t, score, 60 + (d % 40), 72 + (d % 50));
    });
    log = addSpan(log, 'metronome', t + 3_600_000, t + 4_500_000);
    log = recordMetronomeBpm(log, t, 100 + (d % 60), false);
    log = recordMetronomeBpm(log, t, 120 + (d % 60), true);
    log = addSpan(log, 'ear', t + 5_000_000, t + 5_600_000);
    for (const ex of ['intervals', 'chords', 'modes'] as const) log = recordEarAnswer(log, t, ex, d % 2 === 0);
  }
  return log;
}

describe('tamaño del registro de práctica', () => {
  it('un año de uso diario ocupa 235.538 bytes en JSON (README)', () => {
    const bytes = new TextEncoder().encode(JSON.stringify(simulatedYear())).length;
    expect(bytes).toBe(235_538);
  });
});
