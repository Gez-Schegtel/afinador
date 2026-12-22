// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyScoreDocument } from '../../core/tabs/model';
import { AppShellContext, type AppShellServices } from '../../shell/AppShell';
import {
  flushPendingWork,
  isActivityBusy,
  resetActivityForTests,
} from '../../shell/activity';

vi.mock('@coderline/alphatab/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@coderline/alphatab/core')>();
  function makeEvent() {
    return {
      on() {
        return () => {};
      },
    };
  }
  class MockAlphaTabApi {
    score = null;
    scoreLoaded = makeEvent();
    error = makeEvent();
    midiLoad = makeEvent();
    playerStateChanged = makeEvent();
    renderScore() {}
    renderTracks() {}
    play() {}
    pause() {}
    destroy() {}
  }
  return {
    ...actual,
    AlphaTabApi: MockAlphaTabApi,
  };
});

vi.mock('../../audio/reference-tone', () => ({
  ReferenceToneEngine: class MockReferenceTone {
    async play() {}
    dispose() {}
  },
}));

import { ScoreEditor } from './ScoreEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let headerSubtitleEl: HTMLParagraphElement;
let headerActionsEl: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  resetActivityForTests();
  container = document.createElement('div');
  headerSubtitleEl = document.createElement('p');
  headerActionsEl = document.createElement('div');
  document.body.appendChild(container);
  document.body.appendChild(headerSubtitleEl);
  document.body.appendChild(headerActionsEl);
  root = createRoot(container);
  Object.defineProperty(document, 'visibilityState', {
    value: 'visible',
    configurable: true,
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  headerSubtitleEl.remove();
  headerActionsEl.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function createServices(): AppShellServices {
  return {
    headerSubtitleEl,
    headerActionsEl,
    setSpaceAction: vi.fn(),
    navigate: vi.fn(),
  };
}

describe('ScoreEditor — autoguardado al ocultar página y protección de recarga (Spec 023 §2.3)', () => {
  it('marca trabajo sin guardar al editar y guarda al instante al ocultar la página', async () => {
    const initialDoc = createEmptyScoreDocument({
      id: 'studio-spec023',
      title: 'Estudio Test',
      origin: { kind: 'studio', importedAt: new Date().toISOString() },
    });
    const onAutosave = vi.fn().mockResolvedValue(undefined);
    const onReplace = vi.fn();

    act(() => {
      root.render(
        <AppShellContext.Provider value={createServices()}>
          <ScoreEditor
            doc={initialDoc}
            activeTrackIndex={0}
            onChangeTrackIndex={vi.fn()}
            onReplaceDocument={onReplace}
            onAutosaveDocument={onAutosave}
            onBackToPractice={vi.fn()}
          />
        </AppShellContext.Provider>
      );
    });

    expect(isActivityBusy('unsaved')).toBe(false);

    // Disparar una edición (traste 5 por teclado) dentro de los 1,5 s de espera del autoguardado
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true }));
    });
    expect(onReplace).toHaveBeenCalledTimes(1);
    expect(onAutosave).not.toHaveBeenCalled();
    expect(isActivityBusy('unsaved')).toBe(true);

    // Al pasar la página a segundo plano (visibilitychange → hidden), guarda en el acto
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onAutosave).toHaveBeenCalledTimes(1);
    expect(isActivityBusy('unsaved')).toBe(false);
  });

  it('vuelca cambios pendientes inmediatamente cuando flushPendingWork lo solicita', async () => {
    const initialDoc = createEmptyScoreDocument({
      id: 'studio-flush-023',
      title: 'Estudio Flush',
      origin: { kind: 'studio', importedAt: new Date().toISOString() },
    });
    const onAutosave = vi.fn().mockResolvedValue(undefined);

    act(() => {
      root.render(
        <AppShellContext.Provider value={createServices()}>
          <ScoreEditor
            doc={initialDoc}
            activeTrackIndex={0}
            onChangeTrackIndex={vi.fn()}
            onReplaceDocument={vi.fn()}
            onAutosaveDocument={onAutosave}
            onBackToPractice={vi.fn()}
          />
        </AppShellContext.Provider>
      );
    });

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '7', bubbles: true }));
    });
    expect(onAutosave).not.toHaveBeenCalled();
    expect(isActivityBusy('unsaved')).toBe(true);

    await act(async () => {
      await flushPendingWork();
    });

    expect(onAutosave).toHaveBeenCalledTimes(1);
    expect(isActivityBusy('unsaved')).toBe(false);
  });
});
