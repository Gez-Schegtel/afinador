// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isNativePrintAvailable,
  setPrintPageStyle,
  setTemporaryDocumentTitle,
  startSystemPrint,
} from './print-bridge';

const origPrintDesc = Object.getOwnPropertyDescriptor(window, 'print');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (origPrintDesc) {
    Object.defineProperty(window, 'print', origPrintDesc);
  } else {
    delete (window as { print?: unknown }).print;
  }
  document.getElementById('endurend-pdf-page-style')?.remove();
});

describe('print-bridge (Spec 030)', () => {
  it('usa window.print() y resuelve tras afterprint en web/PWA, y permite cancelar', async () => {
    expect(isNativePrintAvailable()).toBe(false);
    const printSpy = vi.fn();
    Object.defineProperty(window, 'print', { configurable: true, value: printSpy });

    const handle = startSystemPrint('Modo Dórico.pdf');
    expect(printSpy).toHaveBeenCalledTimes(1);

    let finished = false;
    void handle.promise.then(() => {
      finished = true;
    });
    await Promise.resolve();
    expect(finished).toBe(false);

    window.dispatchEvent(new Event('afterprint'));
    await handle.promise;
    expect(finished).toBe(true);

    // Cancelación sin haber disparado afterprint
    const cancelledHandle = startSystemPrint('Otro.pdf');
    cancelledHandle.cancel();
    await expect(cancelledHandle.promise).resolves.toBeUndefined();
  });

  it('usa el plugin nativo Capacitor Print en Android cuando está disponible', async () => {
    const printPlugin = vi.fn().mockResolvedValue(undefined);
    const webPrintSpy = vi.fn();
    Object.defineProperty(window, 'print', { configurable: true, value: webPrintSpy });
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: { Print: { print: printPlugin } },
    });

    expect(isNativePrintAvailable()).toBe(true);
    const handle = startSystemPrint('Modo Dórico.pdf');
    await handle.promise;

    expect(printPlugin).toHaveBeenCalledWith({ jobName: 'Modo Dórico.pdf' });
    expect(webPrintSpy).not.toHaveBeenCalled();
  });

  it('inyecta/limpia el @page dinámico y restaura document.title', () => {
    const cleanStyle = setPrintPageStyle('@page { size: A4 portrait; margin: 15mm; }');
    const styleEl = document.getElementById('endurend-pdf-page-style');
    expect(styleEl?.textContent).toContain('size: A4 portrait');
    cleanStyle();
    expect(document.getElementById('endurend-pdf-page-style')).toBeNull();

    const prevTitle = document.title;
    const restoreTitle = setTemporaryDocumentTitle('Mi Tema');
    expect(document.title).toBe('Mi Tema');
    restoreTitle();
    expect(document.title).toBe(prevTitle);
  });
});
