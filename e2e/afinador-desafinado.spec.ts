// SPDX-License-Identifier: GPL-3.0-or-later
import { fakeMicArgs, TEST_TONES } from './fixtures/audio';
import { expect, test } from './fixtures/test';
import { startTuner, tunerStatus as visorStatus, tunerVisor } from './fixtures/tuner';

test.use({ launchOptions: { args: fakeMicArgs(TEST_TONES.a2Sharp15) } });

test.describe('Afinador con La2 +15 cents simulado', () => {
  test('indica que la nota está alta', async ({ page }) => {
    await startTuner(page);
    await expect(visorStatus(page)).toContainText(/La 2.*alto/i);
    const visor = tunerVisor(page);
    await expect(visor).toContainText(/\+1[45]\.\d ct/);
  });
});
