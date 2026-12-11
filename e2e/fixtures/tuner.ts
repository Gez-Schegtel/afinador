// SPDX-License-Identifier: GPL-3.0-or-later
import type { Page } from '@playwright/test';
import { expect, openRoute } from './test';

/** Abre el afinador y activa la entrada (el micrófono simulado ya tiene permiso). */
export async function startTuner(page: Page): Promise<void> {
  await openRoute(page, '#/afinador');
  await page.getByRole('button', { name: 'ACTIVAR AFINADOR' }).click();
  await expect(page.getByRole('button', { name: 'DETENER ENTRADA' })).toBeVisible();
}

export const tunerVisor = (page: Page) =>
  page.getByRole('region', { name: 'Visor del afinador cromático' });

export const tunerStatus = (page: Page) => tunerVisor(page).getByRole('status');

/** Botón «⚙ Ajustes» del afinador: solo existe en el celular (Spec 042). */
export const tunerSettingsButton = (page: Page) => page.getByRole('button', { name: /^⚙ Ajustes/ });

/**
 * Deja a la vista los ajustes del afinador (modo, calibración y opciones): en el celular abre el
 * panel desde abajo; en escritorio ya están en la columna derecha y no hace nada.
 */
export async function openTunerSettings(page: Page): Promise<void> {
  const button = tunerSettingsButton(page);
  if (await button.isVisible()) {
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Ajustes del afinador' })).toBeVisible();
  }
}

/** Cierra el panel de ajustes si está abierto (celular). */
export async function closeTunerSettings(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Ajustes del afinador' });
  if (await dialog.isVisible()) {
    await dialog.getByRole('button', { name: '✕ Cerrar' }).click();
    await expect(dialog).toBeHidden();
  }
}
