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

  test('escalas para improvisar: Am Dm E7 Am suma la armónica y abre E frigio dominante desde la fila del E7 (Spec 040)', async ({ page }) => {
    await openRoute(page, '#/acordes/tonalidad');
    await page.getByLabel('Escribí los acordes').fill('Am Dm E7 Am');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();

    await expect(page.getByRole('heading', { name: 'Escalas para improvisar en A menor' })).toBeVisible();
    const progression = page.getByRole('list', { name: 'Escalas para toda la progresión' });
    await expect(progression.getByRole('heading', { name: 'A menor armónica (para el E7)' })).toBeVisible();

    // En celular hay un selector de vista; en escritorio, las dos columnas a la vez.
    const perChordToggle = page.getByRole('button', { name: 'Acorde por acorde' });
    if (await perChordToggle.isVisible()) {
      await perChordToggle.click();
      await expect(perChordToggle).toHaveAttribute('aria-pressed', 'true');
    }
    const e7Row = page
      .getByRole('list', { name: 'Escalas acorde por acorde' })
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: /^E7 → E frigio dominante/ }) });
    await expect(e7Row).toContainText('Quinto modo de A menor armónica');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await e7Row.getByRole('button', { name: 'Abrir E frigio dominante en el Gimnasio' }).click();
    await expect(page).toHaveURL(/#\/tablaturas\/escalas\?raiz=E&escala=phrygian-dominant$/);
    await expect(page.getByRole('combobox', { name: 'Escala / Arpegio' })).toHaveValue('phrygian-dominant');
    await expect(page.getByRole('combobox', { name: 'Tonalidad' })).toHaveValue('4');
  });

  test('permite armar acordes alterados desde el constructor y cargar cifrados de jazz (Spec 045)', async ({
    page,
    isMobile,
  }) => {
    await openRoute(page, '#/acordes/tonalidad');
    const builder = page.getByRole('group', { name: 'Armar un acorde' });
    await builder.getByLabel('Raíz').selectOption({ label: 'A' });
    await builder.getByLabel('Tipo').selectOption('maj7');
    const sharp11 = builder.getByRole('button', { name: /♯11/ });
    await sharp11.click();
    await expect(sharp11).toHaveAttribute('aria-pressed', 'true');
    await expect(builder.locator('.key-builder-symbol')).toHaveText('Amaj7(♯11)');

    const addBuilt = builder.getByRole('button', { name: 'Agregar acorde' });
    if (isMobile) {
      for (const el of [sharp11, addBuilt]) {
        const box = await el.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
    }
    await addBuilt.click();

    await page.getByLabel('Escribí los acordes').fill('G#- Bb7/F C7(b9,b13)');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();

    const list = page.getByRole('list', { name: 'Acordes de la lista' }).locator('.key-chip-symbol');
    await expect(list).toHaveText(['Amaj7(♯11)', 'G#-', 'Bb7/F', 'C7(b9,b13)']);

    await page.reload();
    await expect(page.getByRole('list', { name: 'Acordes de la lista' }).locator('.key-chip-symbol')).toHaveText([
      'Amaj7(♯11)',
      'G#-',
      'Bb7/F',
      'C7(b9,b13)',
    ]);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

