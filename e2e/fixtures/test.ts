// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * `test` con las guardas de Spec 028 §2.4, activas en todas las pruebas:
 * 1. ningún pedido a otro servidor (`GEMINI.md` §4.1): se bloquea y la prueba falla;
 * 2. ningún `console.error` ni excepción sin capturar;
 * 3. ningún diálogo modal abierto al terminar.
 */
import { test as base, expect, type Page } from '@playwright/test';

export interface Guards {
  /** Pedidos bloqueados a orígenes que no son el servidor local. */
  readonly externalRequests: string[];
  /** `console.error` y excepciones sin capturar. */
  readonly pageErrors: string[];
  /** Vacía ambas listas (para pruebas de control que provocan una falla a propósito). */
  reset(): void;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

export const test = base.extend<{ guards: Guards }>({
  guards: [
    async ({ page }, use, testInfo) => {
      const externalRequests: string[] = [];
      const pageErrors: string[] = [];

      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        const isLocal =
          LOCAL_HOSTS.has(url.hostname) ||
          url.protocol === 'data:' ||
          url.protocol === 'blob:';
        if (isLocal) return route.continue();
        externalRequests.push(url.href);
        return route.abort('blockedbyclient');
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

/** Encabezado accesible de la app para cada sección. */
export const SECTION_HEADINGS = {
  tuner: 'Endurend Musical Gadgets: Afinador cromático',
  chords: 'Endurend Musical Gadgets: Acordes',
  metronome: 'Endurend Musical Gadgets: Metrónomo',
  tabs: 'Endurend Musical Gadgets: Tablaturas',
} as const;
