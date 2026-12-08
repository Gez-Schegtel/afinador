// SPDX-License-Identifier: GPL-3.0-or-later
/** «¿En qué tonalidad estoy?» en la pestaña «Tonalidad» de Acordes (Spec 035). */
import { expect, openRoute, test } from './fixtures/test';

test.describe('Tonalidad a partir de acordes (Spec 035)', () => {
  test('escribir Am F C G, ver A menor primero y abrir el Gimnasio en A eólico', async ({ page }) => {
    await openRoute(page, '#/acordes/tonalidad');
    await expect(page.getByRole('navigation', { name: 'Herramientas de acordes' }).getByRole('link', { name: 'Tonalidad' })).toHaveAttribute('aria-current', 'page');
    await page.getByLabel('Escribí los acordes').fill('Am F C G');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();

    const best = page.getByRole('article').first();
    await expect(best.getByRole('heading')).toHaveText('A menor (relativa de C mayor)');
    await expect(best).toContainText('contiene los 4 acordes');
    await expect(best).toContainText('Am = i');
    await expect(page.getByRole('article').nth(1).getByRole('heading')).toHaveText('C mayor');

    await best.getByRole('button', { name: 'Abrir A menor en el Gimnasio' }).click();
    await expect(page).toHaveURL(/#\/tablaturas\/escalas\?raiz=A&escala=aeolian$/);
    await expect(page.getByRole('combobox', { name: 'Escala / Arpegio' })).toHaveValue('aeolian');
    await expect(page.getByRole('combobox', { name: 'Tonalidad' })).toHaveValue('9');

    // La lista sigue ahí al volver a la pestaña.
    await openRoute(page, '#/acordes/tonalidad');
    await expect(page.getByRole('list', { name: 'Acordes de la lista' }).getByRole('listitem')).toHaveCount(4);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('«Agregar a la lista» desde Identificar suma el acorde a la pestaña Tonalidad', async ({ page }) => {
    await openRoute(page, '#/acordes/identificar');
    for (const label of [/^Cuerda 5, traste 3\b/, /^Cuerda 4, traste 2\b/, /^Cuerda 1, traste 3\b/]) {
      await page.getByRole('button', { name: label }).first().click();
    }
    await page.getByRole('button', { name: 'Agregar a la lista' }).click();
    await expect(page.locator('.identify-key-status')).toContainText('agregado a la lista de Tonalidad');
    await page.getByRole('link', { name: 'Ver la pestaña Tonalidad' }).click();
    await expect(page.getByRole('list', { name: 'Acordes de la lista' }).getByRole('listitem')).toHaveCount(1);
  });
});
