// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioArbitrator } from '../shell/audio-arbitrator';
import {
  GUITAR_RELEASE_SEC,
  isGuitarReady,
  loadGuitarBankBytes,
  preloadGuitar,
  resetGuitarForTests,
  scheduleGuitarNote,
} from './guitar-sampler';
import { ReferenceToneEngine, voiceForInstrument } from './reference-tone';

interface Played {
  rate: number;
  bufferId: number;
  start: number;
  stop: number;
  stopped: boolean;
  disconnected: boolean;
}

/** `AudioContext` mínimo que anota las muestras grabadas y los osciladores que suenan. */
class FakeCtx {
  state = 'running';
  currentTime = 1;
  sampleRate = 48000;
  destination = {};
  played: Played[] = [];
  oscillators = 0;

  private param() {
    return { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  }
  createGain() {
    return { gain: this.param(), connect() {}, disconnect() {} };
  }
  createBiquadFilter() {
    return { type: '', frequency: this.param(), connect() {}, disconnect() {} };
  }
  createOscillator() {
    this.oscillators++;
    return { type: 'sine', frequency: this.param(), onended: null, connect() {}, disconnect() {}, start() {}, stop() {} };
  }
  createBufferSource() {
    const rec: Played = { rate: 0, bufferId: -1, start: -1, stop: -1, stopped: false, disconnected: false };
    this.played.push(rec);
    return {
      set buffer(b: { id: number }) {
        rec.bufferId = b.id;
      },
      playbackRate: {
        set value(v: number) {
          rec.rate = v;
        },
      },
      onended: null,
      connect() {},
      disconnect() {
        rec.disconnected = true;
      },
      start(at: number) {
        rec.start = at;
      },
      stop(at?: number) {
        if (at === undefined) rec.stopped = true;
        else rec.stop = at;
      },
    };
  }
  async close() {
    this.state = 'closed';
  }
}

const bank = readFileSync('public/sonidos/guitarra-limpia.sf3');
const bankBytes = () => bank.buffer.slice(bank.byteOffset, bank.byteOffset + bank.byteLength);
const asCtx = (ctx: FakeCtx) => ctx as unknown as AudioContext;

let decoded = 0;
let ctx: FakeCtx;

function stubBrowser(fetchImpl: () => Promise<unknown>, decode: () => Promise<unknown> = async () => ({ id: decoded++ })) {
  decoded = 0;
  vi.stubGlobal('fetch', vi.fn(fetchImpl));
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData = decode;
    }
  );
  vi.stubGlobal('window', { AudioContext: function MockCtx() { return ctx; } });
}

const okFetch = async () => ({ ok: true, arrayBuffer: async () => bankBytes() });

beforeEach(() => {
  resetGuitarForTests();
  ctx = new FakeCtx();
});

afterEach(() => {
  resetGuitarForTests();
  vi.unstubAllGlobals();
});

describe('guitarra grabada en «Escuchar» (Spec 048)', () => {
  it('descarga y decodifica el banco una sola vez, del propio sitio', async () => {
    stubBrowser(okFetch);
    const results = await Promise.all([preloadGuitar(), preloadGuitar(), loadGuitarBankBytes()]);
    expect(results[0] && results[1]).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/sonidos/guitarra-limpia.sf3');
    expect(decoded).toBe(13);
    expect(isGuitarReady()).toBe(true);
  });

  it('toca la muestra más cercana, transpuesta a la nota y al A4 configurado', async () => {
    stubBrowser(okFetch);
    await preloadGuitar();
    scheduleGuitarNote(asCtx(ctx), {} as AudioNode, 64, 440, 2, 0.5, 0.2);
    scheduleGuitarNote(asCtx(ctx), {} as AudioNode, 65, 440, 2, 0.5, 0.2);
    scheduleGuitarNote(asCtx(ctx), {} as AudioNode, 64, 432, 2, 0.5, 0.2);
    const [e4, f4, e4low] = ctx.played;
    expect(e4!.bufferId).toBe(f4!.bufferId);
    expect(1200 * Math.log2(f4!.rate / e4!.rate)).toBeCloseTo(100, 6);
    expect(1200 * Math.log2(e4low!.rate / e4!.rate)).toBeCloseTo(1200 * Math.log2(432 / 440), 6);
    // La muestra de E4 solo se corrige en unos cents.
    expect(Math.abs(1200 * Math.log2(e4!.rate))).toBeLessThan(20);
    expect(e4!.start).toBe(2);
    expect(e4!.stop).toBeCloseTo(2.5 + GUITAR_RELEASE_SEC, 6);
    expect(ctx.oscillators).toBe(0);
  });

  it('sin banco o si el navegador no lo decodifica, suena la síntesis y se reintenta después', async () => {
    stubBrowser(async () => ({ ok: false, status: 404 }));
    expect(await preloadGuitar()).toBe(false);
    scheduleGuitarNote(asCtx(ctx), {} as AudioNode, 64, 440, 2, 0.5, 0.2);
    expect(ctx.played).toHaveLength(0);
    expect(ctx.oscillators).toBe(4);

    stubBrowser(okFetch, async () => Promise.reject(new Error('formato no soportado')));
    expect(await preloadGuitar()).toBe(false);
    expect(isGuitarReady()).toBe(false);

    stubBrowser(okFetch);
    expect(await preloadGuitar()).toBe(true);
  });

  it('una escala apaga cada nota al llegar la siguiente y deja sonar la última', async () => {
    stubBrowser(okFetch);
    const engine = new ReferenceToneEngine(new AudioArbitrator({ onBusyChange: () => {} }), { voice: 'guitar' });
    expect(await engine.playSequence([57, 59, 60], 440, { noteMs: 280 })).toBe(true);
    expect(ctx.oscillators).toBe(0);
    expect(ctx.played.map((p) => p.start)).toEqual([1, 1.28, 1.56].map((t) => expect.closeTo(t, 6)));
    expect(ctx.played.map((p) => p.stop - p.start - GUITAR_RELEASE_SEC)).toEqual(
      [0.28, 0.28, 1].map((t) => expect.closeTo(t, 6))
    );
    engine.stop();
    expect(ctx.played.every((p) => p.stopped && p.disconnected)).toBe(true);
    engine.dispose();
  });

  it('el tono de referencia del afinador y el bajo del editor siguen con la síntesis exacta', async () => {
    stubBrowser(okFetch);
    await preloadGuitar();
    const tuner = new ReferenceToneEngine(new AudioArbitrator({ onBusyChange: () => {} }));
    await tuner.play(64, 440, 1);
    expect(ctx.oscillators).toBe(4);
    tuner.dispose();

    ctx = new FakeCtx();
    const editor = new ReferenceToneEngine(new AudioArbitrator({ onBusyChange: () => {} }), { voice: 'guitar' });
    await editor.play(28, 440, 0.55, 'synth');
    expect([ctx.oscillators, ctx.played.length]).toEqual([4, 0]);
    await editor.play(64, 440, 0.55, 'guitar');
    expect([ctx.oscillators, ctx.played.length]).toEqual([4, 1]);
    // Diccionario e Identificador con afinación de bajo.
    await editor.playChord([28, 35], 440, { voice: voiceForInstrument('bass4') });
    expect([ctx.oscillators, ctx.played.length]).toEqual([12, 1]);
    await editor.playChord([40, 47, 52], 440, { voice: voiceForInstrument('guitar7') });
    expect([ctx.oscillators, ctx.played.length]).toEqual([12, 4]);
    editor.dispose();
  });

  it('si se detiene mientras el banco todavía carga, no suena nada después', async () => {
    let release: () => void = () => {};
    stubBrowser(async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return okFetch();
    });
    const engine = new ReferenceToneEngine(new AudioArbitrator({ onBusyChange: () => {} }), { voice: 'guitar' });
    const pending = engine.playSequence([57, 59], 440);
    engine.stop();
    release();
    expect(await pending).toBe(false);
    expect(ctx.played).toHaveLength(0);
    engine.dispose();
  });
});
