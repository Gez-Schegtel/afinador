// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScoreDocument } from '../../core/tabs/model';
import { ScaleGym } from './ScaleGym';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  localStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderGym(saved: Record<string, unknown> = {}) {
  localStorage.setItem('endurend_scale_gym', JSON.stringify(saved));
  const onPractice = vi.fn<(doc: ScoreDocument) => void>();
  act(() => {
    root.render(<ScaleGym onPracticeDocument={onPractice} onSaveDocument={async () => {}} />);
  });
  return onPractice;
}

/** El `<select>` del campo cuya etiqueta empieza con `label`. */
function field(label: string): HTMLSelectElement {
  const span = [...container.querySelectorAll('.gym-field > span')].find((s) =>
    s.textContent?.startsWith(label)
  );
  const select = span?.parentElement?.querySelector('select');
  if (!select) throw new Error(`No hay campo «${label}»`);
  return select;
}

const optionTexts = (select: HTMLSelectElement) => [...select.options].map((o) => o.text);

function choose(select: HTMLSelectElement, value: string) {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Gimnasio de Escalas (Spec 010)', () => {
  it('ofrece tantas posiciones como existen para la escala y el sistema', () => {
    renderGym({ scaleId: 'dorian', system: '3nps' });
    expect(optionTexts(field('Posición'))).toHaveLength(7);

    choose(field('Digitación'), 'caged');
    expect(optionTexts(field('Posición'))).toHaveLength(5);
  });

  it('con la cromática no ofrece 3NPS y usa cajas aunque estuviera guardado', () => {
    renderGym({ scaleId: 'chromatic', system: '3nps' });
    const systems = field('Digitación');
    expect([...systems.options].map((o) => o.value)).not.toContain('3nps');
    expect(systems.value).toBe('caged');
  });

  it('en sweep muestra las inversiones con su traste, la cantidad de cuerdas y desactiva «desde la tónica»', () => {
    renderGym({ scaleId: 'arp-min', rootPc: 9, system: 'sweep', position: 3 });
    expect(optionTexts(field('Posición'))).toEqual([
      'Posición 1 · traste 3 (desde ♭3)',
      'Posición 2 · traste 7 (desde 5)',
      'Posición 3 · traste 12 (desde 1)',
      'Posición 4 · traste 15 (desde ♭3)',
    ]);
    expect(optionTexts(field('Cuerdas del sweep'))).toEqual(['3 cuerdas', '4 cuerdas', '5 cuerdas']);
    const fromRoot = [...container.querySelectorAll('label.toggle-row')]
      .find((l) => l.textContent?.includes('Empezar y terminar'))!
      .querySelector('input')!;
    expect(fromRoot.disabled).toBe(true);
  });

  it('«Practicar ahora» genera la partitura con la posición y la armadura elegidas', () => {
    const onPractice = renderGym({ scaleId: 'ionian', rootPc: 10, system: 'caged', position: 2 });
    const button = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Practicar ahora'
    )!;
    act(() => button.click());
    expect(onPractice).toHaveBeenCalledTimes(1);
    const doc = onPractice.mock.calls[0]![0];
    expect(doc.subtitle).toContain('Pos. 2');
    // «A♯ / B♭» mayor se escribe como Si♭ mayor (2 bemoles), no como La♯ mayor.
    expect(doc.title).toBe('Jónico (Mayor) en B♭');
    expect(doc.masterBars[0]!.keySignature.fifths).toBe(-2);
  });
});
