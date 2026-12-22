// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
/** Gimnasio de Escalas con varias posiciones a la vez y relativas enlazadas (Spec 049). */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScoreDocument } from '../../core/tabs/model';
import { ScaleGym } from './ScaleGym';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A_MINOR = { scaleId: 'pentatonic-minor', rootPc: 9, system: 'caged', neckFrets: 22 };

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

function renderGym(saved: Record<string, unknown>) {
  localStorage.setItem('endurend_scale_gym', JSON.stringify(saved));
  const onPractice = vi.fn<(doc: ScoreDocument) => void>();
  act(() => {
    root.render(<ScaleGym onPracticeDocument={onPractice} onSaveDocument={async () => {}} />);
  });
  return () => {
    click(button('Practicar ahora'));
    return onPractice.mock.calls.at(-1)![0];
  };
}

const button = (text: string) => {
  const found = [...container.querySelectorAll('button')].find((b) => b.textContent === text);
  if (!found) throw new Error(`No hay botón «${text}»`);
  return found;
};
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const field = (label: string) =>
  [...container.querySelectorAll('.gym-field > span')].find((s) => s.textContent === label)?.parentElement?.querySelector('select') ?? null;
const choose = (label: string, value: string) =>
  act(() => {
    const select = field(label)!;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
const chosen = () =>
  [...container.querySelectorAll('.gym-position-toggles [aria-pressed="true"]')].map((b) => b.textContent);
const saved = () => JSON.parse(localStorage.getItem('endurend_scale_gym')!) as Record<string, unknown>;
const summary = () => container.querySelector('.neck-nav-summary')?.textContent;

describe('Gimnasio: una, varias posiciones o todo el mástil (Spec 049)', () => {
  it('«Varias» arranca con la actual y la siguiente, se marca desde los botones y desde el mástil, y se guarda', () => {
    const practice = renderGym({ ...A_MINOR, position: 3 });
    expect(field('Cómo unirlas')).toBeNull();
    click(button('Varias'));
    expect(chosen()).toEqual(['3', '4']);
    expect(field('Posición')).toBeNull();

    click(button('6'));
    click(container.querySelector('[data-position-hit="5"]')!);
    expect(chosen()).toEqual(['3', '4', '5', '6']);
    expect(summary()).toBe('Posiciones 3, 4, 5 y 6 · trastes 5–15');
    expect(field('Cómo unirlas')!.value).toBe('relatives');
    expect(container.textContent).toContain('80 notas · 0:29 a 100 BPM');
    expect(container.textContent).toContain('una posición termina en A menor y la siguiente en C mayor');

    const doc = practice();
    expect(doc.subtitle).toBe('Caja / Posición fija (CAGED) · Relativas enlazadas · Posiciones 3, 4, 5 y 6 · Estándar');
    expect(doc.masterBars.filter((mb) => mb.section).map((mb) => mb.section!.text)).toEqual([
      'Pos. 3 · A menor',
      'Pos. 4 · C mayor',
      'Pos. 5 · A menor',
      'Pos. 6 · C mayor',
    ]);
    expect(saved()).toMatchObject({ scope: 'several', selectedPositions: [3, 4, 5, 6], join: 'relatives' });
  });

  it('siempre queda una posición marcada; con una sola se toca como «Una»', () => {
    const practice = renderGym({ ...A_MINOR, scope: 'several', selectedPositions: [2] });
    expect(chosen()).toEqual(['2']);
    click(button('2'));
    expect(chosen()).toEqual(['2']);
    expect(field('Cómo unirlas')).toBeNull();
    expect(field('Patrón melódico')).not.toBeNull();
    expect(practice().subtitle).toContain('Pos. 2 (desde');
  });

  it('el patrón melódico aparece solo donde se usa, sin «Recorrido por el mástil»', () => {
    const practice = renderGym({ ...A_MINOR, scope: 'several', selectedPositions: [3, 4], join: 'chained' });
    expect(field('Patrón melódico')).toBeNull();
    choose('Cómo unirlas', 'one-by-one');
    expect([...field('Patrón melódico')!.options].map((o) => o.value)).not.toContain('neck-tour');
    choose('Patrón melódico', 'groups-4');
    expect(practice().masterBars.filter((mb) => mb.section).map((mb) => mb.section!.text)).toEqual([
      'Pos. 3 · trastes 5–8',
      'Pos. 4 · trastes 7–10',
    ]);
  });

  it('las relativas muestran las dos tónicas y el acorde de cada posición, y siempre van de tónica a tónica', () => {
    renderGym({ ...A_MINOR, scope: 'several', selectedPositions: [3, 4], fromRoot: false, backing: 'pedal' });
    const legend = [...container.querySelectorAll('.gym-legend .legend-pill')].map((el) => el.textContent);
    expect(legend).toContain('Tónica de A menor');
    expect(legend).toContain('Tónica de C mayor');
    expect(container.querySelectorAll('[data-note-shape="relative-root-square"]').length).toBeGreaterThan(4);
    expect(container.textContent).toMatch(/Acorde de cada posición, alternado: Am\S* \/ C/);
    const fromRoot = [...container.querySelectorAll('label.toggle-row')]
      .find((l) => l.textContent?.includes('Empezar y terminar'))!
      .querySelector('input')!;
    expect([fromRoot.checked, fromRoot.disabled]).toEqual([true, true]);
  });

  it('en una escala sin relativa no se ofrece y se toca encadenada; al volver, se recupera', () => {
    renderGym({ ...A_MINOR, scaleId: 'aeolian', scope: 'several', selectedPositions: [1, 2] });
    expect(field('Cómo unirlas')!.value).toBe('relatives');
    choose('Escala / Arpegio', 'dorian');
    expect([...field('Cómo unirlas')!.options].map((o) => o.value)).toEqual(['chained', 'one-by-one']);
    expect(field('Cómo unirlas')!.value).toBe('chained');
    expect(container.querySelector('.is-relative-root')).toBeNull();
    choose('Escala / Arpegio', 'ionian');
    expect(field('Cómo unirlas')!.value).toBe('relatives');
  });

  it('quien tenía «Recorrido por el mástil» pasa a «Todo el mástil» encadenado, o a la diagonal', () => {
    const practice = renderGym({ ...A_MINOR, pattern: 'neck-tour', diagonal3nps: false });
    expect(button('Todo el mástil').getAttribute('aria-pressed')).toBe('true');
    expect(field('Cómo unirlas')!.value).toBe('chained');
    expect(summary()).toBe('Todo el mástil · 9 posiciones · trastes 0–22');
    expect(saved()).toMatchObject({ scope: 'neck', join: 'chained', pattern: 'asc-desc' });
    expect(saved()).not.toHaveProperty('diagonal3nps');
    expect(practice().subtitle).toContain('Encadenadas · Todo el mástil (9 pos.)');

    act(() => root.unmount());
    root = createRoot(container);
    const practiceDiagonal = renderGym({ ...A_MINOR, scaleId: 'ionian', rootPc: 7, pattern: 'neck-tour', diagonal3nps: true });
    expect(field('Cómo unirlas')!.value).toBe('diagonal');
    expect(summary()).toContain('Escala diagonal (3NPS)');
    const doc = practiceDiagonal();
    expect(doc.subtitle).toBe('Escala diagonal (3NPS) · Estándar');
    const midis = doc.tracks[0]!.bars.flatMap((b) => b.voices[0]!.beats.flatMap((bt) => bt.notes.map((n) => n.midi)));
    // Sube y baja: termina en la misma tónica en la que empezó.
    expect(midis.at(-1)).toBe(midis[0]);
    expect(midis[0]! % 12).toBe(7);
  });

  it('descarta las posiciones que no existen en el mástil actual y admite datos dañados', () => {
    renderGym({ ...A_MINOR, scope: 'several', selectedPositions: [2, 3, 40] });
    expect(chosen()).toEqual(['2', '3']);
    act(() => root.unmount());
    root = createRoot(container);
    renderGym({ ...A_MINOR, scope: 'algo', selectedPositions: 'x', join: 7 });
    expect(button('Una').getAttribute('aria-pressed')).toBe('true');
  });

  it('en una cuerda sola se elige la cuerda, no las posiciones', () => {
    renderGym({ ...A_MINOR, system: 'single-string', scope: 'neck' });
    expect(field('Cuerda')).not.toBeNull();
    expect(container.querySelector('.gym-scope')).toBeNull();
    expect(field('Patrón melódico')).not.toBeNull();
  });
});
