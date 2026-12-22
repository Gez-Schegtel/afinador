// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Guitarra grabada (Spec 048) en un navegador de verdad: el banco se decodifica, «Escuchar» la usa en
 * vez de los osciladores (también sin conexión) y los ejercicios de guitarra se oyen.
 */
import type { Page } from '@playwright/test';
import { expect, openRoute, test, waitForScoreDrawn } from './fixtures/test';

interface SoundLog {
  oscillators: number;
  /** Duración en segundos de cada muestra grabada que se tocó. */
  recorded: number[];
  /** Pico de la señal que llega a la salida del navegador. */
  peak: () => number;
}

/** Anota qué suena y mide la señal que llega a la salida de cada `AudioContext`. */
async function recordSound(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const analysers: AnalyserNode[] = [];
    const log = {
      oscillators: 0,
      recorded: [] as number[],
      peak: () => {
        let peak = 0;
        for (const analyser of analysers) {
          const data = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(data);
          for (const v of data) peak = Math.max(peak, Math.abs(v));
        }
        return peak;
      },
    };
    (window as unknown as { __sound: typeof log }).__sound = log;

    const startOscillator = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      log.oscillators++;
      return startOscillator.apply(this, args);
    };
    const startBuffer = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      log.recorded.push(this.buffer?.duration ?? 0);
      return startBuffer.apply(this, args);
    };
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => AudioNode;
    const byContext = new Map<BaseAudioContext, AnalyserNode>();
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        let analyser = byContext.get(this.context);
        if (!analyser) {
          analyser = this.context.createAnalyser();
          analyser.fftSize = 32768;
          byContext.set(this.context, analyser);
          analysers.push(analyser);
        }
        connect.call(this, analyser);
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
  });
}

const soundLog = (page: Page) =>
  page.evaluate(() => {
    const log = (window as unknown as { __sound: SoundLog }).__sound;
    return { oscillators: log.oscillators, recorded: log.recorded.length, longest: Math.max(0, ...log.recorded), peak: log.peak() };
  });

async function listenToChord(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Escuchar .*cifrado/ }).first().click();
  // Notas de la guitarra grabada (4 a 6 s cada una), sin osciladores, y con señal en la salida.
  await expect.poll(async () => (await soundLog(page)).recorded).toBeGreaterThanOrEqual(3);
  await expect.poll(async () => (await soundLog(page)).peak).toBeGreaterThan(0.02);
  const log = await soundLog(page);
  expect(log.oscillators).toBe(0);
  expect(log.longest).toBeGreaterThan(3.5);
}

test('«Escuchar» toca la guitarra grabada, no el sonido sintético', async ({ page }) => {
  await recordSound(page);
  await openRoute(page, '#/acordes/diccionario');
  await listenToChord(page);
});

test('si el archivo de la guitarra no carga, «Escuchar» sigue sonando con la síntesis', async ({ page, guards }) => {
  await page.route('**/sonidos/guitarra-limpia.sf3', (route) => route.fulfill({ status: 404, body: '' }));
  await recordSound(page);
  await openRoute(page, '#/acordes/diccionario');
  await page.getByRole('button', { name: /^Escuchar .*cifrado/ }).first().click();
  await expect.poll(async () => (await soundLog(page)).oscillators).toBeGreaterThan(0);
  expect((await soundLog(page)).recorded).toBe(0);
  guards.reset(); // El navegador anota el 404 provocado.
});

test('un ejercicio de guitarra del Gimnasio usa el banco grabado y se oye', async ({ page }) => {
  await recordSound(page);
  const banks: string[] = [];
  page.on('response', (res) => {
    if (/\.sf[23]$/.test(res.url())) banks.push(`${res.status()} ${new URL(res.url()).pathname}`);
  });
  await openRoute(page, '#/tablaturas/escalas');
  await page.getByRole('button', { name: /^▶ Practicar|^Practicar/ }).first().click();
  await expect(page.getByRole('region', { name: /^Partitura:/ })).toBeVisible();
  await waitForScoreDrawn(page);
  const play = page.getByRole('button', { name: '▶ Reproducir' });
  await expect(play).toBeEnabled({ timeout: 20_000 });
  expect(banks.map((b) => b.split('/').pop()).sort()).toEqual(['guitarra-limpia.sf3', 'sonivox.sf2']);
  await play.click();
  await expect.poll(async () => (await soundLog(page)).peak, { timeout: 15_000 }).toBeGreaterThan(0.02);
  await page.keyboard.press('Space');
});

test.describe('sin conexión', () => {
  // Necesita el Service Worker de la PWA (bloqueado en el resto).
  test.use({ serviceWorkers: 'allow' });

  test('tras la primera visita, «Escuchar» usa la guitarra grabada', async ({ page, context, guards }) => {
    await openRoute(page, '#/afinador');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

    await guards.watchRequestsWithoutRoute();
    await recordSound(page);
    await context.setOffline(true);
    await page.reload();
    await openRoute(page, '#/acordes/diccionario');
    await listenToChord(page);
    await context.setOffline(false);
  });
});
