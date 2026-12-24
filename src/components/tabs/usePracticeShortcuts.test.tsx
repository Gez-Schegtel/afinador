// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PRACTICE_PREFS, type PracticePreferences } from '../../audio/tab-audio-engine';
import type { SpeedTrainerState } from '../../core/tabs/speed-trainer';
import type { PracticeDrawerId } from './PracticeDrawers';
import { usePracticeShortcuts } from './usePracticeShortcuts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const calls = {
  jump: vi.fn(),
  mix: vi.fn(),
  trainer: vi.fn(),
  live: vi.fn(),
  editor: vi.fn(),
  tuner: vi.fn(),
};
interface HarnessState {
  readonly loop: boolean;
  readonly prefs: PracticePreferences;
  readonly drawer: PracticeDrawerId;
}
let state: HarnessState;
let container: HTMLDivElement;
let root: Root;

function Harness({ onState }: { readonly onState: (next: HarnessState) => void }) {
  const [loop, setLoopEnabled] = useState(true);
  const [prefs, setPrefs] = useState<PracticePreferences>(DEFAULT_PRACTICE_PREFS);
  const [drawer, setDrawer] = useState<PracticeDrawerId>('mixer');
  usePracticeShortcuts({
    activeTrackIndex: 0,
    mixStates: [{ volume: 1, pan: 0, mute: false, solo: true }],
    livePosRef: useRef({ barIndex: 4 }),
    trainerStateRef: useRef({ active: true } as SpeedTrainerState),
    applyTrackMix: calls.mix,
    jumpToBar: calls.jump,
    toggleSpeedTrainer: calls.trainer,
    setLoopEnabled,
    setPrefs,
    setDrawer,
    onToggleLiveInstrument: calls.live,
    onOpenEditor: calls.editor,
    onOpenTuner: calls.tuner,
  });
  useEffect(() => onState({ loop, prefs, drawer }), [onState, loop, prefs, drawer]);
  return <input aria-label="buscar" />;
}

beforeEach(() => {
  for (const fn of Object.values(calls)) fn.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const onState = (next: HarnessState) => {
    state = next;
  };
  act(() => root.render(<Harness onState={onState} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): void {
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

describe('atajos de Práctica (Specs 009 y 024)', () => {
  it('las flechas e Inicio mueven el compás', () => {
    press('ArrowLeft');
    press('ArrowRight');
    press('Home');
    expect(calls.jump.mock.calls).toEqual([[3], [5], [0]]);
  });

  it('bucle, metrónomo, cuenta previa y velocidad cambian su ajuste', () => {
    press('l');
    expect(state.loop).toBe(false);
    expect(calls.trainer).toHaveBeenCalledWith(false); // sin bucle no hay entrenador de velocidad
    press('m');
    expect(state.prefs.metronomeEnabled).toBe(!DEFAULT_PRACTICE_PREFS.metronomeEnabled);
    const { countInBars, speedPct } = state.prefs;
    press('c');
    expect(state.prefs.countInBars).not.toBe(countInBars);
    press('[');
    expect(state.prefs.speedPct).toBe(speedPct - 5);
    press(']');
    expect(state.prefs.speedPct).toBe(speedPct);
  });

  it('silencio y solo actúan sobre la pista propia', () => {
    press('M', { shiftKey: true });
    press('s');
    expect(calls.mix.mock.calls).toEqual([[0, { mute: true }], [0, { solo: false }]]);
  });

  it('E, F, T y Escape abren y cierran cada herramienta', () => {
    press('e');
    press('f');
    press('t');
    press('Escape');
    expect([calls.editor, calls.live, calls.tuner].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1]);
    expect(state.drawer).toBe('none');
  });

  it('no actúan mientras se escribe, con Ctrl ni con un diálogo abierto', () => {
    press('e', {}, container.querySelector('input')!);
    press('e', { ctrlKey: true });
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(dialog);
    press('e');
    dialog.remove();
    expect(calls.editor).not.toHaveBeenCalled();
  });
});
