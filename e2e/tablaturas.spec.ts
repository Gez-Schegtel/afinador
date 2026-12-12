// SPDX-License-Identifier: GPL-3.0-or-later
import type { Page } from '@playwright/test';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';

const tabsTools = (page: Page) => page.getByRole('navigation', { name: 'Herramientas de tablaturas' });

async function openFactoryExample(page: Page, title: string): Promise<void> {
  await openRoute(page, '#/tablaturas');
  // La tarjeta es el ancestro más cercano del título que contiene el botón «Practicar».
  const card = page
    .getByText(title, { exact: true })
    .locator('xpath=ancestor::*[.//button[normalize-space()="Practicar"]][1]');
  await card.getByRole('button', { name: 'Practicar' }).click();
  await expect(page.getByRole('region', { name: new RegExp(`^Partitura: ${title}`) })).toBeVisible();
  await waitForScoreDrawn(page);
}

function buildExternalDropDMidiBuffer(): Buffer {
  const writeU32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  const writeU16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];
  const writeVar = (v: number) => {
    let val = Math.max(0, Math.trunc(v));
    const buf = [val & 0x7f];
    while ((val >>>= 7) > 0) buf.push((val & 0x7f) | 0x80);
    return buf.reverse();
  };
  const encodeChunk = (evs: { tick: number; bytes: number[] }[]) => {
    const sorted = [...evs].sort((a, b) => a.tick - b.tick);
    const data: number[] = [];
    let prev = 0;
    for (const ev of sorted) {
      data.push(...writeVar(ev.tick - prev), ...ev.bytes);
      prev = ev.tick;
    }
    data.push(0x00, 0xff, 0x2f, 0x00);
    return [0x4d, 0x54, 0x72, 0x6b, ...writeU32(data.length), ...data];
  };
  const meta = encodeChunk([
    { tick: 0, bytes: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
    { tick: 0, bytes: [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20] },
  ]);
  const nameBytes = Array.from(new TextEncoder().encode('Guitarra Demo'));
  const evs: { tick: number; bytes: number[] }[] = [
    { tick: 0, bytes: [0xff, 0x03, ...writeVar(nameBytes.length), ...nameBytes] },
    { tick: 0, bytes: [0xc0, 25] },
  ];
  [38, 45, 50, 57].forEach((midi, idx) => {
    const tick = idx * 480;
    evs.push({ tick, bytes: [0x90, midi, 96] });
    evs.push({ tick: tick + 480, bytes: [0x80, midi, 0] });
  });
  const track = encodeChunk(evs);
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, ...writeU16(1), ...writeU16(2), ...writeU16(480)];
  return Buffer.from([...header, ...meta, ...track]);
}

test.describe('Biblioteca (Spec 009)', () => {
  test('el subtítulo coincide con la cantidad de ejemplos de fábrica', async ({ page }) => {
    await openRoute(page, '#/tablaturas');
    // Esperar a que IndexedDB termine de cargar los ejemplos (el estado inicial muestra `Fábrica (0)`).
    const factoryTab = page.getByRole('tab', { name: /^Fábrica \([1-9]\d*\)$/ });
    await expect(factoryTab).toBeVisible();
    const count = (await factoryTab.textContent())!.match(/\d+/)![0];
    await expect(page.locator('.brand-subtitle')).toContainText(`${count} Ejemplos de Fábrica`);
  });

  test('buscar y filtrar por instrumento', async ({ page }) => {
    await openRoute(page, '#/tablaturas');
    await page.getByRole('searchbox', { name: 'Buscar en biblioteca' }).fill('blues');
    await expect(page.getByText('Escala de Blues de E Menor', { exact: true })).toBeVisible();
    await expect(page.getByText('Calentamiento Cromático 1-2-3-4', { exact: true })).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Buscar en biblioteca' }).fill('');
    await page.getByRole('group', { name: 'Filtro por instrumento' }).getByRole('button', { name: 'Bajo' }).click();
    await page.getByRole('group', { name: 'Filtro por instrumento' }).getByRole('button', { name: 'Todos' }).click();
  });

  test('marcar un favorito lo muestra en la pestaña Favoritos', async ({ page }) => {
    await openRoute(page, '#/tablaturas');
    await page.getByRole('button', { name: 'Marcar favorito' }).first().click();
    await page.getByRole('tab', { name: 'Favoritos' }).click();
    await expect(page.getByRole('button', { name: 'Practicar' })).toHaveCount(1);
  });

  test('importar MIDI sin afinación: elegir en diálogo, ver informe y abrir en Práctica (Spec 031)', async ({
    page,
  }, testInfo) => {
    await openRoute(page, '#/tablaturas');
    const fileInput = page.locator('.dropzone-card input[type="file"][multiple]');
    await fileInput.setInputFiles({
      name: 'demo-drop-d.mid',
      mimeType: 'audio/midi',
      buffer: buildExternalDropDMidiBuffer(),
    });

    const dialog = page.getByRole('dialog', { name: 'Importar MIDI' });
    await expect(dialog).toBeVisible();
    const tuningSelect = dialog.getByLabel('Afinación');
    await expect(tuningSelect).toHaveValue('guitar6-drop-d');
    await expect(dialog).toContainText('Sugerida: la nota más grave es D2');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('dialogo-midi.png'), fullPage: true });

    await tuningSelect.selectOption('guitar6-whole-down');
    await dialog.getByRole('button', { name: 'Importar' }).click();

    const report = page.locator('.midi-import-report');
    await expect(report).toBeVisible();
    await expect(report).toHaveAttribute('aria-live', 'polite');
    await expect(report).toContainText('Guitarra Demo: D estándar (elegida al importar)');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('informe-midi.png'), fullPage: true });

    const card = page
      .getByText('demo-drop-d', { exact: true })
      .locator('xpath=ancestor::*[.//button[normalize-space()="Practicar"]][1]');
    await card.getByRole('button', { name: 'Practicar' }).click();
    await expect(page.getByRole('region', { name: /^Partitura: demo-drop-d/ })).toBeVisible();
    await expect(page.locator('.score-viewport svg').first()).toBeVisible({ timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe('Práctica (Specs 009 y 012)', () => {
  test('reproducir, pausar y moverse por compases', async ({ page }) => {
    await openFactoryExample(page, 'Escala de Blues de E Menor');
    await page.getByRole('button', { name: '▶ Reproducir' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Reproduciendo|compás/i }).first()).toBeVisible();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: '▶|' }).click();
    await page.getByRole('button', { name: '50%' }).click();
    await expect(page.getByText('50% · ', { exact: false })).toBeVisible();
  });

  test('el diapasón en vivo va sobre un panel oscuro, no sobre el chasis', async ({ page }) => {
    await openFactoryExample(page, 'Escala de Blues de E Menor');
    await page.getByRole('button', { name: 'Diapasón en vivo' }).click();
    const box = page.locator('.live-instrument-box');
    await expect(box).toBeVisible();
    const colors = await page.evaluate(() => {
      const el = document.querySelector('.live-instrument-box')!;
      const chassis = getComputedStyle(document.documentElement).getPropertyValue('--bg-chassis');
      const probe = document.createElement('div');
      probe.style.color = chassis;
      document.body.appendChild(probe);
      const chassisRgb = getComputedStyle(probe).color;
      probe.remove();
      return { box: getComputedStyle(el).backgroundColor, chassis: chassisRgb };
    });
    expect(colors.box).not.toBe('rgba(0, 0, 0, 0)');
    expect(colors.box).not.toBe(colors.chassis);
    await expect(page.getByRole('img', { name: /Diapasón en vivo/ })).toBeVisible();
  });

  // Auditoría Q9: la batería no tiene tablatura; con «Solo Tab» alphaTab se quedaba sin pentagramas
  // y fallaba en su worker con «Cannot read properties of undefined (reading 'staves')».
  test('la pista de batería se dibuja también con «Solo Tab»', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('endurend_practice_prefs')) {
        localStorage.setItem('endurend_practice_prefs', JSON.stringify({ staveProfile: 'Tab' }));
      }
    });
    await openRoute(page, '#/tablaturas');
    await page.getByRole('button', { name: 'Batería', exact: true }).click();
    await page.getByRole('button', { name: 'Practicar' }).first().click();
    await expect(page.getByRole('region', { name: /^Partitura:/ })).toBeVisible();
    const partials = page.locator('.score-viewport .at-surface svg');
    await expect(partials.first()).toBeAttached();
    // Con la batería en pantalla, pasar a «Tab + Pentagrama» y volver a «Solo Tab» tampoco falla.
    const notation = page.getByRole('combobox', { name: 'Modo de notación' });
    await notation.selectOption('ScoreTab');
    await notation.selectOption('Tab');
    await expect(partials.first()).toBeAttached();
  });

  test('vista de acordes / capo y volver a la biblioteca', async ({ page }) => {
    await openFactoryExample(page, 'Escala de Blues de E Menor');
    await page.getByRole('button', { name: 'Acordes / Capo' }).click();
    await page.getByRole('button', { name: '← Biblioteca' }).click();
    await expect(page.getByRole('searchbox', { name: 'Buscar en biblioteca' })).toBeVisible();
  });
});

test.describe('Gimnasio de escalas (Specs 010 y 015)', () => {
  test('elegir escala, posición y practicar el ejercicio generado', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    const scale = page.getByRole('combobox', { name: 'Escala / Arpegio' });
    const blues = (await scale.locator('option').allTextContents()).find((o) => /blues/i.test(o));
    if (blues) await scale.selectOption({ label: blues });
    await page.getByRole('combobox', { name: 'Tonalidad' }).selectOption({ index: 7 });

    const position = page.getByRole('combobox', { name: 'Posición' });
    await position.selectOption({ index: 3 });
    await expect(position).toHaveValue('4');
    await expect(page.getByText(/^Posición 4 · trastes/).filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Posición siguiente ▶' }).click();
    await expect(position).toHaveValue('5');

    await page.getByRole('button', { name: 'Practicar ahora' }).click();
    await expect(page.getByRole('region', { name: /^Partitura:/ })).toBeVisible();
    await expect(tabsTools(page).getByRole('link', { name: 'Práctica' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  test('la alterada de Do arma sus acordes con siete letras: Cm7♭5 como iø7 (Spec 033 §2.2)', async ({
    page,
  }) => {
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('combobox', { name: 'Categoría' }).selectOption('melodic-minor');
    await page.getByRole('combobox', { name: 'Escala / Arpegio' }).selectOption('altered');
    await page.getByRole('combobox', { name: 'Tonalidad' }).selectOption('0');
    await expect(page.getByText('C  D♭  E♭  F♭  G♭  A♭  B♭')).toBeVisible();
    await expect(page.getByText(/^Sobre el dominante: ♭2 = D♭/)).toBeVisible();
    const first = page.locator('[data-harmony-chord="0"]');
    await expect(first).toContainText('iø7');
    await expect(first).toContainText('Cm7♭5');
  });

  test('tocar una tónica del mástil empieza la escala desde ahí (Spec 029)', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('combobox', { name: 'Escala / Arpegio' }).selectOption('blues-minor');
    await page.getByRole('combobox', { name: 'Tonalidad' }).selectOption('4');
    await expect(page.getByRole('combobox', { name: 'Digitación' })).toHaveValue('caged');
    const position = page.getByRole('combobox', { name: 'Posición' });
    await expect(page.getByText('También podés tocar una tónica del mástil para empezar desde ahí.')).toBeVisible();

    const name = 'Tónica E, 5.ª cuerda, traste 7. Empezar desde aquí';
    const neck = page.locator('.scale-neck-box');
    // Área táctil de al menos 44 × 44 px (Spec 024) en horizontal, zurdo y vertical.
    for (const toggle of [null, 'Zurdo', 'Mástil vertical', 'Zurdo'] as const) {
      if (toggle) await neck.getByRole('button', { name: toggle, exact: true }).click();
      const target = neck.getByRole('button', { name });
      await target.scrollIntoViewIfNeeded();
      const box = await target.boundingBox();
      expect(box, `${toggle ?? 'horizontal'}`).not.toBeNull();
      expect(box!.width, `${toggle ?? 'horizontal'}`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${toggle ?? 'horizontal'}`).toBeGreaterThanOrEqual(44);
    }
    await neck.getByRole('button', { name: 'Mástil vertical', exact: true }).click();

    await neck.getByRole('button', { name }).click();
    await expect(position).toHaveValue('4');
    await expect(position.locator('option:checked')).toHaveText(/^Posición 4 · trastes 7–11 · desde 5\.ª cuerda, traste 7/);
    await expect(neck.getByText('Posición 4 · trastes 7–11 · desde 5.ª cuerda, traste 7 · forma de Am')).toBeVisible();

    // El ejercicio generado empieza en esa nota: 5.ª cuerda (5.ª fila de la grilla), traste 7.
    await page.getByRole('button', { name: 'Abrir en Editor' }).click();
    const firstBeat = page
      .getByRole('region', { name: 'Editor rápido de compases' })
      .locator('.editor-beat-col')
      .first();
    const cells = firstBeat.locator('.editor-cell-btn');
    await expect(cells).toHaveCount(6);
    await expect(cells.nth(4)).toHaveText('7');
    for (const i of [0, 1, 2, 3, 5]) await expect(cells.nth(i)).not.toHaveText(/\d/);
  });

  test('cambiar la etiqueta de las notas del diapasón', async ({ page }) => {
    await openRoute(page, '#/tablaturas/escalas');
    const labels = page.getByRole('group', { name: 'Etiqueta de notas' });
    for (const mode of ['Nota', 'Intervalo', 'Grado']) {
      await labels.getByRole('button', { name: mode }).click();
      await expect(labels.getByRole('button', { name: mode })).toHaveAttribute('aria-pressed', 'true');
    }
  });

  test('los selectores del gimnasio tienen ancho suficiente sin truncarse en móvil ni escritorio (U2)', async ({
    page,
  }) => {
    await openRoute(page, '#/tablaturas/escalas');
    const controls = page.locator('.gym-controls');
    for (const label of ['Digitación', 'Patrón melódico', 'Escala / Arpegio'] as const) {
      const box = await controls.getByLabel(label).boundingBox();
      expect(box, label).not.toBeNull();
      expect(box!.width, `${label} truncado (${box!.width}px)`).toBeGreaterThanOrEqual(260);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test.describe('Editor (Spec 013)', () => {
  test('escribir un traste, deshacer y rehacer', async ({ page, isMobile }) => {
    test.skip(isMobile, 'el editor se maneja con teclado físico');
    await openRoute(page, '#/tablaturas/escalas');
    await page.getByRole('button', { name: 'Abrir en Editor' }).click();
    const quick = page.getByRole('region', { name: 'Editor rápido de compases' });
    await expect(quick).toBeVisible();
    await waitForScoreDrawn(page);
    const undo = page.getByRole('button', { name: '↶ Deshacer' });
    const redo = page.getByRole('button', { name: '↷ Rehacer' });
    await expect(undo).toBeDisabled();

    await quick.getByRole('button', { name: '—' }).first().click();
    await page.keyboard.press('5');
    await expect(undo).toBeEnabled();

    await page.keyboard.press('Control+z');
    await expect(undo).toBeDisabled();
    await expect(redo).toBeEnabled();
    await page.keyboard.press('Control+y');
    await expect(undo).toBeEnabled();
  });
});
