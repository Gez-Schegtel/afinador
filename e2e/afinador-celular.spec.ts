// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Spec 042: en el celular el afinador entra en la pantalla sin desplazarse y los ajustes se abren
 * en un panel desde abajo; en escritorio todo sigue igual.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openRoute, test } from './fixtures/test';
import { tunerSettingsButton } from './fixtures/tuner';

/**
 * Alto visible en celulares reales: la pantalla menos la barra de estado, la de direcciones de Chrome y
 * la de navegación de Android (100–150 px). 412×790 es el del celular del usuario (captura del
 * 12/12/2026); 360×600 es un celular chico con la barra de Chrome a la vista: ahí entra en Cuerdas (el modo de inicio, Spec 044),
 * pero la fila de cuerdas del modo Manual no (se llega al botón desplazando, sin que nada se encime).
 */
const PHONE_VIEWPORTS = [
  { width: 412, height: 915, manualFits: true },
  { width: 412, height: 790, manualFits: true },
  { width: 390, height: 760, manualFits: true },
  { width: 393, height: 740, manualFits: true },
  { width: 360, height: 670, manualFits: true },
  { width: 360, height: 600, manualFits: false },
] as const;

/** Sin entrar, el visor no pisa los ajustes y el botón se alcanza desplazando. */
async function expectReachableByScroll(page: Page): Promise<void> {
  const visor = await page.locator('.pedal-screen').boundingBox();
  const settings = await tunerSettingsButton(page).boundingBox();
  expect(visor!.y + visor!.height).toBeLessThanOrEqual(settings!.y);
  const button = page.getByRole('button', { name: 'ACTIVAR AFINADOR' });
  await button.scrollIntoViewIfNeeded();
  // Desplazado al máximo, el borde inferior del botón coincide con el de la pantalla y el redondeo
  // de subpíxeles puede dejar fuera una fracción de píxel.
  await expect(button).toBeInViewport({ ratio: 0.98 });
}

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
    test(`en ${viewport.width}×${viewport.height} entra sin desplazar en Cuerdas${
      viewport.manualFits ? ' y en Manual' : ''
    }`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openRoute(page, '#/afinador');
      await expectFitsWithoutScroll(page);
      await expect(tunerSettingsButton(page)).toContainText('Cuerdas · Guitarra de 6 · Estándar · A4 440 Hz');

      await tunerSettingsButton(page).click();
      await settingsDialog(page).getByRole('button', { name: 'MANUAL' }).click();
      await settingsDialog(page).getByRole('button', { name: '✕ Cerrar' }).click();
      await expect(settingsDialog(page)).toBeHidden();
      await expect(page.getByRole('group', { name: 'Cuerdas de la afinación' })).toBeVisible();
      await expect(tunerSettingsButton(page)).toContainText('Manual · Guitarra de 6 · Estándar');
      await (viewport.manualFits ? expectFitsWithoutScroll(page) : expectReachableByScroll(page));
    });
  }

  test('con la «Curva de afinación» encendida, la curva va debajo del botón y el indicador no se achica', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('afinador_stability_graph', '1'));
    await page.setViewportSize({ width: 412, height: 790 });
    await openRoute(page, '#/afinador');
    const button = page.getByRole('button', { name: 'ACTIVAR AFINADOR' });
    await expect(button).toBeInViewport({ ratio: 1 });
    const curve = page.locator('.stability-card');
    await expect(curve).toBeVisible();
    const buttonBox = (await button.boundingBox())!;
    const curveBox = (await curve.boundingBox())!;
    expect(curveBox.y).toBeGreaterThan(buttonBox.y + buttonBox.height);
    // El arco crece igual que sin la curva (captura del 12/12/2026: quedaba en el mínimo y apiñado).
    const arc = (await page.locator('.arc-window').boundingBox())!;
    expect(arc.height).toBeGreaterThanOrEqual(200);
    await curve.scrollIntoViewIfNeeded();
    await expect(curve).toBeInViewport({ ratio: 1 });
  });

  test('en 360 de ancho las cuatro secciones van en una sola fila', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 670 });
    await openRoute(page, '#/afinador');
    const links = page.getByRole('navigation', { name: 'Secciones' }).getByRole('link');
    await expect(links).toHaveCount(4);
    const tops = await links.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    for (const box of await links.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('en una pantalla muy baja (360×540) el botón se alcanza desplazando y nada se encima', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 540 });
    await openRoute(page, '#/afinador');
    await expectReachableByScroll(page);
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
