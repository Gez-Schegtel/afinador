// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Configuración en tiempo de ejecución de alphaTab (Spec 008).
 * Resuelve trabajadores, AudioWorklet y activos locales (Bravura y los bancos de sonido) relativos
 * a `BASE_URL` para funcionar en `/` y `/endurend-guitar-toolkit/`, sin CDNs ni SharedArrayBuffer.
 */

import * as alphaTab from '@coderline/alphatab/core';
import { sonivoxUrl } from './score-soundfonts';

export type ScoreTheme = 'endurend-dark' | 'warm-paper' | 'light';

export const SCORE_THEME_LABELS: Readonly<Record<ScoreTheme, string>> = {
  'endurend-dark': 'Oscuro Endurend',
  'warm-paper': 'Papel cálido',
  light: 'Claro contraste',
};

/**
 * Archivos de alphaTab tal como vienen publicados (`vite.config.ts`): el *worker* de dibujo y el
 * *AudioWorklet* son módulos de una línea que importan el mismo núcleo, que se descarga una vez.
 */
export function alphaTabScriptUrls(): { readonly core: string; readonly worker: string; readonly worklet: string } {
  const dir = `${basePrefix()}${__ALPHATAB_JS_DIR__}/`;
  return {
    core: `${dir}alphaTab.core.min.mjs`,
    worker: `${dir}alphaTab.worker.min.mjs`,
    worklet: `${dir}alphaTab.worklet.min.mjs`,
  };
}

let environmentReady = false;

export function ensureAlphaTabEnvironment(): void {
  if (environmentReady) return;
  const urls = alphaTabScriptUrls();
  alphaTab.Environment.initializeMain(
    () => new Worker(urls.worker, { type: 'module' }),
    (context) => context.audioWorklet.addModule(urls.worklet)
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
  const scripts = alphaTabScriptUrls();
  const urls = [
    import.meta.url, // el propio fragmento de Tablaturas
    scripts.core,
    scripts.worker,
    scripts.worklet,
    sonivoxUrl(),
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
  // Los bancos los carga `attachSoundFonts` (`score-soundfonts.ts`, Spec 048).
  settings.player.soundFont = null;
  settings.player.enableCursor = true;
  settings.player.enableAnimatedBeatCursor = true;

  settings.display.scale = 1.0;
  settings.display.layoutMode = alphaTab.LayoutMode.Page;
  // alphaTab separa las líneas del encabezado exactamente por el tamaño de la letra (interlineado
  // 1,0, sin ajuste posible): título, subtítulo y créditos van en HTML (`ScoreSheetHeader.tsx`).
  for (const el of [
    alphaTab.NotationElement.ScoreTitle,
    alphaTab.NotationElement.ScoreSubTitle,
    alphaTab.NotationElement.ScoreArtist,
    alphaTab.NotationElement.ScoreAlbum,
    alphaTab.NotationElement.ScoreWords,
    alphaTab.NotationElement.ScoreMusic,
    alphaTab.NotationElement.ScoreWordsAndMusic,
    alphaTab.NotationElement.ScoreCopyright,
  ]) {
    settings.notation.elements.set(el, false);
  }
  applyScoreTheme(settings, theme);

  return settings;
}

/**
 * Modo de notación elegido → perfil de alphaTab. `onlyPercussion`: todas las pistas a dibujar son
 * de batería, que no tiene tablatura; con «Solo Tab» alphaTab se quedaría sin pentagramas y fallaría
 * («reading 'staves'»), así que la batería usa su pentagrama de percusión.
 */
export function staveProfileToAlphaTab(
  mode: 'Tab' | 'ScoreTab' | 'Score',
  onlyPercussion = false
): alphaTab.StaveProfile {
  if (mode === 'Tab') return onlyPercussion ? alphaTab.StaveProfile.Score : alphaTab.StaveProfile.Tab;
  if (mode === 'Score') return alphaTab.StaveProfile.Score;
  return alphaTab.StaveProfile.ScoreTab;
}

export interface CreatePrintSettingsOptions {
  readonly scale?: number;
  readonly staveProfile?: alphaTab.StaveProfile;
}

/**
 * Configuración dedicada de alphaTab para impresión vectorial/PDF (Spec 030 §3):
 * sin carga diferida, sin sintetizador/SoundFont ni cursores, con colores negro sobre blanco
 * y padding horizontal nulo (los márgenes de 15 mm los aporta `@page`).
 */
export function createPrintSettings(
  options: CreatePrintSettingsOptions = {}
): alphaTab.Settings {
  const settings = createAlphaTabSettings('light');
  settings.core.enableLazyLoading = false;

  settings.player.enablePlayer = false;
  settings.player.playerMode = alphaTab.PlayerMode.Disabled;
  settings.player.soundFont = null;
  settings.player.enableCursor = false;
  settings.player.enableAnimatedBeatCursor = false;
  settings.player.enableElementHighlighting = false;
  settings.player.enableUserInteraction = false;

  settings.display.layoutMode = alphaTab.LayoutMode.Page;
  settings.display.scale = options.scale ?? 0.8;
  settings.display.staveProfile = options.staveProfile ?? alphaTab.StaveProfile.ScoreTab;
  settings.display.padding = [14, 6, 10, 6];

  const res = settings.display.resources;
  res.mainGlyphColor = alphaTab.model.Color.fromJson('#000000')!;
  res.secondaryGlyphColor = alphaTab.model.Color.fromJson('#222222')!;
  res.staffLineColor = alphaTab.model.Color.fromJson('#666666')!;
  res.barSeparatorColor = alphaTab.model.Color.fromJson('#333333')!;
  res.barNumberColor = alphaTab.model.Color.fromJson('#333333')!;
  res.scoreInfoColor = alphaTab.model.Color.fromJson('#000000')!;

  // El encabezado propio en `.print-sheet-header` evita duplicados y se puede activar/ocultar.
  const hiddenElements = [
    alphaTab.NotationElement.ScoreTitle,
    alphaTab.NotationElement.ScoreSubTitle,
    alphaTab.NotationElement.ScoreArtist,
    alphaTab.NotationElement.ScoreAlbum,
    alphaTab.NotationElement.ScoreWords,
    alphaTab.NotationElement.ScoreMusic,
    alphaTab.NotationElement.ScoreWordsAndMusic,
    alphaTab.NotationElement.ScoreCopyright,
    alphaTab.NotationElement.GuitarTuning,
  ];
  for (const el of hiddenElements) {
    settings.notation.elements.set(el, false);
  }

  return settings;
}
