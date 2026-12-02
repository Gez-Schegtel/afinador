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

function getButtonByText(text: string): HTMLButtonElement {
  const btn = [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text
  );
  if (!(btn instanceof HTMLButtonElement)) {
    throw new Error(`No se encontró botón «${text}»`);
  }
  return btn;
}

function getInputByLabel(label: string): HTMLInputElement {
  const el = container.querySelector(`input[aria-label="${label}"]`);
  if (!(el instanceof HTMLInputElement)) {
    throw new Error(`No se encontró input con aria-label="${label}"`);
  }
  return el;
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

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function setMeter(numerator: number, denominator: 2 | 4 | 8 | 16): void {
  const numInput = getInputByLabel('Numerador');
  act(() => {
    setInputValue(numInput, String(numerator));
    numInput.dispatchEvent(new Event('blur', { bubbles: true }));
  });
  const denGroup = container.querySelector('[role="group"][aria-label="Denominador"]');
  const denBtn = [...(denGroup?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent?.trim() === String(denominator)
  );
  if (!(denBtn instanceof HTMLButtonElement)) {
    throw new Error(`No se encontró botón de denominador ${denominator}`);
  }
  act(() => {
    denBtn.click();
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('MetronomeSection (Spec 017, etapa 2)', () => {
  it('inicia en 4/4 a 100 BPM con 4 botones-LED y subdivisiones de compás simple', () => {
    renderMetronome();

    expect(container.querySelector('.tempo-unit')?.textContent).toBe('♩');
    expect(container.querySelector('.tempo-value')?.textContent).toBe('100');
    expect(container.querySelector('.tempo-caption')?.textContent).toBe('100 negras por minuto');

    const ledButtons = [...container.querySelectorAll('.beat-led-btn')] as HTMLButtonElement[];
    expect(ledButtons).toHaveLength(4);
    expect(ledButtons[0]?.getAttribute('aria-label')).toBe('Pulso 1: fuerte');
    expect(ledButtons[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(ledButtons[1]?.getAttribute('aria-label')).toBe('Pulso 2: normal');
    expect(ledButtons[1]?.getAttribute('aria-pressed')).toBe('false');

    const subGroup = container.querySelector('[role="group"][aria-label="Subdivisión"]');
    const subLabels = [...(subGroup?.querySelectorAll('button') ?? [])].map((b) =>
      b.textContent?.trim()
    );
    expect(subLabels).toEqual(['Ninguna', 'Corcheas', 'Tresillos', 'Semicorcheas', 'Seisillos']);

    expect(container.querySelector('.footswitch-btn')?.textContent?.trim()).toBe(
      'INICIAR METRÓNOMO'
    );
  });

  it('ajusta el tempo con +5 y -1 y persiste en localStorage v2', () => {
    renderMetronome();

    act(() => {
      getButtonByLabel('Subir 5 BPM').click();
    });
    expect(container.querySelector('.tempo-value')?.textContent).toBe('105');

    act(() => {
      getButtonByLabel('Bajar 1 BPM').click();
    });
    expect(container.querySelector('.tempo-value')?.textContent).toBe('104');

    const stored = JSON.parse(localStorage.getItem('afinador_metronome') ?? '{}') as {
      v?: number;
      bpm?: number;
    };
    expect(stored.v).toBe(2);
    expect(stored.bpm).toBe(104);
  });

  it('tocar un LED rota fuerte → normal → silencio → fuerte y «Restablecer acentos» restaura', () => {
    renderMetronome();

    const firstLed = () =>
      container.querySelectorAll('.beat-led-btn')[0] as HTMLButtonElement;

    expect(firstLed().getAttribute('aria-label')).toBe('Pulso 1: fuerte');
    expect(firstLed().getAttribute('aria-pressed')).toBe('true');

    act(() => {
      firstLed().click();
    });
    expect(firstLed().getAttribute('aria-label')).toBe('Pulso 1: normal');
    expect(firstLed().getAttribute('aria-pressed')).toBe('false');

    act(() => {
      firstLed().click();
    });
    expect(firstLed().getAttribute('aria-label')).toBe('Pulso 1: silencio');
    expect(firstLed().getAttribute('aria-pressed')).toBe('false');

    act(() => {
      firstLed().click();
    });
    expect(firstLed().getAttribute('aria-label')).toBe('Pulso 1: fuerte');
    expect(firstLed().getAttribute('aria-pressed')).toBe('true');

    // Cambiar pulso 2 a silencio y restablecer
    act(() => {
      (container.querySelectorAll('.beat-led-btn')[1] as HTMLButtonElement).click();
    });
    expect(
      container.querySelectorAll('.beat-led-btn')[1]?.getAttribute('aria-label')
    ).toBe('Pulso 2: silencio');

    act(() => {
      getButtonByText('Restablecer acentos').click();
    });
    expect(
      container.querySelectorAll('.beat-led-btn')[1]?.getAttribute('aria-label')
    ).toBe('Pulso 2: normal');
  });

  it('accesos rápidos cargan el compás correcto con su figura, pulsos y agrupación', () => {
    renderMetronome();

    const quickGroup = container.querySelector('[role="group"][aria-label="Accesos rápidos"]');
    const quickButtons = [...(quickGroup?.querySelectorAll('button') ?? [])];
    expect(quickButtons.map((b) => b.textContent?.trim())).toEqual([
      '2/4',
      '3/4',
      '4/4',
      '5/4',
      '6/4',
      '7/4',
      '3/8',
      '6/8',
      '7/8',
      '9/8',
      '12/8',
    ]);

    act(() => {
      getButtonByText('6/8').click();
    });
    expect(container.querySelector('.tempo-unit')?.textContent).toBe('♩.');
    expect(container.querySelector('.tempo-caption')?.textContent).toBe(
      '100 negras con puntillo por minuto'
    );
    expect(container.querySelectorAll('.beat-led-btn')).toHaveLength(2);

    act(() => {
      getButtonByText('7/8').click();
    });
    expect(container.querySelector('.tempo-unit')?.textContent).toBe('♪');
    expect(container.querySelector('.tempo-caption')?.textContent).toBe('100 corcheas por minuto');
    expect(container.querySelectorAll('.beat-led-btn')).toHaveLength(3);
    expect(container.querySelector('.meter-caption')?.textContent).toContain('(2+2+3)');

    // En 7/4, elegir chip 4+3 deja fuerte en pulso 1 y fuerte suave en pulso 5
    act(() => {
      getButtonByText('7/4').click();
    });
    expect(container.querySelectorAll('.beat-led-btn')).toHaveLength(7);
    act(() => {
      getButtonByText('4+3').click();
    });
    const leds74 = [...container.querySelectorAll('.beat-led-btn')] as HTMLButtonElement[];
    expect(leds74[0]?.getAttribute('aria-label')).toBe('Pulso 1: fuerte');
    expect(leds74[4]?.getAttribute('aria-label')).toBe('Pulso 5: fuerte suave');
  });

  it('permite 11/8 con botón «Más», agrupación propia válida y aviso ante suma inválida', () => {
    renderMetronome();
    setMeter(11, 8);

    const groupArea = container.querySelector('[role="group"][aria-label="Agrupaciones"]');
    expect(groupArea?.querySelectorAll('button.grouping-chip')).toHaveLength(6);

    act(() => {
      getButtonByText('Más (9)').click();
    });
    expect(groupArea?.querySelectorAll('button.grouping-chip')).toHaveLength(9);

    const customInput = getInputByLabel('Agrupación propia');
    act(() => {
      setInputValue(customInput, '3+3+2+4');
      getButtonByText('Aplicar').click();
    });
    expect(container.querySelector('.grouping-error[role="alert"]')?.textContent).toContain('11');
    expect(container.querySelectorAll('.beat-led-btn')).toHaveLength(4);

    act(() => {
      setInputValue(customInput, '3+3+2+3');
      getButtonByText('Aplicar').click();
    });
    expect(container.querySelector('.grouping-error')).toBeNull();
    expect(container.querySelector('.meter-caption')?.textContent).toContain('(3+3+2+3)');
  });

  it('dibuja subdivisiones en simples y cambia timbre y volumen', () => {
    renderMetronome();

    act(() => {
      getButtonByText('Tresillos').click();
    });
    // En 4/4 con tresillos hay 2 puntos chicos (.beat-led.is-sub) por pulso = 8 puntos
    expect(container.querySelectorAll('.beat-led.is-sub')).toHaveLength(8);

    act(() => {
      getButtonByText('Madera').click();
    });
    const volumeSlider = getInputByLabel('Volumen del clic');
    act(() => {
      setInputValue(volumeSlider, '65');
    });

    const stored = JSON.parse(localStorage.getItem('afinador_metronome') ?? '{}') as {
      subdivision?: string;
      sound?: string;
      volume?: number;
    };
    expect(stored.subdivision).toBe('triplets');
    expect(stored.sound).toBe('wood');
    expect(stored.volume).toBe(65);
  });

  it('Tap tempo con el botón y la tecla T fija 120 BPM (ignora T dentro de inputs)', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    renderMetronome();

    const tapBtn = getButtonByText('Tap');
    for (let i = 0; i < 4; i++) {
      act(() => {
        tapBtn.click();
      });
      now += 500;
    }
    expect(container.querySelector('.tempo-value')?.textContent).toBe('120');

    // Con tecla T fuera de inputs cambia a 150 BPM (intervalos de 400 ms tras reinicio > 2 s)
    now += 2500;
    for (let i = 0; i < 3; i++) {
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
      });
      now += 400;
    }
    expect(container.querySelector('.tempo-value')?.textContent).toBe('150');

    // Dentro de un input no dispara Tap
    const bpmInput = getInputByLabel('Tempo en BPM');
    now += 2500;
    act(() => {
      bpmInput.focus();
      bpmInput.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
    });
    expect(container.querySelector('.tempo-value')?.textContent).toBe('150');
  });

  it('herramientas de práctica plegadas permiten activar subida progresiva y compases mudos', () => {
    renderMetronome();

    const details = container.querySelector('details.practice-tools-card') as HTMLDetailsElement;
    expect(details).not.toBeNull();
    expect(details.open).toBe(false);

    act(() => {
      details.open = true;
    });

    const trainerCb = getCheckboxByText('Subida progresiva de tempo');
    const gapCb = getCheckboxByText('Compases mudos');
    act(() => {
      trainerCb.click();
      gapCb.click();
    });

    const stored = JSON.parse(localStorage.getItem('afinador_metronome') ?? '{}') as {
      trainer?: { enabled: boolean };
      gap?: { enabled: boolean };
    };
    expect(stored.trainer?.enabled).toBe(true);
    expect(stored.gap?.enabled).toBe(true);
  });

  it('13/8 en corcheas muestra 13 LEDs-botón en dos filas', () => {
    renderMetronome();
    setMeter(13, 8);

    const smallUnitCb = getCheckboxByText('Contar en corcheas');
    act(() => {
      smallUnitCb.click();
    });

    const grid = container.querySelector('.beat-leds');
    expect(grid?.classList.contains('is-two-rows')).toBe(true);
    expect(container.querySelectorAll('.beat-led-btn')).toHaveLength(13);
  });

  it('permite editar parámetros numéricos en herramientas de práctica y acota valores fuera de rango (Spec 022 §2.2)', () => {
    renderMetronome();

    const details = container.querySelector('details.practice-tools-card') as HTMLDetailsElement;
    act(() => {
      details.open = true;
    });

    const fromInput = getInputByLabel('BPM inicial');
    const playBarsInput = getInputByLabel('Compases que suenan');
    act(() => {
      fromInput.focus();
      setInputValue(fromInput, '95');
    });
    act(() => {
      fromInput.blur();
    });
    act(() => {
      playBarsInput.focus();
      setInputValue(playBarsInput, '99');
    });
    act(() => {
      playBarsInput.blur();
    });

    expect(fromInput.value).toBe('95');
    expect(playBarsInput.value).toBe('8');

    // Borrar texto y salir restaura el valor anterior válido
    act(() => {
      fromInput.focus();
      setInputValue(fromInput, '');
    });
    act(() => {
      fromInput.blur();
    });
    expect(fromInput.value).toBe('95');
  });
});
