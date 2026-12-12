// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Motor de partituras (alphaTab) por dentro: dibuja en su *worker*, suena por su *AudioWorklet*,
 * funciona sin conexión después de la primera visita y su núcleo se descarga una sola vez
 * (auditoría X4: antes iba copiado entero en el fragmento de Tablaturas, en el *worker* y en el
 * *worklet*).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Page, Response } from '@playwright/test';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';

const EXAMPLE = 'Escala de Blues de E Menor';

async function openExample(page: Page): Promise<void> {
  await openRoute(page, '#/tablaturas');
  const card = page
    .getByText(EXAMPLE, { exact: true })
    .locator('xpath=ancestor::*[.//button[normalize-space()="Practicar"]][1]');
  await card.getByRole('button', { name: 'Practicar' }).click();
  await expect(page.getByRole('region', { name: new RegExp(`^Partitura: ${EXAMPLE}`) })).toBeVisible();
  await waitForScoreDrawn(page);
}

/** Registra el tamaño de cada JavaScript que se descarga (también los del *worker* y el *worklet*). */
function recordScripts(page: Page): { scripts: Array<{ url: string; bytes: number }>; settled: () => Promise<void> } {
  const scripts: Array<{ url: string; bytes: number }> = [];
  const pending: Array<Promise<void>> = [];
  page.context().on('response', (response: Response) => {
    const url = response.url();
    if (!/\.m?js$/.test(new URL(url).pathname)) return;
    pending.push(
      response
        .body()
        .then((body) => {
          scripts.push({ url, bytes: body.length });
        })
        .catch(() => undefined)
    );
  });
  return { scripts, settled: async () => void (await Promise.all(pending)) };
}

/** Reproduce y espera que el contador de tiempo avance: el sintetizador del *worklet* está andando. */
async function expectPlaybackAdvances(page: Page): Promise<void> {
  const play = page.getByRole('button', { name: '▶ Reproducir' });
  await expect(play).toBeEnabled({ timeout: 20_000 });
  await play.click();
  await expect(page.locator('.practice-time-counter')).not.toContainText('00:00 /', { timeout: 15_000 });
  await page.keyboard.press('Space');
}

test.describe('Motor de partituras', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'Una vez, en Chromium');

  test('el núcleo del motor va en dos archivos: el de Tablaturas y uno compartido por el worker y el worklet', () => {
    // Antes eran tres: Vite copiaba el núcleo entero en el worker y en el worklet. El navegador de
    // prueba no informa lo que descarga el worklet, así que se cuenta en el build que sirve el e2e.
    const root = path.resolve(import.meta.dirname, '..', 'dist-e2e', 'root');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    const copies = walk(root)
      .filter((file) => /\.m?js$/.test(file) && fs.statSync(file).size > 1_000_000)
      .filter((file) => /registerProcessor\(\s*["'`]alphatab["'`]/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(root, file));
    expect(copies, 'archivos con el núcleo de alphaTab').toHaveLength(2);
    expect(copies.some((file) => /^alphatab\/js-[0-9a-f]+\/alphaTab\.core\.min\.mjs$/.test(file))).toBe(true);
  });

  test('dibuja y suena por su AudioWorklet, y bajan menos de 3,6 MB de JavaScript', async ({ page }) => {
    // Anota cada AudioWorkletNode creado: si el worklet no cargara, el constructor fallaría.
    await page.addInitScript(() => {
      const Original = window.AudioWorkletNode;
      const created: string[] = [];
      (window as unknown as { __worklets: string[] }).__worklets = created;
      window.AudioWorkletNode = class extends Original {
        constructor(context: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
          super(context, name, options);
          created.push(name);
        }
      };
    });
    const { scripts, settled } = recordScripts(page);
    await openExample(page);
    await expectPlaybackAdvances(page);
    expect(await page.evaluate(() => (window as unknown as { __worklets: string[] }).__worklets)).toContain('alphatab');
    await settled();

    // Los dos workers de alphaTab (dibujo y sintetizador) piden el mismo archivo: cuenta una vez.
    const unique = new Map(scripts.map((s) => [new URL(s.url).pathname, s.bytes]));
    const total = [...unique.values()].reduce((sum, bytes) => sum + bytes, 0);
    expect(total, 'bytes de JavaScript para abrir y reproducir una partitura').toBeLessThan(3_600_000);
  });

  test('el metrónomo, que guarda el registro de práctica, no descarga el motor de partituras', async ({ page }) => {
    const { scripts, settled } = recordScripts(page);
    await openRoute(page, '#/metronomo');
    await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
    // El registro abre la base local al empezar a sonar.
    await expect
      .poll(() => page.evaluate(async () => (await indexedDB.databases()).length), { timeout: 10_000 })
      .toBeGreaterThan(0);
    await page.getByRole('button', { name: 'DETENER METRÓNOMO' }).click();
    await settled();
    const big = scripts.filter((s) => s.bytes > 1_000_000).map((s) => new URL(s.url).pathname);
    expect(big, 'archivos de más de 1 MB').toEqual([]);
  });
});

test.describe('Motor de partituras sin conexión', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'Una vez, en Chromium');
  test.use({ serviceWorkers: 'allow' });

  test('después de abrir Tablaturas una vez, sin conexión las partituras se dibujan y suenan', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    await openRoute(page, '#/afinador');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

    // Abrir la sección guarda en la caché su fragmento, el núcleo de alphaTab con su worker y su
    // worklet, el SoundFont y la fuente (`warmTabsOfflineCache`). Hay que esperar a los seis: el
    // fragmento de Tablaturas (~1,7 MB) suele ser el último en terminar de guardarse.
    await openRoute(page, '#/tablaturas');
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const cache = await caches.open('endurend-tabs');
            return (await cache.keys()).map((r) => new URL(r.url).pathname);
          }),
        { timeout: 30_000 }
      )
      .toEqual(
        expect.arrayContaining([
          expect.stringMatching(/\/assets\/TabsSection-[^/]+\.js$/),
          expect.stringMatching(/\/alphaTab\.core\.min\.mjs$/),
          expect.stringMatching(/\/alphaTab\.worker\.min\.mjs$/),
          expect.stringMatching(/\/alphaTab\.worklet\.min\.mjs$/),
          expect.stringMatching(/\/sonivox\.sf2$/),
          expect.stringMatching(/\/Bravura\.woff2$/),
        ])
      );

    await context.setOffline(true);
    await page.reload();
    await openExample(page);
    await expectPlaybackAdvances(page);
    await context.setOffline(false);
  });
});
