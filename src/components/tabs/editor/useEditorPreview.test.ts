// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import type * as alphaTab from '@coderline/alphatab/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { followWhilePlaying } from './useEditorPreview';

/** Pulso en un renglón que empieza a `y` px del borde de la partitura. */
const beatAt = (y: number) =>
  ({ barBounds: { masterBarBounds: { realBounds: { y } } } }) as alphaTab.rendering.BeatBounds;

afterEach(() => vi.restoreAllMocks());

describe('followWhilePlaying', () => {
  it('no mueve la página al dibujar ni al pausar, y sigue los renglones mientras suena', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    let playing = false;
    const handler = followWhilePlaying(document.createElement('div'), () => playing);
    const move = (y: number) =>
      handler.onBeatCursorUpdating(beatAt(y), undefined, 0 as never, 0, 0, 0);

    move(0);
    handler.forceScrollTo(beatAt(0));
    expect(scrollTo).not.toHaveBeenCalled();

    playing = true;
    move(0);
    expect(scrollTo).not.toHaveBeenCalled();
    move(180);
    move(180);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 180 }));
  });
});
