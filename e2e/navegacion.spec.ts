// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, SECTION_HEADINGS, test } from './fixtures/test';

test.describe('Navegación entre secciones (Spec 006)', () => {
  test('las cuatro secciones cargan desde la barra de navegación', async ({ page }) => {
    await openRoute(page, '#/afinador');
    const nav = page.getByRole('navigation', { name: 'Secciones' });
    const steps = [
      ['Acordes', SECTION_HEADINGS.chords],
      ['Metrónomo', SECTION_HEADINGS.metronome],
      ['Tablaturas', SECTION_HEADINGS.tabs],
      ['Afinador', SECTION_HEADINGS.tuner],
    ] as const;
    for (const [link, heading] of steps) {
      await nav.getByRole('link', { name: link }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expect(nav.getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.section-loading')).toHaveCount(0);
    }
  });

  test('cada sección abre desde su ruta con hash', async ({ page }) => {
    const routes = [
      ['#/afinador', SECTION_HEADINGS.tuner],
      ['#/acordes/diccionario', SECTION_HEADINGS.chords],
      ['#/acordes/identificar', SECTION_HEADINGS.chords],
      ['#/metronomo', SECTION_HEADINGS.metronome],
      ['#/tablaturas', SECTION_HEADINGS.tabs],
      ['#/tablaturas/escalas', SECTION_HEADINGS.tabs],
    ] as const;
    for (const [hash, heading] of routes) {
      await openRoute(page, hash);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    }
  });

  test('«Atrás» del navegador vuelve a la sección anterior', async ({ page }) => {
    await openRoute(page, '#/afinador');
    const nav = page.getByRole('navigation', { name: 'Secciones' });
    await nav.getByRole('link', { name: 'Metrónomo' }).click();
    await nav.getByRole('link', { name: 'Acordes' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.chords);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.metronome);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.tuner);
  });

  test('una ruta desconocida abre el Afinador', async ({ page }) => {
    await openRoute(page, '#/no-existe/para-nada');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.tuner);
  });

  test('la página no se desborda a lo ancho en ninguna sección', async ({ page }) => {
    for (const hash of ['#/afinador', '#/acordes/diccionario', '#/metronomo', '#/tablaturas']) {
      await openRoute(page, hash);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow, `desborde horizontal en ${hash}`).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('Guardas de Spec 028 §2.4', () => {
  test('un pedido a otro servidor se bloquea y se registra', async ({ page, guards }) => {
    await openRoute(page, '#/afinador');
    await page.evaluate(() => fetch('https://example.com/').catch(() => undefined));
    expect(guards.externalRequests).toEqual(['https://example.com/']);
    // Prueba de control: la falla fue provocada a propósito.
    guards.reset();
  });

  test('un console.error se registra', async ({ page, guards }) => {
    await openRoute(page, '#/afinador');
    await page.evaluate(() => console.error('error de control'));
    await expect.poll(() => guards.pageErrors).toEqual(['console.error: error de control']);
    guards.reset();
  });
});
