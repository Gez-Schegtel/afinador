// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScreenWakeLocker } from './wake-lock';

class FakeSentinel {
  released = false;
  private readonly listeners: Array<() => void> = [];
  addEventListener(_type: string, listener: () => void) {
    this.listeners.push(listener);
  }
  async release() {
    this.released = true;
    for (const l of this.listeners) l();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ScreenWakeLocker (Spec 006)', () => {
  it('libera el bloqueo si disable() llega mientras acquire() espera', async () => {
    let resolveRequest!: (s: FakeSentinel) => void;
    const sentinel = new FakeSentinel();
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('navigator', {
      wakeLock: {
        request: () =>
          new Promise<FakeSentinel>((resolve) => {
            resolveRequest = resolve;
          }),
      },
    });

    const statuses: boolean[] = [];
    const locker = new ScreenWakeLocker((locked) => statuses.push(locked));
    const enabling = locker.enable();
    await locker.disable();
    resolveRequest(sentinel);

    expect(await enabling).toBe(false);
    expect(sentinel.released).toBe(true);
    expect(statuses).not.toContain(true);
  });

  it('mantiene y luego libera el bloqueo en el flujo normal', async () => {
    const sentinel = new FakeSentinel();
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('navigator', {
      wakeLock: { request: async () => sentinel },
    });

    const statuses: boolean[] = [];
    const locker = new ScreenWakeLocker((locked) => statuses.push(locked));
    expect(await locker.enable()).toBe(true);
    expect(statuses).toEqual([true]);
    // El controlador se libera limpiamente aunque release() rechace
    await expect(locker.disable()).resolves.toBeUndefined();
    expect(sentinel.released).toBe(true);
    expect(statuses.at(-1)).toBe(false);
  });

  it('usa el plugin nativo KeepScreenOn como respaldo en Android y libera si disable llega antes', async () => {
    const keepScreenOn = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: { KeepScreenOn: { keepScreenOn } },
    });

    expect(ScreenWakeLocker.isSupported()).toBe(true);
    const statuses: boolean[] = [];
    const locker = new ScreenWakeLocker((locked) => statuses.push(locked));
    expect(await locker.enable()).toBe(true);
    expect(keepScreenOn).toHaveBeenCalledWith({ enabled: true });
    expect(statuses).toEqual([true]);

    await locker.disable();
    expect(keepScreenOn).toHaveBeenCalledWith({ enabled: false });
    expect(statuses).toEqual([true, false]);

    // Carrera: disable() durante el await de KeepScreenOn.enable()
    let resolveEnable!: () => void;
    keepScreenOn.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveEnable = resolve;
        })
    );
    const raceLocker = new ScreenWakeLocker((locked) => statuses.push(locked));
    const enabling = raceLocker.enable();
    await raceLocker.disable();
    resolveEnable();
    expect(await enabling).toBe(false);
    expect(keepScreenOn).toHaveBeenLastCalledWith({ enabled: false });
  });

  it('recurre al plugin nativo si navigator.wakeLock.request falla, pero prefiere Web Wake Lock si funciona', async () => {
    const keepScreenOn = vi.fn().mockResolvedValue(undefined);
    const requestMock = vi.fn().mockRejectedValueOnce(new Error('not supported'));
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('navigator', { wakeLock: { request: requestMock } });
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: { KeepScreenOn: { keepScreenOn } },
    });

    const locker = new ScreenWakeLocker();
    expect(await locker.enable()).toBe(true);
    expect(keepScreenOn).toHaveBeenCalledWith({ enabled: true });
    await locker.disable();

    // Si Web Wake Lock responde OK, no invoca el plugin nativo
    keepScreenOn.mockClear();
    requestMock.mockResolvedValueOnce(new FakeSentinel());
    expect(await locker.enable()).toBe(true);
    expect(keepScreenOn).not.toHaveBeenCalled();
    await locker.disable();
  });
});
