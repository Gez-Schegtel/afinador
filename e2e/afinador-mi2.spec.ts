// SPDX-License-Identifier: GPL-3.0-or-later
import { fakeMicArgs, TEST_TONES } from './fixtures/audio';
import { expect, test } from './fixtures/test';
import { startTuner, tunerStatus as visorStatus } from './fixtures/tuner';

test.use({ launchOptions: { args: fakeMicArgs(TEST_TONES.e2) } });

test.describe('Afinador con E2 (82,4 Hz) simulado', () => {
  test('reconoce E 2 afinado, sin la píldora con el nombre latino (Spec 039 §2.2)', async ({ page }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toHaveText('6.ª cuerda, E 2, afinado');
    await expect(page.locator('.pedal-subnote')).not.toContainText(/(^|[^\p{L}])Mi(?![\p{L}])/u);
  });
});
