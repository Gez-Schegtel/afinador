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

const ALPHATAB_ASSETS: readonly StaticAssetMapping[] = [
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
 * Sirve en dev y emite en build las fuentes SMuFL (Bravura OFL-1.1) y el SoundFont libre
 * (sonivox.sf2 Apache-2.0) sin CDNs ni dependencia de SharedArrayBuffer.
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
          // Tablaturas (alphaTab ×3, SoundFont y Bravura, ~5,5 MB) no se precachea: se guarda al
          // abrir la sección por primera vez (`warmTabsOfflineCache`). Así la primera visita al
          // afinador no descarga lo que quizá nunca se use.
          globIgnores: ['**/alphatab/**', '**/assets/TabsSection-*.js', '**/assets/alphatab-*.js'],
          runtimeCaching: [
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                (url.pathname.includes('/alphatab/') ||
                  /\/assets\/(TabsSection|alphatab-)[^/]*\.js$/.test(url.pathname)),
              handler: 'CacheFirst',
              options: {
                cacheName: 'endurend-tabs',
                // Los .js llevan hash: las versiones viejas se descartan solas.
                expiration: { maxEntries: 16 },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
      }),
    ],
  };
});
