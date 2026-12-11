// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, test } from './fixtures/test';
import { closeTunerSettings, openTunerSettings } from './fixtures/tuner';

test.describe('Los ajustes sobreviven a una recarga', () => {
  test('tempo y compás del metrónomo', async ({ page }) => {
    await openRoute(page, '#/metronomo');
    const bpm = page.getByRole('spinbutton', { name: 'Tempo en BPM' });
    const before = Number(await bpm.inputValue());
    await page.getByRole('button', { name: 'Subir 5 BPM' }).click();
    await page.getByRole('button', { name: '6/8' }).click();
    await page.reload();
    await expect(bpm).toHaveValue(String(before + 5));
    await expect(page.getByRole('button', { name: '6/8' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('calibración A4 del afinador', async ({ page }) => {
    await openRoute(page, '#/afinador');
    await openTunerSettings(page);
    await page.getByRole('button', { name: '432 Hz' }).click();
    await page.reload();
    await openTunerSettings(page);
    await expect(page.getByRole('spinbutton', { name: 'Frecuencia de A 4 en Hz' })).toHaveValue(
      '432'
    );
    await closeTunerSettings(page);
  });

  test('preferencias del gimnasio de escalas', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    const root = page.getByRole('combobox', { name: 'Tonalidad' });
    await root.selectOption({ index: 4 });
    const chosen = await root.inputValue();
    await page.getByRole('group', { name: 'Etiqueta de notas' }).getByRole('button', { name: 'Intervalo' }).click();
    await page.reload();
    await expect(root).toHaveValue(chosen);
    await expect(
      page.getByRole('group', { name: 'Etiqueta de notas' }).getByRole('button', { name: 'Intervalo' })
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('favoritos de la biblioteca (IndexedDB)', async ({ page }) => {
    await openRoute(page, '#/tablaturas');
    await page.getByRole('button', { name: 'Marcar favorito' }).first().click();
    // La estrella cambia recién después de escribir en IndexedDB y releer la biblioteca:
    // esperarla evita recargar antes de que el favorito quede guardado (auditoría Q9).
    await expect(page.getByRole('button', { name: 'Quitar favorito' })).toHaveCount(1);
    await page.reload();
    await page.getByRole('tab', { name: 'Favoritos' }).click();
    await expect(page.getByRole('button', { name: 'Practicar' })).toHaveCount(1);
  });
});
