// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFactoryExamples } from '../../core/tabs/factory-examples';
import { AppShellContext, type AppShellServices } from '../../shell/AppShell';
import { audioArbitrator } from '../../shell/audio-arbitrator';

const apiState = vi.hoisted(() => ({
  instances: [] as Array<{
    settings: { player: { scrollMode: number; scrollElement?: unknown; enableUserInteraction: boolean }; display: { scale: number; staveProfile: number; layoutMode: number } };
    stateListeners: Array<(args: { state: number }) => void>;
    posListeners: Array<(args: { currentTime: number; endTime: number; currentTick: number; endTick: number; isSeek?: boolean }) => void>;
    score: unknown;
    tickPosition: number;
    playbackSpeed: number;
    metronomeVolume: number;
    countInVolume: number;
    isLooping: boolean;
    playbackRange: unknown;
  }>,
}));

vi.mock('@coderline/alphatab/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@coderline/alphatab/core')>();
  function makeEvent<T>(arr: Array<(arg: T) => void>) {
    return {
      on(fn: (arg: T) => void) {
        arr.push(fn);
        return () => {
          const i = arr.indexOf(fn);
          if (i >= 0) arr.splice(i, 1);
        };
      },
    };
  }
  class MockAlphaTabApi {
    settings: unknown;
    score: unknown = null;
    tickPosition = 0;
    playbackSpeed = 1;
    metronomeVolume = 0;
    countInVolume = 0;
    isLooping = false;
    playbackRange: unknown = null;
    masterVolume = 1;
    stateListeners: Array<(args: { state: number }) => void> = [];
    posListeners: Array<(args: { currentTime: number; endTime: number; currentTick: number; endTick: number; isSeek?: boolean }) => void> = [];
    loadedListeners: Array<(s: unknown) => void> = [];
    errorListeners: Array<(e: unknown) => void> = [];
    rangeListeners: Array<(e: unknown) => void> = [];
    finishedListeners: Array<() => void> = [];
    scoreLoaded = makeEvent(this.loadedListeners);
    error = makeEvent(this.errorListeners);
    midiLoad = makeEvent([]);
    playerStateChanged = makeEvent(this.stateListeners);
    playerPositionChanged = makeEvent(this.posListeners);
    playbackRangeChanged = makeEvent(this.rangeListeners);
    playerFinished = makeEvent(this.finishedListeners);

    constructor(_el: HTMLElement, settings: unknown) {
      this.settings = settings;
      apiState.instances.push(this as unknown as (typeof apiState.instances)[number]);
    }

    renderScore(score: unknown) {
      this.score = score;
    }
    renderTracks() {}
    updateSettings() {}
    render() {}
    loadSoundFont() {}
    play() {}
    pause() {}
    destroy() {}
    loadMidiForScore() {}
    changeTrackVolume() {}
    changeTrackMute() {}
    changeTrackSolo() {}
  }

  return {
    ...actual,
    AlphaTabApi: MockAlphaTabApi,
  };
});

import * as alphaTab from '@coderline/alphatab/core';
import { PracticePlayer } from './PracticePlayer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let headerSubtitleEl: HTMLParagraphElement;
let headerActionsEl: HTMLDivElement;
let root: Root;

function renderPractice(doc = getFactoryExamples()[0]!): void {
  const services: AppShellServices = {
    headerSubtitleEl,
    headerActionsEl,
    setSpaceAction: vi.fn(),
    navigate: vi.fn(),
  };
  act(() => {
    root.render(
      <AppShellContext.Provider value={services}>
        <PracticePlayer
          doc={doc}
          activeTrackIndex={0}
          onChangeTrackIndex={vi.fn()}
          onBackToLibrary={vi.fn()}
        />
      </AppShellContext.Provider>
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  apiState.instances = [];
  container = document.createElement('div');
  headerSubtitleEl = document.createElement('p');
  headerActionsEl = document.createElement('div');
  document.body.appendChild(container);
  document.body.appendChild(headerSubtitleEl);
  document.body.appendChild(headerActionsEl);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  headerSubtitleEl.remove();
  headerActionsEl.remove();
  audioArbitrator.setActive('tabs', false);
  vi.restoreAllMocks();
});

describe('PracticePlayer accesibilidad, atajo F y movimiento reducido (Spec 024)', () => {
  it('atajo F muestra y oculta el diapasón en vivo y la partitura tiene aria-label descriptivo', () => {
    renderPractice();
    const doc = getFactoryExamples()[0]!;

    const stage = container.querySelector('.score-stage');
    expect(stage?.getAttribute('aria-label')).toBe(
      `Partitura: ${doc.title}, ${doc.masterBars.length} compases`
    );

    const scrollFrame = container.querySelector<HTMLElement>('.practice-scroll-frame');
    expect(scrollFrame?.tabIndex).toBe(0);
    expect(scrollFrame?.getAttribute('role')).toBe('group');
    expect(scrollFrame?.getAttribute('aria-label')).toBe(`Área desplazable de la partitura: ${doc.title}`);

    expect(container.querySelector('.live-instrument-box')).toBeNull();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    });
    expect(container.querySelector('.live-instrument-box')).not.toBeNull();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', bubbles: true }));
    });
    expect(container.querySelector('.live-instrument-box')).toBeNull();
  });

  it('anuncia compás y tiempo en aria-live al saltar de compás o pausar, no durante reproducción', () => {
    renderPractice();
    const api = apiState.instances.at(-1)!;
    const live = container.querySelector('[data-testid="practice-score-live"]');
    expect(live).not.toBeNull();
    expect(live?.getAttribute('aria-live')).toBe('polite');
    expect(live?.textContent).toBe('');

    // Reproduciendo: playerPositionChanged NO dispara anuncio constante
    act(() => {
      api.stateListeners.forEach((fn) => fn({ state: alphaTab.synth.PlayerState.Playing }));
      api.posListeners.forEach((fn) =>
        fn({ currentTime: 4000, endTime: 16000, currentTick: 960 * 4, endTick: 960 * 24 })
      );
    });
    expect(live?.textContent).toBe('');

    // Pausar: anuncia compás y tiempo
    act(() => {
      api.stateListeners.forEach((fn) => fn({ state: alphaTab.synth.PlayerState.Paused }));
    });
    expect(live?.textContent).toContain('En pausa, compás');
    expect(live?.textContent).toContain('00:04 / 00:16');

    // Saltar al último compás con botón ⏭ Fin (o tecla →) anuncia salto de compás
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(live?.textContent).toContain('Compás');
  });

  it('saltar compases muy rápido no pierde ningún salto aunque los avisos del motor lleguen tarde', () => {
    renderPractice();
    const api = apiState.instances.at(-1)!;
    const next = () =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      });
    const echo = (tick: number) =>
      act(() => {
        api.posListeners.forEach((fn) =>
          fn({ currentTime: tick, endTime: 99_999, currentTick: tick, endTick: 99_999, isSeek: true })
        );
      });

    next();
    const bar2 = api.tickPosition;
    next();
    const bar3 = api.tickPosition;
    echo(bar2 + 1); // El aviso del primer salto llega después del segundo.
    next();
    expect(api.tickPosition).toBe(bar3 + (bar3 - bar2));

    // Con los avisos al día, un movimiento propio del motor (tocar una nota) vuelve a mandar.
    echo(bar3 + 1);
    echo(api.tickPosition + 1);
    echo(0);
    next();
    expect(api.tickPosition).toBe(bar2);
  });

  it('con prefers-reduced-motion: reduce usa salto por sistema (ScrollMode.OffScreen)', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    renderPractice();
    const api = apiState.instances.at(-1)!;
    expect(api.settings.player.scrollMode).toBe(alphaTab.ScrollMode.OffScreen);
  });
});

describe('PracticePlayer: estado por partitura y mezclador (regresión de las reglas de React de oxlint 1.97)', () => {
  function loopButton(): HTMLButtonElement {
    const btn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.startsWith('Bucle A–B')
    );
    if (!btn) throw new Error('sin botón de bucle');
    return btn;
  }

  it('al cambiar de partitura apaga el bucle A–B y vuelve el tono a 0', () => {
    const [first, second] = getFactoryExamples();
    renderPractice(first);
    act(() => loopButton().click());
    expect(loopButton().textContent).toBe('Bucle A–B ON');

    renderPractice(second);
    expect(loopButton().textContent).toBe('Bucle A–B');
    const toneChip = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.startsWith('Tono ')
    );
    expect(toneChip?.textContent).toBe('Tono 0');
  });

  it('con la misma partitura conserva el bucle A–B entre renders', () => {
    const doc = getFactoryExamples()[0]!;
    renderPractice(doc);
    act(() => loopButton().click());
    renderPractice(doc);
    expect(loopButton().textContent).toBe('Bucle A–B ON');
  });

  it('el paneo del mezclador llega al balance MIDI de la pista en alphaTab', () => {
    renderPractice();
    const api = apiState.instances.at(-1)!;
    const mixerBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent === 'Mezclador'
    );
    act(() => mixerBtn!.click());
    const panLabel = Array.from(container.querySelectorAll('label')).find((l) =>
      l.textContent?.startsWith('Pan ')
    );
    const panInput = panLabel?.querySelector('input');
    expect(panInput).toBeTruthy();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setValue.call(panInput, '-1');
      panInput!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const score = api.score as { tracks: Array<{ playbackInfo: { balance: number } }> };
    expect(score.tracks[0]!.playbackInfo.balance).toBe(0);
    expect(panLabel?.textContent).toContain('Pan L');
  });
});
