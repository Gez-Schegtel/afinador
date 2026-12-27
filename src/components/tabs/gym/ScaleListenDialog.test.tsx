// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MIC_LOST_MESSAGE,
  type TunerEngineCallbacks,
  type TunerEngineStatus,
} from '../../../audio/tuner-engine';
import { listenNotesFromScore } from '../../../core/practice/listen-notes';
import { midiToFrequency } from '../../../core/music/notes';
import type { ScoreDocument } from '../../../core/tabs/model';
import { audioArbitrator } from '../../../shell/audio-arbitrator';
import { practiceTracker } from '../../../shell/practice-tracker';
import { ScaleGym } from '../ScaleGym';

/** Micrófono de mentira: la prueba decide qué nota oye. */
class FakeEngine {
  static all: FakeEngine[] = [];
  status: TunerEngineStatus = 'idle';
  constructor(readonly callbacks: TunerEngineCallbacks) {
    FakeEngine.all.push(this);
  }
  private set(status: TunerEngineStatus) {
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }
  isRunning() {
    return this.status === 'running';
  }
  start() {
    this.set('starting');
    this.set('running');
    return Promise.resolve();
  }
  stop() {
    if (this.status !== 'idle') {
      this.set('stopping');
      this.set('idle');
    }
    return Promise.resolve();
  }
}

vi.mock('../../../audio/tuner-engine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../audio/tuner-engine')>()),
  TunerEngine: class {
    constructor(callbacks: TunerEngineCallbacks) {
      return new FakeEngine(callbacks);
    }
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let doc: ScoreDocument;
let clock = 0;

beforeEach(() => {
  FakeEngine.all = [];
  clock = 0;
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const button = (name: string) => {
  const found = [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name
  );
  if (!found) throw new Error(`No hay botón «${name}»`);
  return found;
};
const click = (name: string) => act(() => button(name).click());
const dialog = () => container.querySelector('[role="dialog"]');
const text = (selector: string) => container.querySelector(selector)?.textContent?.trim();
const live = () => FakeEngine.all.filter((e) => e.status === 'running');
const press = (key: string, init: KeyboardEventInit = {}) =>
  act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })));

/** Suena `midi` durante `frames` lecturas (`null` = silencio). */
function play(midi: number | null, frames = 6) {
  act(() => {
    for (let i = 0; i < frames; i++) {
      clock += 21;
      for (const e of live()) e.callbacks.onRawPitch?.(midi === null ? null : midiToFrequency(midi), clock);
    }
  });
}

/** Abre «Que me escuche» con A pentatónica menor en la posición 3 y devuelve sus notas. */
function open(saved: Record<string, unknown> = {}) {
  localStorage.setItem(
    'endurend_scale_gym',
    JSON.stringify({ scaleId: 'pentatonic-minor', rootPc: 9, position: 3, neckFrets: 22, ...saved })
  );
  act(() => {
    root.render(
      <StrictMode>
        <ScaleGym onPracticeDocument={(d) => (doc = d)} onSaveDocument={async () => {}} />
      </StrictMode>
    );
  });
  click('Practicar ahora');
  click('Que me escuche');
  return listenNotesFromScore(doc);
}

describe('Que me escuche (Spec 050)', () => {
  it('avanza con cada acierto, termina con el resumen y apaga el micrófono', () => {
    const start = vi.spyOn(practiceTracker, 'start').mockImplementation(() => {});
    const stop = vi.spyOn(practiceTracker, 'stop').mockImplementation(() => {});
    const notes = open();
    expect(live()).toHaveLength(1);
    expect(audioArbitrator.isActive('listen')).toBe(true);
    expect(text('.listen-note')).toBe('A');
    expect(text('.listen-place')).toBe('cuerda 6 · traste 5');
    expect(text('.listen-progress span')).toBe(`1 de ${notes.length}`);
    expect(container.querySelector('[data-target-note]')?.getAttribute('data-target-note')).toBe('0:5');
    expect(start).not.toHaveBeenCalled(); // la pantalla abierta en silencio no es práctica

    play(notes[0]!.midi);
    expect(start).toHaveBeenCalledWith('tabs');
    expect(text('.listen-note')).toBe('C');
    expect(text('.listen-place')).toBe('cuerda 6 · traste 8');

    play(47); // B en lugar de C
    expect(text('.listen-feedback')).toBe('Sonó B: va C');
    expect(text('.visually-hidden[aria-live]')).toBe('Sonó B: va C');
    expect(text('.listen-note')).toBe('C');

    for (const n of notes.slice(1)) play(n.midi);
    expect(text('.listen-result')).toMatch(
      new RegExp(`^Terminaste: ${notes.length} notas en 0:0\\d\\. A la primera: ${notes.length - 1}\\.$`)
    );
    expect(text('.listen-summary li')).toBe('C cuerda 6 · traste 8');
    expect(document.activeElement).toBe(button('Repetir'));
    expect(live()).toHaveLength(0);
    expect(audioArbitrator.isActive('listen')).toBe(false);
    expect(stop).toHaveBeenLastCalledWith('tabs');

    click('Repetir');
    expect(live()).toHaveLength(1);
    expect(text('.listen-progress span')).toBe(`1 de ${notes.length}`);
    for (const n of notes) play(n.midi);
    expect(container.textContent).toContain('¡Todas a la primera!');
    click('Volver a Escalas');
    expect(dialog()).toBeNull();
  });

  it('avisa de otra octava, del silencio y de la guitarra desafinada', () => {
    const notes = open();
    play(notes[0]!.midi + 12);
    expect(text('.listen-feedback')).toBe('Es A, pero en otra octava');
    play(null, 420);
    expect(text('.listen-feedback')).toMatch(/^No te escucho/);
    for (const n of notes.slice(0, 5)) play(n.midi + 0.35);
    expect(text('.listen-tuning')).toBe('La guitarra parece desafinada. Ir al afinador');
    expect(container.querySelector<HTMLAnchorElement>('.listen-tuning a')!.getAttribute('href')).toBe('#/afinador');
  });

  it('atajos: → saltea y R empieza de nuevo, sin pisar los del navegador; Esc cierra y devuelve el foco', () => {
    const notes = open();
    const at = (n: number) => expect(text('.listen-progress span')).toBe(`${n} de ${notes.length}`);
    press('ArrowRight');
    press('ArrowRight');
    at(3);
    press('r', { ctrlKey: true });
    at(3);
    press('r');
    at(1);
    click('Saltar nota');
    click('Empezar de nuevo');
    at(1);
    // Con el «i» abierto, el primer Esc cierra solo la explicación.
    click('Cómo funciona «Que me escuche»');
    act(() => void button('Cerrar «Que me escuche»').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(dialog()).not.toBeNull();
    expect(container.querySelector('.info-tip-bubble')).toBeNull();
    press('Escape');
    expect(dialog()).toBeNull();
    expect(live()).toHaveLength(0);
  });

  it('si otro sonido le saca el micrófono, lo dice y deja volver a escuchar desde la misma nota', () => {
    const notes = open();
    play(notes[0]!.midi);
    act(() => void audioArbitrator.stopConflictsSync('metronome'));
    expect(live()).toHaveLength(0);
    expect(text('[role="alert"]')).toBe('El micrófono se apagó porque arrancó otro sonido.');
    click('Volver a escuchar');
    expect(live()).toHaveLength(1);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(text('.listen-progress span')).toBe(`2 de ${notes.length}`);
  });

  it('las lecturas que llegan mientras el micrófono se apaga no cuentan como práctica', () => {
    const start = vi.spyOn(practiceTracker, 'start').mockImplementation(() => {});
    const stop = vi.spyOn(practiceTracker, 'stop').mockImplementation(() => {});
    const notes = open();
    play(notes[0]!.midi);
    expect(start).toHaveBeenCalledTimes(1);
    // El motor real suelta antes el bloqueo de pantalla y recién después deja de entregar lecturas.
    const engine = live()[0]!;
    engine.stop = () => {
      engine.status = 'stopping';
      engine.callbacks.onStatusChange?.('stopping');
      return Promise.resolve();
    };
    press('Escape');
    expect(dialog()).toBeNull();
    act(() => engine.callbacks.onRawPitch?.(midiToFrequency(notes[1]!.midi), (clock += 21)));
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('avisa que detuvo el metrónomo hasta que se toca la primera nota', () => {
    const stopMetronome = vi.fn();
    const unregister = audioArbitrator.register('metronome', { stop: stopMetronome });
    audioArbitrator.setActive('metronome', true);
    const notice = 'Se detuvo el metrónomo para que el micrófono no capte sus clics.';
    const notes = open();
    expect(stopMetronome).toHaveBeenCalledTimes(1);
    expect(text('.listen-feedback')).toBe(notice);
    expect(text('.visually-hidden[aria-live]')).toBe(`${notice} Va A, cuerda 6, traste 5`);
    play(notes[0]!.midi);
    expect(container.textContent).not.toContain(notice);
    click('Cerrar «Que me escuche»');
    // Sin metrónomo sonando no hay aviso.
    click('Que me escuche');
    expect(text('.listen-feedback')).toBe('Te escucho: tocá a tu ritmo');
    unregister();
  });

  it('muestra el error del micrófono y respeta zurdo, mástil vertical y nombre de nota', () => {
    open({ labelMode: 'note', verticalNeck: true });
    const x = () => Number(container.querySelector('[data-target-note] circle')!.getAttribute('cx'));
    const rightHanded = x();
    act(() => root.unmount());
    root = createRoot(container);
    localStorage.setItem('endurend_practice_prefs', JSON.stringify({ leftHanded: true }));
    open({ labelMode: 'note', verticalNeck: true });
    expect(x() - rightHanded).toBe(5 * 34); // la 6.ª cuerda pasa al otro lado
    act(() => live()[0]!.callbacks.onError?.('Permiso de micrófono denegado.'));
    expect(text('[role="alert"]')).toBe('Permiso de micrófono denegado.');
    act(() => live()[0]!.callbacks.onError?.(MIC_LOST_MESSAGE));
    expect(text('[role="alert"]')).toBe('Se perdió el micrófono (desconectado o en uso por otra app).');
    expect(container.querySelector('.listen-neck.is-vertical')).not.toBeNull();
    expect(text('[data-target-note] text')).toBe('A');
  });

  it('usa el A4 del afinador', () => {
    localStorage.setItem('afinador_a4_hz', '432');
    const notes = open();
    const hz = midiToFrequency(notes[0]!.midi, 432);
    act(() => {
      for (let i = 0; i < 4; i++) live()[0]!.callbacks.onRawPitch?.(hz * 2 ** (0.45 / 12), (clock += 21));
    });
    expect(text('.listen-progress span')).toBe(`2 de ${notes.length}`);
  });
});
