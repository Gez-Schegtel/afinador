import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

interface StaticAssetMapping {
  readonly src: string;
  readonly dest: string;
  readonly mime: string;
}

const ALPHATAB_DIST = 'node_modules/@coderline/alphatab/dist';

/**
 * El núcleo de alphaTab tal como viene publicado, más sus dos entradas mínimas para el *worker* de
 * dibujo y el *AudioWorklet* (cada una es una línea que importa `./alphaTab.core.min.mjs`). Antes
 * Vite empaquetaba el núcleo entero dentro de cada una: ahora las dos comparten un solo archivo
 * (auditoría X4). La carpeta lleva el hash del contenido para que, al actualizar alphaTab, la caché
 * de la PWA (`CacheFirst`) no mezcle versiones.
 */
const ALPHATAB_JS_FILES = ['alphaTab.core.min.mjs', 'alphaTab.worker.min.mjs', 'alphaTab.worklet.min.mjs'] as const;

function alphaTabJsDir(): string {
  const hash = createHash('sha256');
  for (const file of ALPHATAB_JS_FILES) hash.update(fs.readFileSync(path.resolve(process.cwd(), ALPHATAB_DIST, file)));
  return `alphatab/js-${hash.digest('hex').slice(0, 10)}`;
}

const ALPHATAB_JS_DIR = alphaTabJsDir();

const ALPHATAB_ASSETS: readonly StaticAssetMapping[] = [
  ...ALPHATAB_JS_FILES.map((file) => ({
    src: `${ALPHATAB_DIST}/${file}`,
    dest: `${ALPHATAB_JS_DIR}/${file}`,
    mime: 'text/javascript; charset=utf-8',
  })),
  {
    src: 'node_modules/@coderline/alphatab/dist/font/Bravura.woff2',
    dest: 'alphatab/font/Bravura.woff2',
    mime: 'font/woff2',
  },
  {
    src: 'node_modules/@coderline/alphatab/dist/font/Bravura-OFL.txt',
    dest: 'alphatab/font/Bravura-OFL.txt',
    mime: 'text/plain; charset=utf-8',
  },
  {
    src: 'node_modules/@coderline/alphatab/dist/soundfont/sonivox.sf2',
    dest: 'alphatab/soundfont/sonivox.sf2',
    mime: 'application/octet-stream',
  },
  {
    src: 'node_modules/@coderline/alphatab/dist/soundfont/LICENSE',
    dest: 'alphatab/soundfont/LICENSE',
    mime: 'text/plain; charset=utf-8',
  },
];

/**
 * Sirve en dev y emite en build el núcleo de alphaTab (MPL-2.0, sin modificar), las fuentes SMuFL
 * (Bravura OFL-1.1) y el SoundFont libre (sonivox.sf2 Apache-2.0) sin CDNs ni SharedArrayBuffer.
 */
function alphaTabAssetsPlugin(base: string): Plugin {
  const byUrlPath = new Map<string, StaticAssetMapping>();
  for (const item of ALPHATAB_ASSETS) {
    byUrlPath.set(`${base}${item.dest}`, item);
  }

  return {
    name: 'endurend-alphatab-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0] ?? '';
        const asset = byUrlPath.get(urlPath);
        if (!asset) {
          next();
          return;
        }
        const absPath = path.resolve(process.cwd(), asset.src);
        fs.readFile(absPath, (err, content) => {
          if (err) {
            next(err);
            return;
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', asset.mime);
          res.end(content);
        });
      });
    },
    generateBundle() {
      for (const item of ALPHATAB_ASSETS) {
        const absPath = path.resolve(process.cwd(), item.src);
        this.emitFile({
          type: 'asset',
          fileName: item.dest,
          source: fs.readFileSync(absPath),
        });
      }
    },
  };
}

function offlineOnlyCatalogPlugin(offlineOnly: boolean): Plugin {
  const offlineStubPath = path.resolve(process.cwd(), 'src/storage/catalogs-remote-offline.ts');
  return {
    name: 'endurend-offline-only-catalogs',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!offlineOnly) return null;
      const cleanImporter = importer?.split('?')[0]?.replace(/\\/g, '/');
      if (source === './catalogs-remote' && cleanImporter?.endsWith('/src/storage/catalogs.ts')) {
        return offlineStubPath;
      }
      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const rawBase = env.VITE_BASE_PATH || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const offlineOnly =
    env.VITE_OFFLINE_ONLY === '1' ||
    env.VITE_OFFLINE_ONLY === 'true' ||
    process.env.VITE_OFFLINE_ONLY === '1' ||
    process.env.VITE_OFFLINE_ONLY === 'true';

  return {
    base,
    define: {
      __OFFLINE_ONLY__: JSON.stringify(offlineOnly),
      __ALPHATAB_JS_DIR__: JSON.stringify(ALPHATAB_JS_DIR),
    },
    worker: {
      format: 'iife',
    },
    test: {
      // Solo `src/`: los recorridos de Playwright de `e2e/` corren con `npm run e2e` (Spec 028).
      include: ['src/**/*.test.{ts,tsx}'],
      testTimeout: 30000,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json-summary'],
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/**/*.test.{ts,tsx}',
          'src/**/*.perf.test.{ts,tsx}',
          'src/vite-env.d.ts',
          'src/main.tsx',
        ],
        thresholds: {
          'src/core/**': { lines: 90 },
          'src/storage/**': { lines: 70 },
          'src/audio/**': { lines: 50 },
          'src/{components,sections}/**': { lines: 40 },
        },
      },
    },
    plugins: [
      react(),
      offlineOnlyCatalogPlugin(offlineOnly),
      alphaTabAssetsPlugin(base),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icons/*.png'],
        manifest: {
          // `id`, `start_url` y `scope` no cambian con el nuevo nombre: cambiarlos rompería las
          // instalaciones existentes de la PWA.
          id: base,
          name: 'Endurend Musical Gadgets',
          short_name: 'Endurend',
          description:
            'Afinador cromático estilo pedal (< 0.05 cents), afinaciones de guitarra y bajo, diccionario e identificador de acordes, metrónomo y motor de tablaturas. Libre y offline.',
          theme_color: '#e0a83f',
          background_color: '#f0d79a',
          display: 'standalone',
          orientation: 'portrait',
          lang: 'es',
          start_url: base,
          scope: base,
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff,woff2,otf,sf2,sf3}'],
          // Tablaturas (su fragmento con alphaTab, el núcleo compartido del worker y el worklet, el
          // SoundFont y Bravura, ~4,5 MB) no se precachea: se guarda al abrir la sección por primera
          // vez (`warmTabsOfflineCache`). Así la primera visita al afinador no descarga lo que quizá
          // nunca se use.
          globIgnores: ['**/alphatab/**', '**/assets/TabsSection-*.js'],
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                (url.pathname.includes('/alphatab/') || /\/assets\/TabsSection-[^/]*\.js$/.test(url.pathname)),
              handler: 'CacheFirst',
              options: {
                cacheName: 'endurend-tabs',
                // Los .js llevan hash (el núcleo de alphaTab, en la carpeta): las versiones viejas se
                // descartan solas.
                expiration: { maxEntries: 16 },
                cacheableResponse: { statuses: [200] },
                // Archivos fijos: si el servidor responde con `Vary: Origin` (`vite preview`), el
                // `import()` de Tablaturas (que lleva `Origin`) no encontraría lo que guardó
                // `warmTabsOfflineCache` (sin `Origin`) y la sección no abriría sin conexión.
                matchOptions: { ignoreVary: true },
              },
            },
          ],
        },
      }),
    ],
  };
});
