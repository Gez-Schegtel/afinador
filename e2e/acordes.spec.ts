// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, test } from './fixtures/test';

test.describe('Diccionario de acordes (Spec 003)', () => {
  test('elegir raíz, filtrar por zona y escuchar', async ({ page }) => {
    await openRoute(page, '#/acordes/diccionario');
    await page.getByRole('combobox', { name: 'Raíz' }).selectOption({ label: 'A · La' });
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

  test('el enlace a Identificar cambia de pestaña', async ({ page }) => {
    await openRoute(page, '#/acordes/diccionario');
    await page
      .getByRole('navigation', { name: 'Herramientas de acordes' })
      .getByRole('link', { name: 'Identificar' })
      .click();
    await expect(page.getByRole('grid', { name: 'Mástil horizontal' })).toBeVisible();
  });
});

test.describe('Identificador de acordes (Specs 005 y 018)', () => {
  test('marcar x32010 identifica Do mayor y «Limpiar» lo borra', async ({ page }) => {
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

    await neck.getByRole('button', { name: 'Cuerda 5, traste 3: Do' }).click();
    await neck.getByRole('button', { name: 'Cuerda 4, traste 2: Mi' }).click();
    await neck.getByRole('button', { name: /^Cuerda 3: muda/ }).click();
    await neck.getByRole('button', { name: 'Cuerda 2, traste 1: Do' }).click();
    await neck.getByRole('button', { name: /^Cuerda 1: muda/ }).click();

    await expect(page.getByText('x32010')).toBeVisible();
    await expect(page.getByText(/Do mayor/).first()).toBeVisible();

    await page.getByRole('button', { name: '▶ Escuchar' }).click();
    await page.getByRole('button', { name: 'Limpiar' }).click();
    await expect(page.getByText('xxxxxx')).toBeVisible();
  });

  test('flechas del teclado recorren el mástil', async ({ page, isMobile }) => {
    test.skip(isMobile, 'navegación con flechas: solo escritorio');
    await openRoute(page, '#/acordes/identificar');
    const neck = page.getByRole('grid', { name: 'Mástil horizontal' });
    await neck.getByRole('button', { name: 'Cuerda 5, traste 3: Do' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(neck.getByRole('button', { name: 'Cuerda 5, traste 4: Do♯' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/x4xxxx/)).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(neck.getByRole('button', { name: 'Cuerda 6, traste 4: Sol♯' })).toBeFocused();
  });
});
