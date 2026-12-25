// SPDX-License-Identifier: GPL-3.0-or-later
/** «Que me escuche» sin que nadie toque, y sin permiso de micrófono (Spec 050). */
import { expectNoViolations, expectTouchTargets, LISTEN_TOTAL, liveMicrophones, openListen, trackMicrophones } from './fixtures/listen';
import { expect, test } from './fixtures/test';

test('saltar, empezar de nuevo, ayuda y cierre; entra sin desplazar y sin violaciones de accesibilidad', async ({
  page,
}, testInfo) => {
  await trackMicrophones(page);
  const dialog = await openListen(page);
  await expect(dialog.getByText('Te escucho: tocá a tu ritmo')).toBeVisible();
  await expectNoViolations(page);

  const isMobile = testInfo.project.name === 'movil';
  if (isMobile) await expectTouchTargets(dialog);
  for (const size of isMobile ? [{ width: 412, height: 915 }, { width: 360, height: 640 }] : [{ width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    const overflow = await dialog.evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(overflow, `${size.width}×${size.height}`).toBeLessThanOrEqual(0);
    const noteSize = await dialog.locator('.listen-note').evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
    expect(noteSize).toBeGreaterThanOrEqual(64);
  }

  // La nota pedida queda siempre a la vista en el mástil, también al saltar varias.
  for (let i = 1; i <= 6; i++) {
    await dialog.getByRole('button', { name: 'Saltar nota' }).click();
    await expect(dialog.getByText(`${i + 1} de ${LISTEN_TOTAL}`)).toBeVisible();
  }
  await expect(dialog.locator('[data-target-note]')).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText(`8 de ${LISTEN_TOTAL}`)).toBeVisible();
  await page.keyboard.press('r');
  await expect(dialog.getByText(`1 de ${LISTEN_TOTAL}`)).toBeVisible();

  // El primer Esc cierra la explicación; el segundo, la pantalla.
  await dialog.getByRole('button', { name: 'Cómo funciona «Que me escuche»' }).click();
  await expect(dialog.getByText(/La app oye notas, no dedos/)).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Escape');
  await expect(dialog.getByText(/La app oye notas, no dedos/)).toBeHidden();
  await expect(dialog.getByText(/^No te escucho: acercá/).first()).toBeVisible({ timeout: 12_000 });

  await dialog.getByRole('button', { name: 'Cerrar «Que me escuche»' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => liveMicrophones(page)).toBe(0);
});

test('explica el problema y deja reintentar', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  const dialog = await openListen(page);
  await expect(dialog.getByRole('alert')).toContainText('Permiso de micrófono denegado');
  await dialog.getByRole('button', { name: 'Volver a escuchar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Permiso de micrófono denegado');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
