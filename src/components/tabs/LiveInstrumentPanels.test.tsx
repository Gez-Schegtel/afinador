// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VirtualKeyboard } from './VirtualKeyboard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/**
 * Regresión: el diapasón y el teclado en vivo se dibujaban directamente sobre el chasis dorado
 * (`--bg-chassis`), donde trastes y cuerdas (`--border-chassis`, `--text-muted`) casi no se veían.
 * Deben ir dentro de un panel oscuro (`panel-card`, fondo `--bg-panel`), como ChordPro y la batería.
 * El diapasón lo comprueba `e2e/tablaturas.spec.ts` midiendo el color real; el teclado, esta prueba.
 */
describe('Instrumentos en vivo sobre panel oscuro (contraste Spec 024)', () => {
  it('VirtualKeyboard usa panel-card', () => {
    act(() => root.render(<VirtualKeyboard activeMidis={[]} />));
    const box = container.querySelector('.live-instrument-box');
    expect(box?.classList.contains('panel-card')).toBe(true);
  });
});
