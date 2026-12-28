// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Pruebas E2E de exportación de partituras a PDF sin recortes (Spec 030 §5).
 * Reproduce el problema original de §1 («Modo Dórico en D» cortado en escritorio y con solo 2/7
 * compases en celular) y valida la impresión limpia, paginada y en ancho útil A4 tanto sobre el DOM
 * con `emulateMedia({ media: 'print' })` como sobre el PDF generado con `page.pdf()` en Chromium.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import type { Page, TestInfo } from '@playwright/test';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';
import { inspectPdf } from './fixtures/pdf-inspect';

const DORIAN_TITLE = 'Modo Dórico en D (Grupos de 3 + Vamp Dm7)';
const LONGEST_TITLE = 'Pentatónica Menor de A por Todo el Mástil';
const A4_PRINTABLE_WIDTH_MAX_PX = 682;

async function installPrintStub(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as unknown as { __printCalls?: number };
    win.__printCalls = 0;
    window.print = () => {
      win.__printCalls = (win.__printCalls ?? 0) + 1;
    };
  });
}

async function openFactorySong(page: Page, title: string): Promise<void> {
  await expect(page.getByRole('tab', { name: /^Fábrica \([1-9]\d*\)$/ })).toBeVisible();
  const card = page
    .getByText(title, { exact: true })
    .locator('xpath=ancestor::*[.//button[normalize-space()="Practicar"]][1]');
  await card.getByRole('button', { name: 'Practicar' }).click();
  await expect(page.getByRole('region', { name: new RegExp(`^Partitura: ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })).toBeVisible();
  await expect(page.locator('.practice-scroll-frame svg').first()).toBeVisible({ timeout: 20_000 });
}

async function saveDialogCapture(page: Page, testInfo: TestInfo, fileName: string): Promise<void> {
  await page.screenshot({ path: testInfo.outputPath(fileName) });
}

/** PDF mínimo de una página cuyo contenido (un trazo) va comprimido en un bloque que termina en `\r`. */
function pdfWithStreamEndingInCarriageReturn(): Buffer {
  let compressed: Buffer | null = null;
  for (let pad = 0; pad < 5000 && !compressed; pad++) {
    const candidate = zlib.deflateSync(Buffer.from(`0 0 m 100 100 l S % ${'x'.repeat(pad)}`, 'latin1'));
    if (candidate[candidate.length - 1] === 0x0d) compressed = candidate;
  }
  if (!compressed) throw new Error('no se encontró un bloque que termine en \\r');
  const parts = [
    '%PDF-1.4\n1 0 obj\n<</Type /Catalog /Pages 2 0 R>>\nendobj\n',
    '2 0 obj\n<</Type /Pages /Count 1 /Kids [3 0 R]>>\nendobj\n',
    '3 0 obj\n<</Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R>>\nendobj\n',
    `4 0 obj\n<</Filter /FlateDecode /Length ${compressed.length}>> stream\n`,
  ];
  return Buffer.concat([
    Buffer.from(parts.join(''), 'latin1'),
    compressed,
    Buffer.from('\nendstream\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF\n', 'latin1'),
  ]);
}

test('el lector de PDF de las pruebas no corta el último byte de un bloque que termina en \\r', ({ browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'No usa el navegador: corre una vez');
  // Pasaba en ≈ 1 de cada 256 bloques: la página salía vacía y fallaba «Página 1 de 1» al azar.
  const parsed = inspectPdf(pdfWithStreamEndingInCarriageReturn());
  expect(parsed.pageCount).toBe(1);
  expect(parsed.pages[0]!.hasVectorPaths).toBe(true);
});

test.describe('Exportación de partituras a PDF (Spec 030)', () => {
  test('regresión §1: «Modo Dórico en D» (7 compases) se imprime completa, en ancho A4 y sin barra de metrónomo ni interfaz', async ({
    page,
    browserName,
  }, testInfo) => {
    test.setTimeout(60_000);
    await installPrintStub(page);

    // Encender metrónomo y navegar a Tablaturas para que .metronome-mini-bar sea visible fuera de su sección.
    await openRoute(page, '#/metronomo');
    await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Tablaturas' }).click();

    await openFactorySong(page, DORIAN_TITLE);
    await expect(page.getByRole('region', { name: 'Metrónomo en marcha' })).toBeVisible();

    const printBtn = page.getByRole('button', { name: 'Imprimir / PDF' });
    await printBtn.click();

    const dialog = page.getByRole('dialog', { name: 'Exportar a PDF' });
    await expect(dialog).toBeVisible();
    await saveDialogCapture(page, testInfo, 'dialogo-pdf.png');

    // A4 vertical por defecto → generar PDF
    await dialog.getByRole('button', { name: 'Generar PDF' }).click();

    await page.waitForFunction(
      () => (window as unknown as { __printCalls?: number }).__printCalls === 1,
      null,
      { timeout: 25_000 }
    );

    await page.emulateMedia({ media: 'print' });

    const printSheet = page.locator('.print-sheet');
    await expect(printSheet).toBeVisible();
    await expect(printSheet).toHaveAttribute('data-print-ready', 'true');
    await expect(printSheet).toHaveAttribute('data-rendered-bars', '7');
    await expect(printSheet).toHaveAttribute('data-total-bars', '7');

    // Verificar que cada parcial tiene un SVG dibujado y ninguno desborda el ancho útil de A4 (680 px).
    const geometry = await page.evaluate(() => {
      const sheet = document.querySelector('.print-sheet') as HTMLElement | null;
      const partials = [...document.querySelectorAll('.print-sheet .at-surface > div')];
      const missingSvg = partials.filter((p) => p.querySelectorAll('svg').length === 0).length;
      const widths = partials
        .map((p) => p.querySelector('svg')?.getBoundingClientRect().width ?? 0)
        .filter((w) => w > 0);
      const chromeSelectors = [
        '.pedal-header',
        '.section-nav',
        '.metronome-mini-bar',
        '.practice-topbar',
        '.practice-console',
        '.modal-backdrop',
      ];
      const visibleChrome = chromeSelectors.filter((sel) => {
        const el = document.querySelector(sel);
        return el !== null && getComputedStyle(el).display !== 'none';
      });
      return {
        sheetWidth: sheet?.getBoundingClientRect().width ?? 0,
        partialCount: partials.length,
        missingSvg,
        maxSvgWidth: widths.length > 0 ? Math.max(...widths) : 0,
        minSvgWidth: widths.length > 0 ? Math.min(...widths) : 0,
        visibleChrome,
      };
    });

    expect(geometry.partialCount).toBeGreaterThan(0);
    expect(geometry.missingSvg).toBe(0);
    expect(geometry.minSvgWidth).toBeGreaterThan(0);
    expect(geometry.maxSvgWidth).toBeLessThanOrEqual(A4_PRINTABLE_WIDTH_MAX_PX);
    expect(geometry.visibleChrome).toEqual([]);

    if (browserName === 'chromium') {
      const pdfBuffer = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      fs.writeFileSync(testInfo.outputPath('dorian-a4.pdf'), pdfBuffer);
      const parsed = inspectPdf(pdfBuffer);
      expect(parsed.pageCount).toBeGreaterThanOrEqual(1);
      for (const pdfPage of parsed.pages) {
        expect(pdfPage.widthPt).toBeGreaterThan(590);
        expect(pdfPage.widthPt).toBeLessThan(600);
        expect(pdfPage.heightPt).toBeGreaterThan(837);
        expect(pdfPage.heightPt).toBeLessThan(847);
        expect(pdfPage.text).toMatch(new RegExp(`Página\\s+${pdfPage.pageNumber}\\s+de\\s+${parsed.pageCount}`));
        expect(pdfPage.hasNonFooterContent, `página ${pdfPage.pageNumber} en blanco`).toBe(true);
      }
      expect(parsed.pages[0]!.text).toContain('Modo Dórico en D');
      if (parsed.pageCount > 1) {
        expect(parsed.pages[1]!.text).not.toContain('Modo Dórico en D');
      }
    }

    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.print-sheet')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.classList.contains('is-printing-score'))).toBe(false);

    await page.getByRole('region', { name: 'Metrónomo en marcha' }).getByRole('button', { name: 'Detener' }).click();
  });

  test('ejemplo de fábrica más largo (14 compases): imprime todo sin hojas en blanco y conserva la posición en Práctica', async ({
    page,
    browserName,
  }, testInfo) => {
    test.setTimeout(60_000);
    await installPrintStub(page);
    await openRoute(page, '#/tablaturas');
    await openFactorySong(page, LONGEST_TITLE);

    // Esperar que alphaTab quede listo y avanzar 3 compases para verificar preservación de posición.
    await expect(page.getByRole('button', { name: '▶ Reproducir' })).toBeEnabled({ timeout: 20_000 });
    const nextBarBtn = page.getByRole('button', { name: '▶|' });
    for (const bar of [2, 3, 4]) {
      await nextBarBtn.click();
      await expect(page.locator('.practice-time-counter')).toContainText(`Compás ${bar}/14`);
    }
    // El motor avisa cada salto con retraso, y un aviso viejo puede mover la barra un instante: se
    // compara con el comienzo del compás 4 (3 compases de 4/4 a 960 por negra) y no con una lectura.
    const bar4Tick = 3 * 4 * 960;
    const scrub = page.getByRole('slider', { name: 'Posición de reproducción' });
    const distanceToBar4 = async () => Math.abs(Number(await scrub.inputValue()) - bar4Tick);
    await expect.poll(distanceToBar4).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Imprimir / PDF' }).click();
    const dialog = page.getByRole('dialog', { name: 'Exportar a PDF' });
    await expect(dialog).toBeVisible();

    const startedAt = Date.now();
    await dialog.getByRole('button', { name: 'Generar PDF' }).click();
    await page.waitForFunction(
      () => (window as unknown as { __printCalls?: number }).__printCalls === 1,
      null,
      { timeout: 30_000 }
    );
    const prepMs = Date.now() - startedAt;
    await testInfo.attach('pdf-prep-ms.txt', {
      body: `${prepMs}`,
      contentType: 'text/plain',
    });

    await page.emulateMedia({ media: 'print' });
    const printSheet = page.locator('.print-sheet');
    await expect(printSheet).toHaveAttribute('data-print-ready', 'true');
    await expect(printSheet).toHaveAttribute('data-rendered-bars', '14');
    await expect(printSheet).toHaveAttribute('data-total-bars', '14');

    const check = await page.evaluate(() => {
      const partials = [...document.querySelectorAll('.print-sheet .at-surface > div')];
      const missingSvg = partials.filter((p) => p.querySelectorAll('svg').length === 0).length;
      const maxWidth = Math.max(
        0,
        ...partials.map((p) => p.querySelector('svg')?.getBoundingClientRect().width ?? 0)
      );
      return { partialCount: partials.length, missingSvg, maxWidth };
    });
    expect(check.partialCount).toBeGreaterThan(0);
    expect(check.missingSvg).toBe(0);
    expect(check.maxWidth).toBeLessThanOrEqual(A4_PRINTABLE_WIDTH_MAX_PX);

    if (browserName === 'chromium') {
      const pdfBuffer = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      fs.writeFileSync(testInfo.outputPath('penta-14-a4.pdf'), pdfBuffer);
      const parsed = inspectPdf(pdfBuffer);
      expect(parsed.pageCount).toBeGreaterThanOrEqual(1);
      for (const pdfPage of parsed.pages) {
        expect(pdfPage.text).toMatch(new RegExp(`Página\\s+${pdfPage.pageNumber}\\s+de\\s+${parsed.pageCount}`));
        expect(pdfPage.hasNonFooterContent, `página ${pdfPage.pageNumber} en blanco`).toBe(true);
      }
      expect(parsed.pages[0]!.text).toContain('Pentatónica Menor de A');
      if (parsed.pageCount > 1) {
        expect(parsed.pages[1]!.text).not.toContain('Pentatónica Menor de A');
      }
    }

    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.practice-time-counter')).toContainText('Compás 4/14');
    await expect(page.locator('.practice-time-counter')).not.toContainText('00:00 /');
    // alphaTab redondea la posición al volver de la vista de impresión: ±1 tick (~0,5 ms) es la
    // misma posición para quien toca y antes hacía fallar la CI al azar (11520 vs 11521).
    await expect.poll(distanceToBar4).toBeLessThanOrEqual(1);
  });

  test('Estudio: Exportar → PDF abre el diálogo y se cierra limpiamente con Esc', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('button', { name: 'Abrir en Editor' }).click();
    await expect(page.getByRole('region', { name: 'Editor rápido de compases' })).toBeVisible();
    // Mientras la vista previa se dibuja, la página se mueve: un clic en ese momento podía no abrir
    // «Exportar» (Firefox con varias pruebas en paralelo, 12/12/2026).
    await waitForScoreDrawn(page);

    const exportBtn = page.getByRole('button', { name: 'Exportar' });
    await exportBtn.click();
    const exportDialog = page.getByRole('dialog', { name: 'Exportar partitura offline' });
    await expect(exportDialog).toBeVisible();

    await exportDialog.getByRole('button', { name: 'PDF', exact: true }).click();
    const pdfDialog = page.getByRole('dialog', { name: 'Exportar a PDF' });
    await expect(pdfDialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
