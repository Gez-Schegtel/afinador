// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, test } from './fixtures/test';

test.describe('Diccionario de acordes (Spec 003)', () => {
  test('elegir raíz, filtrar por zona y escuchar', async ({ page }) => {
    await openRoute(page, '#/acordes/diccionario');
    await page.getByRole('combobox', { name: 'Raíz' }).selectOption({ label: 'A' });
    const voicings = page.getByRole('region', { name: 'Digitaciones de A' });
    await expect(voicings).toBeVisible();
    await expect(voicings.getByRole('figure').first()).toBeVisible();

    await voicings.getByRole('button', { name: 'Abiertas' }).click();
    await expect(voicings.getByRole('button', { name: 'Abiertas' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(voicings.getByRole('figure', { name: /x02220/ })).toBeVisible();

    await voicings.getByRole('button', { name: 'NOTAS' }).click();
    await voicings.getByRole('button', { name: /^Escuchar A, cifrado x02220/ }).click();
  });

  test('cambiar el tipo de acorde actualiza la fórmula', async ({ page }) => {
    await openRoute(page, '#/acordes/diccionario');
    const type = page.getByRole('combobox', { name: 'Tipo de acorde' });
    await expect(type.locator('option').nth(1)).toBeAttached();
    const options = await type.locator('option').allTextContents();
    const minor = options.find((o) => /^m\b|menor/i.test(o));
    expect(minor, `opciones de tipo: ${options.slice(0, 8).join(' | ')}`).toBeDefined();
    await type.selectOption({ label: minor! });
    await expect(page.getByText('1 ♭3 5', { exact: true })).toBeVisible();
  });

  test('muestra solo el cifrado Am7/C y el nombre completo en una leyenda (Spec 039 §2.1.1)', async ({
    page,
    isMobile,
  }) => {
    await openRoute(page, '#/acordes/diccionario');
    await page.getByRole('combobox', { name: 'Raíz' }).selectOption({ label: 'A' });
    await page.getByRole('combobox', { name: 'Tipo de acorde' }).selectOption('m7');
    await page.getByRole('combobox', { name: 'Bajo' }).selectOption('third');
    const card = page.locator('.chord-info-card').first();
    await expect(card.locator('.chord-tip-trigger')).toHaveText('Am7/C (1ª inversión)');
    await expect(page.locator('.chord-tip-bubble')).toHaveCount(0);
    const trigger = card.locator('.chord-tip-trigger');
    if (isMobile) await trigger.tap();
    else await trigger.hover();
    await expect(page.locator('.chord-tip-bubble')).toHaveText('A menor séptima, con bajo en C (1ª inversión)');
    await page.keyboard.press('Escape');
    await expect(page.locator('.chord-tip-bubble')).toHaveCount(0);
  });

  test('el enlace a Identificar cambia de pestaña', async ({ page }) => {
    await openRoute(page, '#/acordes/diccionario');
    await page
      .getByRole('navigation', { name: 'Herramientas de acordes' })
      .getByRole('link', { name: 'Identificar' })
      .click();
    await expect(page.getByRole('grid', { name: 'Mástil horizontal' })).toBeVisible();
  });

  test('reparte las 12 digitaciones iniciales por el mástil y permite «Mostrar más digitaciones» (Spec 032)', async ({
    page,
    isMobile,
  }) => {
    await openRoute(page, '#/acordes/diccionario');
    const voicings = page.getByRole('region', { name: 'Digitaciones de C' });
    await expect(voicings).toBeVisible();
    await expect(voicings.locator('.calibration-label')).toHaveText(/DIGITACIONES \(12 de \d+\)/);

    const tabs = voicings.locator('.voicing-card .voicing-tab');
    await expect(tabs).toHaveCount(12);
    await expect(tabs.first()).toHaveText('x32010');
    await expect(tabs.filter({ hasText: '8-10-10-9-8-8' })).toHaveCount(1);

    const moreBtn = voicings.getByRole('button', { name: 'Mostrar más digitaciones' });
    await expect(moreBtn).toBeVisible();
    if (isMobile) {
      const box = await moreBtn.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    await moreBtn.click();
    await expect(tabs).toHaveCount(24);
    await expect(voicings.locator('.calibration-label')).toHaveText(/DIGITACIONES \(24 de \d+\)/);
    await expect(voicings.locator('.voicing-card').nth(12)).toBeFocused();
    const afterClickTabs = await tabs.allTextContents();
    expect(new Set(afterClickTabs).size).toBe(24);

    // Al cambiar de acorde vuelve a mostrar 12 y muestra la cejilla media del nuevo acorde.
    await page.getByRole('combobox', { name: 'Raíz' }).selectOption({ label: 'D' });
    const dVoicings = page.getByRole('region', { name: 'Digitaciones de D' });
    await expect(dVoicings.locator('.voicing-card')).toHaveCount(12);
    await expect(dVoicings.locator('.voicing-tab').filter({ hasText: '10-12-12-11-10-10' })).toHaveCount(
      1
    );
  });

  test('todos los botones «Escuchar» de las digitaciones tienen el mismo tamaño', async ({
    page,
    isMobile,
  }) => {
    await openRoute(page, '#/acordes/diccionario');
    const cVoicings = page.getByRole('region', { name: 'Digitaciones de C' });
    const cButtons = cVoicings.locator('.voicing-card .voicing-play-btn');
    await expect(cButtons).toHaveCount(12);
    await expect(cVoicings.locator('.voicing-shape-badge').first()).toBeVisible();

    const measureButtons = async (locator: typeof cButtons) =>
      locator.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { width: r.width, height: r.height };
        })
      );

    const cSizes = await measureButtons(cButtons);
    const ref = cSizes[0]!;
    expect(ref.width).toBeGreaterThan(0);
    expect(ref.height).toBeGreaterThan(0);
    for (const [i, size] of cSizes.entries()) {
      expect(Math.abs(size.width - ref.width), `ancho en C[${i}]`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(size.height - ref.height), `alto en C[${i}]`).toBeLessThanOrEqual(0.5);
      if (isMobile) {
        expect(size.width, `ancho táctil mínimo en C[${i}]`).toBeGreaterThanOrEqual(44);
        expect(size.height, `alto táctil mínimo en C[${i}]`).toBeGreaterThanOrEqual(44);
      }
    }

    await page.getByRole('combobox', { name: 'Raíz' }).selectOption({ label: 'D' });
    const dVoicings = page.getByRole('region', { name: 'Digitaciones de D' });
    const dButtons = dVoicings.locator('.voicing-card .voicing-play-btn');
    await expect(dButtons).toHaveCount(12);
    await expect(dVoicings.locator('.voicing-shape-badge').first()).toBeVisible();

    const dSizes = await measureButtons(dButtons);
    for (const [i, size] of dSizes.entries()) {
      expect(Math.abs(size.width - ref.width), `ancho en D[${i}]`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(size.height - ref.height), `alto en D[${i}]`).toBeLessThanOrEqual(0.5);
      if (isMobile) {
        expect(size.width, `ancho táctil mínimo en D[${i}]`).toBeGreaterThanOrEqual(44);
        expect(size.height, `alto táctil mínimo en D[${i}]`).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

test.describe('Identificador de acordes (Specs 005 y 018)', () => {
  test('marcar x32010 identifica C mayor y «Limpiar» lo borra', async ({ page }) => {
    await openRoute(page, '#/acordes/identificar');
    const neck = page.getByRole('grid', { name: 'Mástil horizontal' });
    const rows = neck.locator('[role="row"]');
    await expect(rows.first()).toHaveAttribute('data-string-index', '5');
    await expect(rows.first()).toContainText('1ª');
    await expect(rows.last()).toHaveAttribute('data-string-index', '0');
    await expect(rows.last()).toContainText('6ª');
    const firstBox = await rows.first().getByRole('rowheader').boundingBox();
    const lastBox = await rows.last().getByRole('rowheader').boundingBox();
    expect(firstBox).not.toBeNull();
    expect(lastBox).not.toBeNull();
    expect(firstBox!.y).toBeLessThan(lastBox!.y);

    await neck.getByRole('button', { name: 'Cuerda 5, traste 3: C' }).click();
    await neck.getByRole('button', { name: 'Cuerda 4, traste 2: E' }).click();
    await neck.getByRole('button', { name: /^Cuerda 3: muda/ }).click();
    await neck.getByRole('button', { name: 'Cuerda 2, traste 1: C' }).click();
    await neck.getByRole('button', { name: /^Cuerda 1: muda/ }).click();

    await expect(page.getByText('x32010')).toBeVisible();
    await expect(page.locator('.chord-symbol').first()).toHaveText('C');
    await page.locator('.chord-tip-trigger').first().focus();
    await expect(page.locator('.chord-tip-bubble')).toHaveText('C mayor');

    await page.getByRole('button', { name: '▶ Escuchar' }).click();
    await page.getByRole('button', { name: 'Limpiar' }).click();
    await expect(page.getByText('xxxxxx')).toBeVisible();
  });

  test('marcar x32210 muestra Am/C como mejor lectura (Spec 033 §2.1)', async ({ page }) => {
    await openRoute(page, '#/acordes/identificar');
    const neck = page.getByRole('grid', { name: 'Mástil horizontal' });
    await neck.getByRole('button', { name: 'Cuerda 5, traste 3: C' }).click();
    await neck.getByRole('button', { name: 'Cuerda 4, traste 2: E' }).click();
    await neck.getByRole('button', { name: 'Cuerda 3, traste 2: A' }).click();
    await neck.getByRole('button', { name: 'Cuerda 2, traste 1: C' }).click();
    await neck.getByRole('button', { name: /^Cuerda 1: muda/ }).click();

    await expect(page.getByText('x32210')).toBeVisible();
    await expect(page.locator('.chord-symbol').first()).toHaveText('Am/C');
    await expect(page.getByRole('button', { name: 'Ver Am/C en el diccionario' })).toBeVisible();
  });

  test('flechas del teclado recorren el mástil', async ({ page, isMobile }) => {
    test.skip(isMobile, 'navegación con flechas: solo escritorio');
    await openRoute(page, '#/acordes/identificar');
    const neck = page.getByRole('grid', { name: 'Mástil horizontal' });
    await neck.getByRole('button', { name: 'Cuerda 5, traste 3: C' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(neck.getByRole('button', { name: 'Cuerda 5, traste 4: C sostenido' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/x4xxxx/)).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(neck.getByRole('button', { name: 'Cuerda 6, traste 4: G sostenido' })).toBeFocused();
  });
});
