// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyFinderPanel } from './KeyFinderPanel';
import { STORAGE_KEY_FINDER, appendKeyFinderChord } from './key-finder-storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function mount(onOpenInGym = vi.fn()) {
  act(() => root.render(<KeyFinderPanel onOpenInGym={onOpenInGym} />));
  return onOpenInGym;
}

function button(name: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name
  );
  if (!found) throw new Error(`No hay botón «${name}»`);
  return found;
}

function typeChords(text: string) {
  const input = container.querySelector<HTMLInputElement>('input.key-finder-text')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => {
    input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

function chipSymbols(): string[] {
  return [...container.querySelectorAll('ol[aria-label="Acordes de la lista"] .key-chip-symbol')].map(
    (el) => el.textContent ?? ''
  );
}

function cards(): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('article.key-card')];
}

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
});

describe('KeyFinderPanel (Spec 035)', () => {
  it('tiene el campo «Escribí los acordes» con su etiqueta', () => {
    mount();
    const input = container.querySelector<HTMLInputElement>('input.key-finder-text')!;
    expect(container.querySelector(`label[for="${input.id}"]`)?.textContent).toBe('Escribí los acordes');
    expect(button('Agregar acordes')).toBeTruthy();
  });

  it('escribe Am F C G y muestra A menor primero con sus números romanos', () => {
    mount();
    typeChords('Am F C G');
    expect(chipSymbols()).toEqual(['Am', 'F', 'C', 'G']);
    const [first, second] = cards();
    expect(first!.textContent).toContain('A menor');
    expect(first!.textContent).toContain('relativa de C mayor');
    expect(first!.textContent).toContain('contiene los 4 acordes');
    expect(first!.textContent).toContain('Am = i');
    expect(first!.textContent).toContain('G = ♭VII');
    expect(second!.textContent).toContain('C mayor');
    expect(container.querySelector('[role="status"]')!.textContent).toBe(
      'Mejor tonalidad: A menor, contiene los 4 acordes'
    );
  });

  it('marca el cifrado que no reconoce y no lo suma', () => {
    mount();
    typeChords('Am Xq7 G');
    expect(container.querySelector('[role="alert"]')!.textContent).toContain('No reconozco “Xq7”');
    expect(chipSymbols()).toEqual(['Am', 'G']);
  });

  it('reordena con los botones de cada ficha (el foco sigue al acorde), quita y vacía la lista', () => {
    mount();
    typeChords('C F G');
    const moveLeft = button('Mover G a la izquierda');
    act(() => moveLeft.focus());
    act(() => moveLeft.click());
    expect(chipSymbols()).toEqual(['C', 'G', 'F']);
    expect(document.activeElement).toBe(button('Mover G a la izquierda'));
    act(() => button('Quitar C').click());
    expect(chipSymbols()).toEqual(['G', 'F']);
    act(() => button('Vaciar lista').click());
    expect(chipSymbols()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_FINDER)!).chords).toEqual([]);
  });

  it('abre el Gimnasio en la tónica y la escala de la candidata', () => {
    const onOpenInGym = mount();
    typeChords('Am F C G');
    act(() => button('Abrir A menor en el Gimnasio', cards()[0]!).click());
    expect(onOpenInGym).toHaveBeenCalledWith({ root: 'A', scaleId: 'aeolian' });
  });

  it('lee la lista guardada por «Agregar a la lista» de Identificar', () => {
    appendKeyFinderChord('Dm7');
    appendKeyFinderChord('G7');
    mount();
    expect(chipSymbols()).toEqual(['Dm7', 'G7']);
    expect(container.querySelector('.key-card-modes')!.textContent).toContain('D dórico');
  });

  it('pide al menos 2 acordes y no pasa de 8', () => {
    mount();
    typeChords('C');
    expect(container.textContent).toContain('Agregá al menos 2 acordes');
    typeChords('C D E F G A B C D');
    expect(chipSymbols()).toHaveLength(8);
    expect(container.querySelector('[role="alert"]')!.textContent).toContain(
      'La lista admite hasta 8 acordes'
    );
  });
});
