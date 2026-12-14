// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatPitchName } from '../../core/music/spelling';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import { ChordIdentifier } from './ChordIdentifier';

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

function findButtonByLabel(pattern: RegExp): HTMLButtonElement {
  const buttons = [...container.querySelectorAll('button')];
  const match = buttons.find((btn) => pattern.test(btn.getAttribute('aria-label') ?? ''));
  if (!match) {
    throw new Error(`No se encontró ningún botón con aria-label ${String(pattern)}`);
  }
  return match;
}

function findToggleButton(text: string): HTMLButtonElement {
  const buttons = [...container.querySelectorAll('button')];
  const match = buttons.find((btn) => btn.textContent?.trim() === text);
  if (!match) {
    throw new Error(`No se encontró el botón «${text}»`);
  }
  return match;
}

function chooseSelect(select: HTMLSelectElement, value: string): void {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('ChordIdentifier', () => {
  it('identifica Do mayor abierto (x32010) como C', () => {
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    const targets = [
      /^Cuerda 5ª?,\s*traste 3\b/i,
      /^Cuerda 4ª?,\s*traste 2\b/i,
      /^Cuerda 3ª?\b.*al aire/i,
      /^Cuerda 2ª?,\s*traste 1\b/i,
      /^Cuerda 1ª?\b.*al aire/i,
    ];

    for (const pattern of targets) {
      const btn = findButtonByLabel(pattern);
      act(() => {
        btn.click();
      });
    }

    expect(container.querySelector('.chord-symbol')?.textContent).toBe('C');
    expect(container.querySelector('.voicing-tab')?.textContent).toBe('x32010');
  });

  it('renderiza el mástil horizontal con la 1ª cuerda arriba y la 6ª abajo (high-top, como en tablaturas)', () => {
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    const rows = [...container.querySelectorAll('.fretboard [role="row"]')];
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      const childRoles = [...row.children].map((el) => el.getAttribute('role'));
      expect(childRoles[0]).toBe('rowheader');
      expect(childRoles.slice(1).every((r) => r === 'gridcell')).toBe(true);
    }
    expect(rows[0]?.getAttribute('data-string-index')).toBe('5');
    expect(rows[0]?.textContent).toContain('1ª');
    expect(rows[0]?.textContent).toContain('E');
    expect(rows[5]?.getAttribute('data-string-index')).toBe('0');
    expect(rows[5]?.textContent).toContain('6ª');
    expect(rows[5]?.textContent).toContain('E');
  });

  it('el botón de estado rota muda ↔ al aire, apaga trastes marcados y elimina la columna del traste 0', () => {
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    expect(container.querySelector('button[data-fret="0"]')).toBeNull();

    const rows = [...container.querySelectorAll('.fretboard [role="row"]')];
    const string6Btn = rows[5]?.querySelector('button.fb-state-btn') as HTMLButtonElement | null;
    expect(string6Btn).not.toBeNull();
    expect(string6Btn!.getAttribute('data-string-state')).toBe('muted');

    act(() => {
      string6Btn!.click();
    });
    expect(string6Btn!.getAttribute('data-string-state')).toBe('open');
    expect(string6Btn!.getAttribute('aria-label')).toContain('Cuerda 6: al aire');
    expect(container.querySelector('.voicing-tab')?.textContent).toBe('0xxxxx');

    act(() => {
      string6Btn!.click();
    });
    expect(string6Btn!.getAttribute('data-string-state')).toBe('muted');
    expect(container.querySelector('.voicing-tab')?.textContent).toBe('xxxxxx');

    // Marcar traste 3 en la 5ª cuerda muestra 3 en el botón de estado y al tocarlo silencia la cuerda.
    const string5Fret3 = container.querySelector(
      'button[data-string-index="1"][data-fret="3"]'
    ) as HTMLButtonElement | null;
    const string5Btn = rows[4]?.querySelector('button.fb-state-btn') as HTMLButtonElement | null;
    expect(string5Fret3).not.toBeNull();
    expect(string5Btn).not.toBeNull();

    act(() => {
      string5Fret3!.click();
    });
    expect(string5Btn!.getAttribute('data-string-state')).toBe('fretted');
    expect(string5Btn!.textContent).toContain('3');
    expect(container.querySelector('.voicing-tab')?.textContent).toBe('x3xxxx');

    act(() => {
      string5Btn!.click();
    });
    expect(string5Btn!.getAttribute('data-string-state')).toBe('muted');
    expect(container.querySelector('.voicing-tab')?.textContent).toBe('xxxxxx');
  });

  it('muestra la ayuda de cuerdas al aire una sola vez y guarda afinador_chords_identify_hint', () => {
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    expect(container.textContent).toContain('Tocá ○ para la cuerda al aire o × para silenciarla');
    expect(localStorage.getItem('afinador_chords_identify_hint')).toBeTruthy();

    act(() => root.unmount());
    root = createRoot(container);
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    expect(container.textContent).not.toContain('Tocá ○ para la cuerda al aire o × para silenciarla');
  });

  it('soporta mástil completo por instrumento y modo para zurdos persistido en endurend_practice_prefs', () => {
    localStorage.setItem(
      'endurend_practice_prefs',
      JSON.stringify({ zoomPct: 120, leftHanded: false })
    );

    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    expect(container.querySelector('button[data-fret="15"]')).not.toBeNull();
    expect(container.querySelector('button[data-fret="16"]')).toBeNull();

    const fullNeckBtn = findToggleButton('Ver mástil completo');
    act(() => {
      fullNeckBtn.click();
    });
    expect(container.querySelector('button[data-fret="22"]')).not.toBeNull();
    expect(container.querySelector('button[data-fret="23"]')).toBeNull();

    const instSelect = container.querySelector('select[aria-label="Instrumento"]') as HTMLSelectElement;
    chooseSelect(instSelect, 'bass4');
    expect(container.querySelector('button[data-fret="20"]')).not.toBeNull();
    expect(container.querySelector('button[data-fret="21"]')).toBeNull();

    // Volver a 0–15 y probar modo zurdo
    act(() => {
      findToggleButton('Ver mástil completo').click();
    });
    expect(container.querySelector('button[data-fret="15"]')).not.toBeNull();
    expect(container.querySelector('button[data-fret="16"]')).toBeNull();

    const leftBtn = findToggleButton('Zurdo');
    act(() => {
      leftBtn.click();
    });

    const row0State = container.querySelector('.fretboard [data-string-index="0"] button.fb-state-btn');
    const row0Fret15 = container.querySelector('.fretboard button[data-string-index="0"][data-fret="15"]');
    expect(row0State?.getAttribute('data-grid-col')).toBe('15');
    expect(row0Fret15?.getAttribute('data-grid-col')).toBe('0');

    const savedPrefs = JSON.parse(localStorage.getItem('endurend_practice_prefs') ?? '{}') as {
      zoomPct?: number;
      leftHanded?: boolean;
    };
    expect(savedPrefs.zoomPct).toBe(120);
    expect(savedPrefs.leftHanded).toBe(true);
  });

  it('navega entre casillas con las flechas del teclado', () => {
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });

    const cell00 = container.querySelector(
      'button[data-grid-row="0"][data-grid-col="0"]'
    ) as HTMLButtonElement | null;
    expect(cell00).not.toBeNull();

    act(() => {
      cell00!.focus();
      cell00!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(document.activeElement?.getAttribute('data-grid-row')).toBe('0');
    expect(document.activeElement?.getAttribute('data-grid-col')).toBe('1');

    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      );
    });
    expect(document.activeElement?.getAttribute('data-grid-row')).toBe('1');
    expect(document.activeElement?.getAttribute('data-grid-col')).toBe('1');

    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })
      );
    });
    expect(document.activeElement?.getAttribute('data-grid-row')).toBe('1');
    expect(document.activeElement?.getAttribute('data-grid-col')).toBe('0');

    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })
      );
    });
    expect(document.activeElement?.getAttribute('data-grid-row')).toBe('0');
    expect(document.activeElement?.getAttribute('data-grid-col')).toBe('0');
  });

  it('en inversiones pasa el bajo al diccionario y ofrece «Escuchar» respetando AudioArbitrator', () => {
    const onOpen = vi.fn();
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={onOpen} />);
    });

    const playBtn = findToggleButton('▶ Escuchar');
    expect(playBtn.disabled).toBe(true);

    // Marcar C/E = 032010 (6ª al aire, 5ª traste 3, 4ª traste 2, 3ª al aire, 2ª traste 1, 1ª al aire).
    const state6 = container.querySelector('.fretboard [data-string-index="0"] button.fb-state-btn') as HTMLButtonElement;
    const fret5_3 = container.querySelector('button[data-string-index="1"][data-fret="3"]') as HTMLButtonElement;
    const fret4_2 = container.querySelector('button[data-string-index="2"][data-fret="2"]') as HTMLButtonElement;
    const state3 = container.querySelector('.fretboard [data-string-index="3"] button.fb-state-btn') as HTMLButtonElement;
    const fret2_1 = container.querySelector('button[data-string-index="4"][data-fret="1"]') as HTMLButtonElement;
    const state1 = container.querySelector('.fretboard [data-string-index="5"] button.fb-state-btn') as HTMLButtonElement;

    for (const btn of [state6, fret5_3, fret4_2, state3, fret2_1, state1]) {
      act(() => btn.click());
    }

    expect(container.querySelector('.chord-symbol')?.textContent).toBe('C/E');
    expect(playBtn.disabled).toBe(false);

    const linkBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('en el diccionario')
    )!;
    expect(linkBtn.textContent).toContain('Ver C/E en el diccionario');
    act(() => linkBtn.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    const reading = onOpen.mock.calls[0]![0];
    expect(reading.symbol).toBe('C/E');
    expect(formatPitchName(reading.bass)).toBe('E');

    const stopTuner = vi.fn();
    const unreg = audioArbitrator.register('tuner', { stop: stopTuner });
    audioArbitrator.setActive('tuner', true);
    try {
      act(() => playBtn.click());
      expect(stopTuner).not.toHaveBeenCalled();
      expect(audioArbitrator.isActive('tone')).toBe(false);
    } finally {
      audioArbitrator.setActive('tuner', false);
      unreg();
    }
  });

  it('«Agregar a la lista» suma el acorde a la lista de la pestaña Tonalidad (Spec 035 §2.2)', () => {
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });
    for (const pattern of [
      /^Cuerda 5ª?,\s*traste 3\b/i,
      /^Cuerda 4ª?,\s*traste 2\b/i,
      /^Cuerda 3ª?\b.*al aire/i,
      /^Cuerda 2ª?,\s*traste 1\b/i,
      /^Cuerda 1ª?\b.*al aire/i,
    ]) {
      const btn = findButtonByLabel(pattern);
      act(() => btn.click());
    }
    act(() => findToggleButton('Agregar a la lista').click());
    expect(JSON.parse(localStorage.getItem('endurend_key_finder')!).chords).toEqual(['C']);
    expect(container.querySelector('.identify-key-status')?.textContent).toContain(
      'C agregado a la lista de Tonalidad (1 de 32)'
    );
  });
});
