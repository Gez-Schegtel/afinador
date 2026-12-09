// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShellContext, type AppShellServices } from '../../shell/AppShell';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import { EarTrainer } from './EarTrainer';
import { STORAGE_EAR_TRAINING } from './ear-training-storage';

const played: number[][] = [];

vi.mock('../../audio/reference-tone', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../audio/reference-tone')>();
  class FakeEngine {
    playTimeline = vi.fn(async (events: readonly { midi: number }[]) => {
      played.push(events.map((e) => e.midi));
      return true;
    });
    dispose = vi.fn();
  }
  return { ...actual, ReferenceToneEngine: FakeEngine };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let spaceAction: (() => void) | null = null;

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
        <EarTrainer />
      </AppShellContext.Provider>
    )
  );
}

function button(name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
    b.textContent?.replace(/[✓✗▶]\s?/g, '').replace(/ \((in)?correcta\)$/, '').trim() === name
  );
  if (!found) throw new Error(`No hay botón «${name}»`);
  return found;
}

function liveText(): string {
  return container.querySelector('[aria-live="polite"]')!.textContent ?? '';
}

function press(key: string, target: EventTarget = document.body) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

beforeEach(() => {
  localStorage.clear();
  played.length = 0;
  spaceAction = null;
  // Math.random = 0 → primera opción del nivel (3ª menor) sobre C.
  vi.spyOn(Math, 'random').mockReturnValue(0);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  audioArbitrator.setActive('tuner', false);
});

describe('EarTrainer (Spec 034)', () => {
  it('Espacio escucha la pregunta; un error toca la opción elegida, la marca con ✗ y lo anuncia', () => {
    mount();
    expect(spaceAction).not.toBeNull();
    act(() => spaceAction!());
    expect(played).toEqual([[48, 51]]); // 3ª menor ascendente sobre C3

    act(() => button('3ª mayor').click());
    expect(played.at(-1)).toEqual([48, 52]); // suena lo que se eligió
    const wrong = button('3ª mayor');
    expect(wrong.className).toContain('is-wrong');
    expect(wrong.textContent).toContain('✗');
    expect(liveText()).toBe('Incorrecto, elegiste 3ª mayor. Probá de nuevo o mostrá la respuesta.');
    expect(button('Siguiente').disabled).toBe(true);

    // Reintento con el teclado: «1» = 3ª menor (correcta), pero la pregunta ya cuenta como fallada.
    press('1');
    expect(button('3ª menor').className).toContain('is-correct');
    expect(liveText()).toBe('Correcto: 3ª menor · C–E♭');
    expect(container.querySelector('.ear-score-main')!.textContent).toBe('Aciertos: 0 de 1 · Racha: 0');
    expect(container.textContent).toContain('3ª menor: 0/1');

    // Enter pasa a la siguiente pregunta (que no repite la misma respuesta sobre la misma raíz).
    press('Enter');
    expect(played).toHaveLength(3);
    expect(played.at(-1)).not.toEqual([48, 51]);
    expect(button('Siguiente').disabled).toBe(true);
    // Espacio ahora repite la pregunta en curso.
    act(() => spaceAction!());
    expect(played.at(-1)).toEqual(played.at(-2));
  });

  it('acierto al primer intento suma al puntaje y «Mostrar respuesta» cuenta como fallada', () => {
    mount();
    act(() => button('Escuchar').click());
    act(() => button('3ª menor').click());
    expect(container.querySelector('.ear-score-main')!.textContent).toBe('Aciertos: 1 de 1 · Racha: 1');
    expect(container.querySelector('.ear-result')!.textContent).toContain('3ª menor · C–E♭');

    act(() => button('Siguiente').click());
    act(() => button('Mostrar respuesta').click());
    expect(liveText()).toMatch(/^La respuesta era: /);
    expect(container.querySelector('.ear-score-main')!.textContent).toBe('Aciertos: 1 de 2 · Racha: 0');
  });

  it('los atajos no actúan con el foco en un campo de formulario', () => {
    mount();
    act(() => button('Escuchar').click());
    const select = container.querySelector('select')!;
    press('2', select);
    expect(container.querySelector('.is-wrong, .is-correct')).toBeNull();
  });

  it('guarda ejercicio, nivel y forma de tocar; cambiar de ejercicio reinicia la pregunta', () => {
    mount();
    act(() => button('Escuchar').click());
    const [exercise, level] = [...container.querySelectorAll('select')];
    act(() => {
      exercise!.value = 'chords';
      exercise!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(button('Escuchar')).toBeDefined();
    act(() => {
      level!.value = '1';
      level!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const arpeggio = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      (r) => r.parentElement!.textContent === 'Arpegiado'
    )!;
    act(() => arpeggio.click());
    const stored = JSON.parse(localStorage.getItem(STORAGE_EAR_TRAINING)!);
    expect(stored).toMatchObject({ exercise: 'chords', level: 1, chordPlayback: 'arpeggio' });

    act(() => button('Escuchar').click());
    expect([...container.querySelectorAll('.ear-option')].map((b) => b.textContent)).toEqual([
      'Mayor', 'Menor', 'Disminuido', 'Aumentado',
    ]);
    expect(played.at(-1)).toEqual([48, 52, 55]); // C mayor arpegiado
  });

  it('Personalizado no deja menos de 2 opciones', () => {
    mount();
    const level = container.querySelectorAll('select')[1]!;
    act(() => {
      level.value = 'custom';
      level.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const boxes = [...container.querySelectorAll<HTMLInputElement>('fieldset.ear-custom input')];
    expect(boxes).toHaveLength(12);
    expect(boxes.filter((b) => b.checked)).toHaveLength(2);
    expect(boxes.filter((b) => b.checked).every((b) => b.disabled)).toBe(true);
    act(() => boxes[11]!.click()); // + Octava
    expect(JSON.parse(localStorage.getItem(STORAGE_EAR_TRAINING)!).custom.intervals).toEqual(['m3', 'M3', 'P8']);
  });

  it('con el afinador escuchando no suena y avisa', () => {
    audioArbitrator.setActive('tuner', true);
    mount();
    act(() => button('Escuchar').click());
    expect(played).toEqual([]);
    expect(container.querySelector('.ear-audio-msg')!.textContent).toBe('Detené el afinador para escuchar.');
  });

  it('al escuchar pausa el metrónomo y lo avisa', () => {
    const stopMetronome = vi.fn();
    const unregister = audioArbitrator.register('metronome', { stop: stopMetronome });
    audioArbitrator.setActive('metronome', true);
    try {
      mount();
      act(() => button('Escuchar').click());
      expect(stopMetronome).toHaveBeenCalledTimes(1);
      expect(audioArbitrator.isActive('metronome')).toBe(false);
      expect(played).toHaveLength(1);
      expect(container.querySelector('.ear-audio-msg')!.textContent).toBe(
        'Pausé el metrónomo para que se oiga la pregunta.'
      );
    } finally {
      unregister();
    }
  });
});

