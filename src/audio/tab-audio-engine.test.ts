// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyScoreDocument } from '../core/tabs/model';
import { createSetNoteFretCommand } from '../core/tabs/commands';
import {
  DEFAULT_PRACTICE_PREFS,
  STORAGE_PRACTICE_PREFS_KEY,
  ScreenWakeController,
  computeBarStartTicks,
  findActiveBeatAtTick,
  findBarIndexAtTick,
  formatPlaybackTime,
  loadPracticePreferences,
  savePracticePreferences,
  type PracticePreferences,
} from './tab-audio-engine';

describe('tab-audio-engine (Spec 009 / Spec 022 §2.2)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('carga valores por defecto si no hay preferencias guardadas o están corruptas', () => {
    expect(loadPracticePreferences()).toEqual(DEFAULT_PRACTICE_PREFS);

    localStorage.setItem(STORAGE_PRACTICE_PREFS_KEY, '{json-roto');
    expect(loadPracticePreferences()).toEqual(DEFAULT_PRACTICE_PREFS);
  });

  it('guarda, lee, acota rangos y limpia valores inválidos en preferencias de práctica', () => {
    const custom: PracticePreferences = {
      zoomPct: 125,
      theme: 'warm-paper',
      staveProfile: 'Tab',
      speedPct: 80,
      metronomeEnabled: true,
      countInBars: 2,
      leftHanded: true,
      autoScroll: false,
      layoutMode: 'horizontal',
      manualTrackChanges: false,
    };
    savePracticePreferences(custom);
    expect(loadPracticePreferences()).toEqual(custom);

    // Rangos fuera de límites se acotan y countInBars inválido vuelve a 0
    localStorage.setItem(
      STORAGE_PRACTICE_PREFS_KEY,
      JSON.stringify({
        zoomPct: 999,
        speedPct: 3,
        countInBars: 7,
      })
    );
    expect(loadPracticePreferences()).toEqual({
      ...DEFAULT_PRACTICE_PREFS,
      zoomPct: 200,
      speedPct: 15,
      countInBars: 0,
    });

    // Valores no finitos o de tipo incorrecto usan valores por defecto
    localStorage.setItem(
      STORAGE_PRACTICE_PREFS_KEY,
      JSON.stringify({
        zoomPct: 'grande',
        speedPct: null,
        countInBars: 1,
      })
    );
    const loaded = loadPracticePreferences();
    expect(loaded.zoomPct).toBe(DEFAULT_PRACTICE_PREFS.zoomPct);
    expect(loaded.speedPct).toBe(DEFAULT_PRACTICE_PREFS.speedPct);
    expect(loaded.countInBars).toBe(1);

    // Resiste excepciones de localStorage
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    expect(loadPracticePreferences()).toEqual(DEFAULT_PRACTICE_PREFS);

    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    expect(() => savePracticePreferences(custom)).not.toThrow();
  });

  it('ScreenWakeController adquiere una sola vez, libera y maneja fallas o ausencia de wakeLock', async () => {
    const ctrl = new ScreenWakeController();
    // Sin wakeLock en navigator no arroja error
    await expect(ctrl.acquire()).resolves.toBeUndefined();
    await expect(ctrl.release()).resolves.toBeUndefined();

    const releaseSpy = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const requestSpy = vi
      .fn<() => Promise<{ release: () => Promise<void> }>>()
      .mockResolvedValue({ release: releaseSpy });
    vi.stubGlobal('navigator', { wakeLock: { request: requestSpy } });

    await ctrl.acquire();
    await ctrl.acquire(); // Ya adquirido: no pide otro bloqueo
    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(requestSpy).toHaveBeenCalledWith('screen');

    await ctrl.release();
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    await ctrl.release(); // Ya liberado: no repite release()
    expect(releaseSpy).toHaveBeenCalledTimes(1);

    // Puede volver a adquirir después de liberar
    await ctrl.acquire();
    expect(requestSpy).toHaveBeenCalledTimes(2);

    // Si release() falla, limpia sentinel igualmente sin propagar error
    releaseSpy.mockRejectedValueOnce(new Error('already released'));
    await expect(ctrl.release()).resolves.toBeUndefined();

    // Si request() rechaza, deja el controlador limpio para reintentar
    requestSpy.mockRejectedValueOnce(new Error('not allowed'));
    await expect(ctrl.acquire()).resolves.toBeUndefined();
  });

  it('formatea tiempos y ubica compases y pulsos activos por tick', () => {
    expect(formatPlaybackTime(0)).toBe('00:00');
    expect(formatPlaybackTime(-500)).toBe('00:00');
    expect(formatPlaybackTime(65_400)).toBe('01:05');

    let doc = createEmptyScoreDocument({ title: 'Ticks', barCount: 2, bpm: 120 });
    doc = createSetNoteFretCommand(
      { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 },
      5
    ).execute(doc);

    const starts = computeBarStartTicks(doc.masterBars);
    expect(starts).toEqual([0, 3840]);
    expect(findBarIndexAtTick(starts, 0)).toBe(0);
    expect(findBarIndexAtTick(starts, 3839)).toBe(0);
    expect(findBarIndexAtTick(starts, 3840)).toBe(1);
    expect(findBarIndexAtTick([], 100)).toBe(0);

    const beat0 = findActiveBeatAtTick(doc, 0, starts, 100);
    expect(beat0.key).toBe('0:0:0');
    expect(beat0.fretNotes).toEqual([{ stringIndex: 0, fret: 5 }]);

    const restBeat = findActiveBeatAtTick(doc, 0, starts, 3840);
    expect(restBeat.key).toContain(':rest');
    expect(restBeat.midis).toEqual([]);

    expect(findActiveBeatAtTick(doc, 99, starts, 0)).toEqual({
      key: 'none',
      fretNotes: [],
      midis: [],
    });
  });
});
