// SPDX-License-Identifier: GPL-3.0-or-later
import { fakeMicArgs, TEST_TONES } from './fixtures/audio';
import { expect, test } from './fixtures/test';
import { closeTunerSettings, openTunerSettings, startTuner, tunerStatus as visorStatus, tunerVisor } from './fixtures/tuner';

test.use({ launchOptions: { args: fakeMicArgs(TEST_TONES.a2) } });

test.describe('Afinador con A2 (110 Hz) simulado', () => {
  test('reconoce A 2 afinado y mide 110,0 Hz', async ({ page }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toHaveText('5.ª cuerda, A 2, afinado');
    await expect(tunerVisor(page)).toContainText('110.0 Hz');
  });

  test('con A4 = 442 Hz el mismo A2 queda bajo', async ({ page }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toHaveText('5.ª cuerda, A 2, afinado');
    await openTunerSettings(page);
    await page.getByRole('button', { name: '442 Hz' }).click();
    await expect(page.getByRole('spinbutton', { name: 'Frecuencia de A 4 en Hz' })).toHaveValue(
      '442'
    );
    await closeTunerSettings(page);
    await expect(visorStatus(page)).toContainText(/A 2.*bajo/i);
  });

  test('detener la entrada vuelve a la espera', async ({ page }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toHaveText('5.ª cuerda, A 2, afinado');
    await page.getByRole('button', { name: 'DETENER ENTRADA' }).click();
    await expect(page.getByRole('button', { name: 'ACTIVAR AFINADOR' })).toBeVisible();
  });

  test('Cuerdas (modo de inicio) nombra la cuerda y Cromático sigue reconociendo la nota (Spec 044)', async ({
    page,
  }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toHaveText('5.ª cuerda, A 2, afinado');
    await expect(page.locator('.lock-badge')).toHaveText('5ª · ✓ AFINADO');
    await openTunerSettings(page);
    await page.getByRole('button', { name: 'CROMÁTICO', exact: true }).click();
    await expect(page.getByRole('button', { name: 'CROMÁTICO', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await closeTunerSettings(page);
    await expect(visorStatus(page)).toHaveText('A 2, afinado');
    await expect(page.locator('.lock-badge')).toHaveText('✓ AFINADO');
  });

  test('el modo Manual con nota objetivo sigue midiendo', async ({ page }) => {
    await startTuner(page);
    await openTunerSettings(page);
    await page.getByRole('button', { name: 'MANUAL', exact: true }).click();
    await expect(page.getByRole('button', { name: 'MANUAL', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await closeTunerSettings(page);
    await expect(visorStatus(page)).not.toHaveText('');
  });
});
