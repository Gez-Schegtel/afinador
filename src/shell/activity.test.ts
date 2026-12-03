// SPDX-License-Identifier: GPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushPendingWork,
  isActivityBusy,
  isAudioBusy,
  registerBeforeReloadFlush,
  resetActivityForTests,
  setActivityBusy,
  setAudioBusy,
  whenAudioIdle,
  whenIdle,
} from './activity';
import {
  applyPwaUpdateNow,
  getPwaUpdateSnapshot,
  notifyPwaUpdateAvailable,
  resetPwaUpdatesForTests,
} from './pwa-updates';

describe('Coordinador de actividad y recarga protegida (Spec 023 §2.3)', () => {
  beforeEach(() => {
    resetActivityForTests();
    resetPwaUpdatesForTests();
  });

  it('con el editor marcado como ocupado, whenIdle no ejecuta la recarga hasta liberarse', () => {
    const reload = vi.fn();
    setActivityBusy('score-editor', true, 'unsaved');
    expect(isActivityBusy()).toBe(true);
    expect(isActivityBusy('unsaved')).toBe(true);
    expect(isAudioBusy()).toBe(false);

    whenIdle(reload);
    expect(reload).not.toHaveBeenCalled();

    setActivityBusy('score-editor', false, 'unsaved');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(isActivityBusy()).toBe(false);
  });

  it('espera tanto al audio como al trabajo sin guardar y respeta alias heredados', () => {
    const onIdle = vi.fn();
    setAudioBusy('metronome', true);
    setActivityBusy('score-editor', true, 'unsaved');
    whenAudioIdle(onIdle);

    setAudioBusy('metronome', false);
    expect(onIdle).not.toHaveBeenCalled();

    setActivityBusy('score-editor', false, 'unsaved');
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('vuelca el autoguardado pendiente antes de aplicar la actualización del Service Worker', async () => {
    const order: string[] = [];
    const unregisterFlush = registerBeforeReloadFlush('score-editor', async () => {
      await Promise.resolve();
      order.push('flushed');
      setActivityBusy('score-editor', false, 'unsaved');
    });

    const applySw = vi.fn(async () => {
      order.push('reloaded');
    });

    setActivityBusy('score-editor', true, 'unsaved');
    notifyPwaUpdateAvailable(applySw);
    expect(getPwaUpdateSnapshot().updateAvailable).toBe(true);
    expect(applySw).not.toHaveBeenCalled();

    // Mientras siga habiendo cambios pendientes sin liberar, no recarga sola
    await Promise.resolve();
    expect(applySw).not.toHaveBeenCalled();

    // Si el usuario pulsa «Actualizar ahora», vuelca antes de llamar updateSW
    await applyPwaUpdateNow();
    expect(order).toEqual(['flushed', 'reloaded']);
    expect(applySw).toHaveBeenCalledTimes(1);

    // flushPendingWork directo también ejecuta los volcados registrados
    await flushPendingWork();
    unregisterFlush();
  });

  it('sin audio ni cambios pendientes, la actualización se aplica sola sin esperar el botón', async () => {
    // Regresión 03/12/2026: si nada estaba ocupado al llegar la versión nueva, quedaba esperando
    // «Actualizar ahora» para siempre y volver a entrar seguía mostrando la versión vieja.
    const applySw = vi.fn();
    notifyPwaUpdateAvailable(applySw);
    await new Promise((r) => setTimeout(r, 0));
    expect(applySw).toHaveBeenCalledTimes(1);
  });

  it('cuando el editor y el audio quedan inactivos después del aviso, vuelca y aplica la actualización', async () => {
    const flushed = vi.fn();
    const applySw = vi.fn();
    const unreg = registerBeforeReloadFlush('editor-test', flushed);

    setActivityBusy('tuner', true, 'audio');
    setActivityBusy('score-editor', true, 'unsaved');
    notifyPwaUpdateAvailable(applySw);

    setActivityBusy('tuner', false, 'audio');
    await Promise.resolve();
    expect(applySw).not.toHaveBeenCalled();

    setActivityBusy('score-editor', false, 'unsaved');
    await new Promise((r) => setTimeout(r, 0));
    expect(flushed).toHaveBeenCalledTimes(1);
    expect(applySw).toHaveBeenCalledTimes(1);
    unreg();
  });
});
