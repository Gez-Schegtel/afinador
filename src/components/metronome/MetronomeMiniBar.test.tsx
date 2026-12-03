// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SectionId } from '../../navigation/routes';
import type { ScheduledClick } from '../../core/rhythm/meters';
import { MetronomeBeatLed } from './MetronomeBeatLed';
import { MetronomeMiniBar, MetronomeNavStatus } from './MetronomeMiniBar';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const metronome = {
  running: false,
  settings: { bpm: 120, numerator: 4, denominator: 4 },
  stop: vi.fn(),
  getVisualClick: vi.fn<() => ScheduledClick | null>(() => null),
};

vi.mock('../../shell/MetronomeContext', () => ({
  useMetronome: () => metronome,
}));

let reducedMotion = false;
vi.mock('../../shell/usePrefersReducedMotion', () => ({
  usePrefersReducedMotion: () => reducedMotion,
}));

let container: HTMLDivElement;
let root: Root;
let rafCallbacks: Map<number, FrameRequestCallback>;
let rafId = 0;

beforeEach(() => {
  metronome.running = false;
  metronome.settings = { bpm: 120, numerator: 4, denominator: 4 };
  metronome.stop.mockClear();
  metronome.getVisualClick.mockReset();
  metronome.getVisualClick.mockReturnValue(null);
  reducedMotion = false;
  rafCallbacks = new Map();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafCallbacks.set(++rafId, cb);
    return rafId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    rafCallbacks.delete(id);
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function frame(now: number): void {
  const pending = [...rafCallbacks.values()];
  rafCallbacks.clear();
  for (const cb of pending) cb(now);
}

function click(barIndex: number, unitInBar: number, kind: ScheduledClick['kind']): ScheduledClick {
  return {
    time: 0,
    kind,
    audible: true,
    barIndex,
    unitInBar,
    pulseIndex: unitInBar,
    isPulseStart: true,
    bpm: 120,
    barMuted: false,
  };
}

function renderBar(section: SectionId): void {
  act(() => root.render(<MetronomeMiniBar section={section} />));
}

const bar = () => container.querySelector('.metronome-mini-bar');

describe('MetronomeMiniBar (Spec 027 §2.2)', () => {
  it('no se muestra con el metrónomo detenido', () => {
    renderBar('chords');
    expect(bar()).toBeNull();
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('');
  });

  it('no se muestra dentro de la sección Metrónomo', () => {
    metronome.running = true;
    renderBar('metronome');
    expect(bar()).toBeNull();
  });

  it.each<SectionId>(['tuner', 'chords', 'tabs'])(
    'se muestra sonando en %s con BPM y compás',
    (section) => {
      metronome.running = true;
      metronome.settings = { bpm: 96, numerator: 7, denominator: 8 };
      renderBar(section);
      expect(bar()?.textContent).toContain('Metrónomo · 96 BPM · 7/8');
      expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe(
        'El metrónomo sigue sonando'
      );
    }
  );

  it('el enlace lleva a la sección Metrónomo', () => {
    metronome.running = true;
    renderBar('tabs');
    expect(container.querySelector('a.metronome-mini-link')?.getAttribute('href')).toBe(
      '#/metronomo'
    );
  });

  it('«Detener» llama a stop() y la barra desaparece al detenerse', () => {
    metronome.running = true;
    renderBar('tuner');
    const button = container.querySelector<HTMLButtonElement>('.metronome-mini-stop')!;
    expect(button.textContent).toContain('Detener');
    act(() => button.click());
    expect(metronome.stop).toHaveBeenCalledTimes(1);
    metronome.running = false;
    renderBar('tuner');
    expect(bar()).toBeNull();
  });
});

describe('MetronomeNavStatus (Spec 027 §2.1)', () => {
  it('suma «(sonando a N BPM)» al nombre del enlace solo mientras suena', () => {
    act(() => root.render(<MetronomeNavStatus />));
    expect(container.textContent).toBe('');
    metronome.running = true;
    act(() => root.render(<MetronomeNavStatus />));
    expect(container.textContent).toBe('(sonando a 120 BPM)');
    expect(container.querySelector('.metronome-beat-led.is-in-nav')).not.toBeNull();
  });
});

describe('MetronomeBeatLed', () => {
  it('destella por pulso (verde en el acento) sin renders de React por pulso', () => {
    metronome.running = true;
    let renders = 0;
    act(() =>
      root.render(
        <Profiler id="led" onRender={() => renders++}>
          <MetronomeBeatLed />
        </Profiler>
      )
    );
    const led = container.querySelector<HTMLElement>('.metronome-beat-led')!;
    const rendersAfterMount = renders;

    metronome.getVisualClick.mockReturnValue(click(0, 0, 'accent'));
    frame(1000);
    expect(led.dataset.lit).toBe('accent');
    frame(1200);
    expect(led.dataset.lit).toBeUndefined();

    metronome.getVisualClick.mockReturnValue(click(0, 1, 'beat'));
    frame(1500);
    expect(led.dataset.lit).toBe('beat');
    frame(1700);
    expect(led.dataset.lit).toBeUndefined();

    expect(renders).toBe(rendersAfterMount);
  });

  it('con «reducir movimiento» queda fijo y no anima', () => {
    metronome.running = true;
    reducedMotion = true;
    act(() => root.render(<MetronomeBeatLed />));
    const led = container.querySelector<HTMLElement>('.metronome-beat-led')!;
    expect(led.classList.contains('is-static')).toBe(true);
    expect(rafCallbacks.size).toBe(0);
  });

  it('no se muestra con el metrónomo detenido', () => {
    act(() => root.render(<MetronomeBeatLed />));
    expect(container.querySelector('.metronome-beat-led')).toBeNull();
  });
});
