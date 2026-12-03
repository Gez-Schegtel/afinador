// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findTuning } from '../../core/music/tunings';
import { LiveFretboard } from './LiveFretboard';
import { VirtualKeyboard } from './VirtualKeyboard';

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

/**
 * Regresión: el diapasón y el teclado en vivo se dibujaban directamente sobre el chasis dorado
 * (`--bg-chassis`), donde trastes y cuerdas (`--border-chassis`, `--text-muted`) casi no se veían.
 * Deben ir dentro de un panel oscuro (`panel-card`, fondo `--bg-panel`), como ChordPro y la batería.
 */
describe('Instrumentos en vivo sobre panel oscuro (contraste Spec 024)', () => {
  it('LiveFretboard usa panel-card', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    act(() => root.render(<LiveFretboard tuning={tuning} activeNotes={[]} />));
    const box = container.querySelector('.live-instrument-box');
    expect(box?.classList.contains('panel-card')).toBe(true);
  });

  it('VirtualKeyboard usa panel-card', () => {
    act(() => root.render(<VirtualKeyboard activeMidis={[]} />));
    const box = container.querySelector('.live-instrument-box');
    expect(box?.classList.contains('panel-card')).toBe(true);
  });
});
