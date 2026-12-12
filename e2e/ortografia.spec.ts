// SPDX-License-Identifier: GPL-3.0-or-later
/** Popups «i» de las Specs 041 y 043: empate de tonalidades, disminuidas y dobles alteraciones. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openRoute, test } from './fixtures/test';

async function expectCleanPage(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    label
  ).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${label}: desplazamiento horizontal`).toBeLessThanOrEqual(0);
}

/** El popup abierto entra entero en la pantalla. */
async function expectBubbleInViewport(page: Page): Promise<void> {
  const box = (await page.locator('.info-tip-bubble').boundingBox())!;
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
}

test.describe('Ortografía enarmónica (Spec 041)', () => {
  test('Tonalidad: «Ebm Abm Bb7» da E♭ menor con su «i», que se abre, se lee y se cierra con Esc', async ({ page }) => {
    await openRoute(page, '#/acordes/tonalidad');
    await page.getByLabel('Escribí los acordes').fill('Ebm Abm Bb7');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();
    const best = page.getByRole('article').first();
    await expect(best.getByRole('heading', { level: 3 })).toHaveText('E♭ menor (relativa de G♭ mayor)');
    const tip = best.getByRole('button', { name: 'Por qué E♭ menor y no D♯ menor' });
    await tip.focus();
    await page.keyboard.press('Enter');
    await expect(tip).toHaveAttribute('aria-expanded', 'true');
    await expect(best.getByRole('status')).toContainText('E♭ menor también se escribe D♯ menor');
    await expectBubbleInViewport(page);
    await expectCleanPage(page, 'Tonalidad con el «i» abierto');
    await page.keyboard.press('Escape');
    await expect(tip).toHaveAttribute('aria-expanded', 'false');
    await expect(tip).toBeFocused();
  });

  test('Gimnasio: la disminuida semitono–tono en E se escribe sin F𝄪 y explica por qué', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas?raiz=E&escala=diminished-hw');
    const tip = page.getByRole('button', { name: /^Cómo se escribe la Disminuida/ });
    await expect(tip).toBeVisible();
    await expect(page.locator('body')).not.toContainText('𝄪');
    await tip.click();
    await expect(page.locator('.info-tip-bubble')).toContainText('Esta escala tiene 8 notas y solo hay 7 letras');
    await expectBubbleInViewport(page);
    await expectCleanPage(page, 'Gimnasio con la disminuida');
  });

  test('Progresiones: tónica G♭ mayor con su «i»', async ({ page }) => {
    await openRoute(page, '#/acordes/progresiones');
    await page.getByLabel('Tónica').selectOption('6');
    const note = page.locator('.prog-key-note');
    await expect(note).toContainText('Tonalidad: G♭ mayor');
    await note.getByRole('button', { name: 'Por qué se escribe así' }).click();
    await expect(note.getByRole('status')).toContainText('G♭ mayor también se escribe F♯ mayor');
    await expectBubbleInViewport(page);
    await expectCleanPage(page, 'Progresiones con el «i» abierto');
  });
});

test.describe('Dobles alteraciones con aviso (Spec 043)', () => {
  test('Tonalidad: la blues de E♭ menor explica B𝄫 y sobre Bb7 sugiere B♭ alterada', async ({ page }) => {
    await openRoute(page, '#/acordes/tonalidad');
    await page.getByLabel('Escribí los acordes').fill('Ebm Abm Bb7');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();
    const tip = page.getByRole('button', { name: 'Cómo se escribe E♭ blues menor' });
    await tip.click();
    await expect(page.locator('.info-tip-bubble')).toHaveText(
      'Esta escala lleva B𝄫, que suena como A. Se escribe así para que cada nota de la escala use su propia letra; en el instrumento se toca igual que A.'
    );
    await expectBubbleInViewport(page);
    await expectCleanPage(page, 'Tonalidad con el «i» de la blues abierto');
    await page.keyboard.press('Escape');
    // En celular hay un selector entre las dos vistas; desde 1100 px se ven las dos a la vez.
    const perChordToggle = page.getByRole('button', { name: 'Acorde por acorde' });
    if (await perChordToggle.isVisible()) await perChordToggle.click();
    await expect(page.getByLabel('Escalas acorde por acorde')).toContainText('B♭ alterada');
    await expect(page.getByLabel('Escalas acorde por acorde')).not.toContainText('A♯ alterada');
  });

  test('Gimnasio: la alterada en F explica su B𝄫', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas?raiz=F&escala=altered');
    const tip = page.getByRole('button', { name: /^Cómo se escribe la / });
    await tip.click();
    await expect(page.locator('.info-tip-bubble')).toContainText('Esta escala lleva B𝄫, que suena como A.');
    await expectBubbleInViewport(page);
    await expectCleanPage(page, 'Gimnasio con la alterada en F');
  });
});
