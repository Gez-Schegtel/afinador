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

function improvList(label: string): HTMLElement {
  const list = container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!list) throw new Error(`No hay lista «${label}»`);
  return list;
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
  vi.restoreAllMocks();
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
    // La línea de modos de la Spec 035 pasó a «Escalas para improvisar» (Spec 040 §2.1).
    expect(improvList('Escalas para toda la progresión').textContent).toContain('D dórico');
  });

  it('pide al menos 2 acordes y no pasa de 32', () => {
    mount();
    typeChords('C');
    expect(container.textContent).toContain('Agregá al menos 2 acordes');
    const thirtyThree = Array.from({ length: 33 }, (_, i) => (i % 2 === 0 ? 'C' : 'G')).join(' ');
    typeChords(thirtyThree);
    expect(chipSymbols()).toHaveLength(32);
    expect(container.querySelector('[role="alert"]')!.textContent).toContain(
      'La lista admite hasta 32 acordes'
    );
  });

  it('muestra las escalas para improvisar de la mejor candidata y cambia al elegir otra (Spec 040)', () => {
    mount();
    typeChords('Am F C G');
    const heading = container.querySelector('.improv-heading')!;
    expect(heading.textContent).toBe('Escalas para improvisar en A menor');
    expect(container.querySelector('.improv-section [role="status"]')!.textContent).toBe(
      'Escalas para improvisar en A menor: A eólico, A menor pentatónica, A blues menor, G mixolidio'
    );
    const titles = () =>
      [...improvList('Escalas para toda la progresión').querySelectorAll('.improv-scale-title')].map(
        (el) => el.textContent
      );
    expect(titles().slice(0, 3)).toEqual(['A eólico', 'A menor pentatónica', 'A blues menor']);
    expect(button('Escalas para improvisar en A menor', cards()[0]!).getAttribute('aria-pressed')).toBe('true');

    act(() => button('Escalas para improvisar en C mayor', cards()[1]!).click());
    expect(heading.textContent).toBe('Escalas para improvisar en C mayor');
    expect(button('Escalas para improvisar en C mayor', cards()[1]!).getAttribute('aria-pressed')).toBe('true');
    expect(button('Escalas para improvisar en A menor', cards()[0]!).getAttribute('aria-pressed')).toBe('false');
    expect(titles()[0]).toBe('C jónico');
  });

  it('cambia a «Acorde por acorde», guarda la vista y abre el Gimnasio en E frigio dominante', () => {
    const onOpenInGym = mount();
    typeChords('Am Dm E7 Am');
    expect(improvList('Escalas para toda la progresión').textContent).toContain('A menor armónica (para el E7)');
    const perChord = button('Acorde por acorde');
    expect(perChord.getAttribute('aria-pressed')).toBe('false');
    act(() => perChord.click());
    expect(perChord.getAttribute('aria-pressed')).toBe('true');
    expect(button('Toda la progresión').getAttribute('aria-pressed')).toBe('false');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_FINDER)!).view).toBe('per-chord');

    const rows = [...improvList('Escalas acorde por acorde').querySelectorAll<HTMLElement>(':scope > li')];
    expect(rows.map((r) => r.querySelector('.improv-scale-title')!.textContent)).toEqual([
      'Am → A eólico',
      'Dm → D dórico',
      'E7 → E frigio dominante (menor armónica)',
      'Am → A eólico',
    ]);
    // Notas del acorde resaltadas y nota a evitar con texto, no solo con color.
    expect(rows[0]!.querySelector('.is-avoid')!.textContent).toBe('F (a evitar)');
    expect(rows[0]!.textContent).toContain('Evitá F: choca con la 5.ª de Am.');
    expect([...rows[2]!.querySelectorAll('.is-chord-tone')].map((n) => n.firstChild!.textContent)).toEqual([
      'E', 'G♯', 'B', 'D',
    ]);
    act(() => button('Abrir E frigio dominante en el Gimnasio', rows[2]!).click());
    expect(onOpenInGym).toHaveBeenCalledWith({ root: 'E', scaleId: 'phrygian-dominant' });

    // Al volver a montar, la vista elegida sigue.
    act(() => root.unmount());
    root = createRoot(container);
    mount();
    expect(button('Acorde por acorde').getAttribute('aria-pressed')).toBe('true');
  });

  it('en celular muestra 4 escalas de la progresión y «Ver más escalas»', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList
    );
    mount();
    // C G en C mayor: jónico, pentatónica, blues y 4 modos (C lidio, C mixolidio, G jónico, G mixolidio).
    typeChords('C G');
    const count = () => improvList('Escalas para toda la progresión').querySelectorAll(':scope > li').length;
    expect(count()).toBe(4);
    act(() => button('Ver más escalas').click());
    expect(count()).toBeGreaterThan(4);
  });

  it('el «i» del empate aparece solo en D♯/E♭ menor y F♯/G♭ mayor y explica la escritura (Spec 041)', () => {
    mount();
    typeChords('Ebm Abm Bb7');
    const best = cards()[0]!;
    expect(best.querySelector('h3')!.textContent).toBe('E♭ menor (relativa de G♭ mayor)');
    const tip = button('Por qué E♭ menor y no D♯ menor', best);
    expect(tip.getAttribute('aria-expanded')).toBe('false');
    act(() => tip.click());
    expect(tip.getAttribute('aria-expanded')).toBe('true');
    const live = document.getElementById(tip.getAttribute('aria-controls')!)!;
    expect(live.getAttribute('role')).toBe('status');
    expect(live.textContent).toContain('E♭ menor también se escribe D♯ menor');
    expect(live.textContent).toContain('porque coincide con cómo escribiste los acordes');
    // La sección de escalas para improvisar repite el «i» de la misma tonalidad.
    expect(container.querySelectorAll('[aria-label="Por qué E♭ menor y no D♯ menor"]')).toHaveLength(2);

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(tip.getAttribute('aria-expanded')).toBe('false');
    expect(live.textContent).toBe('');

    act(() => tip.click());
    act(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
    expect(tip.getAttribute('aria-expanded')).toBe('false');

    act(() => button('Vaciar lista').click());
    typeChords('C F G');
    expect(cards().length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.info-tip')).toHaveLength(0);

    act(() => button('Vaciar lista').click());
    typeChords('D#m G#m A#7');
    expect(cards()[0]!.querySelector('h3')!.textContent).toBe('D♯ menor (relativa de F♯ mayor)');
    expect(button('Por qué D♯ menor y no E♭ menor', cards()[0]!)).toBeTruthy();
  });

  it('el «i» de dobles alteraciones aparece en la blues de E♭ menor y en B♭ alterada (Spec 043)', () => {
    mount();
    typeChords('Ebm Abm Bb7');
    const whole = improvList('Escalas para toda la progresión');
    const bluesTip = button('Cómo se escribe E♭ blues menor', whole);
    act(() => bluesTip.click());
    const live = document.getElementById(bluesTip.getAttribute('aria-controls')!)!;
    expect(live.textContent).toBe(
      'Esta escala lleva B𝄫, que suena como A. Se escribe así para que cada nota de la escala use su propia letra; en el instrumento se toca igual que A.'
    );
    // Las escalas sin dobles alteraciones no llevan «i».
    expect(whole.querySelector('[aria-label="Cómo se escribe E♭ menor pentatónica"]')).toBeNull();

    act(() => button('Acorde por acorde').click());
    const perChord = improvList('Escalas acorde por acorde');
    expect(perChord.textContent).toContain('B♭ alterada');
    expect(perChord.textContent).not.toContain('A♯ alterada');
    const alteredTip = button('Cómo se escribe B♭ alterada', perChord);
    act(() => alteredTip.click());
    expect(document.getElementById(alteredTip.getAttribute('aria-controls')!)!.textContent).toContain(
      'Esta escala lleva E𝄫, que suena como D.'
    );
  });

  it('arma acordes con el constructor integrado, muestra notas, limpia alteraciones y agrega a la lista (Spec 045)', () => {
    mount();
    const builder = container.querySelector<HTMLFieldSetElement>('fieldset.key-builder')!;
    const [rootSelect, qualitySelect, bassSelect] = [
      ...builder.querySelectorAll<HTMLSelectElement>('select'),
    ];
    const changeSelect = (sel: HTMLSelectElement, val: string) => {
      act(() => {
        sel.value = val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };

    // A (índice 13) + maj7 + ♯11 → Amaj7(♯11)
    changeSelect(rootSelect!, '13');
    changeSelect(qualitySelect!, 'maj7');
    act(() => button('♯11 (oncena aumentada)', builder).click());
    expect(builder.querySelector('.key-builder-symbol')!.textContent).toBe('Amaj7(♯11)');
    expect(builder.querySelector('.key-builder-notes')!.textContent).toContain('A C♯ E G♯ D♯');
    act(() => button('Agregar acorde', builder).click());

    // B♭ (índice 15) + 7 + ♭9 + ♭13 + bajo F (índice 7) → B♭7(♭9,♭13)/F
    act(() => button('Limpiar alteraciones', builder).click());
    changeSelect(rootSelect!, '15');
    changeSelect(qualitySelect!, '7');
    act(() => button('♭9 (novena menor)', builder).click());
    act(() => button('♭13 (trecena menor)', builder).click());
    changeSelect(bassSelect!, '7');
    expect(builder.querySelector('.key-builder-symbol')!.textContent).toBe('B♭7(♭9,♭13)/F');
    act(() => button('Agregar acorde', builder).click());

    expect(chipSymbols()).toEqual(['Amaj7(♯11)', 'B♭7(♭9,♭13)/F']);
    expect(container.querySelector('.key-chips-count')!.textContent).toBe('Acordes (2 de 32)');

    // Limpiar alteraciones quita las alteraciones y el bajo opcional.
    act(() => button('Limpiar alteraciones', builder).click());
    expect(builder.querySelector('.key-builder-symbol')!.textContent).toBe('B♭7');
  });
});
