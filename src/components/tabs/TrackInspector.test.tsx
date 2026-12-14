// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatSpelledNote, parseSpelledNote } from '../../core/music/spelling';
import { findTuning } from '../../core/music/tunings';
import { createEmptyScoreDocument, type ScoreTrack, type TrackFamily } from '../../core/tabs/model';
import { TrackInspector } from './TrackInspector';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function track(name: string, family: TrackFamily, tuningId: string): ScoreTrack {
  const t = createEmptyScoreDocument({ trackName: name, family, tuning: findTuning(tuningId)!.notes }).tracks[0]!;
  return { ...t, id: `track-${name}` };
}

function mount(tracks: ScoreTrack[], activeTrackIndex = 0) {
  const spies = {
    onSelectTrack: vi.fn(),
    onAddTrack: vi.fn(),
    onDuplicateTrack: vi.fn(),
    onRemoveTrack: vi.fn(),
    onReorderTrack: vi.fn(),
    onUpdateTrack: vi.fn(),
  };
  act(() => root.render(<TrackInspector tracks={tracks} activeTrackIndex={activeTrackIndex} {...spies} />));
  return spies;
}

const byText = (text: string) => {
  const b = [...container.querySelectorAll('button')].find((x) => x.textContent?.trim() === text);
  if (!b) throw new Error(`Sin botón «${text}»`);
  return b;
};
const byLabel = (label: string) => container.querySelector(`[aria-label="${label}"]`) as HTMLElement;
const fieldByText = (label: string) =>
  [...container.querySelectorAll('label')]
    .find((l) => l.querySelector('span')?.textContent === label)!
    .querySelector('input, select') as HTMLInputElement | HTMLSelectElement;
function change(el: HTMLInputElement | HTMLSelectElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}
const notes = (call: unknown[]) =>
  ((call[1] as { tuning: Parameters<typeof formatSpelledNote>[0][] }).tuning).map(formatSpelledNote).join(' ');

describe('TrackInspector (Spec 013): gestor de pistas', () => {
  it('agrega pistas de cada tipo (incluido Pentagrama), cambia clave y lista su tipo en español', () => {
    const s = mount([track('Guitarra 1', 'guitar', 'guitar6-standard'), track('Bajo', 'bass', 'bass4-standard')]);
    for (const b of ['+ Guitarra', '+ Bajo', '+ Batería', '+ Teclado', '+ Pentagrama']) {
      act(() => byText(b).click());
    }
    expect(s.onAddTrack.mock.calls.map((c) => c[0])).toEqual([
      { name: 'Guitarra 3', family: 'guitar' },
      { name: 'Bajo', family: 'bass' },
      { name: 'Batería', family: 'drums' },
      { name: 'Teclado', family: 'keyboard', clef: 'grand', tuning: [], midiProgram: 0 },
      { name: 'Partitura', family: 'other', clef: 'treble', tuning: [], midiProgram: 0 },
    ]);
    expect(byText('1. Guitarra 1 (Guitarra)')).toBeTruthy();
    expect(byText('2. Bajo (Bajo)')).toBeTruthy();
    expect(container.textContent).not.toMatch(/\((guitar|bass)\)/);

    change(fieldByText('Clave de la pista') as HTMLSelectElement, 'bass');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { clef: 'bass' });
  });

  it('selecciona, reordena, duplica y elimina con botones con nombre accesible', () => {
    const s = mount([track('Guitarra 1', 'guitar', 'guitar6-standard'), track('Bajo', 'bass', 'bass4-standard')]);
    act(() => byText('2. Bajo (Bajo)').click());
    expect(s.onSelectTrack).toHaveBeenCalledWith(1);

    expect((byLabel('Subir Guitarra 1') as HTMLButtonElement).disabled).toBe(true);
    expect((byLabel('Bajar Bajo') as HTMLButtonElement).disabled).toBe(true);
    act(() => byLabel('Bajar Guitarra 1').click());
    act(() => byLabel('Subir Bajo').click());
    expect(s.onReorderTrack.mock.calls).toEqual([[0, 1], [1, 0]]);

    act(() => byLabel('Duplicar Bajo').click());
    act(() => byLabel('Eliminar Guitarra 1').click());
    expect(s.onDuplicateTrack).toHaveBeenCalledWith(1);
    expect(s.onRemoveTrack).toHaveBeenCalledWith(0);
  });

  it('con una sola pista no ofrece eliminarla', () => {
    mount([track('Única', 'guitar', 'guitar6-standard')]);
    expect(byLabel('Eliminar Única')).toBeNull();
  });

  it('cambia nombre, programa MIDI (con su familia), percusión y capo', () => {
    const s = mount([track('Guitarra 1', 'guitar', 'guitar6-standard')]);
    change(fieldByText('Nombre de pista') as HTMLInputElement, 'Rítmica');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { name: 'Rítmica' });

    const program = fieldByText('Instrumento / Programa MIDI') as HTMLSelectElement;
    change(program, '33');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { isPercussion: false, family: 'bass', midiProgram: 33 });
    change(program, '0');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { isPercussion: false, family: 'keyboard', midiProgram: 0 });
    change(program, '29');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { isPercussion: false, family: 'guitar', midiProgram: 29 });
    change(program, '-1');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { isPercussion: true, family: 'drums', midiProgram: 0 });

    change(fieldByText('Capo') as HTMLSelectElement, '3');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, { capo: 3 });
  });

  it('afina cuerda por cuerda en semitonos (la 6.ª es la más grave)', () => {
    const s = mount([track('Guitarra 1', 'guitar', 'guitar6-standard')]);
    act(() => byLabel('Bajar cuerda 6').click());
    expect(notes(s.onUpdateTrack.mock.calls.at(-1)!)).toBe('D♯2 A2 D3 G3 B3 E4');
    act(() => byLabel('Subir cuerda 1').click());
    expect(notes(s.onUpdateTrack.mock.calls.at(-1)!)).toBe('E2 A2 D3 G3 B3 F4');
  });

  it('elegir una afinación del catálogo aplica sus notas', () => {
    const s = mount([track('Guitarra 1', 'guitar', 'guitar6-standard')]);
    const tuning = container.querySelector('select[aria-label="Afinación"]') as HTMLSelectElement;
    change(tuning, 'guitar6-drop-d');
    expect(s.onUpdateTrack).toHaveBeenLastCalledWith(0, {
      family: 'guitar',
      tuning: [...findTuning('guitar6-drop-d')!.notes],
    });
  });

  it('sumar cuerdas agrega una 4.ª justa abajo: Si0 en el bajo y Si1 / Fa♯1 en la guitarra (regresión Q8)', () => {
    const bass = mount([track('Bajo', 'bass', 'bass4-standard')]);
    change(fieldByText('Cuerdas') as HTMLSelectElement, '5');
    expect(notes(bass.onUpdateTrack.mock.calls.at(-1)!)).toBe('B0 E1 A1 D2 G2');

    const gtr = mount([track('Guitarra 1', 'guitar', 'guitar6-standard')]);
    change(fieldByText('Cuerdas') as HTMLSelectElement, '8');
    expect(notes(gtr.onUpdateTrack.mock.calls.at(-1)!)).toBe('F♯1 B1 E2 A2 D3 G3 B3 E4');
    change(fieldByText('Cuerdas') as HTMLSelectElement, '4');
    expect(notes(gtr.onUpdateTrack.mock.calls.at(-1)!)).toBe('D3 G3 B3 E4');
  });

  it('un bajo de 6 cuerdas muestra afinaciones de bajo, no de guitarra (regresión Q8)', () => {
    mount([track('Bajo 6', 'bass', 'bass6-standard')]);
    expect((container.querySelector('select[aria-label="Instrumento"]') as HTMLSelectElement).value).toBe('bass6');
    expect((container.querySelector('select[aria-label="Afinación"]') as HTMLSelectElement).value).toBe('bass6-standard');
  });

  it('en batería, teclado y solo pentagrama no muestra cuerdas ni afinación', () => {
    const drums = { ...track('Batería', 'drums', 'guitar6-standard'), isPercussion: true };
    mount([drums]);
    expect(container.querySelector('.inspector-tuning-box')).toBeNull();
    mount([{ ...track('Teclado', 'keyboard', 'guitar6-standard'), isPercussion: false }]);
    expect(container.querySelector('.inspector-tuning-box')).toBeNull();
    const bassStaff = createEmptyScoreDocument({
      trackName: 'Violonchelo',
      family: 'other',
      clef: 'bass',
      tuning: [],
    }).tracks[0]!;
    mount([bassStaff]);
    expect(container.querySelector('.inspector-tuning-box')).toBeNull();
    expect(parseSpelledNote('B0')).toBeTruthy();
  });
});
