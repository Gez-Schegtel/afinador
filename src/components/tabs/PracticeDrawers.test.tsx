// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFactoryExamples } from '../../core/tabs/factory-examples';
import { LoopsDrawer, MixerDrawer, TransposeDrawer } from './PracticeDrawers';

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

const button = (text: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text));

describe('Paneles del Modo Práctica (Spec 009)', () => {
  it('transposición: los botones mueven un semitono y vuelven al original', () => {
    const onChange = vi.fn();
    act(() => root.render(<TransposeDrawer semitones={2} onChange={onChange} soundingLabel="D" />));
    act(() => button('-1 st')!.click());
    act(() => button('+1 st')!.click());
    act(() => button('0 (Original)')!.click());
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([1, 3, 0]);
    expect(container.textContent).toContain('Semitonos (+2 st)');
  });

  it('mezclador: «Restablecer mezcla» deja todas las pistas en volumen 100 %, centro, sin mute ni solo', () => {
    const doc = getFactoryExamples()[1]!;
    const onTrackMix = vi.fn();
    act(() =>
      root.render(
        <MixerDrawer
          tracks={doc.tracks}
          mixStates={doc.tracks.map(() => ({ volume: 0.5, pan: -1, mute: true, solo: true }))}
          masterVol={1}
          onMasterVolChange={() => {}}
          metronomeVol={0.7}
          onMetronomeVolChange={() => {}}
          onTrackMix={onTrackMix}
          manualTrackChanges={false}
          onManualTrackChangesChange={() => {}}
          onPickSoundFont={() => {}}
        />
      )
    );
    act(() => button('Restablecer mezcla')!.click());
    expect(onTrackMix).toHaveBeenCalledTimes(doc.tracks.length);
    for (const [, patch] of onTrackMix.mock.calls) {
      expect(patch).toEqual({ volume: 1, pan: 0, mute: false, solo: false });
    }
    // Sin SoundFont propio no se ofrece volver al integrado.
    expect(button('Usar el sonido de la app')).toBeUndefined();
  });

  it('bucles: sin permiso de guardado no muestra el formulario y elegir un bucle lo aplica', () => {
    const onSelect = vi.fn();
    const loop = { id: 'l1', name: 'Solo', startBar: 2, endBar: 5 };
    act(() =>
      root.render(
        <LoopsDrawer
          startBar={0}
          endBar={3}
          newLoopName=""
          onNewLoopNameChange={() => {}}
          savedLoops={[loop]}
          onSelectLoop={onSelect}
        />
      )
    );
    expect(button('Guardar bucle')).toBeUndefined();
    act(() => button('Solo (3–6)')!.click());
    expect(onSelect).toHaveBeenCalledWith(loop);
  });
});
