// SPDX-License-Identifier: GPL-3.0-or-later
import type { Page } from '@playwright/test';
import { expect, openRoute, SECTION_HEADINGS, test } from './fixtures/test';

const miniBar = (page: Page) => page.getByRole('region', { name: 'Metrónomo en marcha' });
const navMetronome = (page: Page) =>
  page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: /^Metrónomo/ });

async function startMetronome(page: Page): Promise<void> {
  await openRoute(page, '#/metronomo');
  await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
  await expect(page.getByRole('button', { name: 'DETENER METRÓNOMO' })).toBeVisible();
}

test.describe('Metrónomo (Specs 004 y 017)', () => {
  test('tempo, compás, subdivisión y sonido', async ({ page }) => {
    await openRoute(page, '#/metronomo');
    const bpm = page.getByRole('spinbutton', { name: 'Tempo en BPM' });
    const start = Number(await bpm.inputValue());
    await page.getByRole('button', { name: 'Subir 5 BPM' }).click();
    await page.getByRole('button', { name: 'Subir 1 BPM' }).click();
    await expect(bpm).toHaveValue(String(start + 6));
    await page.getByRole('button', { name: 'Bajar 1 BPM' }).click();
    await expect(bpm).toHaveValue(String(start + 5));

    await page.getByRole('button', { name: '7/8' }).click();
    await expect(page.getByRole('group', { name: 'Pulsos del compás 7/8' })).toBeVisible();
    await page.getByRole('button', { name: '3/4' }).click();
    await expect(page.getByRole('group', { name: 'Pulsos del compás 3/4' })).toBeVisible();

    await page.getByRole('button', { name: 'Tresillos' }).click();
    await expect(page.getByRole('button', { name: 'Tresillos' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByRole('button', { name: 'Madera' }).click();
    await expect(page.getByRole('button', { name: 'Madera' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Acento: el pulso 2 rota de normal a otro estado.
    await page.getByRole('button', { name: 'Pulso 2: normal' }).click();
    await expect(page.getByRole('button', { name: 'Restablecer acentos' })).toBeEnabled();
  });

  test('en celular «Seisillos» no se estira a ancho completo y mantiene área táctil >= 44×44 px (U2)', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'solo celular (< 900 px)');
    await openRoute(page, '#/metronomo');
    const group = page.getByRole('group', { name: 'Subdivisión' });
    const seisillos = group.getByRole('button', { name: 'Seisillos' });
    const groupBox = await group.boundingBox();
    const seisillosBox = await seisillos.boundingBox();
    expect(groupBox).not.toBeNull();
    expect(seisillosBox).not.toBeNull();
    expect(seisillosBox!.width).toBeGreaterThanOrEqual(44);
    expect(seisillosBox!.height).toBeGreaterThanOrEqual(44);
    expect(seisillosBox!.width).toBeLessThan(groupBox!.width * 0.6);
  });

  test('tap tempo fija un BPM aproximado', async ({ page }) => {
    await openRoute(page, '#/metronomo');
    const tap = page.getByRole('button', { name: 'Tap', exact: true });
    for (let i = 0; i < 5; i++) {
      await tap.click();
      await page.waitForTimeout(500);
    }
    const bpm = Number(await page.getByRole('spinbutton', { name: 'Tempo en BPM' }).inputValue());
    expect(bpm).toBeGreaterThanOrEqual(80);
    expect(bpm).toBeLessThanOrEqual(130);
  });

  test('iniciar y detener', async ({ page }) => {
    await startMetronome(page);
    await page.getByRole('button', { name: 'DETENER METRÓNOMO' }).click();
    await expect(page.getByRole('button', { name: 'INICIAR METRÓNOMO' })).toBeVisible();
  });
});

test.describe('Metrónomo fuera de su sección (Spec 027)', () => {
  test('sigue sonando, se ve en la navegación y la barra lo detiene', async ({ page }) => {
    await startMetronome(page);
    const bpm = await page.getByRole('spinbutton', { name: 'Tempo en BPM' }).inputValue();
    await expect(navMetronome(page)).toHaveAccessibleName(`Metrónomo (sonando a ${bpm} BPM)`);
    // Dentro de su sección no hay barra mínima.
    await expect(miniBar(page)).toHaveCount(0);

    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Acordes' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.chords);
    await expect(miniBar(page)).toContainText(`Metrónomo · ${bpm} BPM · 4/4`);

    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tablaturas' }).click();
    await expect(miniBar(page)).toBeVisible();

    await miniBar(page).getByRole('button', { name: 'Detener' }).click();
    await expect(miniBar(page)).toHaveCount(0);
    await expect(navMetronome(page)).toHaveAccessibleName('Metrónomo');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.tabs);
  });

  test('el enlace de la barra vuelve a la sección Metrónomo', async ({ page }) => {
    await startMetronome(page);
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Acordes' }).click();
    await miniBar(page).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTION_HEADINGS.metronome);
    await expect(page.getByRole('button', { name: 'DETENER METRÓNOMO' })).toBeVisible();
    await page.getByRole('button', { name: 'DETENER METRÓNOMO' }).click();
  });

  test('activar el micrófono del afinador detiene el metrónomo y avisa', async ({ page }) => {
    await startMetronome(page);
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Afinador' }).click();
    await expect(miniBar(page)).toBeVisible();
    await page.getByRole('button', { name: 'ACTIVAR AFINADOR' }).click();
    await expect(page.getByText('Se detuvo el metrónomo para que el micrófono no capte sus clics.')).toBeVisible();
    await expect(miniBar(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'DETENER ENTRADA' }).click();
  });

  test('reproducir una tablatura detiene el metrónomo y avisa', async ({ page }) => {
    await startMetronome(page);
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tablaturas' }).click();
    await page.getByRole('button', { name: 'Practicar' }).first().click();
    await page.getByRole('button', { name: '▶ Reproducir' }).click();
    await expect(page.getByText('Se detuvo el metrónomo para reproducir la tablatura.')).toBeVisible();
    await expect(miniBar(page)).toHaveCount(0);
  });

  test('en celular el LED del metrónomo no pisa «Tablaturas» y la cabecera no envuelve «Atajos de teclado» (U2)', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'solo celular (< 900 px)');
    await startMetronome(page);

    const logoBoxMetro = await page.locator('.brand-logo').boundingBox();
    const shortcutsBoxMetro = await page
      .getByRole('button', { name: 'Atajos de teclado' })
      .boundingBox();
    expect(logoBoxMetro).not.toBeNull();
    expect(shortcutsBoxMetro).not.toBeNull();
    expect(shortcutsBoxMetro!.y).toBeLessThan(logoBoxMetro!.y + logoBoxMetro!.height);

    await page
      .getByRole('navigation', { name: 'Secciones' })
      .getByRole('link', { name: 'Tablaturas' })
      .click();
    await expect(miniBar(page)).toBeVisible();

    const logoBoxTabs = await page.locator('.brand-logo').boundingBox();
    const shortcutsBoxTabs = await page
      .getByRole('button', { name: 'Atajos de teclado' })
      .boundingBox();
    expect(logoBoxTabs).not.toBeNull();
    expect(shortcutsBoxTabs).not.toBeNull();
    expect(shortcutsBoxTabs!.y).toBeLessThan(logoBoxTabs!.y + logoBoxTabs!.height);

    const ledBox = await page.locator('.section-nav .metronome-beat-led').boundingBox();
    const metroBox = await navMetronome(page).boundingBox();
    const tabsBox = await page
      .getByRole('navigation', { name: 'Secciones' })
      .getByRole('link', { name: 'Tablaturas' })
      .boundingBox();
    expect(ledBox).not.toBeNull();
    expect(metroBox).not.toBeNull();
    expect(tabsBox).not.toBeNull();
    expect(ledBox!.x + ledBox!.width).toBeLessThanOrEqual(metroBox!.x + metroBox!.width - 2);
    expect(ledBox!.x + ledBox!.width + 2).toBeLessThan(tabsBox!.x);

    await miniBar(page).getByRole('button', { name: 'Detener' }).click();
  });
});
