// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Spec 042: en el celular el afinador entra en la pantalla sin desplazarse y los ajustes se abren
 * en un panel desde abajo; en escritorio todo sigue igual.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openRoute, test } from './fixtures/test';
import { tunerSettingsButton } from './fixtures/tuner';

/** Alto visible típico de celulares actuales (pantalla menos la barra del navegador). */
const PHONE_VIEWPORTS = [
  { width: 412, height: 915 },
  { width: 412, height: 839 },
  { width: 390, height: 844 },
  { width: 390, height: 760 },
  { width: 360, height: 740 },
] as const;

async function expectFitsWithoutScroll(page: Page): Promise<void> {
  const { docHeight, viewport } = await page.evaluate(() => ({
    docHeight: document.documentElement.scrollHeight,
    viewport: window.innerHeight,
  }));
  expect(docHeight).toBeLessThanOrEqual(viewport);
  const button = page.getByRole('button', { name: 'ACTIVAR AFINADOR' });
  await expect(button).toBeInViewport({ ratio: 1 });
}

const settingsDialog = (page: Page) => page.getByRole('dialog', { name: 'Ajustes del afinador' });

test.describe('Afinador en el celular (Spec 042)', () => {
  test.skip(({ isMobile }) => !isMobile, 'Solo en el celular');

  for (const viewport of PHONE_VIEWPORTS) {
    test(`en ${viewport.width}×${viewport.height} entra sin desplazar, en Automático y en Manual`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openRoute(page, '#/afinador');
      await expectFitsWithoutScroll(page);
      await expect(tunerSettingsButton(page)).toContainText('Automático · A4 440 Hz');

      await tunerSettingsButton(page).click();
      await settingsDialog(page).getByRole('button', { name: 'MANUAL' }).click();
      await settingsDialog(page).getByRole('button', { name: '✕ Cerrar' }).click();
      await expect(settingsDialog(page)).toBeHidden();
      await expect(page.getByRole('group', { name: 'Cuerdas de la afinación' })).toBeVisible();
      await expect(tunerSettingsButton(page)).toContainText('Manual · Guitarra de 6 · Estándar');
      await expectFitsWithoutScroll(page);
    });
  }

  test('en una pantalla muy baja (360×640) el botón se alcanza desplazando y nada se encima', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openRoute(page, '#/afinador');
    const visor = await page.locator('.pedal-screen').boundingBox();
    const settings = await tunerSettingsButton(page).boundingBox();
    expect(visor!.y + visor!.height).toBeLessThanOrEqual(settings!.y);
    const button = page.getByRole('button', { name: 'ACTIVAR AFINADOR' });
    await button.scrollIntoViewIfNeeded();
    // Desplazado al máximo, el borde inferior del botón coincide con el de la pantalla y el redondeo
    // de subpíxeles puede dejar fuera una fracción de píxel.
    await expect(button).toBeInViewport({ ratio: 0.98 });
  });

  test('el panel aplica A4 al instante, se cierra de tres formas y devuelve el foco', async ({ page }) => {
    await openRoute(page, '#/afinador');
    const opener = tunerSettingsButton(page);

    await opener.click();
    const dialog = settingsDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: '✕ Cerrar' })).toBeFocused();
    await dialog.getByRole('button', { name: '432 Hz' }).click();
    await expect(opener).toContainText('A4 432 Hz');

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(opener).toContainText('A4 432 Hz');

    await opener.click();
    await dialog.getByRole('button', { name: '✕ Cerrar' }).click();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(200, 30);
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('«Octavación» cierra el panel y entra al procedimiento', async ({ page }) => {
    await openRoute(page, '#/afinador');
    await tunerSettingsButton(page).click();
    await settingsDialog(page).getByRole('button', { name: 'Octavación' }).click();
    await expect(settingsDialog(page)).toBeHidden();
    await expect(tunerSettingsButton(page)).toContainText('Octavación');
  });
});

test.describe('Afinador en escritorio sin cambios (Spec 042 §2.3)', () => {
  test.skip(({ isMobile }) => isMobile, 'Solo en escritorio');

  test('los ajustes siguen a la vista y no hay botón «⚙ Ajustes»', async ({ page }) => {
    await openRoute(page, '#/afinador');
    await expect(tunerSettingsButton(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'MANUAL' })).toBeVisible();
    await expect(page.getByRole('button', { name: '432 Hz' })).toBeVisible();
    await expect(page.getByText('Curva de afinación')).toBeVisible();
    await expect(page.getByRole('button', { name: 'ACTIVAR AFINADOR' })).toBeInViewport({ ratio: 1 });
    const docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(docHeight).toBeLessThanOrEqual(900);
  });
});
