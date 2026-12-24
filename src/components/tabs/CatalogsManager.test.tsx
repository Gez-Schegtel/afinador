// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildExampleCatalogPackage, EXAMPLE_CATALOG_ID } from '../../core/tabs/catalog-export';
import { getFactoryExamples } from '../../core/tabs/factory-examples';
import { createMemoryTabsBackend, TabsLibraryService } from '../../storage/tabs-db';
import { CatalogsManager } from './CatalogsManager';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('CatalogsManager (Spec 011 y catálogo de ejemplo Spec 020)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('agrega el catálogo «Ejemplos Endurend» sin pedidos de red, permite desactivarlo y borrarlo', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const lib = new TabsLibraryService(createMemoryTabsBackend());
    let sources = await lib.listCatalogSources();
    let entries = await lib.listLibraryEntries();

    const refreshAndRender = async () => {
      sources = await lib.listCatalogSources();
      entries = await lib.listLibraryEntries();
      await act(async () => {
        root.render(
          <CatalogsManager
            libraryService={lib}
            sources={sources}
            entries={entries}
            onRefresh={refreshAndRender}
          />
        );
      });
    };

    try {
      await refreshAndRender();

      const addExampleBtn = [...container.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Agregar catálogo de ejemplo')
      );
      expect(addExampleBtn).toBeDefined();

      await act(async () => {
        addExampleBtn!.click();
        await new Promise((r) => setTimeout(r, 30));
      });
      await refreshAndRender();

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(sources).toHaveLength(1);
      expect(sources[0]!.id).toBe(EXAMPLE_CATALOG_ID);
      expect(container.textContent).toContain('Ejemplos Endurend');
      expect(container.textContent).toContain('26 temas');

      const deleteBtn = [...container.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Eliminar fuente')
      )!;
      await act(async () => {
        deleteBtn.click();
        await new Promise((r) => setTimeout(r, 30));
      });
      await refreshAndRender();
      expect(sources).toHaveLength(1);
      const dialog = container.querySelector('[role="dialog"]')!;
      expect(dialog.textContent).toContain('Se quitan sus 26 temas');

      await act(async () => {
        [...dialog.querySelectorAll('button')]
          .find((b) => b.textContent === 'Eliminar catálogo')!
          .click();
        await new Promise((r) => setTimeout(r, 30));
      });
      await refreshAndRender();
      expect(sources).toHaveLength(0);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('avisa antes de descargar un catálogo completo si supera el 80 % del espacio disponible (Spec 023 §2.2)', async () => {
    const originalStorageDesc = Object.getOwnPropertyDescriptor(navigator, 'storage');
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persisted: vi.fn().mockResolvedValue(false),
        estimate: vi.fn().mockResolvedValue({ usage: 900_000, quota: 1_000_000 }),
      },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('\\title "Cat Song"\n.\n0.6.4 |\n', { status: 200 })
    );

    try {
      const lib = new TabsLibraryService(createMemoryTabsBackend());
      const { manifest } = buildExampleCatalogPackage(getFactoryExamples().slice(0, 2));
      const remoteManifest = {
        ...manifest,
        catalog: {
          ...manifest.catalog,
          id: 'remoto-cuota',
          name: 'Catálogo Grande',
          baseUrl: 'https://ejemplo.org/',
        },
        songs: manifest.songs.map((s, idx) => ({
          ...s,
          scoreUrl: `https://ejemplo.org/song-${idx}.alphatex`,
          scoreFormat: 'alphatex' as const,
        })),
      };
      await lib.connectRemoteCatalogFromJson('https://ejemplo.org/catalog.json', remoteManifest);

      const sources = await lib.listCatalogSources();
      const entries = await lib.listLibraryEntries();
      const onRefresh = vi.fn().mockResolvedValue(undefined);

      await act(async () => {
        root.render(
          <CatalogsManager
            libraryService={lib}
            sources={sources}
            entries={entries}
            onRefresh={onRefresh}
          />
        );
      });

      const downloadAllBtn = [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        b.textContent?.includes('Descargar todo offline')
      )!;
      await act(async () => {
        downloadAllBtn.click();
        await new Promise((r) => setTimeout(r, 20));
      });

      // Debe avisar antes de descargar sin haber disparado fetch todavía
      expect(fetchSpy).not.toHaveBeenCalled();
      const warning = container.querySelector('.catalog-quota-warning');
      expect(warning).not.toBeNull();
      expect(warning?.textContent).toContain('80 %');

      // Cancelar cierra el aviso sin descargar
      const cancelBtn = [...warning!.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
        b.textContent?.includes('Cancelar')
      )!;
      act(() => {
        cancelBtn.click();
      });
      expect(container.querySelector('.catalog-quota-warning')).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();

      // Reintentar y confirmar «Descargar igual» sí ejecuta fetch
      await act(async () => {
        downloadAllBtn.click();
        await new Promise((r) => setTimeout(r, 20));
      });
      const proceedBtn = [...container.querySelectorAll<HTMLButtonElement>('.catalog-quota-warning button')].find((b) =>
        b.textContent?.includes('Descargar igual')
      )!;
      await act(async () => {
        proceedBtn.click();
        await new Promise((r) => setTimeout(r, 40));
      });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    } finally {
      fetchSpy.mockRestore();
      if (originalStorageDesc) {
        Object.defineProperty(navigator, 'storage', originalStorageDesc);
      } else {
        delete (navigator as unknown as { storage?: unknown }).storage;
      }
    }
  });

  it('en variante offline oculta la conexión HTTPS, informa el aviso y conserva .zip y catálogo de ejemplo (Spec 025 §2.4)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const lib = new TabsLibraryService(createMemoryTabsBackend());
    const sources = await lib.listCatalogSources();
    const entries = await lib.listLibraryEntries();

    try {
      await act(async () => {
        root.render(
          <CatalogsManager
            libraryService={lib}
            sources={sources}
            entries={entries}
            offlineOnly={true}
            onRefresh={async () => {}}
          />
        );
      });

      expect(container.querySelector('input[aria-label="URL HTTPS de catalog.json"]')).toBeNull();
      const buttonsText = [...container.querySelectorAll('button')].map((b) =>
        b.textContent?.trim()
      );
      expect(buttonsText).not.toContain('Conectar HTTPS');
      expect(buttonsText).toContain('Importar paquete .zip offline');
      expect(buttonsText).toContain('Agregar catálogo de ejemplo');
      expect(container.textContent).toContain(
        'Esta versión no usa internet. Para catálogos en línea, usá la versión web o la variante completa'
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

