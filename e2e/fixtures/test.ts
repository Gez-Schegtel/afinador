// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * `test` con las guardas de Spec 028 §2.4, activas en todas las pruebas:
 * 1. ningún pedido a otro servidor (`GEMINI.md` §4.1): se bloquea y la prueba falla;
 * 2. ningún `console.error` ni excepción sin capturar;
 * 3. ningún diálogo modal abierto al terminar.
 */
import { test as base, expect, type Page, type Route } from '@playwright/test';

export interface Guards {
  /** Pedidos bloqueados a orígenes que no son el servidor local. */
  readonly externalRequests: string[];
  /** `console.error` y excepciones sin capturar. */
  readonly pageErrors: string[];
  /** Vacía ambas listas (para pruebas de control que provocan una falla a propósito). */
  reset(): void;
  /**
   * Desactiva el interceptor `page.route` durante una prueba con `context.setOffline(true)`
   * (en Firefox cualquier `page.route` activa impide que el Service Worker responda sin red)
   * manteniendo la detección de pedidos externos vía evento `request`.
   */
  watchRequestsWithoutRoute(): Promise<void>;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function isExternalUrl(rawUrl: string): string | null {
  const url = new URL(rawUrl);
  const isLocal =
    LOCAL_HOSTS.has(url.hostname) || url.protocol === 'data:' || url.protocol === 'blob:';
  return isLocal ? null : url.href;
}

export const test = base.extend<{ guards: Guards }>({
  guards: [
    async ({ page }, use, testInfo) => {
      const externalRequests: string[] = [];
      const pageErrors: string[] = [];
      let routeSuspended = false;

      const routeHandler = (route: Route) => {
        const external = isExternalUrl(route.request().url());
        if (!external) return route.continue();
        externalRequests.push(external);
        return route.abort('blockedbyclient');
      };

      await page.route('**/*', routeHandler);
      page.on('request', (req) => {
        if (!routeSuspended) return;
        const external = isExternalUrl(req.url());
        if (external) externalRequests.push(external);
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') pageErrors.push(`console.error: ${msg.text()}`);
      });
      page.on('pageerror', (err) => pageErrors.push(`pageerror: ${err.message}`));

      await use({
        externalRequests,
        pageErrors,
        reset() {
          externalRequests.length = 0;
          pageErrors.length = 0;
        },
        async watchRequestsWithoutRoute() {
          routeSuspended = true;
          await page.unroute('**/*', routeHandler);
        },
      });

      if (testInfo.status !== testInfo.expectedStatus) return;
      expect(externalRequests, 'pedidos a otros servidores (GEMINI.md §4.1)').toEqual([]);
      expect(pageErrors, 'errores en la consola o excepciones sin capturar').toEqual([]);
      if (!page.isClosed()) {
        await expect(
          page.locator('[role="dialog"][aria-modal="true"]'),
          'diálogo modal abierto al terminar'
        ).toHaveCount(0);
      }
    },
    { auto: true },
  ],
});

export { expect };

/** Abre una ruta por *hash* y espera el encabezado de la sección. */
export async function openRoute(page: Page, hash: string): Promise<void> {
  await page.goto(`./${hash}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/**
 * Espera a que alphaTab termine de dibujar la partitura de Práctica. Mientras su worker maqueta, la
 * altura de la partitura cambia y empuja los botones de abajo: un clic en ese momento puede caer
 * sobre la partitura (pasaba en Firefox con varias pruebas en paralelo, 12/12/2026).
 */
export async function waitForScoreDrawn(page: Page): Promise<void> {
  const surface = page.locator('.score-viewport .at-surface');
  await expect(surface.locator('svg').first()).toBeAttached({ timeout: 20_000 });
  let last = -1;
  await expect
    .poll(
      async () => {
        const height = await surface.evaluate((el) => el.getBoundingClientRect().height);
        const stable = height > 0 && height === last;
        last = height;
        return stable;
      },
      { intervals: [250] }
    )
    .toBe(true);
}

/** Encabezado accesible de la app para cada sección. */
export const SECTION_HEADINGS = {
  tuner: 'Endurend Musical Gadgets: Afinador cromático',
  chords: 'Endurend Musical Gadgets: Acordes',
  metronome: 'Endurend Musical Gadgets: Metrónomo',
  tabs: 'Endurend Musical Gadgets: Tablaturas',
} as const;
