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

test.describe('Backup con el guardado real del navegador (IndexedDB)', () => {
  test('restaurar uno viejo no borra lo que se hizo después (auditoría Q10)', async ({ page }) => {
    await openRoute(page, '#/tablaturas');
    const stars = page.getByRole('button', { name: 'Quitar favorito' });
    const createSetlist = async (name: string) => {
      await page.getByRole('tab', { name: /^Setlists/ }).click();
      await page.getByPlaceholder(/Nombre del nuevo Setlist/).fill(name);
      await page.getByRole('button', { name: 'Crear Setlist' }).click();
      await expect(page.getByText(`${name} (0 temas)`)).toBeVisible();
      await page.getByRole('tab', { name: /^Todos/ }).click();
    };

    await page.getByRole('button', { name: 'Marcar favorito' }).first().click();
    await expect(stars).toHaveCount(1);
    await createSetlist('Antes del backup');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar Backup' }).click();
    const zip = await (await download).path();

    await page.getByRole('button', { name: 'Marcar favorito' }).first().click();
    await expect(stars).toHaveCount(2);
    await createSetlist('Después del backup');

    await page.locator('input[type="file"][accept=".zip"]').first().setInputFiles(zip);
    await expect(page.getByText(/^Backup restaurado/)).toBeVisible();
    await page.reload();
    await expect(stars).toHaveCount(2);
    await page.getByRole('tab', { name: 'Setlists (2)' }).click();
    await expect(page.getByText('Antes del backup (0 temas)')).toBeVisible();
    await expect(page.getByText('Después del backup (0 temas)')).toBeVisible();
  });

  test('los ajustes del backup se aplican solo si se aceptan (auditoría Q11)', async ({ page }) => {
    const a4 = () => page.evaluate(() => localStorage.getItem('afinador_a4_hz'));
    const setA4 = (value: string) =>
      page.evaluate((v) => localStorage.setItem('afinador_a4_hz', v), value);
    await openRoute(page, '#/tablaturas');
    await setA4('442');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar Backup' }).click();
    const zip = await (await download).path();
    await setA4('440');

    const restore = () =>
      page.locator('input[type="file"][accept=".zip"]').first().setInputFiles(zip);
    const dialog = page.getByRole('dialog', { name: '¿Usar también los ajustes del backup?' });
    await restore();
    await dialog.getByRole('button', { name: 'Dejar los de acá' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await a4()).toBe('440');

    await restore();
    const reloaded = page.waitForEvent('load');
    await dialog.getByRole('button', { name: 'Usar los del backup' }).click();
    await reloaded;
    expect(await a4()).toBe('442');
    await openRoute(page, '#/afinador');
    expect(await a4()).toBe('442');
  });
});
