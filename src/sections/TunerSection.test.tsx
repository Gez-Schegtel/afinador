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
    stringsHz: readonly number[] | null;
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
    stringsHz: readonly number[] | null = null;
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
      this.stringsHz = null;
    }

    setStringFrequencies(stringsHz: readonly number[] | null): void {
      this.stringsHz = stringsHz;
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
    expect(container.textContent).toContain('En espera · Tocá «Activar afinador» para empezar');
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
    // Modo Cuerdas (el de inicio, Spec 044): pide una cuerda al aire de la afinación elegida.
    expect(container.textContent).toContain('Tocá una cuerda al aire · Guitarra de 6 · Estándar');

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
    expect(container.textContent).toContain('Modo manual · Tocá «Activar afinador»');

    const a432Btn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === '432 Hz'
    )!;
    act(() => {
      a432Btn.click();
    });
    expect(container.textContent).toContain('REF (A4=432)');
  });

  it('región aria-live anuncia al lector como máximo una vez por segundo y solo cuando cambia nota o estado (Spec 024)', async () => {
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);

    renderTuner();

    // Los canvas del visor siguen ocultos al lector de pantalla
    const canvases = [...container.querySelectorAll('canvas')];
    expect(canvases.length).toBeGreaterThanOrEqual(2);
    for (const c of canvases) {
      expect(c.getAttribute('aria-hidden')).toBe('true');
    }

    const liveRegion = container.querySelector('[data-testid="tuner-live-region"]');
    expect(liveRegion).not.toBeNull();
    expect(liveRegion?.getAttribute('aria-live')).toBe('polite');
    expect(liveRegion?.textContent).toBe('');

    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement;
    await act(async () => {
      footswitch.click();
    });
    const engine = engineState.instances.at(-1)!;

    // 1. Primera lectura a t=1200ms: Mi2 ~12 cents bajo (E2 = 82.4069 Hz)
    fakeNow = 1200;
    act(() => {
      engine.callbacks.onPitch({
        frequency: 81.84,
        clarity: 0.96,
        rms: 0.08,
        isHolding: false,
      });
    });
    expect(liveRegion?.textContent).toBe('6.ª cuerda, E 2, 12 cents bajo');

    // 2. Cambio de estado dentro del mismo segundo (t=1600ms): no debe re-anunciar aún
    fakeNow = 1600;
    act(() => {
      engine.callbacks.onPitch({
        frequency: 82.4069,
        clarity: 0.98,
        rms: 0.08,
        isHolding: false,
      });
    });
    expect(liveRegion?.textContent).toBe('6.ª cuerda, E 2, 12 cents bajo');

    // 3. Pasado 1 segundo (t=2300ms): anuncia afinado
    fakeNow = 2300;
    act(() => {
      engine.callbacks.onPitch({
        frequency: 82.4069,
        clarity: 0.98,
        rms: 0.08,
        isHolding: false,
      });
    });
    expect(liveRegion?.textContent).toBe('6.ª cuerda, E 2, afinado');

    // 4. Sigue en afinado a t=4000ms: la lectura no cambia innecesariamente el contenido
    fakeNow = 4000;
    act(() => {
      engine.callbacks.onPitch({
        frequency: 82.41,
        clarity: 0.98,
        rms: 0.08,
        isHolding: false,
      });
    });
    expect(liveRegion?.textContent).toBe('6.ª cuerda, E 2, afinado');
  });

  it('mantiene desactivados por defecto los avisos sonoros de afinado (Spec 024 §6.2)', () => {
    renderTuner();
    const cueToggle = [...container.querySelectorAll('label.toggle-row')].find((el) =>
      el.textContent?.includes('Avisos sonoros de afinado')
    );
    expect(cueToggle).toBeDefined();
    const input = cueToggle!.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(input.checked).toBe(false);
  });

  it('modo Octavación guía Paso 1 → Paso 2 (+8 cents → hacia atrás), soporta armónico y tabla resumen (Spec 026)', async () => {
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);

    renderTuner();
    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement;
    await act(async () => {
      footswitch.click();
    });
    const engine = engineState.instances.at(-1)!;

    const octBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Octavación'
    );
    expect(octBtn).toBeDefined();
    act(() => {
      octBtn!.click();
    });

    const panel = container.querySelector('[aria-label="Modo octavación"]');
    expect(panel).not.toBeNull();

    // Verificar persistencia de referencia armónica / cuerda al aire
    const harmonicBtn = [...panel!.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('armónico del traste 12')
    );
    const openBtn = [...panel!.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Cuerda al aire')
    );
    expect(harmonicBtn).toBeDefined();
    expect(openBtn).toBeDefined();
    act(() => harmonicBtn!.click());
    expect(localStorage.getItem('afinador_intonation_reference')).toBe('harmonic');
    act(() => openBtn!.click());
    expect(localStorage.getItem('afinador_intonation_reference')).toBe('open');

    // Paso 1: E2 (82.4069 Hz) durante ~1.3 s
    for (let i = 0; i < 55; i++) {
      fakeNow = 1100 + i * 24;
      act(() => {
        engine.callbacks.onPitch({
          frequency: 82.4069,
          clarity: 0.96,
          rms: 0.08,
          isHolding: false,
        });
      });
    }

    // Silencio breve entre Paso 1 y Paso 2
    fakeNow = 2500;
    act(() => {
      engine.callbacks.onPitch({
        frequency: null,
        clarity: 0,
        rms: 0.0005,
        isHolding: false,
      });
    });

    // Paso 2: traste 12 (+8 cents agudo) durante ~1.3 s
    const sharpFret12Hz = 82.4069 * 2 * Math.pow(2, 8 / 1200);
    for (let i = 0; i < 55; i++) {
      fakeNow = 2700 + i * 24;
      act(() => {
        engine.callbacks.onPitch({
          frequency: sharpFret12Hz,
          clarity: 0.96,
          rms: 0.08,
          isHolding: false,
        });
      });
    }

    expect(panel!.textContent).toContain('+8 cents');
    expect(panel!.textContent?.toLowerCase()).toContain('hacia atrás');
    expect(panel!.querySelector('table')?.textContent).toContain('+8 cents');
  });

  it('conmuta Curva de afinación persistiendo en localStorage y muestra diagnóstico/aviso de filtros de voz (Spec 026)', async () => {
    renderTuner();
    const curveToggle = [...container.querySelectorAll('label.toggle-row')].find((el) =>
      el.textContent?.includes('Curva de afinación')
    );
    expect(curveToggle).toBeDefined();
    const checkbox = curveToggle!.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    act(() => {
      checkbox.click();
    });
    expect(localStorage.getItem('afinador_stability_graph')).toBe('1');
    const graphCanvas = container.querySelector('[data-testid="stability-graph"]');
    expect(container.querySelector('.stability-card')?.textContent).toContain('Banda verde ±4 ct');
    expect(graphCanvas).not.toBeNull();
    expect(graphCanvas?.getAttribute('aria-hidden')).toBe('true');

    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement;
    await act(async () => {
      footswitch.click();
    });
    const engine = engineState.instances.at(-1)!;

    act(() => {
      engine.callbacks.onDiagnosticsChange?.({
        sampleRate: 48000,
        decimation: 1,
        analysisRate: 48000,
        settings: {
          echoCancellation: false,
          noiseSuppression: true,
          autoGainControl: false,
          channelCount: 1,
        },
        activeVoiceFilters: ['noiseSuppression'],
        voiceFilterWarning:
          'Tu navegador o teléfono está aplicando filtros de voz al micrófono. El sustain puede cortarse antes. Probá con otro navegador o desactivá "Mejora de audio" en los ajustes del sistema.',
      });
    });

    const warning = container.querySelector('.voice-filter-warning');
    expect(warning?.textContent).toContain('filtros de voz al micrófono');
    const diagCard = container.querySelector('.tuner-diagnostics-card');
    expect(diagCard?.textContent).toContain('48000 Hz');
    expect(diagCard?.textContent).toContain('×1');
  });
});

describe('TunerSection: modo Cuerdas (Spec 044)', () => {
  const modeButton = (label: string) =>
    [...container.querySelectorAll('[aria-label="Modo de detección"] button')].find(
      (b) => b.textContent?.trim() === label
    ) as HTMLButtonElement;

  it('arranca en Cuerdas, resalta la cuerda reconocida y tocar una cuerda pasa a Manual', async () => {
    renderTuner();
    const engine = engineState.instances.at(-1)!;
    expect(['CUERDAS', 'CROMÁTICO', 'MANUAL'].map((l) => modeButton(l).getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
    ]);
    expect(engine.targetHz).toBeNull();
    // El detector busca solo en el rango de la afinación (Spec 044, enmienda del 12/12/2026).
    expect(engine.stringsHz?.map((hz) => Math.round(hz * 10) / 10)).toEqual([82.4, 110, 146.8, 196, 246.9, 329.6]);

    const footswitch = container.querySelector('.footswitch-btn') as HTMLButtonElement;
    await act(async () => {
      footswitch.click();
    });
    act(() => {
      engine.callbacks.onPitch({
        frequency: 110 * Math.pow(2, -20 / 1200),
        clarity: 0.96,
        rms: 0.08,
        isHolding: false,
      });
    });

    expect(container.querySelector('.lock-badge')?.textContent).toBe('5ª · BAJO · SUBIR ↑');
    const strings = [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Cuerdas de la afinación"] button')];
    expect(strings.map((b) => b.classList.contains('is-detected'))).toEqual([false, true, false, false, false, false]);
    expect(strings.every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true);

    act(() => strings[0]!.click());
    expect(modeButton('MANUAL').getAttribute('aria-pressed')).toBe('true');
    expect(engine.targetHz).toBeCloseTo(82.4069, 3);
    expect(engine.stringsHz).toBeNull();
    expect(localStorage.getItem('afinador_mode')).toBe('manual');

    act(() => modeButton('CROMÁTICO').click());
    expect(engine.targetHz).toBeNull();
    expect(engine.stringsHz).toBeNull();
    expect(localStorage.getItem('afinador_mode')).toBe('chromatic');
    expect(container.textContent).toContain('Cromático · Cualquier nota (25–2000 Hz)');
  });
});

describe('TunerSection en el celular (Spec 042)', () => {
  const mockPhone = () =>
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList
    );
  const buttonByText = (root: ParentNode, text: string) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  const settingsButton = () => container.querySelector<HTMLButtonElement>('.tuner-settings-btn')!;
  const dialog = () => container.querySelector('[role="dialog"]');

  it('en escritorio los ajustes quedan en la columna y no hay «⚙ Ajustes»', () => {
    renderTuner();
    expect(container.querySelector('.tuner-settings-btn')).toBeNull();
    expect(container.textContent).toContain('MODO DE AFINACIÓN');
  });

  it('guarda los ajustes en un panel, con un resumen que sigue al modo y a A4', () => {
    mockPhone();
    renderTuner();
    expect(container.textContent).not.toContain('MODO DE AFINACIÓN');
    expect(settingsButton().textContent).toBe('⚙ AjustesCuerdas · Guitarra de 6 · Estándar · A4 440 Hz');
    // En Cuerdas la fila de cuerdas no ocupa la pantalla principal del celular (Spec 044 §2.4).
    expect(container.querySelector('[aria-label="Cuerdas de la afinación"]')).toBeNull();
    expect(container.querySelector('.pedal-workspace')!.classList.contains('is-fit')).toBe(true);

    act(() => settingsButton().click());
    expect(dialog()!.getAttribute('aria-modal')).toBe('true');
    expect(dialog()!.textContent).toContain('Ajustes del afinador');
    act(() => buttonByText(dialog()!, 'MANUAL').click());
    act(() => buttonByText(dialog()!, '432 Hz').click());
    // Las cuerdas no se repiten dentro del panel: están en la pantalla principal.
    expect(dialog()!.querySelector('.string-btns')).toBeNull();
    act(() => buttonByText(dialog()!, '✕ Cerrar').click());

    expect(dialog()).toBeNull();
    expect(settingsButton().textContent).toBe('⚙ AjustesManual · Guitarra de 6 · Estándar · A4 432 Hz');
    expect(container.querySelector('[aria-label="Cuerdas de la afinación"]')).not.toBeNull();
    expect(container.querySelector('.tuner-tone-btn')!.getAttribute('aria-label')).toMatch(/^Tono de referencia \(/);
  });

  it('«Octavación» cierra el panel, entra al procedimiento y deja de ajustar el alto', () => {
    mockPhone();
    renderTuner();
    act(() => settingsButton().click());
    act(() => buttonByText(dialog()!, 'Octavación').click());
    expect(dialog()).toBeNull();
    expect(settingsButton().textContent).toContain('Octavación · A4 440 Hz');
    expect(container.querySelector('.pedal-workspace')!.classList.contains('is-fit')).toBe(false);
  });
});
