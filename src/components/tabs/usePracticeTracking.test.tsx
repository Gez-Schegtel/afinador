// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
/**
 * Conexión de Práctica con el registro de práctica (Spec 037 §2.1): los eventos de alphaTab abren
 * y cierran el tramo de «Tablaturas» y una vuelta completa registra la velocidad. Reemplaza la parte
 * de partitura de `e2e/registro-practica.spec.ts`, que dependía de que el sintetizador del navegador
 * sonara de verdad y fallaba bajo carga sin que el registro tuviera la culpa.
 */
import * as alphaTab from '@coderline/alphatab/core';
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFactoryExamples } from '../../core/tabs/factory-examples';
import { practiceTracker } from '../../shell/practice-tracker';
import { practiceScoreKey, usePracticeTracking } from './usePracticeTracking';

type Listener<T> = (arg: T) => void;

function emitter<T>() {
  const listeners: Listener<T>[] = [];
  return {
    listeners,
    on(fn: Listener<T>) {
      listeners.push(fn);
      return () => {
        listeners.splice(listeners.indexOf(fn), 1);
      };
    },
    emit(arg: T) {
      for (const fn of listeners.slice()) fn(arg);
    },
  };
}

function fakeApi() {
  return {
    playbackSpeed: 1,
    isLooping: false,
    playbackRange: null as { startTick: number; endTick: number } | null,
    playerStateChanged: emitter<{ state: number }>(),
    playerPositionChanged: emitter<{ currentTick: number }>(),
    playerFinished: emitter<void>(),
    playbackRangeChanged: emitter<unknown>(),
  };
}

type FakeApi = ReturnType<typeof fakeApi>;

function Probe({ api, ready }: { api: FakeApi; ready: boolean }) {
  const apiRef = useRef(api as unknown as alphaTab.AlphaTabApi);
  usePracticeTracking(apiRef, ready, DOC);
  return null;
}

const DOC = getFactoryExamples()[0]!;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe('usePracticeTracking (Spec 037 §2.1)', () => {
  it('«Reproduciendo» abre el tramo de la partitura y «En pausa» lo cierra', () => {
    const start = vi.spyOn(practiceTracker, 'start').mockImplementation(() => {});
    const stop = vi.spyOn(practiceTracker, 'stop').mockImplementation(() => {});
    const api = fakeApi();
    act(() => root.render(<Probe api={api} ready />));

    api.playerStateChanged.emit({ state: alphaTab.synth.PlayerState.Playing });
    expect(start).toHaveBeenCalledWith('tabs', {
      key: practiceScoreKey(DOC.id),
      title: DOC.title.trim(),
    });

    api.playerStateChanged.emit({ state: alphaTab.synth.PlayerState.Paused });
    expect(stop).toHaveBeenCalledWith('tabs');
  });

  it('no escucha a alphaTab hasta que la partitura está lista, y al salir cierra el tramo', () => {
    const start = vi.spyOn(practiceTracker, 'start').mockImplementation(() => {});
    const stop = vi.spyOn(practiceTracker, 'stop').mockImplementation(() => {});
    const api = fakeApi();
    act(() => root.render(<Probe api={api} ready={false} />));
    expect(api.playerStateChanged.listeners).toHaveLength(0);

    act(() => root.render(<Probe api={api} ready />));
    expect(api.playerStateChanged.listeners).toHaveLength(1);

    act(() => root.unmount());
    root = createRoot(container);
    expect(api.playerStateChanged.listeners).toHaveLength(0);
    expect(stop).toHaveBeenCalledWith('tabs');
    expect(start).not.toHaveBeenCalled();
  });

  it('una vuelta completa a 80 % registra esa velocidad; un salto del cursor la anula', () => {
    const speed = vi.spyOn(practiceTracker, 'scoreSpeed').mockImplementation(() => {});
    const api = fakeApi();
    api.playbackSpeed = 0.8;
    act(() => root.render(<Probe api={api} ready />));

    for (let tick = 0; tick <= 7680; tick += 960) api.playerPositionChanged.emit({ currentTick: tick });
    api.playerFinished.emit();
    expect(speed).toHaveBeenCalledTimes(1);
    expect(speed.mock.calls[0]![1]).toBe(80);

    // Desde el principio otra vez, pero con un salto grande en el medio: no cuenta.
    api.playerPositionChanged.emit({ currentTick: 0 });
    api.playerPositionChanged.emit({ currentTick: 960 * 30 });
    api.playerFinished.emit();
    expect(speed).toHaveBeenCalledTimes(1);
  });

  it('los ejercicios del Gimnasio se agrupan sin la hora del id', () => {
    expect(practiceScoreKey('gym-pentatonic-minor-e-3nps-m1x2k3')).toBe('gym-pentatonic-minor-e-3nps');
    expect(practiceScoreKey('doc-123')).toBe('doc-123');
  });
});
