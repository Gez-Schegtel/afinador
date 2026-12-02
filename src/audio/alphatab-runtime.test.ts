// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./alphatab-render.worker.ts?worker&url', () => ({ default: 'alphatab-render.worker.js' }));
vi.mock('./alphatab-audio.worklet.ts?worker&url', () => ({ default: 'alphatab-audio.worklet.js' }));

import * as alphaTab from '@coderline/alphatab/core';
import {
  SCORE_THEME_LABELS,
  applyScoreTheme,
  createAlphaTabSettings,
  warmTabsOfflineCache,
} from './alphatab-runtime';

describe('alphatab-runtime (Spec 008 / Spec 022 §2.2)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('configura alphaTab local sin CDNs, aplica los 3 temas y soporta caché offline sin serviceWorker', async () => {
    expect(Object.keys(SCORE_THEME_LABELS)).toEqual(['endurend-dark', 'warm-paper', 'light']);

    const workerSpy = vi.fn();
    vi.stubGlobal('Worker', workerSpy);

    const settings = createAlphaTabSettings('endurend-dark');
    expect(settings.core.useWorkers).toBe(true);
    expect(settings.core.enableLazyLoading).toBe(true);
    expect(settings.core.fontDirectory?.endsWith('/alphatab/font/')).toBe(true);
    expect(
      settings.core.smuflFontSources?.get(alphaTab.FontFileFormat.Woff2)?.endsWith('/alphatab/font/Bravura.woff2')
    ).toBe(true);
    expect(settings.player.enablePlayer).toBe(true);
    expect(settings.player.soundFont?.endsWith('/alphatab/soundfont/sonivox.sf2')).toBe(true);

    const darkColor = settings.display.resources.mainGlyphColor.rgba;
    applyScoreTheme(settings, 'warm-paper');
    const paperColor = settings.display.resources.mainGlyphColor.rgba;
    applyScoreTheme(settings, 'light');
    const lightColor = settings.display.resources.mainGlyphColor.rgba;

    expect(darkColor).not.toBe(paperColor);
    expect(paperColor).not.toBe(lightColor);

    await expect(warmTabsOfflineCache()).resolves.toBeUndefined();
  });
});
