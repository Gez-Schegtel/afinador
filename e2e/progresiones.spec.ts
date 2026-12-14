// SPDX-License-Identifier: GPL-3.0-or-later
/** Progresiones para acompañar en la pestaña «Progresiones» de Acordes (Spec 036). */
import { expect, openRoute, test } from './fixtures/test';

test.describe('Progresiones para acompañar (Spec 036)', () => {
  test('carga la plantilla por defecto y Reproducir/Detener enciende y apaga el LED del metrónomo', async ({
    page,
  }) => {
    await openRoute(page, '#/acordes/progresiones');
    const tabs = page.getByRole('navigation', { name: 'Herramientas de acordes' });
    await expect(tabs.getByRole('link', { name: 'Progresiones' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Progresiones' })).toBeInViewport({ ratio: 1 });

    const chips = page.getByRole('list', { name: 'Acordes de la progresión' }).getByRole('button');
    await expect(chips).toHaveCount(4);
    await expect(page.locator('.prog-chip-symbol')).toHaveText(['C · I', 'G · V', 'Am · vi', 'F · IV']);

    const led = page.locator('.section-nav .metronome-beat-led');
    await expect(led).toHaveCount(0);
    const play = page.getByRole('button', { name: 'Reproducir' });
    await expect(play).toBeInViewport();
    await play.click();
    await expect(led).toBeVisible();
    await expect(page.getByRole('button', { name: 'Detener' }).first()).toBeVisible();
    // Al empezar el primer compás se resalta la ficha que suena y el contador.
    await expect(page.locator('.prog-chip.is-playing')).toHaveCount(1);
    await expect(page.locator('.prog-transport-bar')).toContainText(/^Compás \d\/4 · Sigue: /);

    await page.getByRole('group', { name: 'Reproducción de la progresión' }).getByRole('button', { name: 'Detener' }).click();
    await expect(led).toHaveCount(0);
    await expect(page.locator('.prog-chip.is-playing')).toHaveCount(0);

    // Transponer y capo
    await page.getByLabel('Transponer').selectOption('2');
    await expect(page.locator('.prog-chip-symbol').first()).toHaveText('D · I');
    await page.getByLabel('Capo').selectOption('2');
    await expect(page.locator('.prog-chip-shape').first()).toHaveText('con capo 2: C');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('permite desactivar el clic del metrónomo en Progresiones y guarda la preferencia (Spec 036 §7)', async ({
    page,
    isMobile,
  }) => {
    await openRoute(page, '#/acordes/progresiones');
    const toggle = page.getByRole('checkbox', { name: 'Clic del metrónomo' });
    await expect(toggle).toBeChecked();

    if (isMobile) {
      const label = page.locator('label.toggle-row', { hasText: 'Clic del metrónomo' });
      const box = await label.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    await toggle.uncheck();
    await expect(toggle).not.toBeChecked();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Clic del metrónomo' })).not.toBeChecked();

    const led = page.locator('.section-nav .metronome-beat-led');
    await page.getByRole('button', { name: 'Reproducir' }).click();
    await expect(led).toBeVisible();
    await expect(page.locator('.prog-chip.is-playing')).toHaveCount(1);
    await expect(page.locator('.prog-transport-bar')).toContainText(/^Compás \d\/4 · Sigue: /);

    await page.getByRole('group', { name: 'Reproducción de la progresión' }).getByRole('button', { name: 'Detener' }).click();
    await expect(led).toHaveCount(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
