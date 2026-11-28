// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Configuración en tiempo de ejecución de alphaTab (Spec 008).
 * Resuelve trabajadores, AudioWorklet y activos locales (Bravura y sonivox.sf2) relativos
 * a `BASE_URL` para funcionar en `/` y `/afinador/`, sin CDNs ni SharedArrayBuffer.
 */

import * as alphaTab from '@coderline/alphatab/core';
import alphaTabWorkerUrl from './alphatab-render.worker.ts?worker&url';
import alphaTabWorkletUrl from './alphatab-audio.worklet.ts?worker&url';

export type ScoreTheme = 'endurend-dark' | 'warm-paper' | 'light';

export const SCORE_THEME_LABELS: Readonly<Record<ScoreTheme, string>> = {
  'endurend-dark': 'Oscuro Endurend',
  'warm-paper': 'Papel cálido',
  light: 'Claro contraste',
};

let environmentReady = false;

export function ensureAlphaTabEnvironment(): void {
  if (environmentReady) return;
  alphaTab.Environment.initializeMain(
    // En desarrollo Vite sirve el worker como módulo ES; en el build es IIFE (`worker.format`).
    () => new Worker(alphaTabWorkerUrl, { type: import.meta.env.DEV ? 'module' : 'classic' }),
    (context) => context.audioWorklet.addModule(alphaTabWorkletUrl)
  );
  environmentReady = true;
}

/**
 * Tablaturas no entra en el precache de la PWA (alphaTab, su worker y su *worklet* pesan ~4 MB y
 * el SoundFont 1,35 MB): el *service worker* los guarda la primera vez que se piden. Al abrir la
 * sección se piden todos de una vez, así la sección queda disponible sin conexión aunque todavía
 * no se haya abierto ninguna partitura. Solo pide archivos del propio sitio.
 */
export async function warmTabsOfflineCache(): Promise<void> {
  if (import.meta.env.DEV || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  const sw = navigator.serviceWorker;
  // En el APK no hay service worker (los archivos ya son locales).
  if (!(await sw.getRegistration())) return;
  await sw.ready;
  if (!sw.controller) {
    // Primera visita: el service worker recién instalado toma el control enseguida (clientsClaim).
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 10_000);
      sw.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });
    if (!sw.controller) return;
  }
  const prefix = basePrefix();
  const urls = [
    import.meta.url, // el propio fragmento de Tablaturas
    alphaTabWorkerUrl,
    alphaTabWorkletUrl,
    `${prefix}alphatab/soundfont/sonivox.sf2`,
    `${prefix}alphatab/font/Bravura.woff2`,
  ];
  await Promise.allSettled(urls.map((u) => fetch(u)));
}

function basePrefix(): string {
  const raw = import.meta.env.BASE_URL || '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function applyScoreTheme(settings: alphaTab.Settings, theme: ScoreTheme): void {
  const res = settings.display.resources;
  if (theme === 'warm-paper') {
    res.mainGlyphColor = alphaTab.model.Color.fromJson('#24112b')!;
    res.secondaryGlyphColor = alphaTab.model.Color.fromJson('#5b3b66')!;
    res.staffLineColor = alphaTab.model.Color.fromJson('#a89476')!;
    res.barSeparatorColor = alphaTab.model.Color.fromJson('#745d44')!;
    res.barNumberColor = alphaTab.model.Color.fromJson('#7a2d5a')!;
    res.scoreInfoColor = alphaTab.model.Color.fromJson('#24112b')!;
    return;
  }
  if (theme === 'light') {
    res.mainGlyphColor = alphaTab.model.Color.fromJson('#111111')!;
    res.secondaryGlyphColor = alphaTab.model.Color.fromJson('#444444')!;
    res.staffLineColor = alphaTab.model.Color.fromJson('#b0b0b0')!;
    res.barSeparatorColor = alphaTab.model.Color.fromJson('#666666')!;
    res.barNumberColor = alphaTab.model.Color.fromJson('#555555')!;
    res.scoreInfoColor = alphaTab.model.Color.fromJson('#111111')!;
    return;
  }
  // Oscuro Endurend (sobre --bg-screen #140a19)
  res.mainGlyphColor = alphaTab.model.Color.fromJson('#f3e3c3')!;
  res.secondaryGlyphColor = alphaTab.model.Color.fromJson('#c9a0ea')!;
  res.staffLineColor = alphaTab.model.Color.fromJson('#4a2b52')!;
  res.barSeparatorColor = alphaTab.model.Color.fromJson('#7b5785')!;
  res.barNumberColor = alphaTab.model.Color.fromJson('#e0a83f')!;
  res.scoreInfoColor = alphaTab.model.Color.fromJson('#f3e3c3')!;
}

export function createAlphaTabSettings(theme: ScoreTheme = 'endurend-dark'): alphaTab.Settings {
  ensureAlphaTabEnvironment();
  const prefix = basePrefix();
  const settings = new alphaTab.Settings();
  settings.core.fontDirectory = `${prefix}alphatab/font/`;
  settings.core.smuflFontSources = new Map([
    [alphaTab.FontFileFormat.Woff2, `${prefix}alphatab/font/Bravura.woff2`],
  ]);
  settings.core.useWorkers = true;
  settings.core.enableLazyLoading = true;
  settings.core.logLevel = alphaTab.LogLevel.Warning;

  settings.player.enablePlayer = true;
  settings.player.playerMode = alphaTab.PlayerMode.EnabledAutomatic;
  settings.player.soundFont = `${prefix}alphatab/soundfont/sonivox.sf2`;
  settings.player.enableCursor = true;
  settings.player.enableAnimatedBeatCursor = true;

  settings.display.scale = 1.0;
  settings.display.layoutMode = alphaTab.LayoutMode.Page;
  // Título legible sin desbordar pantallas móviles de 412px
  const titleFont = settings.display.resources.elementFonts.get(
    alphaTab.NotationElement.ScoreTitle
  );
  if (titleFont) {
    settings.display.resources.elementFonts.set(
      alphaTab.NotationElement.ScoreTitle,
      titleFont.withSize(21)
    );
  }
  const subFont = settings.display.resources.elementFonts.get(
    alphaTab.NotationElement.ScoreSubTitle
  );
  if (subFont) {
    settings.display.resources.elementFonts.set(
      alphaTab.NotationElement.ScoreSubTitle,
      subFont.withSize(13)
    );
  }
  applyScoreTheme(settings, theme);

  return settings;
}
