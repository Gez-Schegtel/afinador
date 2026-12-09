// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { progressionPlayer } from '../../audio/progression-player';
import { DEFAULT_METRONOME_SETTINGS } from '../../core/rhythm/meters';
import { AppShellContext, type AppShellServices } from '../../shell/AppShell';
import { STORAGE_PROGRESSION } from '../../storage/progression-storage';
import { ProgressionsPanel } from './ProgressionsPanel';

const metronome = {
  running: false,
  settings: DEFAULT_METRONOME_SETTINGS,
  start: vi.fn(),
  stop: vi.fn(),
  setClickListener: vi.fn((listener: { onStop?: () => void } | null) => {
    if (!listener) progressionPlayer.onStop();
  }),
};

vi.mock('../../shell/MetronomeContext', () => ({
  useMetronome: () => metronome,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let spaceAction: (() => void) | null = null;
const openInDictionary = vi.fn();

function mount() {
  const services: AppShellServices = {
    headerSubtitleEl: null,
    headerActionsEl: null,
    setSpaceAction: (a) => {
      spaceAction = a;
    },
    navigate: vi.fn(),
  };
  act(() =>
    root.render(
      <AppShellContext.Provider value={services}>
        <ProgressionsPanel onOpenInDictionary={openInDictionary} />
      </AppShellContext.Provider>
    )
  );
}

function byLabel(label: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!el) throw new Error(`No hay «${label}»`);
  return el;
}

function buttonByText(text: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
    b.textContent?.replace(/[■▶]\s?/g, '').trim() === text
  );
  if (!found) throw new Error(`No hay botón «${text}»`);
  return found;
}

function chips(): string[] {
  return [...container.querySelectorAll('.prog-chip .prog-chip-symbol')].map((c) => c.textContent ?? '');
}

function selectValue(select: HTMLSelectElement, value: string) {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function fieldSelect(label: string): HTMLSelectElement {
  const field = [...container.querySelectorAll<HTMLLabelElement>('label.prog-field')].find(
    (l) => l.querySelector('span')?.textContent?.startsWith(label)
  );
  const select = field?.querySelector('select');
  if (!select) throw new Error(`No hay selector «${label}»`);
  return select;
}

beforeEach(() => {
  localStorage.clear();
  spaceAction = null;
  metronome.start.mockClear();
  metronome.stop.mockClear();
  metronome.setClickListener.mockClear();
  progressionPlayer.onStop();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ProgressionsPanel (Spec 036)', () => {
  it('carga Pop (I–V–vi–IV) en C mayor y muestra cifrado y grado', () => {
    mount();
    expect(chips()).toEqual(['C · I', 'G · V', 'Am · vi', 'F · IV']);
  });

  it('Reproducir suma el oyente y arranca el metrónomo; Detener lo apaga y se anuncia', () => {
    mount();
    act(() => buttonByText('Reproducir').click());
    expect(metronome.setClickListener).toHaveBeenCalledWith(progressionPlayer);
    expect(metronome.start).toHaveBeenCalledTimes(1);
    expect(progressionPlayer.isActive()).toBe(true);
    expect(container.querySelector('[aria-live="polite"]')!.textContent).toBe('Reproduciendo');

    act(() => spaceAction?.());
    expect(metronome.stop).toHaveBeenCalledTimes(1);
    expect(progressionPlayer.isActive()).toBe(false);
    expect(buttonByText('Reproducir')).toBeTruthy();
    expect(container.querySelector('[aria-live="polite"]')!.textContent).toBe('Detenido');
  });

  it('agrega por grados y por cifrados; marca los que no reconoce', () => {
    mount();
    act(() => byLabel('Agregar Dm (ii)').click());
    expect(chips().at(-1)).toBe('Dm · ii');

    const input = container.querySelector<HTMLInputElement>('input[type="text"]')!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'Bb7 xyz E');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => buttonByText('Agregar').click());
    expect(chips().slice(-2)).toEqual(['B♭7 · ♭VII7', 'E · III']);
    expect(container.querySelector('.prog-error')!.textContent).toBe('No reconocí: xyz');
    expect(input.value).toBe('xyz');
  });

  it('mueve, cambia la duración y quita una ficha; abre el diccionario', () => {
    mount();
    act(() => byLabel('G (V), 1 compás').click());
    act(() => byLabel('Mover G a la izquierda').click());
    expect(chips().slice(0, 2)).toEqual(['G · V', 'C · I']);
    selectValue(byLabel('Duración de G') as HTMLSelectElement, '2');
    expect(container.querySelector('[aria-label="G (V), 2 compases"]')).not.toBeNull();
    act(() => [...container.querySelectorAll('a')].find((a) => a.textContent === 'Ver en el diccionario')!.click());
    expect(openInDictionary).toHaveBeenCalledWith({ root: 'G', qualityId: 'maj' });
    act(() => byLabel('Quitar G').click());
    expect(chips()).toEqual(['C · I', 'Am · vi', 'F · IV']);
  });

  it('transponer cambia lo que suena y el capo muestra la forma a tocar', () => {
    mount();
    selectValue(fieldSelect('Transponer'), '3');
    expect(chips()).toEqual(['E♭ · I', 'B♭ · V', 'Cm · vi', 'A♭ · IV']);
    expect(container.textContent).toContain('Suena en E♭ mayor.');
    selectValue(fieldSelect('Capo'), '3');
    expect(container.querySelector('.prog-chip-shape')!.textContent).toBe('con capo 3: C');
    // Se guarda en endurend_progression.
    const stored = JSON.parse(localStorage.getItem(STORAGE_PROGRESSION)!);
    expect(stored.current).toMatchObject({ transpose: 3, capo: 3 });
    expect(stored.current.chips.map((c: { symbol: string }) => c.symbol)).toEqual(['C', 'G', 'Am', 'F']);
  });

  it('usa una plantilla y guarda la progresión con nombre', () => {
    mount();
    selectValue(fieldSelect('Plantilla'), 'blues12');
    act(() => buttonByText('Usar plantilla').click());
    expect(chips()).toHaveLength(7);
    expect(chips()[0]).toBe('C7 · I7');

    const name = container.querySelector<HTMLInputElement>('.prog-saved input')!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(name, 'Blues en C');
      name.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => buttonByText('Guardar progresión').click());
    expect(container.querySelector('.prog-saved summary')!.textContent).toBe('Progresiones guardadas (1)');
    expect(byLabel('Cargar Blues en C')).toBeTruthy();
  });

  it('en el empate F♯/G♭ usa G♭ mayor y muestra el «i» con la explicación (Spec 041)', () => {
    mount();
    expect(container.querySelector('.prog-key-note')).toBeNull();
    selectValue(fieldSelect('Tónica'), '6');
    const tonic = fieldSelect('Tónica');
    expect(tonic.options[tonic.selectedIndex]!.textContent).toBe('G♭');
    const note = container.querySelector('.prog-key-note')!;
    expect(note.textContent).toContain('Tonalidad: G♭ mayor');
    const tip = note.querySelector<HTMLButtonElement>('button.info-tip-btn')!;
    act(() => tip.click());
    expect(note.textContent).toContain('G♭ mayor también se escribe F♯ mayor');
    expect(note.textContent).toContain('la app usa la escritura con bemoles');

    selectValue(fieldSelect('Modo'), 'minor');
    expect(container.querySelector('.prog-key-note')).toBeNull(); // F♯ menor: 3 sostenidos, sin empate
    selectValue(fieldSelect('Tónica'), '3');
    expect(container.querySelector('.prog-key-note')!.textContent).toContain('Tonalidad: E♭ menor');

    selectValue(fieldSelect('Tónica'), '0');
    selectValue(fieldSelect('Modo'), 'major');
    selectValue(fieldSelect('Transponer'), '6');
    const sounding = [...container.querySelectorAll('.prog-key-note')].find((n) => n.textContent?.startsWith('Suena en'))!;
    expect(sounding.textContent).toContain('Suena en G♭ mayor.');
    expect(sounding.querySelector('button.info-tip-btn')).not.toBeNull();
  });
});
