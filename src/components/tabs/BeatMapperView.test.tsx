// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyBeatSyncMap, serializeSyncJson, type BeatSyncMap } from '../../core/tabs/beat-sync';
import { createEmptyScoreDocument, type ScoreDocument } from '../../core/tabs/model';

// El reproductor real necesita AudioContext + AudioWorklet: se reemplaza por uno observable.
const player = vi.hoisted(() => ({
  instances: [] as Array<Record<string, ReturnType<typeof vi.fn>> & { callbacks?: { onPosition?: (t: number) => void } }>,
  failDecode: false,
}));
vi.mock('../../audio/sync-audio-player', () => ({
  SyncAudioPlayer: class {
    callbacks: { onPosition?: (t: number) => void; onEnded?: () => void } | undefined;
    loadAudioBytes = vi.fn(async (_bytes: Uint8Array, fileName: string) => {
      if (player.failDecode) throw new Error('Formato de audio no soportado');
      return { fileName, sampleRate: 8000, durationSec: 12, monoSamples: new Float32Array(8000 * 12) };
    });
    play = vi.fn(async () => {});
    pause = vi.fn();
    seek = vi.fn();
    setSpeed = vi.fn();
    setVolume = vi.fn();
    dispose = vi.fn();
    constructor(callbacks?: { onPosition?: (t: number) => void; onEnded?: () => void }) {
      this.callbacks = callbacks;
      player.instances.push(this as never);
    }
  },
}));

import { BeatMapperView } from './BeatMapperView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  player.instances.length = 0;
  player.failDecode = false;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function doc(barCount = 4, numerator = 4, denominator = 4, bpm = 120): ScoreDocument {
  return createEmptyScoreDocument({
    id: 'beatmap-doc',
    title: 'Tema Sync',
    bpm,
    barCount,
    timeSignature: { numerator, denominator },
  });
}

function mount(d: ScoreDocument = doc(), initial: BeatSyncMap | null = null) {
  const onSaveSyncMap = vi.fn(async (_m: BeatSyncMap) => {});
  const onSynthControl = vi.fn();
  act(() =>
    root.render(<BeatMapperView doc={d} initialSyncMap={initial} onSaveSyncMap={onSaveSyncMap} onSynthControl={onSynthControl} />)
  );
  return { onSaveSyncMap, onSynthControl, p: player.instances[0]! };
}

const button = (re: RegExp) => {
  const b = [...container.querySelectorAll('button')].find((x) => re.test(x.textContent ?? ''));
  if (!b) throw new Error(`Sin botón ${re}`);
  return b;
};
const status = () => container.querySelector('section > p.tuning-changes')?.textContent ?? '';
const inputs = () => [...container.querySelectorAll('input[type="file"]')] as HTMLInputElement[];
async function chooseFile(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
}
const setPosition = (p: ReturnType<typeof mount>['p'], t: number) =>
  act(() => p.callbacks!.onPosition!(t));

describe('BeatMapperView (Spec 014): sincronizar audio propio con la partitura', () => {
  it('sin audio, «Reproducir» está desactivado; al cargar uno avisa que no sale del dispositivo', async () => {
    const { p } = mount();
    expect((button(/Reproducir Audio/) as HTMLButtonElement).disabled).toBe(true);

    await chooseFile(inputs()[0]!, new File([new Uint8Array(16)], 'tema.wav', { type: 'audio/wav' }));
    expect(p.loadAudioBytes).toHaveBeenCalledWith(expect.any(Uint8Array), 'tema.wav');
    expect(status()).toBe('Audio cargado localmente (tema.wav, 12.0 s). Nunca sale de tu dispositivo.');
    expect((button(/Reproducir Audio/) as HTMLButtonElement).disabled).toBe(false);

    act(() => button(/Reproducir Audio/).click());
    await settle();
    expect(p.play).toHaveBeenCalledTimes(1);
    expect(button(/Pausar Audio/)).toBeTruthy();
    act(() => button(/Pausar Audio/).click());
    expect(p.pause).toHaveBeenCalledTimes(1);
  });

  it('habla en términos de quien toca, sin nombres técnicos internos (regresión U4)', () => {
    mount();
    const text = container.textContent ?? '';
    expect(text).toContain('Sincronizar con tu audio');
    expect(text).toContain('Velocidad sin cambiar la afinación');
    for (const jargon of ['WSOLA', 'SharedArrayBuffer', 'IndexedDB', 'Cero IA']) {
      expect(text).not.toContain(jargon);
    }
  });

  it('un audio que no se puede decodificar muestra el error (regresión Q8)', async () => {
    player.failDecode = true;
    mount();
    await chooseFile(inputs()[0]!, new File([new Uint8Array(4)], 'roto.ogg'));
    expect(status()).toBe('No se pudo cargar el audio: Formato de audio no soportado');
    expect((button(/Reproducir Audio/) as HTMLButtonElement).disabled).toBe(true);
  });

  it('Tap (botón o tecla B) ancla el compás en el tiempo actual y pasa al siguiente; ±10 ms lo corrige', async () => {
    const { onSaveSyncMap, p } = mount();
    setPosition(p, 1.5);
    act(() => button(/^Tap Compás 1/).click());
    expect(status()).toBe('Anclado Compás 1 en 1.50 s.');
    expect(button(/^Tap Compás 2/)).toBeTruthy();

    setPosition(p, 3.5);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));
    });
    expect(status()).toBe('Anclado Compás 2 en 3.50 s.');

    // La tecla B no se dispara escribiendo en un campo.
    const select = container.querySelector('select')!;
    act(() => {
      select.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true }));
    });
    expect(button(/^Tap Compás 3/)).toBeTruthy();

    act(() => button(/^\+10 ms$/).click()); // compás 3 sin ancla: no cambia nada
    act(() => button(/Guardar Sync/).click());
    await settle();
    const saved = onSaveSyncMap.mock.calls[0]![0];
    expect(saved.anchors.map((a) => [a.barIndex, a.timeSec])).toEqual([
      [0, 1.5],
      [1, 3.5],
    ]);
    expect(status()).toBe('Sincronización guardada en este dispositivo.');
  });

  it('si guardar falla, lo avisa (regresión Q8)', async () => {
    const { onSaveSyncMap } = mount();
    onSaveSyncMap.mockRejectedValueOnce(new Error('Cuota llena'));
    act(() => button(/Guardar Sync/).click());
    await settle();
    expect(status()).toBe('No se pudo guardar la sincronización: Cuota llena');
  });

  it('elegir un compás en 3/4 lleva el audio al inicio de ese compás (regresión Q8)', async () => {
    // 3/4 a 60 BPM sin anclas: cada compás dura 3 s, el compás 3 empieza a los 6 s.
    const d = doc(4, 3, 4, 60);
    const initial: BeatSyncMap = {
      ...createEmptyBeatSyncMap(d.id),
      anchors: [
        { barIndex: 0, timeSec: 0 },
        { barIndex: 1, timeSec: 3 },
      ],
    };
    const { p } = mount(d, initial);
    const select = container.querySelector('select')!;
    expect([...select.options].map((o) => o.text)).toEqual([
      'Compás 1 (0.00s)',
      'Compás 2 (3.00s)',
      'Compás 3 (6.00s)',
      'Compás 4 (9.00s)',
    ]);
    act(() => {
      select.value = '2';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(p.seek).toHaveBeenLastCalledWith(6);
  });

  it('exporta e importa el .sync.json; uno inválido muestra el error', async () => {
    const created: Blob[] = [];
    const names: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      created.push(b as Blob);
      return 'blob:sync';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });

    const d = doc();
    const { onSaveSyncMap } = mount(d);
    act(() => button(/Exportar \.sync\.json/).click());
    expect(names).toEqual(['Tema_Sync.sync.json']);
    expect(created[0]!.type).toBe('application/json');

    const map: BeatSyncMap = { ...createEmptyBeatSyncMap(d.id), anchors: [{ barIndex: 2, timeSec: 4.25 }] };
    await chooseFile(inputs()[1]!, new File([serializeSyncJson(map)], 'tema.sync.json'));
    expect(status()).toBe('Archivo .sync.json importado.');
    act(() => button(/Guardar Sync/).click());
    await settle();
    expect(onSaveSyncMap.mock.calls[0]![0].anchors).toEqual([{ barIndex: 2, timeSec: 4.25 }]);

    await chooseFile(inputs()[1]!, new File(['{ no es json'], 'roto.sync.json'));
    expect(status()).not.toBe('Archivo .sync.json importado.');
    expect(status().length).toBeGreaterThan(0);
  });

  it('velocidad y mezcla Audio↔Synth llegan al reproductor y al sintetizador', () => {
    const { onSynthControl, p } = mount();
    const ranges = [...container.querySelectorAll('input[type="range"]')] as HTMLInputElement[];
    const set = (el: HTMLInputElement, v: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    set(ranges[0]!, '50');
    expect(p.setSpeed).toHaveBeenLastCalledWith(0.5);
    set(ranges[1]!, '20');
    expect(p.setVolume).toHaveBeenLastCalledWith(0.2);
    expect(onSynthControl).toHaveBeenLastCalledWith(expect.objectContaining({ speedRatio: 0.5, synthVol: 0.8 }));
    set(ranges[2]!, '4');
    expect(container.textContent).toContain('Zoom onda (4×)');
  });
});
