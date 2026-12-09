// SPDX-License-Identifier: GPL-3.0-or-later
/** Entrenamiento auditivo en la pestaña «Oído» de Acordes (Spec 034). */
import { expect, openRoute, test } from './fixtures/test';

test.describe('Entrenamiento auditivo (Spec 034)', () => {
  test('escuchar una pregunta de intervalos y responderla hasta acertar', async ({ page }) => {
    await openRoute(page, '#/acordes/oido');
    const nav = page.getByRole('navigation', { name: 'Herramientas de acordes' });
    await expect(nav.getByRole('link', { name: 'Oído' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link')).toHaveText(['Diccionario', 'Identificar', 'Oído', 'Tonalidad', 'Progresiones']);

    await page.getByRole('button', { name: 'Escuchar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Repetir' })).toBeVisible();
    const options = page.getByRole('list', { name: 'Opciones' }).getByRole('button');
    await expect(options).toHaveText(['3ª menor', '3ª mayor']);

    // Se prueba la primera opción; si falla, queda marcada con ✗ y la otra es la correcta.
    await options.nth(0).click();
    const result = page.locator('.ear-result');
    if (!(await result.isVisible())) {
      await expect(options.nth(0)).toContainText('✗');
      await options.nth(1).click();
    }
    await expect(result).toContainText(/^✓ 3ª (menor|mayor) · /);
    await expect(page.locator('.ear-score-main')).toHaveText(/^Aciertos: [01] de 1 · Racha: [01]$/);

    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.locator('.ear-result')).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Ninguna pestaña corta su texto; si no entran todas, la barra se desplaza y la activa se ve.
    const tabsFit = await nav
      .getByRole('link')
      .evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth));
    expect(tabsFit).toBe(true);
    await expect(nav.getByRole('link', { name: 'Oído' })).toBeInViewport({ ratio: 1 });
  });
});
