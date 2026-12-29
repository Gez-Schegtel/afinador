// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Pruebas de extremo a extremo (Spec 028). Corren contra el build de producción servido con
 * `vite preview`: `npm run e2e` compila `dist-e2e/root` (base `/`, Capacitor y local) y
 * `dist-e2e/pages` (base `/endurend-guitar-toolkit/`, GitHub Pages) antes de lanzar Playwright.
 */
import { defineConfig, devices } from '@playwright/test';
import { fakeMicArgs, TEST_TONES } from './e2e/fixtures/audio';

const ROOT_URL = 'http://localhost:4173/';
const PAGES_URL = 'http://localhost:4174/endurend-guitar-toolkit/';
const isCI = !!process.env.CI;

const chromiumBase = {
  ...devices['Desktop Chrome'],
  // Micrófono simulado en silencio por defecto; cada recorrido elige su tono con `test.use`.
  launchOptions: { args: fakeMicArgs(TEST_TONES.silence) },
  permissions: ['microphone'],
  serviceWorkers: 'block' as const,
  locale: 'es-AR',
};

const MOVIL = {
  ...chromiumBase,
  viewport: { width: 412, height: 915 },
  isMobile: true,
  hasTouch: true,
};

const ESCRITORIO = {
  ...chromiumBase,
  viewport: { width: 1440, height: 900 },
};

const FIREFOX_ESCRITORIO = {
  ...devices['Desktop Firefox'],
  viewport: { width: 1440, height: 900 },
  launchOptions: {
    firefoxUserPrefs: {
      'media.navigator.streams.fake': true,
      'media.navigator.permission.disabled': true,
      'media.autoplay.default': 0,
    },
  },
  serviceWorkers: 'block' as const,
  locale: 'es-AR',
};

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'movil',
      testIgnore: /(?:^|[/\\])subdirectorio\.spec\.ts$/,
      use: { ...MOVIL, baseURL: ROOT_URL },
    },
    {
      name: 'escritorio',
      testIgnore: /(?:^|[/\\])subdirectorio\.spec\.ts$/,
      use: { ...ESCRITORIO, baseURL: ROOT_URL },
    },
    {
      name: 'firefox-escritorio',
      // Firefox corre solo lo que depende del navegador: sonido, partituras de alphaTab, PDF,
      // almacenamiento, service worker, foco y navegación. Lo que da igual en cualquier navegador
      // (texto y teoría, axe sobre el DOM, el mono al azar y las capturas para la revisión visual,
      // que se hace en Chromium) ya corre en `movil` y `escritorio`: en Firefox costaba el 43 % del
      // tiempo de `npm run e2e` y causaba casi todas las fallas al azar (12/12/2026).
      testIgnore: [
        /(?:^|[/\\])subdirectorio\.spec\.ts$/,
        /(?:^|[/\\])afinador[^/\\]*\.spec\.ts$/,
        /(?:^|[/\\])metronomo\.spec\.ts$/,
        // El micrófono que toca una escala es un archivo que solo acepta Chromium.
        /(?:^|[/\\])escalas-escuchar[^/\\]*\.spec\.ts$/,
        /(?:^|[/\\])(?:mono|axe|capturas|ortografia|nombres-de-notas|tonalidad)\.spec\.ts$/,
      ],
      use: { ...FIREFOX_ESCRITORIO, baseURL: ROOT_URL },
    },
    {
      name: 'github-pages',
      testMatch: /(?:^|[/\\])subdirectorio\.spec\.ts$/,
      use: { ...MOVIL, baseURL: PAGES_URL },
    },
  ],
  // Dos `vite preview` del mismo proyecto a la vez (raíz y `/endurend-guitar-toolkit/`): desde Vite 8.4 hace falta
  // `--bypass-lock`, o el segundo se niega a arrancar («Found another Vite preview process»).
  webServer: [
    {
      command: 'npx vite preview --outDir dist-e2e/root --port 4173 --strictPort --bypass-lock',
      url: ROOT_URL,
      reuseExistingServer: !isCI,
    },
    {
      command: 'npx vite preview --outDir dist-e2e/pages --port 4174 --strictPort --bypass-lock',
      url: PAGES_URL,
      reuseExistingServer: !isCI,
      env: { VITE_BASE_PATH: '/endurend-guitar-toolkit/' },
    },
  ],
});
