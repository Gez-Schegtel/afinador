// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseChordProText } from '../../core/music/chordpro';
import { standardTuningFor } from '../../core/music/tunings';
import { ChordProView } from './ChordProView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const SAMPLE_CHO = `{title: Demo ChordPro}
{key: C}
{capo: 2}
{c: Estribillo}
[C]Hola [G]mundo
[Am]Adiós [F]sol`;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

const origPrintDesc = Object.getOwnPropertyDescriptor(window, 'print');

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (origPrintDesc) {
    Object.defineProperty(window, 'print', origPrintDesc);
  } else {
    delete (window as { print?: unknown }).print;
  }
  document.body.classList.remove('is-printing-chordpro');
  document.getElementById('endurend-pdf-page-style')?.remove();
  vi.restoreAllMocks();
});

function buttonByText(text: string): HTMLButtonElement {
  const btn = [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text
  );
  if (!(btn instanceof HTMLButtonElement)) {
    throw new Error(`No se encontró botón «${text}»`);
  }
  return btn;
}

describe('ChordProView (Spec 012 / Spec 022 §2.3–§2.4)', () => {
  it('renderiza diagramas y letras, aplica capo, transposición, columnas y actualiza al cambiar la prop capo', async () => {
    const tuning = standardTuningFor('guitar6').notes;
    const docCapo2 = parseChordProText(SAMPLE_CHO);

    act(() => {
      root.render(<ChordProView chordProDoc={docCapo2} tuning={tuning} />);
    });

    const capoSelect = container.querySelector('select[aria-label="Cejilla Capo"]') as HTMLSelectElement;
    expect(capoSelect.value).toBe('2');
    expect(container.querySelectorAll('.chordpro-diagram-card')).toHaveLength(4);
    expect(container.textContent).toContain('Estribillo');
    expect(container.textContent).toContain('Hola');

    // Cambiar capo localmente y verificar recálculo de formas + badge "Suena ..."
    act(() => {
      capoSelect.value = '3';
      capoSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(capoSelect.value).toBe('3');
    expect(container.textContent).toContain('Suena C');

    // Cambiar documento con distinto capo inicial reinicia la selección derivada sin efecto
    const docCapo0 = parseChordProText(`{title: Otro}\n{key: G}\n{capo: 0}\n[G]Uno [D]dos`);
    act(() => {
      root.render(<ChordProView chordProDoc={docCapo0} tuning={tuning} />);
    });
    expect(capoSelect.value).toBe('0');

    // Transponer +1 st / -1 st y alternar bemoles/sostenidos y columnas
    act(() => {
      buttonByText('+1 st').click();
    });
    expect(container.textContent).toContain('Tono +1 st');

    act(() => {
      buttonByText('Sostenidos ♯').click();
    });
    expect(buttonByText('Bemoles ♭')).toBeTruthy();

    act(() => {
      buttonByText('1 Columna').click();
    });
    expect(container.querySelector('.chordpro-lyrics-sheet')?.classList.contains('cols-2')).toBe(true);

    // Paginar digitación con > y < en la primera tarjeta
    const firstPager = container.querySelector('.chordpro-diagram-card .voicing-pager')!;
    const counter = firstPager.querySelector('.tuning-changes')!;
    const before = counter.textContent;
    const nextBtn = firstPager.querySelectorAll('button')[1]!;
    if (!nextBtn.disabled) {
      act(() => {
        nextBtn.click();
      });
      expect(counter.textContent).not.toBe(before);
    }

    // Impresión limpia de ChordPro (Spec 030 §2.4)
    const printSpy = vi.fn();
    Object.defineProperty(window, 'print', { configurable: true, value: printSpy });
    act(() => {
      buttonByText('Imprimir / PDF').click();
    });
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains('is-printing-chordpro')).toBe(true);
    await act(async () => {
      window.dispatchEvent(new Event('afterprint'));
      await Promise.resolve();
    });
    expect(document.body.classList.contains('is-printing-chordpro')).toBe(false);
  });
});
