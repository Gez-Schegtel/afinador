// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Auditoría automática WCAG 2.2 AA con axe-core (Spec 028 §2.8).
 * Recorre las secciones principales y una partitura abierta en Práctica.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openRoute, test } from './fixtures/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

async function expectNoA11yViolations(page: Page, contextLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const detail = results.violations
    .map((v) => {
      const nodes = v.nodes
        .map((n) => `  - ${n.target.join(' ')}: ${(n.failureSummary ?? '').replace(/\s+/g, ' ').trim()}`)
        .join('\n');
      return `[${v.impact ?? 'sin-impacto'}] ${v.id}: ${v.help}\n${nodes}`;
    })
    .join('\n\n');
  expect(results.violations, `Violaciones WCAG en ${contextLabel}:\n${detail}`).toEqual([]);
}

const AUDIT_ROUTES = [
  ['#/afinador', 'Afinador'],
  ['#/acordes/diccionario', 'Acordes → Diccionario'],
  ['#/acordes/identificar', 'Acordes → Identificar'],
  ['#/metronomo', 'Metrónomo'],
  ['#/tablaturas', 'Tablaturas → Biblioteca'],
  ['#/tablaturas/escalas', 'Tablaturas → Escalas'],
] as const;

test.describe('Auditoría automática de accesibilidad WCAG 2.2 AA (axe)', () => {
  for (const [hash, label] of AUDIT_ROUTES) {
    test(`sin violaciones en ${label} (${hash})`, async ({ page }) => {
      await openRoute(page, hash);
      if (hash === '#/tablaturas') {
        await expect(page.getByRole('button', { name: 'Practicar' }).first()).toBeVisible();
      }
      await expectNoA11yViolations(page, `${label} (${hash})`);
    });
  }

  test('sin violaciones en Acordes → Tonalidad con candidatas (Spec 035)', async ({ page }) => {
    await openRoute(page, '#/acordes/tonalidad');
    await page.getByLabel('Escribí los acordes').fill('Am F C G');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();
    await expect(page.getByRole('article').first()).toBeVisible();
    await expectNoA11yViolations(page, 'Acordes → Tonalidad');
  });

  test('sin violaciones en Tonalidad → escalas acorde por acorde (Spec 040)', async ({ page }) => {
    await openRoute(page, '#/acordes/tonalidad');
    await page.getByLabel('Escribí los acordes').fill('Am Dm E7 Am');
    await page.getByRole('button', { name: 'Agregar acordes' }).click();
    const perChordToggle = page.getByRole('button', { name: 'Acorde por acorde' });
    if (await perChordToggle.isVisible()) await perChordToggle.click();
    await expect(page.getByRole('list', { name: 'Escalas acorde por acorde' })).toBeVisible();
    await expectNoA11yViolations(page, 'Acordes → Tonalidad → Escalas para improvisar');
  });

  test('sin violaciones en Acordes → Oído con una pregunta respondida (Spec 034)', async ({ page }) => {
    await openRoute(page, '#/acordes/oido');
    await page.getByRole('button', { name: 'Escuchar', exact: true }).click();
    await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
    await expect(page.locator('.ear-result')).toBeVisible();
    await expectNoA11yViolations(page, 'Acordes → Oído');
  });

  test('sin violaciones en Acordes → Progresiones sonando con una ficha elegida (Spec 036)', async ({ page }) => {
    await openRoute(page, '#/acordes/progresiones');
    await page.getByRole('button', { name: 'Reproducir' }).click();
    await expect(page.locator('.prog-chip.is-playing')).toHaveCount(1);
    await page.getByRole('button', { name: /^G \(V\), 1 compás/ }).click();
    await expect(page.getByRole('group', { name: 'Ficha elegida: G' })).toBeVisible();
    await expectNoA11yViolations(page, 'Acordes → Progresiones');
    await page.getByRole('group', { name: 'Reproducción de la progresión' }).getByRole('button', { name: 'Detener' }).click();
  });

  test('sin violaciones en Tablaturas → Práctica con partitura abierta', async ({ page }) => {
    await openRoute(page, '#/tablaturas');
    await page.getByRole('button', { name: 'Practicar' }).first().click();
    await expect(page.getByRole('region', { name: /^Partitura:/ })).toBeVisible();
    await expect(page.locator('.score-viewport svg').first()).toBeVisible();
    await expectNoA11yViolations(page, 'Tablaturas → Práctica');
  });
});
