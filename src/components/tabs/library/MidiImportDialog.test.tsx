// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_CUSTOM_TUNINGS_KEY } from '../../../shell/useCustomTunings';
import { serializeCustomTunings } from '../../../core/music/custom-tunings';
import { parseSpelledNote } from '../../../core/music/spelling';
import { inspectMidiBytes } from '../../../core/tabs/alphatab-bridge';
import { exportMidiBytes } from '../../../core/tabs/exporters/midi-exporter';
import {
  createEmptyScoreDocument,
  type ScoreDocument,
  type TrackFamily,
} from '../../../core/tabs/model';
import {
  TabsLibraryService,
  createMemoryTabsBackend,
  type RecentPlaybackEntry,
  type SetlistRecord,
  type TabIndexEntry,
} from '../../../storage/tabs-db';
import { TabsLibrary } from '../TabsLibrary';
import { MidiImportDialog } from './MidiImportDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function buildSimpleMidiBytes(trackName: string, midis: readonly number[], program = 25): Uint8Array {
  const writeU32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  const writeU16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];
  const writeVar = (v: number) => {
    let val = Math.max(0, Math.trunc(v));
    const buf = [val & 0x7f];
    while ((val >>>= 7) > 0) buf.push((val & 0x7f) | 0x80);
    return buf.reverse();
  };
  const encodeChunk = (evs: { tick: number; bytes: number[] }[]) => {
    const sorted = [...evs].sort((a, b) => a.tick - b.tick);
    const data: number[] = [];
    let prev = 0;
    for (const ev of sorted) {
      data.push(...writeVar(ev.tick - prev), ...ev.bytes);
      prev = ev.tick;
    }
    data.push(0x00, 0xff, 0x2f, 0x00);
    return [0x4d, 0x54, 0x72, 0x6b, ...writeU32(data.length), ...data];
  };

  const meta = encodeChunk([
    { tick: 0, bytes: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
    { tick: 0, bytes: [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20] },
  ]);
  const nb = Array.from(new TextEncoder().encode(trackName));
  const evs: { tick: number; bytes: number[] }[] = [
    { tick: 0, bytes: [0xff, 0x03, ...writeVar(nb.length), ...nb] },
    { tick: 0, bytes: [0xc0, program] },
  ];
  midis.forEach((m, i) => {
    const tick = i * 480;
    evs.push({ tick, bytes: [0x90, m, 96] });
    evs.push({ tick: tick + 480, bytes: [0x80, m, 0] });
  });
  const track = encodeChunk(evs);
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, ...writeU16(1), ...writeU16(2), ...writeU16(480)];
  return new Uint8Array([...header, ...meta, ...track]);
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** Espera a que la pantalla muestre `selector`; un tiempo fijo fallaba con la máquina ocupada. */
async function waitForSelector(selector: string): Promise<void> {
  for (let turn = 0; turn < 500 && !container.querySelector(selector); turn++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

async function flushUi(selector?: string): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  if (selector) await waitForSelector(selector);
}

function LibraryHarness({
  libraryService,
  initialEntries,
}: {
  libraryService: TabsLibraryService;
  initialEntries: readonly TabIndexEntry[];
}) {
  const [entries, setEntries] = useState<readonly TabIndexEntry[]>(initialEntries);
  const [setlists] = useState<readonly SetlistRecord[]>([]);
  const [history] = useState<readonly RecentPlaybackEntry[]>([]);
  const [instrumentFilter, setInstrumentFilter] = useState<TrackFamily | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <TabsLibrary
      libraryService={libraryService}
      entries={entries}
      setlists={setlists}
      history={history}
      catalogSources={[]}
      instrumentFilter={instrumentFilter}
      onChangeInstrumentFilter={setInstrumentFilter}
      searchQuery={searchQuery}
      onChangeSearchQuery={setSearchQuery}
      onOpenDocument={vi.fn<(doc: ScoreDocument) => void>()}
      onRefreshLibrary={async () => {
        setEntries(await libraryService.listLibraryEntries());
      }}
    />
  );
}

describe('MidiImportDialog e integración en Biblioteca (Spec 031 §5)', () => {
  it('preselecciona la afinación sugerida, permite cambiarla y maneja Esc y Cancelar', () => {
    const bytes = buildSimpleMidiBytes('Guitarra Principal', [38, 45, 50, 54]);
    const inspection = inspectMidiBytes(bytes, 'dropd.mid');
    const custom = [
      {
        id: 'custom-mi-drop',
        instrument: 'guitar6' as const,
        name: 'Mi Drop Propia',
        description: '',
        group: 'custom' as const,
        notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote),
        requiresDedicatedStrings: false,
      },
    ];
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    act(() => {
      root.render(
        <MidiImportDialog
          fileName="dropd.mid"
          inspection={inspection}
          customTunings={custom}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      );
    });

    const select = container.querySelector('select') as HTMLSelectElement;
    expect(select.value).toBe('guitar6-drop-d');
    expect(container.textContent).toContain('Sugerida: la nota más grave es D2');

    // Presionar Esc cierra el diálogo
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Tocando Cancelar vuelve a invocar onCancel
    const cancelBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Cancelar'
    ) as HTMLButtonElement;
    act(() => {
      cancelBtn.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(2);

    // Cambiar a afinación propia y confirmar
    act(() => {
      select.value = 'custom-mi-drop';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const importBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Importar'
    ) as HTMLButtonElement;
    act(() => {
      importBtn.click();
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    const arg = onConfirm.mock.calls[0]![0];
    expect(arg[0]?.source).toBe('user');
    expect(arg[0]?.label).toBe('Mi Drop Propia');
  });

  it('abre diálogo en MIDI externo, lo omite en MIDI de Endurend y despliega informe en lote', async () => {
    const customTuning = {
      id: 'custom-baritone',
      instrument: 'guitar6' as const,
      name: 'Barítona B',
      description: '',
      group: 'custom' as const,
      notes: ['B1', 'E2', 'A2', 'D3', 'F#3', 'B3'].map(parseSpelledNote),
      requiresDedicatedStrings: false,
    };
    localStorage.setItem(STORAGE_CUSTOM_TUNINGS_KEY, JSON.stringify(serializeCustomTunings([customTuning])));

    const db = new TabsLibraryService(createMemoryTabsBackend());
    const initialEntries = await db.listLibraryEntries();

    act(() => {
      root.render(<LibraryHarness libraryService={db} initialEntries={initialEntries} />);
    });

    const fileInput = container.querySelector('.dropzone-card input[type="file"][multiple]') as HTMLInputElement;

    // 1. MIDI externo sin afinación -> abre diálogo -> elegir afinación e importar -> muestra informe
    const extBytes = buildSimpleMidiBytes('Guitarra Externa', [38, 45, 50, 57]);
    const extFile = new File([extBytes.buffer as ArrayBuffer], 'externo.mid', { type: 'audio/midi' });
    Object.defineProperty(fileInput, 'files', { value: [extFile], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flushUi();

    expect(container.querySelector('[aria-labelledby="midi-import-dialog-title"]')).not.toBeNull();
    const sel = container.querySelector('.midi-import-modal select') as HTMLSelectElement;
    expect(sel.value).toBe('guitar6-drop-d');
    expect(sel.textContent).toContain('Barítona B');
    act(() => {
      sel.value = 'guitar6-whole-down';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const confirmBtn = [...container.querySelectorAll('.midi-import-modal button')].find(
      (b) => b.textContent?.trim() === 'Importar'
    ) as HTMLButtonElement;
    await act(async () => {
      confirmBtn.click();
    });
    await flushUi();

    const reportEl = container.querySelector('.midi-import-report');
    expect(reportEl).not.toBeNull();
    expect(reportEl?.getAttribute('aria-live')).toBe('polite');
    expect(reportEl?.textContent).toContain('Guitarra Externa: D estándar (elegida al importar)');

    // 2. MIDI exportado por Endurend (con endurend:tuning=) -> no abre diálogo -> «Importado sin cambios»
    let doc = createEmptyScoreDocument({ title: 'Endurend Propia', barCount: 1, bpm: 120 });
    doc = {
      ...doc,
      tracks: [
        {
          ...doc.tracks[0]!,
          bars: [
            {
              id: 'b1',
              voices: [
                {
                  id: 'v1',
                  beats: [
                    {
                      id: 'bt1',
                      duration: 1,
                      dots: 0,
                      isRest: false,
                      notes: [
                        {
                          id: 'n1',
                          stringIndex: 0,
                          fret: 0,
                          midi: 40,
                          tieDestination: false,
                          hammerOrPull: false,
                          bendPoints: [],
                          vibrato: 'none',
                          palmMute: false,
                          letRing: false,
                          deadNote: false,
                          ghostNote: false,
                          leftHandTapped: false,
                          slap: false,
                          pop: false,
                          staccato: false,
                          accent: 'none',
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const ownBytes = exportMidiBytes(doc);
    const ownFile = new File([ownBytes.buffer as ArrayBuffer], 'propia.mid', { type: 'audio/midi' });
    Object.defineProperty(fileInput, 'files', { value: [ownFile], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flushUi('.instant-drop-preview');

    expect(container.querySelector('[aria-labelledby="midi-import-dialog-title"]')).toBeNull();
    expect(container.querySelector('.instant-drop-preview')).not.toBeNull();
    const importLibBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Importar a Mi Biblioteca'
    ) as HTMLButtonElement;
    await act(async () => {
      importLibBtn.click();
    });
    await flushUi('.midi-import-report');

    expect(container.querySelector('.midi-import-report')?.textContent).toContain('Importado sin cambios');

    // 3. Lote de dos MIDI -> sin diálogo, resumen desplegable
    const batchA = new File(
      [buildSimpleMidiBytes('Lote A', [38, 45]).buffer as ArrayBuffer],
      'lote-a.mid',
      { type: 'audio/midi' }
    );
    const batchB = new File(
      [buildSimpleMidiBytes('Lote B', [40, 47]).buffer as ArrayBuffer],
      'lote-b.mid',
      { type: 'audio/midi' }
    );
    Object.defineProperty(fileInput, 'files', { value: [batchA, batchB], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flushUi('.midi-batch-details');

    expect(container.querySelector('[aria-labelledby="midi-import-dialog-title"]')).toBeNull();
    expect(container.querySelectorAll('.midi-batch-details').length).toBe(2);
    expect(container.textContent).toContain('sugerida por la nota más grave, D2');
  });
});
