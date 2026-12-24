// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSpelledNote } from '../../../core/music/spelling';
import { createEmptyScoreDocument } from '../../../core/tabs/model';
import {
  deleteCustomTuning,
  getCurrentCustomTunings,
  saveCustomTuning,
} from '../../../shell/useCustomTunings';
import { readPreferences } from '../../../storage/preferences-backup';
import { TabsLibraryService, createMemoryTabsBackend } from '../../../storage/tabs-db';
import { BackupPanel } from './BackupPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  for (const t of getCurrentCustomTunings()) deleteCustomTuning(t.id);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const t of getCurrentCustomTunings()) deleteCustomTuning(t.id);
  vi.restoreAllMocks();
});

async function waitForCalls(fn: { mock: { calls: unknown[] } }, count = 1): Promise<void> {
  for (let turn = 0; turn < 1000 && fn.mock.calls.length < count; turn++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

function button(text: string): HTMLButtonElement {
  const btn = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  if (!btn) throw new Error(`Sin botón «${text}»`);
  return btn;
}

function renderPanel(service: TabsLibraryService, reloadApp?: () => void) {
  const onStatusMsg = vi.fn<(msg: string | null) => void>();
  const onRefreshLibrary = vi.fn(async () => {});
  const onBackupExported = vi.fn();
  act(() => {
    root.render(
      <BackupPanel
        libraryService={service}
        onRefreshLibrary={onRefreshLibrary}
        onStatusMsg={onStatusMsg}
        onBackupExported={onBackupExported}
        reloadApp={reloadApp}
      />
    );
  });
  return { onStatusMsg, onRefreshLibrary, onBackupExported };
}

/** Captura el archivo que el panel ofrece para descargar. */
function captureDownloads() {
  const blobs: Blob[] = [];
  const names: string[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    blobs.push(b as Blob);
    return 'blob:endurend-test';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { blobs, names };
}

function chooseFile(file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  act(() => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('BackupPanel (Spec 023)', () => {
  it('«Exportar Backup» descarga un .zip fechado, recuerda el backup y avisa', async () => {
    const service = new TabsLibraryService(createMemoryTabsBackend());
    const downloads = captureDownloads();
    const { onStatusMsg, onBackupExported } = renderPanel(service);

    act(() => button('Exportar Backup').click());
    await waitForCalls(onStatusMsg);

    expect(onStatusMsg).toHaveBeenCalledWith('Backup exportado correctamente.');
    expect(onBackupExported).toHaveBeenCalledTimes(1);
    expect(downloads.names).toEqual([`endurend-backup-${new Date().toISOString().slice(0, 10)}.zip`]);
    expect(downloads.blobs[0]!.type).toBe('application/zip');
    expect(downloads.blobs[0]!.size).toBeGreaterThan(0);
    expect(localStorage.length).toBeGreaterThan(0);
  });

  it('restaura un backup con partituras y afinaciones propias y refresca la biblioteca', async () => {
    const source = new TabsLibraryService(createMemoryTabsBackend());
    await source.saveDocument(
      createEmptyScoreDocument({
        id: 'propia-backup',
        title: 'Partitura de Backup',
        origin: { kind: 'byot', importedAt: '2026-12-01T00:00:00.000Z' },
      })
    );
    const tuning = saveCustomTuning({
      instrument: 'guitar6',
      name: 'Prueba Backup',
      notes: 'C#2 G#2 C#3 F#3 A#3 D#4'.split(' ').map(parseSpelledNote),
    });
    const zip = await source.exportFullBackupZip({ customTunings: getCurrentCustomTunings() });
    deleteCustomTuning(tuning.id);
    expect(getCurrentCustomTunings()).toHaveLength(0);

    const target = new TabsLibraryService(createMemoryTabsBackend());
    const { onStatusMsg, onRefreshLibrary } = renderPanel(target);
    chooseFile(new File([zip.slice()], 'endurend-backup.zip', { type: 'application/zip' }));
    await waitForCalls(onStatusMsg);

    expect(onStatusMsg).toHaveBeenCalledWith(
      expect.stringMatching(/^Backup restaurado \(\d+ partituras, 1 afinaciones propias nuevas\)\.$/)
    );
    expect(onRefreshLibrary).toHaveBeenCalledTimes(1);
    expect(getCurrentCustomTunings().map((t) => t.name)).toEqual(['Prueba Backup']);
    expect((await target.listLibraryEntries()).some((e) => e.title === 'Partitura de Backup')).toBe(true);
  });

  it('un archivo que no es un backup muestra el error y no refresca la biblioteca', async () => {
    const { onStatusMsg, onRefreshLibrary } = renderPanel(new TabsLibraryService(createMemoryTabsBackend()));
    chooseFile(new File(['no soy un zip'], 'roto.zip', { type: 'application/zip' }));
    await waitForCalls(onStatusMsg);

    expect(onStatusMsg).toHaveBeenCalledTimes(1);
    expect(onStatusMsg.mock.calls[0]![0]).toEqual(expect.any(String));
    expect(onStatusMsg.mock.calls[0]![0]).not.toMatch(/^Backup restaurado/);
    expect(onRefreshLibrary).not.toHaveBeenCalled();
  });

  it('«Restaurar Backup» abre el selector de .zip y vuelve a permitir elegir el mismo archivo', () => {
    renderPanel(new TabsLibraryService(createMemoryTabsBackend()));
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toBe('.zip');
    const click = vi.spyOn(input, 'click').mockImplementation(() => {});
    act(() => button('Restaurar Backup').click());
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('si la exportación falla, avisa en lugar de quedar en silencio (regresión Q8)', async () => {
    const service = new TabsLibraryService(createMemoryTabsBackend());
    vi.spyOn(service, 'exportFullBackupZip').mockRejectedValue(new Error('Sin espacio en disco'));
    const { onStatusMsg, onBackupExported } = renderPanel(service);

    act(() => button('Exportar Backup').click());
    await waitForCalls(onStatusMsg);

    expect(onStatusMsg).toHaveBeenCalledWith('No se pudo exportar el backup: Sin espacio en disco');
    expect(onBackupExported).not.toHaveBeenCalled();
  });

  it('ofrece los ajustes del backup sin tocarlos hasta que se aceptan, y recién ahí recarga', async () => {
    localStorage.setItem('afinador_a4_hz', '442');
    localStorage.setItem('endurend_practice_tracking', '0');
    const zip = await new TabsLibraryService(createMemoryTabsBackend()).exportFullBackupZip({
      preferences: { ...readPreferences(), endurend_practice_tracking: '0' },
    });
    const reloadApp = vi.fn();
    const restore = async () => {
      const { onStatusMsg } = renderPanel(new TabsLibraryService(createMemoryTabsBackend()), reloadApp);
      chooseFile(new File([zip.slice()], 'endurend-backup.zip', { type: 'application/zip' }));
      await waitForCalls(onStatusMsg);
    };

    // Los mismos ajustes: no hay nada que preguntar.
    await restore();
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    localStorage.setItem('afinador_a4_hz', '440');
    localStorage.setItem('endurend_practice_tracking', '1');
    await restore();
    expect(container.querySelector('[role="dialog"]')!.textContent).toContain('ajustes del backup');
    act(() => button('Dejar los de acá').click());
    expect(localStorage.getItem('afinador_a4_hz')).toBe('440');
    expect(reloadApp).not.toHaveBeenCalled();

    await restore();
    act(() => button('Usar los del backup').click());
    await waitForCalls(reloadApp);
    expect(localStorage.getItem('afinador_a4_hz')).toBe('442');
    // Registrar o no la práctica se decide en cada dispositivo.
    expect(localStorage.getItem('endurend_practice_tracking')).toBe('1');
    expect(reloadApp).toHaveBeenCalledTimes(1);
  });
});
