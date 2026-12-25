// SPDX-License-Identifier: GPL-3.0-or-later
/** «Que me escuche»: la app sigue la escala que se toca y avanza con cada acierto (Spec 050). */
import { fakeMicScaleArgs } from './fixtures/audio';
import { expectNoViolations, expectTouchTargets, LISTEN_TOTAL, liveMicrophones, openListen, trackMicrophones } from './fixtures/listen';
import { expect, test } from './fixtures/test';

test.use({ launchOptions: { args: fakeMicScaleArgs() } });

test('avanza con cada acierto, marca la nota equivocada, muestra el resumen y apaga el micrófono', async ({
  page,
}, testInfo) => {
  await trackMicrophones(page);
  const dialog = await openListen(page);
  await expect(dialog.getByText(`1 de ${LISTEN_TOTAL}`)).toBeVisible();
  await expect(dialog.getByText(/^Sonó .+: va .+$/).first()).toBeVisible({ timeout: 15_000 });

  await expect(dialog.getByText(new RegExp(`^Terminaste: ${LISTEN_TOTAL} notas en \\d+:\\d\\d\\. A la primera: \\d+\\.$`)).last()).toBeVisible({
    timeout: 35_000,
  });
  await expect(dialog.getByRole('heading', { name: 'Las que más te costaron' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Repetir' })).toBeFocused();
  await expect.poll(() => liveMicrophones(page)).toBe(0);
  if (testInfo.project.name === 'movil') await expectTouchTargets(dialog);
  await expectNoViolations(page);

  await dialog.getByRole('button', { name: 'Repetir' }).click();
  await expect(dialog.getByText(`1 de ${LISTEN_TOTAL}`)).toBeVisible();
  await expect.poll(() => liveMicrophones(page)).toBe(1);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Que me escuche' })).toBeFocused();
  await expect.poll(() => liveMicrophones(page)).toBe(0);
});
