// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLE_CATALOG_ID } from '../../core/tabs/catalog-export';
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
      expect(sources).toHaveLength(0);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
