// SPDX-License-Identifier: GPL-3.0-or-later
/** Ayudas de «Que me escuche» (Spec 050). */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { LISTEN_SCALE_NOTES } from './audio';
import { expect, openRoute } from './test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
export const LISTEN_TOTAL = LISTEN_SCALE_NOTES.length;

const listenDialog = (page: Page) => page.getByRole('dialog', { name: 'Pentatónica Menor en A' });

/** Guarda los micrófonos que abre la página, para comprobar que se apagan. */
export async function trackMicrophones(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const opened: MediaStreamTrack[] = [];
    Object.assign(window, { __micTracks: opened });
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      opened.push(...stream.getTracks());
      return stream;
    };
  });
}

export const liveMicrophones = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __micTracks: MediaStreamTrack[] }).__micTracks.filter(
        (t) => t.readyState === 'live'
      ).length
  );

export async function openListen(page: Page): Promise<Locator> {
  await openRoute(page, '#/tablaturas/escalas');
  await page.getByRole('combobox', { name: 'Escala / Arpegio' }).selectOption('pentatonic-minor');
  await page.getByRole('combobox', { name: 'Tonalidad' }).selectOption('9');
  await page.getByRole('combobox', { name: 'Posición' }).selectOption('3');
  await page.getByRole('button', { name: 'Que me escuche' }).click();
  const dialog = listenDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** Los botones a la vista miden al menos 44×44 px en el celular. */
export async function expectTouchTargets(dialog: Locator): Promise<void> {
  for (const button of await dialog.getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height), await button.innerText()).toBeGreaterThanOrEqual(44);
  }
}
