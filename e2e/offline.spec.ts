// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, SECTION_HEADINGS, test } from './fixtures/test';

// Este recorrido necesita el Service Worker de la PWA (bloqueado en el resto).
test.use({ serviceWorkers: 'allow' });

test('sin conexión, la app recarga y el afinador y el metrónomo funcionan', async ({
  page,
  context,
  guards,
}) => {
  await openRoute(page, '#/afinador');
  // Esperar a que el Service Worker termine de precachear; la siguiente carga ya queda controlada
  // por él (no depende de `clientsClaim`).
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  await guards.watchRequestsWithoutRoute();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.tuner);

  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Metrónomo' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.metronome);
  await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
  await expect(page.getByRole('button', { name: 'DETENER METRÓNOMO' })).toBeVisible();
  await page.getByRole('button', { name: 'DETENER METRÓNOMO' }).click();

  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Acordes' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.chords);
  await context.setOffline(false);
});
