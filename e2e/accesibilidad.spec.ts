// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, openRoute, test } from './fixtures/test';

const SECTIONS = ['#/afinador', '#/acordes/diccionario', '#/metronomo', '#/tablaturas'] as const;
const EVERY_VIEW = [
  ...SECTIONS,
  '#/acordes/identificar',
  '#/acordes/tonalidad',
  '#/acordes/progresiones',
  '#/acordes/oido',
  '#/tablaturas/escalas',
  '#/tablaturas/estudio',
  '#/tablaturas/practica',
  '#/tablaturas/catalogos',
] as const;

test.describe('Accesibilidad básica (Spec 024)', () => {
  test('el diálogo «Atajos de teclado» atrapa el foco y lo devuelve con Esc', async ({ page }) => {
    await openRoute(page, '#/afinador');
    const trigger = page.getByRole('button', { name: 'Atajos de teclado' });
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const inside = await dialog.evaluate((d) => d.contains(document.activeElement));
      expect(inside, `el foco salió del diálogo tras ${i + 1} Tab`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('cada sección se recorre con Tab y todo control enfocado tiene nombre', async ({ page }) => {
    // 160 pulsaciones de Tab: con la máquina cargada, Firefox pasó de los 45 s (27/12/2026).
    test.slow();
    for (const hash of SECTIONS) {
      await openRoute(page, hash);
      const unnamed: string[] = [];
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const label =
            el.getAttribute('aria-label') ||
            el.getAttribute('aria-labelledby') ||
            (el as HTMLInputElement).labels?.[0]?.textContent ||
            el.getAttribute('title') ||
            el.textContent;
          return { tag: el.tagName, html: el.outerHTML.slice(0, 120), named: !!label?.trim() };
        });
        if (info && !info.named) unnamed.push(info.html);
      }
      expect(unnamed, `controles sin nombre accesible en ${hash}`).toEqual([]);
    }
  });

  test('las áreas táctiles móviles miden al menos 44 × 44 px', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'solo celular (< 900 px)');
    test.slow();
    for (const hash of EVERY_VIEW) {
      await openRoute(page, hash);
      const small = await page.evaluate(() => {
        const size = (el: Element) => el.getBoundingClientRect();
        const fits = (el: Element | null) => Boolean(el && size(el).width >= 43.5 && size(el).height >= 43.5);
        return (
          [...document.querySelectorAll<HTMLElement>('button, a[href], select, summary, input, [role="tab"]')]
            .filter((el) => el.checkVisibility() && !el.closest('[aria-hidden="true"]') && size(el).width > 1)
            // El ancho de cada traste lo fija el dibujo del mástil; el alto sí se controla.
            .filter((el) => (el.closest('.fretboard-viewport') ? size(el).height < 43.5 : !fits(el)))
            // Un campo dentro de su etiqueta se toca en toda la etiqueta.
            .filter((el) => !fits(el.closest('label')))
            .map((el) => {
              const name = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 40);
              return `${name} (${Math.round(size(el).width)}×${Math.round(size(el).height)})`;
            })
        );
      });
      expect(small, `controles de menos de 44 × 44 px en ${hash}`).toEqual([]);
    }
  });
});

test.describe('Movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sin animaciones CSS en curso, también con el metrónomo sonando', async ({ page }) => {
    await openRoute(page, '#/metronomo');
    await page.getByRole('button', { name: 'INICIAR METRÓNOMO' }).click();
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Acordes' }).click();
    await expect(page.getByRole('region', { name: 'Metrónomo en marcha' })).toBeVisible();
    await page.waitForTimeout(800);
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
        .map((a) => (a as CSSAnimation).animationName ?? 'anim')
    );
    expect(running).toEqual([]);
    const lit = await page.locator('.metronome-beat-led').first().getAttribute('class');
    expect(lit).toContain('is-static');
    await page.getByRole('region', { name: 'Metrónomo en marcha' }).getByRole('button', { name: 'Detener' }).click();
  });
});
