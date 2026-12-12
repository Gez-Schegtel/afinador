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
  // La parte de partitura se prueba en `usePracticeTracking.test.tsx` con eventos de alphaTab: acá
  // dependía de que el sintetizador del navegador sonara de verdad, y bajo carga a veces pasaba solo a
  // «En pausa» (falló 1 de cada 10–15 corridas en paralelo sin que el registro tuviera la culpa).
  test('70 s de metrónomo dan «Hoy: 1 min», también después de recargar', async ({ page }) => {
    await page.clock.install();
    await openRoute(page, '#/metronomo');
    await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
    await expect(page.getByRole('button', { name: 'DETENER METRÓNOMO' })).toBeVisible();
    await page.clock.fastForward(70_000);
    await page.getByRole('button', { name: 'DETENER METRÓNOMO' }).click();

    await openPracticeLog(page);
    const summary = page.locator('.practice-summary');
    const today = page.locator('.practice-table tbody tr').first();
    await expect(today.locator('td')).toHaveText(['0 min', '1 min', '0 min', '1 min']);
    await expect(summary).toHaveText(/^Hoy: 1 min · Esta semana: 1 min · Racha: 1 día seguido$/);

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
