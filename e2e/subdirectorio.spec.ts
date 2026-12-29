// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Build de GitHub Pages (`VITE_BASE_PATH=/endurend-guitar-toolkit/`, `GEMINI.md` §3.3): todo activo debe pedirse
 * dentro de `/endurend-guitar-toolkit/` y ninguno puede devolver un error.
 */
import { expect, openRoute, SECTION_HEADINGS, test } from './fixtures/test';

test('las cuatro secciones cargan en /endurend-guitar-toolkit/ sin activos rotos', async ({ page }) => {
  const broken: string[] = [];
  const outside: string[] = [];
  page.on('response', (res) => {
    if (res.status() >= 400) broken.push(`${res.status()} ${res.url()}`);
  });
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.hostname === 'localhost' && !url.pathname.startsWith('/endurend-guitar-toolkit/')) {
      outside.push(url.pathname);
    }
  });

  const routes = [
    ['#/afinador', SECTION_HEADINGS.tuner],
    ['#/acordes/diccionario', SECTION_HEADINGS.chords],
    ['#/metronomo', SECTION_HEADINGS.metronome],
    ['#/tablaturas', SECTION_HEADINGS.tabs],
    ['#/tablaturas/escalas', SECTION_HEADINGS.tabs],
  ] as const;
  for (const [hash, heading] of routes) {
    await openRoute(page, hash);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }

  // Abrir un ejemplo carga alphaTab, la fuente Bravura y el SoundFont desde `public/`.
  await openRoute(page, '#/tablaturas');
  await page.getByRole('button', { name: 'Practicar' }).first().click();
  await expect(page.getByRole('region', { name: /^Partitura:/ })).toBeVisible();
  await page.getByRole('button', { name: '▶ Reproducir' }).click();
  await page.waitForTimeout(1500);

  expect(broken, 'activos con error').toEqual([]);
  expect(outside, 'pedidos fuera de /endurend-guitar-toolkit/').toEqual([]);
});
