// SPDX-License-Identifier: GPL-3.0-or-later
/** Registro de práctica local, vista «Mi práctica» de la Biblioteca (Spec 037). */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openRoute, test } from './fixtures/test';

async function openPracticeLog(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tablaturas' }).click();
  await page.getByRole('tab', { name: 'Mi práctica' }).click();
  await expect(page.getByRole('heading', { name: 'Mi práctica' })).toBeVisible();
}

test.describe('Registro de práctica (Spec 037)', () => {
  test('40 s de partitura y 40 s de metrónomo dan «Hoy: 1 min», también después de recargar', async ({ page }) => {
    test.setTimeout(90_000);
    await page.clock.install({ time: new Date(2026, 11, 9, 10, 0, 0) });

    await openRoute(page, '#/metronomo');
    await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
    await expect(page.getByRole('button', { name: 'DETENER METRÓNOMO' })).toBeVisible();
    await page.clock.fastForward(40_000);
    await page.getByRole('button', { name: 'DETENER METRÓNOMO' }).click();

    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tablaturas' }).click();
    await page.getByRole('button', { name: 'Practicar' }).first().click();
    // `api.play()` no arranca hasta que el sintetizador cargó el banco de sonidos: se reintenta.
    await expect(async () => {
      const play = page.getByRole('button', { name: '▶ Reproducir' });
      if (await play.isVisible()) await play.click();
      await expect(page.getByRole('button', { name: '⏸ Pausar' })).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 30_000 });
    await page.clock.fastForward(40_000);
    // La partitura (6 compases) puede terminar sola durante el salto del reloj.
    const pause = page.getByRole('button', { name: '⏸ Pausar' });
    if (await pause.isVisible()) await pause.click();
    await expect(page.getByRole('button', { name: '▶ Reproducir' })).toBeVisible();

    await openPracticeLog(page);
    const summary = page.locator('.practice-summary');
    await expect(summary).toHaveText(/^Hoy: 1 min · Esta semana: 1 min · Racha: 1 día seguido$/);
    const today = page.locator('.practice-table tbody tr').first();
    await expect(today.locator('td')).toHaveText(['menos de 1 min', 'menos de 1 min', '0 min', '1 min']);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await openPracticeLog(page);
    await expect(summary).toHaveText(/^Hoy: 1 min · /);

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
