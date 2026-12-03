// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Prueba «del mono» (Spec 028 §2.7): toca controles al azar en cada sección y verifica las guardas
 * de §2.4 (sin errores en la consola, sin pedidos externos). La semilla es fija para que una falla
 * se pueda reproducir: `MONO_SEED=1234 npm run e2e -- mono`.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, openRoute, test } from './fixtures/test';

const SEED = Number(process.env.MONO_SEED ?? 20261203);
const ACTIONS_PER_SECTION = Number(process.env.MONO_ACTIONS ?? 60);

/** Controles que abren el diálogo de impresión o el selector de archivos del sistema. */
const SKIP_NAMES = /Imprimir|Generar PDF|Abrir o Importar|Restaurar Backup|Importar|Cargar SoundFont|Elegir archivo/i;

/** Generador pseudoaleatorio reproducible (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function candidates(page: Page): Promise<Locator[]> {
  const all = page.locator(
    'button:visible:enabled, a[href^="#"]:visible, select:visible:enabled, input[type="checkbox"]:visible:enabled, input[type="range"]:visible:enabled'
  );
  const count = await all.count();
  const out: Locator[] = [];
  for (let i = 0; i < count; i++) out.push(all.nth(i));
  return out;
}

async function act(target: Locator, rand: () => number): Promise<string> {
  const info = await target.evaluate(
    (el) => ({
      tag: el.tagName,
      type: (el as HTMLInputElement).type,
      min: el instanceof HTMLInputElement ? Number(el.min || 0) : 0,
      max: el instanceof HTMLInputElement ? Number(el.max || 100) : 100,
      step: el instanceof HTMLInputElement ? Number(el.step || 1) : 1,
      name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 50),
      options: el instanceof HTMLSelectElement ? el.options.length : 0,
    }),
    undefined,
    { timeout: 1500 }
  );
  if (SKIP_NAMES.test(info.name)) return `omitido «${info.name}»`;
  if (info.tag === 'SELECT') {
    if (info.options === 0) return 'select vacío';
    const index = Math.floor(rand() * info.options);
    await target.selectOption({ index }, { timeout: 1500 });
    return `select «${info.name}» → opción ${index}`;
  }
  if (info.type === 'range') {
    const min = Number.isFinite(info.min) ? info.min : 0;
    const max = Number.isFinite(info.max) && info.max > min ? info.max : min + 100;
    const step = Number.isFinite(info.step) && info.step > 0 ? info.step : 1;
    const stepsCount = Math.max(1, Math.floor((max - min) / step));
    const chosen = min + Math.floor(rand() * (stepsCount + 1)) * step;
    const clamped = Math.min(max, Number(chosen.toFixed(4)));
    await target.fill(String(clamped), { timeout: 1500 }).catch(() => undefined);
    return `slider «${info.name}»`;
  }
  await target.click({ timeout: 1500 });
  return `clic «${info.name}»`;
}

const START_ROUTES = [
  '#/afinador',
  '#/acordes/diccionario',
  '#/acordes/identificar',
  '#/metronomo',
  '#/tablaturas',
  '#/tablaturas/escalas',
] as const;

for (const [index, route] of START_ROUTES.entries()) {
  test(`mono desde ${route}`, async ({ page, guards }, testInfo) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      window.print = () => {};
    });
    const rand = mulberry32(SEED + index);
    const log: string[] = [];
    page.on('dialog', (d) => void d.dismiss());
    page.on('filechooser', () => undefined);
    await openRoute(page, route);

    for (let step = 0; step < ACTIONS_PER_SECTION; step++) {
      const list = await candidates(page);
      if (list.length === 0) break;
      const target = list[Math.floor(rand() * list.length)]!;
      const before = guards.pageErrors.length;
      let line: string;
      try {
        line = await act(target, rand);
      } catch {
        line = 'control desapareció antes de tocarlo';
      }
      log.push(`${step + 1}. ${page.url().split('#')[1] ?? ''} · ${line}`);
      if (guards.pageErrors.length > before) {
        log.push(`   ↳ ERROR: ${guards.pageErrors.slice(before).join(' | ')}`);
      }
      // Cerrar diálogos modales para que el mono no quede encerrado.
      if (await page.locator('[role="dialog"][aria-modal="true"]').count()) {
        await page.keyboard.press('Escape');
      }
    }

    await testInfo.attach('acciones-del-mono.txt', {
      body: `semilla ${SEED + index}\n${log.join('\n')}`,
      contentType: 'text/plain',
    });
    if (guards.pageErrors.length > 0) {
      console.log(`Semilla ${SEED + index} · ${route}\n${log.join('\n')}`);
    }
    // Las guardas comprueban al final que no hubo errores ni pedidos externos; además, la app
    // sigue respondiendo.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
}
