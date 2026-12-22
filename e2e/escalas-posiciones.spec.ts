// SPDX-License-Identifier: GPL-3.0-or-later
/** Gimnasio de Escalas: varias posiciones a la vez y relativas enlazadas (Spec 049). */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

const scope = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Posiciones', exact: true }).getByRole('button', { name, exact: true });
const toggles = (page: Page) => page.getByRole('group', { name: 'Posiciones elegidas' });
const chosen = (page: Page) => toggles(page).locator('[aria-pressed="true"]');

async function openMinorPentatonic(page: Page): Promise<void> {
  await openRoute(page, '#/tablaturas/escalas');
  await page.getByRole('combobox', { name: 'Escala / Arpegio' }).selectOption('pentatonic-minor');
  await page.getByRole('combobox', { name: 'Tonalidad' }).selectOption('9');
  await page.getByRole('combobox', { name: 'Posición' }).selectOption('3');
}

test.describe('Gimnasio: varias posiciones a la vez (Spec 049)', () => {
  test('elegir desde los botones y desde el mástil, practicar y volver con la selección intacta', async ({ page }) => {
    await openMinorPentatonic(page);
    await scope(page, 'Varias').click();
    await expect(chosen(page)).toHaveText(['3', '4']);

    await toggles(page).getByRole('button', { name: /^Posición 5, trastes/ }).click();
    const hit = page.locator('[data-position-hit="6"]');
    await hit.scrollIntoViewIfNeeded();
    await hit.click();
    await expect(chosen(page)).toHaveText(['3', '4', '5', '6']);
    // El segundo toque la desmarca.
    await hit.click();
    await expect(chosen(page)).toHaveText(['3', '4', '5']);
    // Y no le queda el recuadro de foco, que es solo para el teclado.
    const band = page.locator('[data-position-band="6"]');
    await expect(band).toBeFocused();
    await expect(band).toHaveCSS('outline-style', 'none');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(band).toBeFocused();
    await expect(band).not.toHaveCSS('outline-style', 'none');
    await hit.click();

    await expect(page.locator('.neck-nav-summary')).toHaveText('Posiciones 3, 4, 5 y 6 · trastes 5–15');
    await expect(page.getByRole('combobox', { name: 'Cómo unirlas' })).toHaveValue('relatives');
    await expect(page.getByText(/80 notas · 0:29 a 100 BPM/)).toBeVisible();

    await page.getByRole('button', { name: 'Practicar ahora' }).click();
    await expect(page.getByRole('region', { name: /^Partitura: Pentatónica Menor en A/ })).toBeVisible();
    await waitForScoreDrawn(page);

    await page
      .getByRole('navigation', { name: 'Herramientas de tablaturas' })
      .getByRole('link', { name: 'Escalas' })
      .click();
    await expect(chosen(page)).toHaveText(['3', '4', '5', '6']);
    await expect(page.getByRole('combobox', { name: 'Cómo unirlas' })).toHaveValue('relatives');
  });

  test('los botones miden 44 × 44 px o más, entran en la pantalla y axe no encuentra violaciones', async ({ page }) => {
    await openMinorPentatonic(page);
    for (const option of ['Varias', 'Todo el mástil'] as const) {
      await scope(page, option).click();
      const buttons = [
        ...(await page.getByRole('group', { name: 'Posiciones', exact: true }).getByRole('button').all()),
        ...(option === 'Varias' ? await toggles(page).getByRole('button').all() : []),
      ];
      expect(buttons.length).toBeGreaterThanOrEqual(option === 'Varias' ? 10 : 3);
      for (const b of buttons) {
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height), await b.innerText()).toBeGreaterThanOrEqual(44);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);
      const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    }
  });
});
