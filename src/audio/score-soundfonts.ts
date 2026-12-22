// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Bancos de sonido del reproductor de partituras (Spec 048): Sonivox más la guitarra eléctrica limpia
 * grabada, que reemplaza el programa 27; o, si hay uno cargado, solo el SoundFont propio del usuario
 * (Spec 009).
 */

import type { AlphaTabApi } from '@coderline/alphatab/core';
import { loadGuitarBankBytes } from './guitar-sampler';

export function sonivoxUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}alphatab/soundfont/sonivox.sf2`;
}

export interface SoundFontSession {
  /** Cambia el sonido de la partitura abierta: un SoundFont propio o, con `null`, el de la app. */
  load(own: Uint8Array | null): Promise<void>;
  dispose(): void;
}

interface SoundFontOptions {
  /** SoundFont propio vigente al abrir la partitura, o `null`. */
  readonly getUserSoundFont?: () => Uint8Array | null;
  /** El reproductor ya tiene todos los bancos: recién ahí se puede tocar «Reproducir». */
  readonly onReady?: () => void;
  readonly onError?: (message: string) => void;
}

/** Bancos de la app: Sonivox y, si se pudo obtener, la guitarra grabada. `null` si no hay ninguno. */
async function loadBuiltInBanks(): Promise<Uint8Array[] | null> {
  try {
    const [base, guitar] = await Promise.all([
      fetch(sonivoxUrl()).then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.arrayBuffer();
      }),
      loadGuitarBankBytes(),
    ]);
    return guitar ? [new Uint8Array(base), new Uint8Array(guitar)] : [new Uint8Array(base)];
  } catch {
    return null;
  }
}

/**
 * Carga los bancos en cuanto alphaTab crea el sintetizador, que recién pasa al abrir la partitura: por
 * eso espera al primer `midiLoad`, y no a `api.player`, que hasta ahí es `null`. alphaTab no los carga
 * solo (`soundFont = null`): lo hacía después y pisaba el SoundFont propio.
 */
export function attachSoundFonts(api: AlphaTabApi, options: SoundFontOptions = {}): SoundFontSession {
  let disposed = false;
  let generation = 0;

  const load = async (own: Uint8Array | null): Promise<void> => {
    const current = ++generation;
    const stale = () => disposed || current !== generation;
    const banks = own ? [own] : await loadBuiltInBanks();
    if (stale()) return;
    if (!banks) {
      options.onError?.('No se pudo cargar el banco de sonido.');
      return;
    }

    // Cada carga pausa el reproductor y se confirma por separado: se avisa recién con la última.
    let pending = banks.length;
    const settle = () => {
      pending--;
      if (pending > 0) return;
      unsubscribeLoaded();
      unsubscribeFailed?.();
      if (!stale()) options.onReady?.();
    };
    const unsubscribeLoaded = api.soundFontLoaded.on(settle);
    const unsubscribeFailed = api.player?.soundFontLoadFailed.on(() => {
      // Un SoundFont propio dañado no puede dejar la partitura muda.
      if (own && !stale()) {
        unsubscribeLoaded();
        unsubscribeFailed?.();
        void load(null);
      } else {
        settle();
      }
    });
    banks.forEach((bank, i) => api.loadSoundFont(bank, i > 0));
  };

  const unsubscribeMidi = api.midiLoad.on(() => {
    unsubscribeMidi();
    void load(options.getUserSoundFont?.() ?? null);
  });

  return {
    load,
    dispose() {
      disposed = true;
      unsubscribeMidi();
    },
  };
}
