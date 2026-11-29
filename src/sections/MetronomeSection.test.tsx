// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShellContext, type AppShellServices } from '../shell/AppShell';
import { MetronomeProvider } from '../shell/MetronomeContext';
import { MetronomeSection } from './MetronomeSection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const shellServices: AppShellServices = {
  headerSubtitleEl: null,
  headerActionsEl: null,
  setSpaceAction: vi.fn(),
  navigate: vi.fn(),
};

function renderMetronome(): void {
  act(() => {
    root.render(
      <AppShellContext.Provider value={shellServices}>
        <MetronomeProvider>
          <MetronomeSection />
        </MetronomeProvider>
      </AppShellContext.Provider>
    );
  });
}

function getButtonByLabel(label: string): HTMLButtonElement {
  const btn = container.querySelector(`button[aria-label="${label}"]`);
  if (!(btn instanceof HTMLButtonElement)) {
    throw new Error(`No se encontró botón con aria-label="${label}"`);
  }
  return btn;
}

function getCheckboxByText(text: string): HTMLInputElement {
  const labels = [...container.querySelectorAll('label.toggle-row')];
  const match = labels.find((el) => el.textContent?.includes(text));
  const input = match?.querySelector('input[type="checkbox"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`No se encontró checkbox «${text}»`);
  }
  return input;
}

function findCheckboxByText(text: string): HTMLInputElement | null {
  const labels = [...container.querySelectorAll('label.toggle-row')];
  const match = labels.find((el) => el.textContent?.includes(text));
  const input = match?.querySelector('input[type="checkbox"]');
  return input instanceof HTMLInputElement ? input : null;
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
});

describe('MetronomeSection — comportamiento actual base', () => {
  it('inicia en 4/4 a 100 BPM con acento en el primer tiempo y sin subdivisión visible', () => {
    renderMetronome();

    expect(container.querySelector('.tempo-unit')?.textContent).toBe('♩');
    expect(container.querySelector('.tempo-value')?.textContent).toBe('100');
    expect(container.querySelector('.tempo-caption')?.textContent).toBe('100 negras por minuto');

    const meterSelect = container.querySelector('select[aria-label="Compás"]');
    expect(meterSelect).toBeInstanceOf(HTMLSelectElement);
    expect((meterSelect as HTMLSelectElement).value).toBe('4/4');

    const ledsWrap = container.querySelector('.beat-leds');
    expect(ledsWrap?.getAttribute('role')).toBe('img');
    expect(ledsWrap?.getAttribute('aria-label')).toBe('Compás de 4/4, 4 pulsos');
    expect(container.querySelectorAll('.beat-group')).toHaveLength(4);

    const accentCb = getCheckboxByText('Acentuar el primer tiempo');
    expect(accentCb.checked).toBe(true);
    expect(container.querySelectorAll('.beat-led')[0]?.classList.contains('is-accent')).toBe(true);

    expect(findCheckboxByText('Subdivisión')).toBeNull();

    const footswitch = container.querySelector('.footswitch-btn');
    expect(footswitch?.textContent?.trim()).toBe('INICIAR METRÓNOMO');
  });

  it('ajusta el tempo con los botones +5 y -1 y persiste en localStorage', () => {
    renderMetronome();

    act(() => {
      getButtonByLabel('Subir 5 BPM').click();
    });
    expect(container.querySelector('.tempo-value')?.textContent).toBe('105');

    act(() => {
      getButtonByLabel('Bajar 1 BPM').click();
    });
    expect(container.querySelector('.tempo-value')?.textContent).toBe('104');

    const stored = JSON.parse(localStorage.getItem('afinador_metronome') ?? '{}') as { bpm?: number };
    expect(stored.bpm).toBe(104);
  });

  it('al cambiar a 6/8 muestra negra con puntillo, 2 pulsos y casilla de subdivisión', () => {
    renderMetronome();

    const meterSelect = container.querySelector('select[aria-label="Compás"]') as HTMLSelectElement;
    act(() => {
      meterSelect.value = '6/8';
      meterSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.querySelector('.tempo-unit')?.textContent).toBe('♩.');
    expect(container.querySelector('.tempo-caption')?.textContent).toBe('100 negras con puntillo por minuto');
    expect(container.querySelector('.beat-leds')?.getAttribute('aria-label')).toBe('Compás de 6/8, 2 pulsos');
    expect(container.querySelectorAll('.beat-group')).toHaveLength(2);

    const subCb = getCheckboxByText('Subdivisión');
    expect(subCb.checked).toBe(true);
    expect(container.querySelectorAll('.beat-led.is-silent')).toHaveLength(0);

    act(() => {
      subCb.click();
    });
    expect(subCb.checked).toBe(false);
    expect(container.querySelectorAll('.beat-led.is-silent')).toHaveLength(4);
  });

  it('al cambiar a 7/8 muestra corcheas y chips de agrupación seleccionables', () => {
    renderMetronome();

    const meterSelect = container.querySelector('select[aria-label="Compás"]') as HTMLSelectElement;
    act(() => {
      meterSelect.value = '7/8';
      meterSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.querySelector('.tempo-unit')?.textContent).toBe('♪');
    expect(container.querySelector('.tempo-caption')?.textContent).toBe('100 corcheas por minuto');

    const chips = [...container.querySelectorAll('.preset-chips button.chip-btn')] as HTMLButtonElement[];
    expect(chips.map((c) => c.textContent?.trim())).toEqual(['2+2+3', '2+3+2', '3+2+2']);
    expect(chips[0]?.getAttribute('aria-pressed')).toBe('true');

    act(() => {
      chips[1]!.click();
    });
    expect(chips[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.meter-caption')?.textContent).toContain('(2+3+2)');
  });

  it('al destildar «Acentuar el primer tiempo» quita el acento del primer LED', () => {
    renderMetronome();

    const accentCb = getCheckboxByText('Acentuar el primer tiempo');
    act(() => {
      accentCb.click();
    });

    expect(accentCb.checked).toBe(false);
    expect(container.querySelectorAll('.beat-led')[0]?.classList.contains('is-accent')).toBe(false);
  });
});
