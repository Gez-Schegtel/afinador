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

describe('Gimnasio de Escalas (Specs 010 y 015)', () => {
  it('ofrece las posiciones reales por todo el mástil con rango y nombre CAGED cuando aplica', () => {
    renderGym({ scaleId: 'dorian', rootPc: 2, system: '3nps', neckFrets: 22 });
    const opts3nps = optionTexts(field('Posición'));
    expect(opts3nps).toHaveLength(11);
    expect(opts3nps[0]).toBe('Posición 1 · trastes 0–5');
    expect(opts3nps[0]).not.toContain('forma de');

    choose(field('Digitación'), 'caged');
    const optsCaged = optionTexts(field('Posición'));
    expect(optsCaged).toHaveLength(9);
    expect(optsCaged[0]).toMatch(/^Posición 1 · trastes 0–3 · forma de Rem$/);
  });

  it('con la cromática no ofrece 3NPS y usa cajas aunque estuviera guardado', () => {
    renderGym({ scaleId: 'chromatic', system: '3nps', neckFrets: 22 });
    const systems = field('Digitación');
    expect([...systems.options].map((o) => o.value)).not.toContain('3nps');
    expect(systems.value).toBe('caged');
  });

  it('en sweep muestra las inversiones con su traste, la cantidad de cuerdas y desactiva «desde la tónica»', () => {
    renderGym({ scaleId: 'arp-min', rootPc: 9, system: 'sweep', position: 3, neckFrets: 22 });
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
    const onPractice = renderGym({ scaleId: 'ionian', rootPc: 10, system: 'caged', position: 2, neckFrets: 22 });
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

  it('el selector Trastes respeta el valor por defecto de cada instrumento y amplía las posiciones (Spec 015 §2.1)', () => {
    renderGym({ scaleId: 'pentatonic-minor', rootPc: 4, system: 'caged' });
    const fretsSel = field('Trastes');
    expect([...fretsSel.options].map((o) => o.value)).toEqual(['20', '21', '22', '24']);
    expect(fretsSel.value).toBe('22');
    const count22 = optionTexts(field('Posición')).length;

    choose(fretsSel, '24');
    expect(optionTexts(field('Posición')).length).toBeGreaterThan(count22);

    choose(fretsSel, '20');
    expect(optionTexts(field('Posición')).length).toBeLessThan(count22);

    const instSel = container.querySelector('select[aria-label="Instrumento"]') as HTMLSelectElement;
    choose(instSel, 'bass4');
    expect(field('Trastes').value).toBe('20');

    choose(instSel, 'bass5');
    expect(field('Trastes').value).toBe('24');

    choose(instSel, 'bass6');
    expect(field('Trastes').value).toBe('24');

    choose(instSel, 'guitar7');
    expect(field('Trastes').value).toBe('22');
  });

  it('migra una posición guardada vieja sin neckFrets a la posición que contiene su traste inicial (Spec 015 §2.6)', () => {
    renderGym({ scaleId: 'pentatonic-minor', rootPc: 9, system: 'caged', position: 1 });
    const posSelect = field('Posición');
    expect(posSelect.value).toBe('3');
    expect(posSelect.selectedOptions[0]?.text).toBe('Posición 3 · trastes 5–8 · forma de Mim');
  });

  it('permite elegir posición tocando franjas, botones ◀ ▶ y flechas del teclado, y persiste etiquetas, vertical y zurdo (Spec 015 §2.4)', () => {
    localStorage.setItem(
      'endurend_practice_prefs',
      JSON.stringify({ zoomPct: 125, leftHanded: false })
    );
    renderGym({ scaleId: 'pentatonic-minor', rootPc: 9, system: 'caged', position: 1, neckFrets: 22 });

    // Clic en franja 4 actualiza el selector Posición
    const band4 = container.querySelector('[data-position-band="4"]');
    expect(band4).not.toBeNull();
    act(() => {
      band4!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(field('Posición').value).toBe('4');

    // Botones anterior / siguiente y flechas de teclado
    const prevBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Posición anterior')
    )!;
    act(() => prevBtn.click());
    expect(field('Posición').value).toBe('3');

    const viewport = container.querySelector('.neck-viewport') as HTMLDivElement;
    act(() => {
      viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(field('Posición').value).toBe('4');

    // Cambio de etiquetas a Intervalo y toggles de Mástil vertical y Zurdo
    const intervalBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Intervalo'
    )!;
    const vertBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Mástil vertical'
    )!;
    const leftBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Zurdo'
    )!;
    act(() => {
      intervalBtn.click();
      vertBtn.click();
      leftBtn.click();
    });

    const noteTexts = [...container.querySelectorAll('[data-note-label]')].map((el) => el.textContent);
    expect(noteTexts).toContain('T');
    expect(noteTexts).toContain('3m');

    const savedGym = JSON.parse(localStorage.getItem('endurend_scale_gym') ?? '{}') as Record<string, unknown>;
    expect(savedGym.labelMode).toBe('interval');
    expect(savedGym.verticalNeck).toBe(true);

    const savedPractice = JSON.parse(localStorage.getItem('endurend_practice_prefs') ?? '{}') as Record<
      string,
      unknown
    >;
    expect(savedPractice.leftHanded).toBe(true);
    expect(savedPractice.zoomPct).toBe(125);
  });
});
