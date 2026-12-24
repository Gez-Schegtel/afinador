// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyScoreDocument } from '../../../core/tabs/model';
import { TabsLibraryService, createMemoryTabsBackend } from '../../../storage/tabs-db';
import { SetlistsPanel } from './SetlistsPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let service: TabsLibraryService;
const onOpenEntry = vi.fn(async () => {});
const onStatusMsg = vi.fn<(msg: string | null) => void>();

beforeEach(async () => {
  service = new TabsLibraryService(createMemoryTabsBackend());
  for (const id of ['uno', 'dos', 'tres']) {
    await service.saveDocument(
      createEmptyScoreDocument({ id, title: `Tema ${id}`, origin: { kind: 'studio', importedAt: '2026-01-01T00:00:00.000Z' } })
    );
  }
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  onOpenEntry.mockClear();
  onStatusMsg.mockClear();
});

async function refresh(): Promise<void> {
  const [setlists, entries] = await Promise.all([service.listSetlists(), service.listLibraryEntries()]);
  act(() => {
    root.render(
      <SetlistsPanel
        libraryService={service}
        setlists={setlists}
        entryMap={new Map(entries.map((e) => [e.id, e]))}
        onOpenEntry={onOpenEntry}
        onRefreshLibrary={refresh}
        onStatusMsg={onStatusMsg}
      />
    );
  });
}

async function settle(action: () => void): Promise<void> {
  await act(async () => {
    action();
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

function buttons(name: string): HTMLButtonElement[] {
  return [...container.querySelectorAll('button')].filter(
    (b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name
  );
}

function type(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const items = async () => (await service.listSetlists())[0]?.items.map((i) => i.docId);

async function saveEnsayo(): Promise<void> {
  await service.saveSetlist({
    id: 'ensayo',
    name: 'Ensayo del viernes',
    items: ['uno', 'dos', 'tres'].map((docId) => ({ docId, note: '' })),
    updatedAt: '',
  });
  await refresh();
}

describe('SetlistsPanel (Spec 009)', () => {
  it('crea un setlist con nombre y no crea uno vacío', async () => {
    await refresh();
    await settle(() => buttons('Crear Setlist')[0]!.click());
    expect(await service.listSetlists()).toEqual([]);
    const input = container.querySelector<HTMLInputElement>('input[type="text"]')!;
    act(() => type(input, '  Ensayo  '));
    await settle(() => buttons('Crear Setlist')[0]!.click());
    expect((await service.listSetlists()).map((s) => s.name)).toEqual(['Ensayo']);
    expect(container.textContent).toContain('Ensayo (0 temas)');
  });

  it('reordena, anota y quita temas, y los abre con su setlist', async () => {
    await saveEnsayo();
    expect(buttons('Subir')[0]!.disabled).toBe(true);
    expect(buttons('Bajar').at(-1)!.disabled).toBe(true);
    await settle(() => buttons('Bajar')[0]!.click());
    expect(await items()).toEqual(['dos', 'uno', 'tres']);
    await settle(() => buttons('Subir')[2]!.click());
    expect(await items()).toEqual(['dos', 'tres', 'uno']);
    await settle(() => buttons('Quitar')[1]!.click());
    expect(await items()).toEqual(['dos', 'uno']);

    const note = container.querySelector<HTMLInputElement>('.setlist-note-input')!;
    act(() => type(note, 'Capo 2'));
    await settle(() => note.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect((await service.listSetlists())[0]!.items[0]).toEqual({ docId: 'dos', note: 'Capo 2' });

    await settle(() => buttons('Tocar')[0]!.click());
    expect(onOpenEntry).toHaveBeenCalledWith(expect.objectContaining({ id: 'dos' }), { setlistId: 'ensayo' });
  });

  it('exporta un paquete que otro equipo puede importar, y avisa si el archivo no sirve', async () => {
    await saveEnsayo();
    const blobs: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blobs.push(b as Blob);
      return 'blob:x';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await settle(() => buttons('Exportar .zip')[0]!.click());
    expect((click.mock.instances[0] as HTMLAnchorElement | undefined)?.download).toBe('Ensayo_del_viernes.zip');

    service = new TabsLibraryService(createMemoryTabsBackend());
    await refresh();
    const choose = (file: File) =>
      settle(() => {
        const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    await choose(new File([await blobs[0]!.arrayBuffer()], 'ensayo.zip'));
    expect(onStatusMsg).toHaveBeenLastCalledWith('Setlist «Ensayo del viernes» importado (3 temas).');
    expect(await items()).toEqual(['uno', 'dos', 'tres']);
    await choose(new File(['no es un zip'], 'roto.zip'));
    expect(onStatusMsg.mock.lastCall![0]).not.toContain('importado');
  });

  it('eliminar un setlist pregunta antes y no borra sus partituras', async () => {
    await saveEnsayo();
    await settle(() => buttons('Eliminar')[0]!.click());
    await settle(() => buttons('Cancelar')[0]!.click());
    expect(await service.listSetlists()).toHaveLength(1);
    await settle(() => buttons('Eliminar')[0]!.click());
    await settle(() => buttons('Borrar setlist')[0]!.click());
    expect(await service.listSetlists()).toEqual([]);
    expect((await service.listLibraryEntries()).some((e) => e.id === 'uno')).toBe(true);
  });
});
