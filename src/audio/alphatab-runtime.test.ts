// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';

import * as alphaTab from '@coderline/alphatab/core';
import {
  SCORE_THEME_LABELS,
  alphaTabScriptUrls,
  applyScoreTheme,
  createAlphaTabSettings,
  createPrintSettings,
  staveProfileToAlphaTab,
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
    // Los bancos de sonido los carga `attachSoundFonts` (Spec 048).
    expect(settings.player.soundFont).toBeNull();

    const darkColor = settings.display.resources.mainGlyphColor.rgba;
    applyScoreTheme(settings, 'warm-paper');
    const paperColor = settings.display.resources.mainGlyphColor.rgba;
    applyScoreTheme(settings, 'light');
    const lightColor = settings.display.resources.mainGlyphColor.rgba;

    expect(darkColor).not.toBe(paperColor);
    expect(paperColor).not.toBe(lightColor);

    await expect(warmTabsOfflineCache()).resolves.toBeUndefined();
  });

  it('el worker y el worklet son los módulos publicados de alphaTab, en una carpeta con el hash del contenido (X4)', () => {
    const urls = alphaTabScriptUrls();
    const dir = /^\/alphatab\/js-[0-9a-f]{10}\//;
    expect(urls.core).toMatch(dir);
    expect(urls.core.endsWith('/alphaTab.core.min.mjs')).toBe(true);
    expect(urls.worker.endsWith('/alphaTab.worker.min.mjs')).toBe(true);
    expect(urls.worklet.endsWith('/alphaTab.worklet.min.mjs')).toBe(true);
    // Los tres en la misma carpeta: el worker y el worklet importan `./alphaTab.core.min.mjs`.
    const folder = (url: string) => url.slice(0, url.lastIndexOf('/'));
    expect(new Set([folder(urls.core), folder(urls.worker), folder(urls.worklet)]).size).toBe(1);
  });

  it('en pantalla oculta el encabezado de alphaTab (interlineado 1,0 fijo) y deja la afinación', () => {
    const settings = createAlphaTabSettings('endurend-dark');
    for (const el of [
      alphaTab.NotationElement.ScoreTitle,
      alphaTab.NotationElement.ScoreSubTitle,
      alphaTab.NotationElement.ScoreArtist,
      alphaTab.NotationElement.ScoreAlbum,
      alphaTab.NotationElement.ScoreCopyright,
    ]) {
      expect(settings.notation.isNotationElementVisible(el)).toBe(false);
    }
    expect(settings.notation.isNotationElementVisible(alphaTab.NotationElement.GuitarTuning)).toBe(true);
  });

  it('createPrintSettings desactiva carga diferida y reproductor y aplica tema negro sobre blanco (Spec 030)', () => {
    vi.stubGlobal('Worker', vi.fn());

    expect(staveProfileToAlphaTab('Tab')).toBe(alphaTab.StaveProfile.Tab);
    expect(staveProfileToAlphaTab('ScoreTab')).toBe(alphaTab.StaveProfile.ScoreTab);
    expect(staveProfileToAlphaTab('Score')).toBe(alphaTab.StaveProfile.Score);
    // La batería no tiene tablatura: con «Solo Tab» alphaTab se quedaba sin pentagramas y fallaba
    // con «reading 'staves'» (auditoría Q9). Solo batería → pentagrama de percusión.
    expect(staveProfileToAlphaTab('Tab', true)).toBe(alphaTab.StaveProfile.Score);
    expect(staveProfileToAlphaTab('ScoreTab', true)).toBe(alphaTab.StaveProfile.ScoreTab);
    expect(staveProfileToAlphaTab('Tab', false)).toBe(alphaTab.StaveProfile.Tab);

    const printSettings = createPrintSettings({
      scale: 0.9,
      staveProfile: alphaTab.StaveProfile.Tab,
    });

    expect(printSettings.core.useWorkers).toBe(true);
    expect(printSettings.core.enableLazyLoading).toBe(false);
    expect(printSettings.player.enablePlayer).toBe(false);
    expect(printSettings.player.playerMode).toBe(alphaTab.PlayerMode.Disabled);
    expect(printSettings.player.soundFont).toBeNull();
    expect(printSettings.player.enableCursor).toBe(false);
    expect(printSettings.display.layoutMode).toBe(alphaTab.LayoutMode.Page);
    expect(printSettings.display.scale).toBe(0.9);
    expect(printSettings.display.staveProfile).toBe(alphaTab.StaveProfile.Tab);
    expect(printSettings.display.resources.mainGlyphColor.rgba).toBe('#000000');
    expect(printSettings.notation.elements.get(alphaTab.NotationElement.ScoreTitle)).toBe(false);
  });
});
