// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, test } from './fixtures/test';

/**
 * Spec 039 §5: las notas visibles se nombran con C D E F G A B. Se buscan nombres latinos como
 * palabra completa solo en los elementos que muestran notas (no en toda la página, para no
 * confundir el artículo «La» ni el «Si» condicional).
 */
const LATIN_NOTE = /(^|[^\p{L}])(Do|Re|Mi|Fa|Sol|La|Si)(♯|♭|𝄪|𝄫|m)?(?![\p{L}])/u;

async function expectNoLatin(texts: string[]) {
  for (const t of texts) expect(t, t).not.toMatch(LATIN_NOTE);
}

test.describe('Nombres de notas en cifrado inglés (Spec 039)', () => {
  test('Gimnasio, Diccionario, Identificar y Afinador sin Do–Re–Mi', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('spec039-seeded')) {
        sessionStorage.setItem('spec039-seeded', '1');
        localStorage.setItem(
          'endurend_scale_gym',
          JSON.stringify({ scaleId: 'aeolian', rootPc: 9, system: 'caged', neckFrets: 22, labelMode: 'note' })
        );
      }
    });

    await openRoute(page, '#/tablaturas/escalas');
    await expect(page.locator('[data-note-label]').first()).toBeVisible();
    await expectNoLatin(await page.locator('[data-note-label]').allTextContents());
    await expectNoLatin(await page.locator('[data-position-band]').allTextContents());
    await expectNoLatin(await page.locator('.harmony-panel').allTextContents());
    await expectNoLatin(await page.getByRole('combobox', { name: 'Posición' }).locator('option').allTextContents());

    await openRoute(page, '#/acordes/diccionario');
    await expect(page.locator('.chord-info-card').first()).toBeVisible();
    await expectNoLatin(await page.getByRole('combobox', { name: 'Raíz' }).locator('option').allTextContents());
    await expectNoLatin(await page.locator('.chord-info-card').allTextContents());
    await expectNoLatin(await page.locator('.voicing-card').allTextContents());

    await openRoute(page, '#/acordes/identificar');
    const neck = page.getByRole('grid', { name: 'Mástil horizontal' });
    await neck.getByRole('button', { name: 'Cuerda 5, traste 3: C' }).click();
    await expectNoLatin(await page.locator('.fb-string-name').allTextContents());
    await expectNoLatin(await page.locator('.chord-info-card').allTextContents());

    await openRoute(page, '#/afinador');
    await expectNoLatin(await page.locator('.pedal-subnote, .target-summary-header').allTextContents());
    await expectNoLatin(await page.locator('select.target-select option').allTextContents());
  });
});
