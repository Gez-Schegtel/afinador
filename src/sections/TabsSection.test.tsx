// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShellContext, type AppShellServices } from '../shell/AppShell';

vi.mock('../audio/alphatab-runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../audio/alphatab-runtime')>();
  return {
    ...actual,
    warmTabsOfflineCache: vi.fn(async () => {}),
  };
});

vi.mock('../storage/tabs-db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../storage/tabs-db')>();
  return {
    ...actual,
    defaultTabsLibrary: new actual.TabsLibraryService(actual.createMemoryTabsBackend()),
  };
});

import { TabsSection } from './TabsSection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let headerSubtitleEl: HTMLParagraphElement;
let headerActionsEl: HTMLDivElement;
let root: Root;

function renderSection(subRoute: 'library' | 'scales' | 'catalogs') {
  const services: AppShellServices = {
    headerSubtitleEl,
    headerActionsEl,
    setSpaceAction: vi.fn(),
    navigate: vi.fn(),
  };
  act(() => {
    root.render(
      <AppShellContext.Provider value={services}>
        <TabsSection subRoute={subRoute} />
      </AppShellContext.Provider>
    );
  });
  return services;
}

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  headerSubtitleEl = document.createElement('p');
  headerActionsEl = document.createElement('div');
  document.body.appendChild(container);
  document.body.appendChild(headerSubtitleEl);
  document.body.appendChild(headerActionsEl);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  headerSubtitleEl.remove();
  headerActionsEl.remove();
  vi.restoreAllMocks();
});

async function flushUi(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
}

describe('TabsSection (Spec 008 / Spec 022 §2.3–§2.4)', () => {
  it('carga la instantánea inicial de biblioteca y muestra los 26 ejercicios de fábrica', async () => {
    renderSection('library');
    await flushUi();

    expect(headerSubtitleEl.textContent).toBe('Tu biblioteca y 26 ejemplos');
    expect(container.textContent).toContain('Todos (26)');
    expect(container.querySelectorAll('.library-item')).toHaveLength(26);
    expect(container.querySelector('.sub-tab.is-active')?.textContent).toContain('Biblioteca');
  });

  it('monta las subrutas Gimnasio de Escalas y Catálogos con el subtítulo correspondiente', async () => {
    renderSection('scales');
    await flushUi();
    expect(headerSubtitleEl.textContent).toContain('Gimnasio de Escalas');
    expect(container.querySelector('.gym-layout')).not.toBeNull();

    renderSection('catalogs');
    await flushUi();
    expect(headerSubtitleEl.textContent).toBe('Catálogos de partituras');
    expect(container.querySelector('.catalogs-connect-card')).not.toBeNull();
  });
});
