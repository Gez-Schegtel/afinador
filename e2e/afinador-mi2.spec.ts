// SPDX-License-Identifier: GPL-3.0-or-later
import { fakeMicArgs, TEST_TONES } from './fixtures/audio';
import { expect, test } from './fixtures/test';
import { startTuner, tunerStatus as visorStatus } from './fixtures/tuner';

test.use({ launchOptions: { args: fakeMicArgs(TEST_TONES.e2) } });

test.describe('Afinador con Mi2 (82,4 Hz) simulado', () => {
  test('reconoce Mi 2 afinado', async ({ page }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toHaveText('Mi 2, afinado');
  });
});
