// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, test } from './fixtures/test';

test.use({ permissions: [], launchOptions: { args: [] } });

test.describe('Afinador sin permiso de micrófono', () => {
  test('muestra un aviso y no queda tomado', async ({ page, guards }) => {
    await openRoute(page, '#/afinador');
    await page.getByRole('button', { name: 'ACTIVAR AFINADOR' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: 'ACTIVAR AFINADOR' })).toBeVisible();
    // Chromium registra el rechazo del permiso en la consola: es esperado aquí.
    guards.pageErrors.splice(0, guards.pageErrors.length);
  });
});
