// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Capturas por sección y tamaño para la revisión visual de `GEMINI.md` §5 (Spec 028 §2.6).
 * Quedan en `test-results/` (ignorado por git); no se comparan píxel a píxel.
 */
import type { Page } from '@playwright/test';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';

async function capture(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test('capturas de cada sección', async ({ page }) => {
  for (const [hash, name] of [
    ['#/afinador', 'afinador'],
    ['#/acordes/diccionario', 'acordes-diccionario'],
    ['#/acordes/identificar', 'acordes-identificar'],
    ['#/metronomo', 'metronomo'],
    ['#/tablaturas', 'tablaturas-biblioteca'],
    ['#/tablaturas/escalas', 'tablaturas-escalas'],
  ] as const) {
    await openRoute(page, hash);
    await capture(page, name);
  }
});

test('capturas de práctica con diapasón en vivo y del metrónomo fuera de su sección', async ({
  page,
}) => {
  await openRoute(page, '#/metronomo');
  await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tablaturas' }).click();
  await page.getByRole('button', { name: 'Practicar' }).nth(2).click();
  await expect(page.getByRole('region', { name: /^Partitura:/ })).toBeVisible();
  await waitForScoreDrawn(page);
  await page.getByRole('button', { name: 'Diapasón en vivo' }).click();
  await expect(page.locator('.live-instrument-box')).toBeVisible();
  await page.locator('.live-instrument-box').scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('practica-diapason-en-vivo.png') });
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, 'metronomo-fuera-de-su-seccion');
  await page.getByRole('region', { name: 'Metrónomo en marcha' }).getByRole('button', { name: 'Detener' }).click();
});
