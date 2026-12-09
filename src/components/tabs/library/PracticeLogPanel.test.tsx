// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_PRACTICE_LOG,
  addSpan,
  recordEarAnswer,
  recordMetronomeBpm,
  recordScoreSpeed,
  type PracticeLog,
} from '../../../core/practice/practice-log';
import { PracticeLogPanel } from './PracticeLogPanel';

const NOW = new Date(2026, 11, 9, 20, 0, 0).getTime();
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const score = { key: 'doc-1', title: 'Ejercicio de alternada' };

function sampleLog(): PracticeLog {
  let log = addSpan(EMPTY_PRACTICE_LOG, 'tabs', at(9, 10), at(9, 10, 25), { score });
  log = addSpan(log, 'metronome', at(8, 10), at(8, 11, 45));
  log = addSpan(log, 'ear', at(7, 10), at(7, 10, 20));
  log = recordScoreSpeed(log, at(8, 10), score, 60, 72);
  log = recordScoreSpeed(log, at(9, 10), score, 75, 90);
  log = recordMetronomeBpm(log, at(8, 10), 120, false);
  log = recordEarAnswer(log, at(7, 10), 'intervals', true);
  return log;
}

const tracker = vi.hoisted(() => ({
  log: null as unknown,
  enabled: true,
  isEnabled: () => true,
  setEnabled: vi.fn(),
  getWarning: () => null,
  subscribe: () => () => undefined,
  getLog: vi.fn(async () => tracker.log),
  clear: vi.fn(async () => {
    tracker.log = { v: 1, days: {} };
  }),
}));

vi.mock('../../../shell/practice-tracker', () => ({ practiceTracker: tracker }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

async function mount() {
  await act(async () => {
    root.render(<PracticeLogPanel />);
  });
}

function button(text: string): HTMLButtonElement {
  const b = [...document.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent?.trim() === text);
  if (!b) throw new Error(`No hay botón «${text}»`);
  return b;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  tracker.log = sampleLog();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('PracticeLogPanel (Spec 037 §2.2)', () => {
  it('muestra el resumen y la tabla equivalente con los números en texto', async () => {
    await mount();
    expect(container.querySelector('.practice-summary')!.textContent).toBe(
      'Hoy: 25 min · Esta semana: 2 h 30 min · Racha: 3 días seguidos'
    );
    const rows = [...container.querySelectorAll('.practice-table tbody tr')].map((tr) =>
      [...tr.children].map((c) => c.textContent)
    );
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual(['mié 9', '25 min', '0 min', '0 min', '25 min']);
    expect(rows[1]).toEqual(['mar 8', '0 min', '1 h 45 min', '0 min', '1 h 45 min']);
    expect(rows[2]).toEqual(['lun 7', '0 min', '0 min', '20 min', '20 min']);
    expect(container.querySelector('.practice-details summary')!.textContent).toBe(
      'Ejercicio de alternada: 60 % → 75 %'
    );
    expect(container.textContent).toContain('mié 9: 75 % · 90 BPM');
    expect(container.textContent).toContain('Metrónomo: 120 BPM');
    expect(container.textContent).toContain('lun 7: intervalos 1 de 1');

    await act(async () => button('Últimos 30 días').click());
    expect(container.querySelectorAll('.practice-table tbody tr')).toHaveLength(30);
  });

  it('«Borrar registro» abre un diálogo accesible: Esc cancela y devuelve el foco; confirmar borra', async () => {
    await mount();
    const opener = button('Borrar registro');
    opener.focus();
    await act(async () => opener.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(tracker.clear).not.toHaveBeenCalled();

    await act(async () => opener.click());
    const confirm = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (b) => b.textContent === 'Borrar registro'
    )!;
    await act(async () => confirm.click());
    expect(tracker.clear).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Registro de práctica borrado.');
  });
});
