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

  test('en escritorio el fondo exterior es continuo y oscuro en secciones altas (U1)', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'solo escritorio (>= 900 px)');
    await openRoute(page, '#/tablaturas');
    await expect(page.getByRole('tab', { name: /^Fábrica \([1-9]\d*\)$/ })).toBeVisible();
    const styles = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const html = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      return {
        htmlBg: html.backgroundColor,
        htmlImg: html.backgroundImage,
        bodyBg: body.backgroundColor,
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
      };
    });
    expect(styles.scrollHeight).toBeGreaterThan(styles.innerHeight);
    expect(styles.htmlBg).toBe('rgb(26, 11, 31)');
    expect(styles.htmlImg).toContain('radial-gradient');
    expect(styles.bodyBg).toBe('rgba(0, 0, 0, 0)');
  });
});

test.describe('Guardas de Spec 028 §2.4', () => {
  // Prueban la guarda de las pruebas, no la app: alcanza con un navegador.
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'una sola vez');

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
