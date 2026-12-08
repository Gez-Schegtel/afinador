// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChordNameTooltip } from './ChordNameTooltip';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <div>
        <ChordNameTooltip
          symbol="Am7/C"
          inversion="1ª inversión"
          fullName="A menor séptima, con bajo en C (1ª inversión)"
          spokenName="A menor séptima, con bajo en C (1ª inversión)"
          symbolClassName="chord-symbol"
        />
        <button type="button" id="otro">otro</button>
      </div>
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const trigger = () => container.querySelector('.chord-tip-trigger') as HTMLButtonElement;
const tip = () => container.querySelector('[role="tooltip"]');

function pointer(type: string, el: Element, pointerType: string) {
  const ev = new MouseEvent(type, { bubbles: true });
  Object.defineProperty(ev, 'pointerType', { value: pointerType });
  act(() => {
    el.dispatchEvent(ev);
  });
}

describe('ChordNameTooltip (Spec 039 §2.1.1)', () => {
  it('muestra solo el cifrado con la inversión y describe el nombre hablado', () => {
    expect(container.querySelector('.chord-symbol')?.textContent).toBe('Am7/C');
    expect(trigger().textContent).toBe('Am7/C (1ª inversión)');
    expect(tip()).toBeNull();
    const descId = trigger().getAttribute('aria-describedby')!;
    expect(document.getElementById(descId)?.textContent).toBe(
      'A menor séptima, con bajo en C (1ª inversión)'
    );
    expect(trigger().hasAttribute('title')).toBe(false);
  });

  it('se abre con el puntero y se cierra al sacarlo', () => {
    const wrap = container.querySelector('.chord-tip')!;
    // React arma onPointerEnter/Leave a partir de pointerover/pointerout.
    pointer('pointerover', wrap, 'mouse');
    expect(tip()?.textContent).toBe('A menor séptima, con bajo en C (1ª inversión)');
    pointer('pointerout', wrap, 'mouse');
    expect(tip()).toBeNull();
  });

  it('la leyenda abierta con el teclado se cierra al perder el foco', () => {
    act(() => trigger().focus());
    expect(tip()).not.toBeNull();
    act(() => (container.querySelector('#otro') as HTMLButtonElement).focus());
    expect(tip()).toBeNull();
  });

  it('la leyenda abierta al tocar sigue abierta si el botón pierde el foco', () => {
    pointer('pointerdown', trigger(), 'touch');
    act(() => trigger().click());
    act(() => trigger().blur());
    expect(tip()).not.toBeNull();
  });

  it('se abre con el foco del teclado y se cierra con Esc', () => {
    act(() => trigger().focus());
    expect(tip()).not.toBeNull();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(tip()).toBeNull();
  });

  it('al tocar alterna la leyenda y tocar fuera la cierra', () => {
    pointer('pointerdown', trigger(), 'touch');
    act(() => trigger().click());
    expect(tip()).not.toBeNull();
    pointer('pointerdown', container.querySelector('#otro')!, 'touch');
    expect(tip()).toBeNull();

    pointer('pointerdown', trigger(), 'touch');
    act(() => trigger().click());
    expect(tip()).not.toBeNull();
    pointer('pointerdown', trigger(), 'touch');
    act(() => trigger().click());
    expect(tip()).toBeNull();
  });
});
