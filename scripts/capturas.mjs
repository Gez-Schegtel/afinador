// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Genera capturas de pantalla móviles (`412×915`) e íconos para los metadatos de Fastlane
 * (`fastlane/metadata/android/{es-AR,en-US}/`) sin dependencias externas de npm: maneja
 * Chromium sin ventana directamente por el protocolo Chrome DevTools (Spec 025 §2.5).
 *
 * Uso:
 *   npm run build && node scripts/capturas.mjs
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const LOCALES = ['es-AR', 'en-US'];

const SCREENSHOTS = [
  { file: '1-afinador.png', hash: '#/afinador', waitSelector: '.pedal-screen-col' },
  { file: '2-acordes.png', hash: '#/acordes/diccionario', waitSelector: '.chord-info-card' },
  { file: '3-metronomo.png', hash: '#/metronomo', waitSelector: '.metronome-screen' },
  { file: '4-tablaturas.png', hash: '#/tablaturas', waitSelector: '.library-list' },
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.sf2': 'application/octet-stream',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChromiumBinary() {
  if (process.env.CHROMIUM_BIN && fs.existsSync(process.env.CHROMIUM_BIN)) {
    return process.env.CHROMIUM_BIN;
  }

  const pwCache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(pwCache)) {
    const dirs = fs
      .readdirSync(pwCache)
      .filter((d) => d.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of dirs) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = path.join(pwCache, dir, rel);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [cmd], { encoding: 'utf8' }).trim();
      if (resolved) return resolved;
    } catch {
      // Continuar buscando en el sistema
    }
  }

  for (const fixed of ['/snap/bin/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome']) {
    if (fs.existsSync(fixed)) return fixed;
  }

  throw new Error(
    'No se encontró Chromium/Chrome. Definí CHROMIUM_BIN o ejecutá: npx playwright install chromium'
  );
}

function startDistServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const fullPath = path.resolve(DIST_DIR, rel);
    if (!fullPath.startsWith(DIST_DIR) || !fs.existsSync(fullPath)) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath);
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(fullPath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('No se pudo obtener el puerto HTTP local'));
        return;
      }
      resolve({ server, port: addr.port });
    });
  });
}

async function waitForCdpWebSocket(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((item) => item.type === 'page') ?? list[0];
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {
      // Chromium aún iniciando
    }
    await sleep(150);
  }
  throw new Error(`Timeout esperando DevTools Protocol en puerto ${port}`);
}

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (!msg.id) return;
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(msg.error.message));
      else entry.resolve(msg.result);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Error evaluando en página: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async waitForSelector(selector) {
    for (let i = 0; i < 60; i++) {
      const ok = await this.eval(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
      if (ok) return;
      await sleep(100);
    }
    throw new Error(`No apareció el selector esperado: ${selector}`);
  }
}

async function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('Falta dist/index.html. Ejecutá primero: npm run build');
  }

  const chromiumBin = findChromiumBinary();
  const { server, port } = await startDistServer();
  const cdpPort = 9300 + Math.floor(Math.random() * 500);
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'endurend-capturas-'));

  const browser = spawn(
    chromiumBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    for (const locale of LOCALES) {
      fs.mkdirSync(
        path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', locale, 'images', 'phoneScreenshots'),
        { recursive: true }
      );
      const srcIcon = path.join(ROOT_DIR, 'public', 'icons', 'icon-512.png');
      const destIcon = path.join(ROOT_DIR, 'fastlane', 'metadata', 'android', locale, 'images', 'icon.png');
      if (fs.existsSync(srcIcon)) {
        fs.copyFileSync(srcIcon, destIcon);
      }
    }

    const wsUrl = await waitForCdpWebSocket(cdpPort);
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    const cdp = new CdpSession(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 412,
      height: 915,
      deviceScaleFactor: 1,
      mobile: true,
    });

    for (const shot of SCREENSHOTS) {
      const targetUrl = `http://127.0.0.1:${port}/${shot.hash}`;
      await cdp.send('Page.navigate', { url: targetUrl });
      await cdp.waitForSelector(shot.waitSelector);
      await sleep(350);

      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const pngBuffer = Buffer.from(data, 'base64');
      for (const locale of LOCALES) {
        const outFile = path.join(
          ROOT_DIR,
          'fastlane',
          'metadata',
          'android',
          locale,
          'images',
          'phoneScreenshots',
          shot.file
        );
        fs.writeFileSync(outFile, pngBuffer);
      }
      console.log(`Captura guardada (${pngBuffer.byteLength} bytes): ${shot.file}`);
    }

    ws.close();
  } finally {
    browser.kill('SIGKILL');
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

await main();
