// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ScoreSheetHeader } from './ScoreSheetHeader';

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

describe('ScoreSheetHeader (encabezado de la partitura con interlineado propio)', () => {
  it('muestra título, subtítulo, artista, álbum y copyright en líneas separadas', () => {
    act(() =>
      root.render(
        <ScoreSheetHeader
          doc={{
            title: 'Calentamiento Cromático 1-2-3-4',
            subtitle: 'Un dedo por traste · Púa alterna + Batería Rock',
            artist: 'Gimnasio Endurend',
            album: 'Fábrica / Práctica',
            copyright: 'GPL-3.0-or-later',
          }}
        />
      )
    );
    const header = container.querySelector('header.score-sheet-header')!;
    expect([...header.children].map((c) => [c.className, c.textContent])).toEqual([
      ['score-sheet-title', 'Calentamiento Cromático 1-2-3-4'],
      ['score-sheet-subtitle', 'Un dedo por traste · Púa alterna + Batería Rock'],
      ['score-sheet-credits', 'Gimnasio Endurend'],
      ['score-sheet-credits', 'Fábrica / Práctica'],
      ['score-sheet-copyright', 'GPL-3.0-or-later'],
    ]);
  });

  it('omite las líneas vacías y no dibuja nada sin datos', () => {
    act(() =>
      root.render(<ScoreSheetHeader doc={{ title: 'Solo', subtitle: ' ', artist: '', album: '', copyright: '' }} />)
    );
    expect(container.querySelectorAll('header.score-sheet-header > *')).toHaveLength(1);

    act(() =>
      root.render(<ScoreSheetHeader doc={{ title: '', subtitle: '', artist: '', album: '', copyright: '' }} />)
    );
    expect(container.querySelector('header')).toBeNull();
  });
});
