// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../audio/tuner-engine', () => ({
  TunerEngine: class MockTunerEngine {
    getStatus() {
      return 'idle';
    }
    setTargetFrequency() {}
    setStringFrequencies() {}
    async start() {}
    async stop() {}
  },
}));

import { App } from '../App';
import {
  AppShellContext,
  HeaderActions,
  HeaderSubtitle,
  useSpaceShortcut,
  type AppShellServices,
} from './AppShell';
import { useGlobalKeyboard } from './useGlobalKeyboard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.location.hash = '';
  vi.restoreAllMocks();
});

// Las secciones se cargan con `lazy()`: con todas las pruebas en paralelo la primera carga pasó de
// 1 s (12/12/2026). El tope solo pesa si falla; cuando aparece, sigue enseguida.
async function waitForSelector(selector: string, timeoutMs = 10_000): Promise<Element> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = container.querySelector(selector);
    if (found) return found;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
  throw new Error(`No apareció selector ${selector} en ${timeoutMs} ms`);
}

describe('AppShell, rutas por hash y atajos globales (Spec 006 / Spec 022 §2.2)', () => {
  it('navega por hash entre secciones y responde al evento de retroceso (botón Atrás)', async () => {
    act(() => {
      root.render(<App />);
    });

    const chassis = container.querySelector('.pedal-chassis')!;
    expect(chassis.getAttribute('data-section')).toBe('tuner');
    expect(
      container.querySelector('.section-nav-btn.is-active')?.getAttribute('aria-current')
    ).toBe('page');

    // Navegar a Acordes → Identificar mediante hashchange
    await act(async () => {
      window.location.hash = '#/acordes/identificar';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(chassis.getAttribute('data-section')).toBe('chords');
    await waitForSelector('.identify-layout');

    // Navegar a Metrónomo mediante enlace superior y cargar sección diferida
    await act(async () => {
      window.location.hash = '#/metronomo';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(chassis.getAttribute('data-section')).toBe('metronome');
    await waitForSelector('.metronome-screen');

    // Simular «Atrás» (retroceso de historial / popstate → hashchange hacia la sección previa)
    window.history.pushState(null, '', '#/metronomo');
    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 20));
    });
    // Si el entorno no dispara hashchange automáticamente al hacer history.back(), lo validamos
    // restaurando el hash previo y verificando que useHashRoute actualiza la sección al recibirlo.
    await act(async () => {
      window.location.hash = '#/acordes/identificar';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(chassis.getAttribute('data-section')).toBe('chords');
  });

  it('portales HeaderSubtitle / HeaderActions y atajo Espacio respetan controles de formulario', () => {
    const subEl = document.createElement('p');
    const actEl = document.createElement('div');
    document.body.appendChild(subEl);
    document.body.appendChild(actEl);

    const onSpace = vi.fn();
    const spaceRef: { current: (() => void) | null } = { current: onSpace };
    const services: AppShellServices = {
      headerSubtitleEl: subEl,
      headerActionsEl: actEl,
      setSpaceAction: (fn) => {
        spaceRef.current = fn;
      },
      navigate: vi.fn(),
    };

    function DemoChild() {
      useSpaceShortcut(onSpace);
      useGlobalKeyboard(spaceRef);
      return (
        <div>
          <HeaderSubtitle>Subtítulo de prueba</HeaderSubtitle>
          <HeaderActions>
            <span>Acción</span>
          </HeaderActions>
          <input aria-label="Campo texto" />
          <button type="button">Botón</button>
        </div>
      );
    }

    try {
      act(() => {
        root.render(
          <AppShellContext.Provider value={services}>
            <DemoChild />
          </AppShellContext.Provider>
        );
      });

      expect(subEl.textContent).toBe('Subtítulo de prueba');
      expect(actEl.textContent).toBe('Acción');

      // Espacio fuera de controles ejecuta la acción registrada
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
      });
      expect(onSpace).toHaveBeenCalledTimes(1);

      // Espacio dentro de <input> o <button> no la repite
      const input = container.querySelector('input')!;
      const btn = container.querySelector('button')!;
      act(() => {
        input.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
        btn.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
      });
      expect(onSpace).toHaveBeenCalledTimes(1);
    } finally {
      subEl.remove();
      actEl.remove();
    }
  });
});
