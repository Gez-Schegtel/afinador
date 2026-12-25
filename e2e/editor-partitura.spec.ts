// SPDX-License-Identifier: GPL-3.0-or-later
import * as fs from 'node:fs/promises';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';

async function createBassClefScoreInEditor(page: import('@playwright/test').Page): Promise<void> {
  await openRoute(page, '#/tablaturas/escalas');
  await page.getByRole('button', { name: 'Abrir en Editor' }).click();
  await expect(page.getByRole('region', { name: 'Editor rápido de compases' })).toBeVisible();

  await page.getByRole('button', { name: '+ Nueva partitura' }).click();
  const wizard = page.locator('.editor-wizard');
  await expect(wizard).toBeVisible();
  await wizard.getByLabel('Modalidad de pista').selectOption('staff');
  await wizard.getByLabel('Clave inicial').selectOption('bass');
  await wizard.getByLabel('Armadura inicial', { exact: true }).selectOption('-2');
  await wizard.getByRole('button', { name: 'Crear y abrir' }).click();
  await expect(wizard).toBeHidden();
}

test.describe('Editor en Modo Partitura, Ritmo, Armadura y Clave de Fa (Spec 046)', () => {
  test('crea partitura en Clave de Fa con armadura 2♭, escribe negras/corcheas/tresillo/acorde/♮ y exporta MusicXML', async ({
    page,
    isMobile,
  }) => {
    await createBassClefScoreInEditor(page);

    const staffModeBtn = page.getByRole('button', { name: 'Modo Partitura', exact: true });
    const tabModeBtn = page.getByRole('button', { name: 'Modo Tablatura', exact: true });
    await expect(staffModeBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(tabModeBtn).toBeDisabled();

    const staffPanel = page.getByRole('region', { name: 'Editor interactivo en pentagrama' });
    await expect(staffPanel).toBeVisible();
    const firstBarSvg = staffPanel.locator('.editor-staff-svg').first();
    await expect(firstBarSvg).toContainText('𝄢');
    await expect(firstBarSvg.locator('.staff-accidental-glyph', { hasText: '♭' })).toHaveCount(2);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const touchBar = page.getByRole('region', { name: 'Controles táctiles de partitura' });
    await expect(touchBar).toBeVisible();

    if (isMobile) {
      for (const btnName of ['Negra', 'Corchea', '+ Tresillo', 'Escribir C3', 'Becuadro']) {
        const box = await touchBar.getByRole('button', { name: btnName, exact: true }).boundingBox();
        expect(box, btnName).not.toBeNull();
        expect(box!.width, btnName).toBeGreaterThanOrEqual(44);
        expect(box!.height, btnName).toBeGreaterThanOrEqual(44);
      }
    }

    // Pulso 0: Negra C3 y agregar acorde E♭3 con Modo acorde
    await touchBar.getByRole('button', { name: 'Negra', exact: true }).click();
    await touchBar.getByRole('button', { name: 'Escribir C3', exact: true }).click();
    await page.getByRole('button', { name: 'Modo acorde', exact: true }).click();
    await staffPanel.locator('.editor-staff-beats-bar button').first().click();
    await touchBar.getByRole('button', { name: 'Escribir E♭3', exact: true }).click();
    await expect(staffPanel.locator('.editor-staff-beats-bar button').first()).toContainText('C3 E♭3');
    await page.getByRole('button', { name: 'Modo acorde', exact: true }).click();

    // Pulso 1: seleccionar pulso siguiente, insertar tresillo de corcheas y escribir F3 con becuadro
    await staffPanel.locator('.editor-staff-beats-bar button').nth(1).click();
    await touchBar.getByRole('button', { name: 'Corchea', exact: true }).click();
    await touchBar.getByRole('button', { name: '+ Tresillo', exact: true }).click();
    await expect(firstBarSvg.locator('.staff-tuplet-bracket text').first()).toHaveText('3');
    await touchBar.getByRole('button', { name: 'Escribir F3', exact: true }).click();
    // Volver al pulso del tresillo que acabamos de escribir y poner becuadro
    await staffPanel.locator('.editor-staff-beats-bar button').nth(1).click();
    await touchBar.getByRole('button', { name: 'Becuadro', exact: true }).click();

    await waitForScoreDrawn(page);
    await expect(page.locator('.score-viewport svg').first()).toBeVisible();

    // Deshacer funciona limpiamente
    const undoBtn = page.getByRole('button', { name: '↶ Deshacer' });
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();

    // Exportar MusicXML verifica Clave de Fa real (sin clef-octave-change) y armadura -2
    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'MusicXML (.musicxml)' }).click();
    const download = await downloadPromise;
    const xmlPath = await download.path();
    const xmlContent = await fs.readFile(xmlPath!, 'utf8');
    expect(xmlContent).toContain('<clef><sign>F</sign><line>4</line></clef>');
    expect(xmlContent).not.toContain('<clef-octave-change>');
    expect(xmlContent).toContain('<fifths>-2</fifths>');
    await page.keyboard.press('Escape');
  });

  test('al terminar de dibujar la partitura, la página no se mueve sola', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('button', { name: 'Abrir en Editor' }).click();
    await expect(page.getByRole('region', { name: 'Editor rápido de compases' })).toBeVisible();
    const opened = await page.evaluate(() => window.scrollY);
    await waitForScoreDrawn(page);
    // El desplazamiento de alphaTab llegaba con el cursor, un instante después del dibujo.
    await expect(page.locator('.score-viewport .at-cursor-beat')).toBeAttached();
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(opened, 0);
  });

  test('alterna Modo Tablatura ↔ Modo Partitura y selector de Vista en guitarra', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('button', { name: 'Abrir en Editor' }).click();
    await expect(page.getByRole('region', { name: 'Editor rápido de compases' })).toBeVisible();
    await waitForScoreDrawn(page);

    const viewSelect = page.getByLabel('Vista de partitura');
    await expect(viewSelect).toBeEnabled();
    await viewSelect.selectOption('Score');
    await viewSelect.selectOption('Tab');
    await viewSelect.selectOption('ScoreTab');

    await page.getByRole('button', { name: 'Modo Partitura', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Editor interactivo en pentagrama' })).toBeVisible();
    await page.getByRole('button', { name: 'Modo Tablatura', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Editor rápido de compases' })).toBeVisible();
  });

  test('arma un Lead Sheet real con acorde alterado en modal, cuatrillo 4:3, doble barra, calderón y acompañamiento (Spec 047)', async ({
    page,
    isMobile,
  }) => {
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('button', { name: 'Abrir en Editor' }).click();
    await page.getByRole('button', { name: '+ Nueva partitura' }).click();

    const wizard = page.locator('.editor-wizard');
    await wizard.getByLabel('Título').fill('What Was Demo');
    await wizard.getByLabel('Compositor / Artista').fill('Chick Corea');
    await wizard.getByLabel('Modalidad de pista').selectOption('staff');
    await wizard.getByLabel('Clave inicial').selectOption('treble');
    await wizard.getByLabel('Numerador inicial').fill('3');
    await wizard.getByLabel('Denominador inicial').selectOption('4');
    await wizard.getByRole('button', { name: 'Crear y abrir' }).click();
    await expect(wizard).toBeHidden();

    // Comprueba campo de compositor editable en barra superior
    await expect(page.getByLabel('Compositor o artista')).toHaveValue('Chick Corea');

    const touchBar = page.getByRole('region', { name: 'Controles táctiles de partitura' });
    const palette = page.getByRole('complementary', { name: 'Paleta contextual de edición' });
    const staffPanel = page.getByRole('region', { name: 'Editor interactivo en pentagrama' });

    if (isMobile) {
      const chordTouchBox = await touchBar
        .getByRole('button', { name: 'Elegir cifrado de acorde' })
        .boundingBox();
      expect(chordTouchBox).not.toBeNull();
      expect(chordTouchBox!.width).toBeGreaterThanOrEqual(44);
      expect(chordTouchBox!.height).toBeGreaterThanOrEqual(44);
    }

    // Inserta cuatrillo 4:3 desde la paleta y escribe una negra en el primer pulso
    await palette.getByRole('button', { name: '𝅘𝅥 Negra' }).click();
    await palette.getByLabel('Grupo irregular').selectOption('4:3');
    await palette.getByRole('button', { name: '+ Grupo (4:3)' }).click();
    await touchBar.getByRole('button', { name: 'Escribir E4', exact: true }).click();
    await staffPanel.locator('.editor-staff-beats-bar button').first().click();

    // Abre el modal «Elegir cifrado de acorde», prueba Escape y luego aplica Amaj7(♯11)
    await palette.getByRole('button', { name: 'Elegir acorde para el pulso' }).click();
    const chordModal = page.getByRole('dialog', { name: 'Elegir cifrado de acorde' });
    await expect(chordModal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(chordModal).toBeHidden();

    await touchBar.getByRole('button', { name: 'Elegir cifrado de acorde' }).click();
    await expect(chordModal).toBeVisible();
    if (isMobile) {
      const closeBox = await chordModal.getByRole('button', { name: 'Cerrar' }).boundingBox();
      expect(closeBox!.height).toBeGreaterThanOrEqual(44);
    }
    await chordModal.getByLabel('Raíz').selectOption({ label: 'A' });
    await chordModal.getByLabel('Tipo').selectOption('maj7');
    await chordModal.getByRole('button', { name: '♯11 (oncena aumentada)' }).click();
    await chordModal.getByRole('button', { name: 'Aplicar al pulso' }).click();
    await expect(chordModal).toBeHidden();

    // El cifrado y el cuatrillo se ven directamente sobre el SVG del pentagrama
    const firstBarSvg = staffPanel.locator('.editor-staff-svg').first();
    await expect(firstBarSvg.locator('.staff-chord-symbol').first()).toHaveText('Amaj7(♯11)');
    await expect(firstBarSvg.locator('.staff-tuplet-bracket text').first()).toHaveText('4');

    // Doble barra y calderón en el compás
    await palette.getByRole('button', { name: 'Doble barra ||' }).click();
    await palette.getByRole('button', { name: 'Calderón 𝄐' }).click();
    await expect(firstBarSvg.locator('.staff-double-barline')).toHaveCount(1);
    await expect(firstBarSvg.locator('.staff-fermata-glyph')).toHaveText('𝄐');

    // Activar «Acompañar acordes» en la barra de modo y verificar vista previa single-track sin errores
    const backingToggle = page.getByRole('button', { name: 'Acompañar acordes' });
    await backingToggle.click();
    await expect(backingToggle).toHaveAttribute('aria-pressed', 'true');
    await waitForScoreDrawn(page);
    await expect(page.locator('.score-viewport svg').first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Exportar MusicXML confirma <degree>, <fermata/>, doble barra, cuatrillo y compositor
    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'MusicXML (.musicxml)' }).click();
    const download = await downloadPromise;
    const xmlPath = await download.path();
    const xmlContent = await fs.readFile(xmlPath!, 'utf8');
    expect(xmlContent).toContain('<creator type="composer">Chick Corea</creator>');
    expect(xmlContent).toContain('<degree-value>11</degree-value>');
    expect(xmlContent).toContain('<degree-alter>1</degree-alter>');
    expect(xmlContent).toContain('<fermata type="upright"/>');
    expect(xmlContent).toContain('<bar-style>light-light</bar-style>');
    expect(xmlContent).toContain('<actual-notes>4</actual-notes><normal-notes>3</normal-notes>');
    await page.keyboard.press('Escape');
  });
});
