// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TunerEngineCallbacks, TunerEngineStatus } from '../audio/tuner-engine';
import { AppShellContext, type AppShellServices } from '../shell/AppShell';
import { audioArbitrator } from '../shell/audio-arbitrator';

const engineState = vi.hoisted(() => ({
  instances: [] as Array<{
    callbacks: TunerEngineCallbacks;
    status: TunerEngineStatus;
    targetHz: number | null;
    startCalls: number;
    stopCalls: number;
    startHandler: ((inst: {
      callbacks: TunerEngineCallbacks;
      status: TunerEngineStatus;
    }) => Promise<void>) | null;
  }>,
}));

vi.mock('../audio/tuner-engine', () => {
  class MockTunerEngine {
    readonly callbacks: TunerEngineCallbacks;
    status: TunerEngineStatus = 'idle';
    targetHz: number | null = null;
    startCalls = 0;
    stopCalls = 0;
    startHandler:
      | ((inst: { callbacks: TunerEngineCallbacks; status: TunerEngineStatus }) => Promise<void>)
      | null = null;

    constructor(callbacks: TunerEngineCallbacks) {
      this.callbacks = callbacks;
      engineState.instances.push(this);
    }

    getStatus(): TunerEngineStatus {
      return this.status;
    }

    setTargetFrequency(targetHz: number | null): void {
      this.targetHz = targetHz;
    }

    async start(): Promise<void> {
      this.startCalls++;
      if (this.startHandler) {
        await this.startHandler(this);
        return;
      }
      this.status = 'running';
      this.callbacks.onStatusChange?.('running');
      this.callbacks.onStateChange?.(true, 48000);
    }

    async stop(): Promise<void> {
      this.stopCalls++;
      this.status = 'idle';
      this.callbacks.onStatusChange?.('idle');
      this.callbacks.onStateChange?.(false, null);
      this.callbacks.onWakeLockChange?.(false);
    }
  }
  return { TunerEngine: MockTunerEngine };
});

import { TunerSection } from './TunerSection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let headerSubtitleEl: HTMLParagraphElement;
let headerActionsEl: HTMLDivElement;
let root: Root;

function renderTuner(): AppShellServices {
  const services: AppShellServices = {
    headerSubtitleEl,
    headerActionsEl,
    setSpaceAction: vi.fn(),
    navigate: vi.fn(),
  };
  act(() => {
    root.render(
      <AppShellContext.Provider value={services}>
        <TunerSection />
      </AppShellContext.Provider>
    );
  });
  return services;
}

beforeEach(() => {
  localStorage.clear();
  engineState.instances = [];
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
  audioArbitrator.setActive('tuner', false);
  vi.restoreAllMocks();
});

describe('TunerSection (Spec 022 §2.2)', () => {
  it('muestra estado inicial inactivo y sin errores', () => {
    renderTuner();

    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement | null;
    expect(footswitch?.textContent?.trim()).toBe('ACTIVAR AFINADOR');
    expect(footswitch?.disabled).toBe(false);
    expect(container.textContent).toContain('En espera · Activá el pedal abajo');
    expect(container.querySelector('.error-banner')).toBeNull();
    expect(headerSubtitleEl.textContent).toContain('Guitarra y Bajo · 25–2000 Hz');
  });

  it('enciende y detiene el motor con el botón principal actualizando el visor y el subtítulo', async () => {
    renderTuner();
    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement;

    await act(async () => {
      footswitch.click();
    });

    const engine = engineState.instances.at(-1)!;
    expect(engine.startCalls).toBe(1);
    expect(footswitch.textContent?.trim()).toBe('DETENER ENTRADA');
    expect(headerSubtitleEl.textContent).toContain('48.0 kHz');
    expect(container.textContent).toContain('Tocá cualquier cuerda');

    await act(async () => {
      footswitch.click();
    });
    expect(engine.stopCalls).toBe(1);
    expect(footswitch.textContent?.trim()).toBe('ACTIVAR AFINADOR');
  });

  it('muestra el aviso de permiso denegado en .error-banner[role="alert"] si falla el micrófono', async () => {
    renderTuner();
    const engine = engineState.instances.at(-1)!;
    engine.startHandler = async (inst) => {
      inst.status = 'idle';
      inst.callbacks.onStatusChange?.('idle');
      inst.callbacks.onStateChange?.(false, null);
      inst.callbacks.onError?.(
        'Permiso de micrófono denegado. Habilitalo desde la configuración del navegador.'
      );
    };

    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement;
    await act(async () => {
      footswitch.click();
    });

    const banner = container.querySelector('.error-banner[role="alert"]');
    expect(banner?.textContent).toContain('Permiso de micrófono denegado');
    expect(footswitch.textContent?.trim()).toBe('ACTIVAR AFINADOR');
    expect(footswitch.disabled).toBe(false);
  });

  it('cambia a modo Manual y calibración A4 enviando la frecuencia objetivo al motor', () => {
    renderTuner();
    const engine = engineState.instances.at(-1)!;

    const manualBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'MANUAL'
    )!;
    act(() => {
      manualBtn.click();
    });

    expect(engine.targetHz).not.toBeNull();
    expect(container.textContent).toContain('Modo manual · Activá el pedal abajo');

    const a432Btn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === '432 Hz'
    )!;
    act(() => {
      a432Btn.click();
    });
    expect(container.textContent).toContain('REF (A4=432)');
  });
});
