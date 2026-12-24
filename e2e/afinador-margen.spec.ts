// SPDX-License-Identifier: GPL-3.0-or-later
/** Margen de afinado (Spec 044 §10): a 3,5 cents un pedal la da por buena, y el afinador también. */
import { fakeMicArgs, TEST_TONES } from './fixtures/audio';
import { expect, test } from './fixtures/test';
import { startTuner, tunerStatus, tunerVisor } from './fixtures/tuner';

test.use({ launchOptions: { args: fakeMicArgs(TEST_TONES.e2Sharp3) } });

test('E2 a +3,5 cents: verde firme, con la desviación real a la vista', async ({ page }) => {
  await startTuner(page);
  await expect(tunerStatus(page)).toHaveText('6.ª cuerda, E 2, afinado');
  await expect(page.locator('.lock-badge')).toHaveText('6ª · ✓ AFINADO');
  await expect(tunerVisor(page)).toContainText(/\+3\.\d ct/);
  // Se mantiene: en 2 s nunca vuelve a pedir que se afloje la cuerda.
  const seen = await page.evaluate(async () => {
    const badge = document.querySelector('.lock-badge')!;
    const texts = new Set<string>();
    const end = performance.now() + 2_000;
    while (performance.now() < end) {
      texts.add(badge.textContent ?? '');
      await new Promise((r) => requestAnimationFrame(r));
    }
    return [...texts];
  });
  expect(seen).toEqual(['6ª · ✓ AFINADO']);
});
