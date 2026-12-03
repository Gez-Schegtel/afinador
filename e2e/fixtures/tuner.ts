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
