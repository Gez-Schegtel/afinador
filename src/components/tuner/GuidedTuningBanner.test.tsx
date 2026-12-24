// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGuidedTuningSession } from '../../core/music/guided-tuning';
import { makeDefaultGuitarTuning } from '../../core/tabs/model';
import { GuidedTuningBanner } from './GuidedTuningBanner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('GuidedTuningBanner (Spec 012)', () => {
  it('muestra tema, pista y cuerdas, y toca la altura con el capo puesto', () => {
    const session = {
      ...createGuidedTuningSession({
        docId: 'd',
        songTitle: 'Mi tema',
        trackName: 'Guitarra 1',
        tuning: makeDefaultGuitarTuning(),
        capo: 2,
      }),
      activeStringIndex: 0,
      completedStrings: [true, false, false, false, false, false],
    };
    const calls = { tone: vi.fn(), navigate: vi.fn(), select: vi.fn(), exit: vi.fn() };
    act(() => {
      root.render(
        <GuidedTuningBanner
          session={session}
          onPlayStringTone={calls.tone}
          onNavigate={calls.navigate}
          onSelectString={calls.select}
          onExit={calls.exit}
        />
      );
    });
    expect(container.textContent).toContain('Modo Guiado: Mi tema');
    expect(container.textContent).toContain('Pista: Guitarra 1 · Capo 2');
    const strings = [...container.querySelectorAll<HTMLButtonElement>('.guided-string-btn')];
    expect(strings.map((b) => b.textContent)).toEqual([
      '✓ 6ª · E2', '5ª · A2', '4ª · D3', '3ª · G3', '2ª · B3', '1ª · E4',
    ]);

    const click = (text: string) =>
      act(() => [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click());
    click('Escuchar cuerda');
    expect(calls.tone).toHaveBeenCalledWith(42); // E2 (40) + capo 2
    click('5ª');
    expect(calls.select).toHaveBeenCalledWith(expect.objectContaining({ activeStringIndex: 1 }), 47);
    click('Volver a la tablatura');
    expect(calls.navigate).toHaveBeenCalledWith({ section: 'tabs', subRoute: 'practice' });
    click('Salir del modo guiado');
    expect(calls.exit).toHaveBeenCalledTimes(1);
  });
});
