// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_PRACTICE_LOG, addSpan, type PracticeLog } from '../core/practice/practice-log';
import { StorageQuotaError } from '../storage/kv-backend';
import { PRACTICE_QUOTA_WARNING, PracticeTracker, STORAGE_PRACTICE_TRACKING } from './practice-tracker';

const T0 = new Date(2026, 11, 9, 10, 0, 0).getTime();

function memoryStore(initial: PracticeLog = EMPTY_PRACTICE_LOG) {
  const store = {
    saved: initial,
    saves: 0,
    fail: null as Error | null,
    load: vi.fn(async () => store.saved),
    save: vi.fn(async (log: PracticeLog) => {
      if (store.fail) throw store.fail;
      store.saved = log;
      store.saves++;
    }),
    clear: vi.fn(async () => {
      store.saved = EMPTY_PRACTICE_LOG;
    }),
  };
  return store;
}

const today = (log: PracticeLog) => log.days['2026-12-09'];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PracticeTracker (Spec 037 §2.4)', () => {
  it('escribe cada 30 s mientras suena y al detenerse, sumando a lo ya guardado', async () => {
    const store = memoryStore(addSpan(EMPTY_PRACTICE_LOG, 'tabs', T0 - 3_600_000, T0 - 3_000_000));
    const tracker = new PracticeTracker(async () => store);
    tracker.start('metronome');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.saves).toBe(1);
    expect(today(store.saved)!.seconds).toEqual({ tabs: 600, metronome: 30, ear: 0 });
    await vi.advanceTimersByTimeAsync(10_000);
    tracker.stop('metronome');
    await tracker.flush();
    expect(today(store.saved)!.seconds.metronome).toBe(40);
  });

  it('no cuenta tramos de menos de 10 s ni nada con el registro apagado', async () => {
    const store = memoryStore();
    const tracker = new PracticeTracker(async () => store);
    tracker.start('tabs', { key: 'a', title: 'A' });
    await vi.advanceTimersByTimeAsync(9_000);
    tracker.stop('tabs');
    await tracker.flush();
    expect(store.saves).toBe(0);

    tracker.setEnabled(false);
    expect(localStorage.getItem(STORAGE_PRACTICE_TRACKING)).toBe('0');
    tracker.start('tabs', { key: 'a', title: 'A' });
    tracker.earAnswer('intervals', true);
    await vi.advanceTimersByTimeAsync(60_000);
    tracker.stop('tabs');
    await tracker.flush();
    expect(store.saves).toBe(0);
    expect(await tracker.getLog()).toEqual(EMPTY_PRACTICE_LOG);
  });

  it('guarda enseguida al ocultar la página', async () => {
    const store = memoryStore();
    const tracker = new PracticeTracker(async () => store);
    const detach = tracker.attachPageLifecycle();
    tracker.start('metronome');
    await vi.advanceTimersByTimeAsync(15_000);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(store.saves).toBe(1);
    expect(today(store.saved)!.seconds.metronome).toBe(15);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    detach();
    tracker.stop('metronome');
  });

  it('Oído: suma de la 1.ª a la última respuesta y corta tras 2 minutos sin responder', async () => {
    const store = memoryStore();
    const tracker = new PracticeTracker(async () => store);
    tracker.earAnswer('intervals', true);
    await vi.advanceTimersByTimeAsync(20_000);
    tracker.earAnswer('intervals', false);
    await vi.advanceTimersByTimeAsync(3 * 60_000); // corte
    tracker.earAnswer('chords', true);
    await vi.advanceTimersByTimeAsync(5_000);
    tracker.earAnswer('chords', true);
    await tracker.flush();
    const day = today(store.saved)!;
    expect(day.seconds.ear).toBe(20); // la 2.ª sesión (5 s) no llega a 10 s
    expect(day.ear).toEqual({ intervals: { answered: 2, correct: 1 }, chords: { answered: 2, correct: 2 } });
  });

  it('metrónomo: BPM sostenido 4 compases y máximo del entrenador', async () => {
    const store = memoryStore();
    const tracker = new PracticeTracker(async () => store);
    tracker.start('metronome');
    for (const bpm of [100, 100, 100, 100, 100]) tracker.metronomeBar(bpm, false);
    for (const bpm of [110, 120, 130]) tracker.metronomeBar(bpm, true);
    await vi.advanceTimersByTimeAsync(20_000);
    tracker.stop('metronome');
    await tracker.flush();
    expect(today(store.saved)).toMatchObject({ metronomeMaxBpm: 100, trainerMaxBpm: 120 });
  });

  it('con la cuota llena avisa una vez y deja de escribir; borrar vacía el registro', async () => {
    const store = memoryStore();
    const tracker = new PracticeTracker(async () => store);
    store.fail = new StorageQuotaError('Registro de práctica');
    tracker.start('tabs', { key: 'a', title: 'A' });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tracker.getWarning()).toBe(PRACTICE_QUOTA_WARNING);
    store.fail = null;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.saves).toBe(0);
    tracker.stop('tabs');

    await tracker.clear();
    expect(store.clear).toHaveBeenCalled();
    expect(await tracker.getLog()).toEqual(EMPTY_PRACTICE_LOG);
  });
});
