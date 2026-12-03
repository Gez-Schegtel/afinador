// SPDX-License-Identifier: GPL-3.0-or-later
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { createEmptyScoreDocument } from './core/tabs/model';
import {
  downloadCatalogSongOffline as downloadOfflineOnlySong,
  downloadEntireCatalogOffline as downloadOfflineOnlyAll,
  fetchRemoteCatalog as fetchOfflineOnlyCatalog,
  readResponseWithLimit as readOfflineOnlyResponse,
} from './storage/catalogs-remote-offline';
import { catalogDocId, createMemoryTabsBackend } from './storage/tabs-db';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

describe('Variante sin internet y configuración Android F-Droid (Spec 025)', () => {
  it('el bundle compilado con VITE_OFFLINE_ONLY=1 excluye el código de fetch de catálogos remotos', async () => {
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'endurend-offline-'));
    const prevOffline = process.env.VITE_OFFLINE_ONLY;
    process.env.VITE_OFFLINE_ONLY = '1';

    try {
      await build({
        root: ROOT_DIR,
        mode: 'production',
        logLevel: 'silent',
        build: {
          outDir: tmpOut,
          emptyOutDir: true,
        },
      });

      const assetsDir = path.join(tmpOut, 'assets');
      const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
      expect(jsFiles.length).toBeGreaterThan(0);

      const tabsChunkName = jsFiles.find((f) => f.startsWith('TabsSection-'));
      expect(tabsChunkName).toBeDefined();
      const tabsChunkJs = fs.readFileSync(path.join(assetsDir, tabsChunkName!), 'utf8');

      // Ningún fetch() ni lógica remota de catálogos dentro del chunk de Tablaturas
      expect(tabsChunkJs).not.toContain('no-store');
      expect(tabsChunkJs).not.toContain('Error de red o bloqueo CORS');
      expect(tabsChunkJs).not.toContain('Sin conexión o CORS bloqueado');
      expect(tabsChunkJs).not.toContain('readResponseWithLimit');
      expect(tabsChunkJs).not.toContain('Conectar HTTPS');
      expect(tabsChunkJs).not.toContain('Descargar todo offline');
      expect(tabsChunkJs).not.toContain('Actualizar índice');
      expect(tabsChunkJs).not.toContain('URL HTTPS de catalog.json');

      // Ningún chunk JS del bundle conserva las cadenas de fetch remoto de catálogos
      for (const file of jsFiles) {
        const js = fs.readFileSync(path.join(assetsDir, file), 'utf8');
        expect(js).not.toContain('Error de red o bloqueo CORS');
        expect(js).not.toContain('Sin conexión o CORS bloqueado');
        expect(js).not.toContain('Conectar HTTPS');
        expect(js).not.toContain('Descargar todo offline');
        expect(js).not.toContain('URL HTTPS de catalog.json');
      }

      // Presenta el aviso de variante sin internet
      expect(tabsChunkJs).toContain(
        'Esta versión no usa internet. Para catálogos en línea, usá la versión web o la variante completa'
      );
    } finally {
      if (prevOffline === undefined) {
        delete process.env.VITE_OFFLINE_ONLY;
      } else {
        process.env.VITE_OFFLINE_ONLY = prevOffline;
      }
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  }, 60_000);

  it('android/ define los flavors full/offline, conserva dependenciesInfo desactivado y delega wake-lock al plugin', () => {
    const buildGradle = fs.readFileSync(
      path.join(ROOT_DIR, 'android/app/build.gradle'),
      'utf8'
    );
    expect(buildGradle).toContain('includeInApk = false');
    expect(buildGradle).toContain('includeInBundle = false');
    expect(buildGradle).toContain('flavorDimensions');
    expect(buildGradle).toMatch(/\bfull\s*\{/);
    expect(buildGradle).toMatch(/\boffline\s*\{/);

    const mainManifest = fs.readFileSync(
      path.join(ROOT_DIR, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    );
    expect(mainManifest).not.toContain('android.permission.INTERNET');

    const fullManifest = fs.readFileSync(
      path.join(ROOT_DIR, 'android/app/src/full/AndroidManifest.xml'),
      'utf8'
    );
    expect(fullManifest).toContain('android.permission.INTERNET');

    const offlineManifest = fs.readFileSync(
      path.join(ROOT_DIR, 'android/app/src/offline/AndroidManifest.xml'),
      'utf8'
    );
    expect(offlineManifest).toContain('tools:node="remove"');
    expect(offlineManifest).toContain('android.permission.INTERNET');

    const mainActivity = fs.readFileSync(
      path.join(ROOT_DIR, 'android/app/src/main/java/org/gezschegtel/afinador/MainActivity.java'),
      'utf8'
    );
    expect(mainActivity).not.toContain('addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)');
    expect(mainActivity).toContain('KeepScreenOnPlugin');
    expect(mainActivity).toContain('PrintPlugin');

    const pluginPath = path.join(
      ROOT_DIR,
      'android/app/src/main/java/org/gezschegtel/afinador/KeepScreenOnPlugin.java'
    );
    expect(fs.existsSync(pluginPath)).toBe(true);
    const pluginJava = fs.readFileSync(pluginPath, 'utf8');
    expect(pluginJava).toContain('@CapacitorPlugin(name = "KeepScreenOn")');
    expect(pluginJava).toContain('FLAG_KEEP_SCREEN_ON');

    const printPluginPath = path.join(
      ROOT_DIR,
      'android/app/src/main/java/org/gezschegtel/afinador/PrintPlugin.java'
    );
    expect(fs.existsSync(printPluginPath)).toBe(true);
    const printPluginJava = fs.readFileSync(printPluginPath, 'utf8');
    expect(printPluginJava).toContain('@CapacitorPlugin(name = "Print")');
    expect(printPluginJava).toContain('PrintManager');
    expect(printPluginJava).toContain('createPrintDocumentAdapter');
  });

  it('el módulo catalogs-remote-offline rechaza pedidos de red y conserva copias ya cacheadas', async () => {
    const backend = createMemoryTabsBackend();
    const doc = createEmptyScoreDocument({
      id: catalogDocId('cat-local', 'song-1'),
      title: 'Cacheada Local',
      origin: { kind: 'catalog', sourceId: 'cat-local', importedAt: '2026-12-01T00:00:00.000Z' },
    });
    await backend.put('payloads', doc.id, { id: doc.id, document: doc });

    const cached = await downloadOfflineOnlySong(backend, 'cat-local', 'song-1');
    expect(cached?.document.title).toBe('Cacheada Local');

    await expect(downloadOfflineOnlySong(backend, 'cat-local', 'no-cache')).rejects.toThrow(
      'Esta versión no usa internet'
    );
    await expect(fetchOfflineOnlyCatalog(backend, 'https://ejemplo.org/cat.json')).rejects.toThrow(
      'Esta versión no usa internet'
    );
    await expect(downloadOfflineOnlyAll(backend, 'cat-local')).rejects.toThrow(
      'Esta versión no usa internet'
    );
    await expect(readOfflineOnlyResponse()).rejects.toThrow('Esta versión no usa internet');
  });
});
