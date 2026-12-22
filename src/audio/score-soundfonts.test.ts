// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlphaTabApi } from '@coderline/alphatab/core';
import { resetGuitarForTests } from './guitar-sampler';
import { attachSoundFonts } from './score-soundfonts';

const guitar = readFileSync('public/sonidos/guitarra-limpia.sf3');
const SONIVOX = new Uint8Array([1, 2, 3]);

function event() {
  const handlers = new Set<() => void>();
  return {
    on(fn: () => void) {
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    fire: () => [...handlers].forEach((fn) => fn()),
  };
}

/** Como el de alphaTab: el sintetizador (`player`) no existe hasta que se abre la partitura. */
function fakeApi() {
  const loads: Array<{ bytes: number; append: boolean }> = [];
  const midiLoad = event();
  const soundFontLoaded = event();
  const soundFontLoadFailed = event();
  const api = {
    player: null as unknown,
    midiLoad,
    soundFontLoaded,
    loadSoundFont(data: Uint8Array, append: boolean) {
      if (api.player) loads.push({ bytes: data.length, append });
    },
  };
  return {
    api: api as unknown as AlphaTabApi,
    loads,
    soundFontLoaded,
    soundFontLoadFailed,
    openScore: () => {
      api.player = { soundFontLoadFailed };
      midiLoad.fire();
    },
  };
}

function stubFetch(guitarOk = true) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.endsWith('sonivox.sf2')) return { ok: true, arrayBuffer: async () => SONIVOX.buffer };
      return guitarOk
        ? { ok: true, arrayBuffer: async () => guitar.buffer.slice(guitar.byteOffset, guitar.byteOffset + guitar.byteLength) }
        : { ok: false, status: 404 };
    })
  );
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(resetGuitarForTests);
afterEach(() => {
  resetGuitarForTests();
  vi.unstubAllGlobals();
});

describe('bancos de sonido del reproductor (Spec 048)', () => {
  it('carga Sonivox y le suma la guitarra; «Reproducir» se habilita recién con los dos', async () => {
    stubFetch();
    const { api, loads, openScore, soundFontLoaded } = fakeApi();
    const onReady = vi.fn();
    attachSoundFonts(api, { onReady });
    expect(loads).toEqual([]);
    openScore();
    await flush();
    expect(loads).toEqual([
      { bytes: 3, append: false },
      { bytes: guitar.length, append: true },
    ]);
    soundFontLoaded.fire();
    expect(onReady).not.toHaveBeenCalled();
    soundFontLoaded.fire();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('con un SoundFont propio carga solo ese; al quitarlo vuelve al sonido de la app', async () => {
    stubFetch();
    const { api, loads, openScore } = fakeApi();
    const session = attachSoundFonts(api, { getUserSoundFont: () => new Uint8Array(9) });
    openScore();
    await flush();
    expect(loads).toEqual([{ bytes: 9, append: false }]);
    await session.load(null);
    expect(loads.slice(1)).toEqual([
      { bytes: 3, append: false },
      { bytes: guitar.length, append: true },
    ]);
  });

  it('un SoundFont propio dañado no deja la partitura muda: vuelve al sonido de la app', async () => {
    stubFetch();
    const { api, loads, openScore, soundFontLoaded, soundFontLoadFailed } = fakeApi();
    const onReady = vi.fn();
    attachSoundFonts(api, { getUserSoundFont: () => new Uint8Array(9), onReady });
    openScore();
    soundFontLoadFailed.fire();
    await flush();
    expect(loads).toEqual([
      { bytes: 9, append: false },
      { bytes: 3, append: false },
      { bytes: guitar.length, append: true },
    ]);
    soundFontLoaded.fire();
    soundFontLoaded.fire();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('al cambiar de partitura en el mismo reproductor no vuelve a cargar los bancos', async () => {
    stubFetch();
    const { api, loads, openScore } = fakeApi();
    attachSoundFonts(api);
    openScore();
    openScore();
    await flush();
    expect(loads).toHaveLength(2);
  });

  it('sin la guitarra grabada, la partitura suena igual con Sonivox', async () => {
    stubFetch(false);
    const { api, loads, openScore, soundFontLoaded } = fakeApi();
    const onReady = vi.fn();
    attachSoundFonts(api, { onReady });
    openScore();
    await flush();
    expect(loads).toEqual([{ bytes: 3, append: false }]);
    soundFontLoaded.fire();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('avisa si no se pudo cargar el banco y no carga nada si la partitura ya se cerró', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('sin red'))));
    const failing = fakeApi();
    const onError = vi.fn();
    attachSoundFonts(failing.api, { onError });
    failing.openScore();
    await flush();
    expect(onError).toHaveBeenCalledWith('No se pudo cargar el banco de sonido.');

    stubFetch();
    const closed = fakeApi();
    const session = attachSoundFonts(closed.api);
    closed.openScore();
    session.dispose();
    await flush();
    expect(closed.loads).toEqual([]);
  });
});
