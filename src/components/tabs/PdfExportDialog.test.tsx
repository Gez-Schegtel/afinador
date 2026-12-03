// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFactoryExamples } from '../../core/tabs/factory-examples';
import { PDF_EXPORT_STORAGE_KEY } from '../../core/tabs/print-layout';

const mockAlphaTabState = vi.hoisted(() => ({
  instances: [] as Array<{
    container: HTMLElement;
    settings: { display: { scale: number; staveProfile: number }; core: { enableLazyLoading: boolean } };
    partialListeners: Array<(arg: { lastMasterBarIndex: number }) => void>;
    postListeners: Array<() => void>;
    errorListeners: Array<(err: { message?: string }) => void>;
    destroyed: boolean;
    renderedTrackIndices: number[] | undefined;
  }>,
}));

vi.mock('@coderline/alphatab/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@coderline/alphatab/core')>();
  function makeEvent<T>(arr: Array<(arg: T) => void>) {
    return {
      on(fn: (arg: T) => void) {
        arr.push(fn);
        return () => {
          const idx = arr.indexOf(fn);
          if (idx >= 0) arr.splice(idx, 1);
        };
      },
    };
  }
  class MockPrintApi {
    container: HTMLElement;
    settings: unknown;
    destroyed = false;
    renderedTrackIndices: number[] | undefined;
    partialListeners: Array<(arg: { lastMasterBarIndex: number }) => void> = [];
    postListeners: Array<() => void> = [];
    errorListeners: Array<(err: { message?: string }) => void> = [];
    renderer = {
      partialRenderFinished: makeEvent(this.partialListeners),
    };
    postRenderFinished = {
      on: (fn: () => void) => {
        this.postListeners.push(fn);
        return () => {
          const idx = this.postListeners.indexOf(fn);
          if (idx >= 0) this.postListeners.splice(idx, 1);
        };
      },
    };
    error = makeEvent(this.errorListeners);

    constructor(container: HTMLElement, settings: unknown) {
      this.container = container;
      this.settings = settings;
      mockAlphaTabState.instances.push(this as unknown as (typeof mockAlphaTabState.instances)[number]);
    }

    renderScore(_score: unknown, trackIndices?: number[]) {
      this.renderedTrackIndices = trackIndices;
    }

    destroy() {
      this.destroyed = true;
    }
  }

  return {
    ...actual,
    AlphaTabApi: MockPrintApi,
  };
});

import { ExportScorePanel } from './ExportScorePanel';
import { PdfExportDialog } from './PdfExportDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  mockAlphaTabState.instances = [];
  document.body.classList.remove('is-printing-score');
  document.getElementById('endurend-pdf-page-style')?.remove();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

const origPrintDesc = Object.getOwnPropertyDescriptor(window, 'print');

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (origPrintDesc) {
    Object.defineProperty(window, 'print', origPrintDesc);
  } else {
    delete (window as { print?: unknown }).print;
  }
  document.body.classList.remove('is-printing-score');
  document.getElementById('endurend-pdf-page-style')?.remove();
  vi.restoreAllMocks();
});

function findButton(rootEl: ParentNode, text: string): HTMLButtonElement {
  const btn = [...rootEl.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text
  );
  if (!(btn instanceof HTMLButtonElement)) {
    throw new Error(`No se encontró botón «${text}»`);
  }
  return btn;
}

describe('PdfExportDialog y acceso desde ExportScorePanel (Spec 030)', () => {
  it('muestra valores por defecto, persiste en endurend_pdf_export sin guardar pistas y devuelve foco con Esc', () => {
    const dorian = getFactoryExamples().find((d) => d.id === 'factory-05-dorian-d')!;
    const opener = document.createElement('button');
    opener.textContent = 'Abrir PDF';
    document.body.appendChild(opener);
    opener.focus();

    const onClose = vi.fn();
    act(() => {
      root.render(
        <PdfExportDialog
          doc={dorian}
          activeTrackIndex={0}
          defaultStaveProfile="Tab"
          onClose={onClose}
        />
      );
    });

    const dialog = host.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Defaults: A4, Vertical, Pista actual, Tab (por defaultStaveProfile), 80 %, Encabezado y Números activados
    expect(findButton(dialog, 'A4').getAttribute('aria-pressed')).toBe('true');
    expect(findButton(dialog, 'Vertical').getAttribute('aria-pressed')).toBe('true');
    expect(findButton(dialog, 'Pista actual').getAttribute('aria-pressed')).toBe('true');
    expect(findButton(dialog, '80 %').getAttribute('aria-pressed')).toBe('true');
    expect((dialog.querySelector('select[aria-label="Notación"]') as HTMLSelectElement).value).toBe('Tab');

    // Cambiar opciones persistibles + pistas
    act(() => {
      findButton(dialog, 'Carta').click();
      findButton(dialog, 'Horizontal').click();
      findButton(dialog, '100 %').click();
      findButton(dialog, 'Todas').click();
    });

    const stored = JSON.parse(localStorage.getItem(PDF_EXPORT_STORAGE_KEY) || '{}') as Record<
      string,
      unknown
    >;
    expect(stored.paper).toBe('letter');
    expect(stored.orientation).toBe('landscape');
    expect(stored.scale).toBe(1);
    expect(stored.trackMode).toBeUndefined();
    expect(stored.tracks).toBeUndefined();

    // Trampa de foco con Tab y Shift+Tab + cierre con Esc
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(dialog.contains(document.activeElement)).toBe(true);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('muestra progreso compás N de M, lanza impresión al terminar y destruye la instancia al cancelar o imprimir', async () => {
    const dorian = getFactoryExamples().find((d) => d.id === 'factory-05-dorian-d')!;
    const printSpy = vi.fn();
    Object.defineProperty(window, 'print', { configurable: true, value: printSpy });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    const onClose = vi.fn();
    act(() => {
      root.render(
        <PdfExportDialog
          doc={dorian}
          activeTrackIndex={1}
          defaultStaveProfile="ScoreTab"
          onClose={onClose}
        />
      );
    });

    // Probar selección «Elegir» pistas (pista 0 y pista 2)
    act(() => {
      findButton(host, 'Elegir').click();
    });
    const checkboxes = [...host.querySelectorAll<HTMLInputElement>('.pdf-track-list input[type="checkbox"]')];
    expect(checkboxes).toHaveLength(dorian.tracks.length);

    act(() => {
      findButton(host, 'Generar PDF').click();
    });

    expect(document.body.classList.contains('is-printing-score')).toBe(true);
    expect(document.getElementById('endurend-pdf-page-style')?.textContent).toContain('A4 portrait');
    const sheet = document.querySelector('.print-sheet') as HTMLElement;
    expect(sheet).not.toBeNull();
    expect(sheet.style.width).toBe('680px');
    expect(host.textContent).toContain('Preparando PDF… (compás 0 de 7)');

    const api = mockAlphaTabState.instances.at(-1)!;
    expect(api.settings.core.enableLazyLoading).toBe(false);
    expect(api.renderedTrackIndices).toEqual([1]);

    // Simular progreso de renderizado
    act(() => {
      api.partialListeners.forEach((fn) => fn({ lastMasterBarIndex: 2 }));
    });
    expect(host.textContent).toContain('Preparando PDF… (compás 3 de 7)');

    // Simular fin de renderizado → window.print() → afterprint → destroy() + cierre
    await act(async () => {
      api.postListeners.forEach((fn) => fn());
      await Promise.resolve();
    });
    expect(printSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new Event('afterprint'));
      await Promise.resolve();
    });

    expect(api.destroyed).toBe(true);
    expect(document.querySelector('.print-sheet')).toBeNull();
    expect(document.body.classList.contains('is-printing-score')).toBe(false);
    expect(document.getElementById('endurend-pdf-page-style')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);

    // Flujo de cancelación antes de terminar
    onClose.mockClear();
    act(() => {
      root.render(
        <PdfExportDialog doc={dorian} activeTrackIndex={0} onClose={onClose} />
      );
    });
    act(() => {
      findButton(host, 'Generar PDF').click();
    });
    const cancelApi = mockAlphaTabState.instances.at(-1)!;
    expect(cancelApi.destroyed).toBe(false);
    act(() => {
      findButton(host, 'Cancelar').click();
    });
    expect(cancelApi.destroyed).toBe(true);
    expect(document.querySelector('.print-sheet')).toBeNull();
    expect(document.body.classList.contains('is-printing-score')).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ExportScorePanel ofrece el botón PDF y abre PdfExportDialog', () => {
    const dorian = getFactoryExamples().find((d) => d.id === 'factory-05-dorian-d')!;
    const onClose = vi.fn();

    act(() => {
      root.render(
        <ExportScorePanel doc={dorian} activeTrackIndex={0} onClose={onClose} />
      );
    });

    const pdfBtn = findButton(host, 'PDF');
    act(() => {
      pdfBtn.click();
    });

    const pdfDialog = host.querySelector('[role="dialog"][aria-label="Exportar a PDF"]');
    expect(pdfDialog).not.toBeNull();
  });
});
