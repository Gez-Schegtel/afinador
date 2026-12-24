// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyScoreDocument, type ScoreDocument, type TrackFamily } from '../../core/tabs/model';
import {
  TabsLibraryService,
  createMemoryTabsBackend,
  indexEntryFromDocument,
  recordBackupExported,
  resetPersistentStorageSessionForTests,
  type RecentPlaybackEntry,
  type SetlistRecord,
  type TabIndexEntry,
} from '../../storage/tabs-db';
import { TabsLibrary } from './TabsLibrary';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

interface HarnessProps {
  libraryService: TabsLibraryService;
  initialEntries: readonly TabIndexEntry[];
  onOpenDocument?: (doc: ScoreDocument) => void;
}

function LibraryHarness({
  libraryService,
  initialEntries,
  onOpenDocument = vi.fn(),
}: HarnessProps) {
  const [entries, setEntries] = useState<readonly TabIndexEntry[]>(initialEntries);
  const [setlists, setSetlists] = useState<readonly SetlistRecord[]>([]);
  const [history, setHistory] = useState<readonly RecentPlaybackEntry[]>([]);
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
      onOpenDocument={onOpenDocument}
      onRefreshLibrary={async () => {
        const [nextEntries, nextSetlists, nextHistory] = await Promise.all([
          libraryService.listLibraryEntries(),
          libraryService.listSetlists(),
          libraryService.getHistory(),
        ]);
        setEntries(nextEntries);
        setSetlists(nextSetlists);
        setHistory(nextHistory);
      }}
    />
  );
}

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

/**
 * Espera a que el DOM muestre el estado esperado (Q8): cede el turno al bucle de eventos dentro de
 * `act` hasta que `condition()` se cumpla, con un tope por cantidad de vueltas y no por tiempo, así
 * no depende de la velocidad de la máquina ni de la instrumentación de cobertura.
 */
async function waitForUi(condition: () => boolean, what: string): Promise<void> {
  for (let turn = 0; turn < 1000; turn++) {
    if (condition()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  throw new Error(`La interfaz nunca llegó a: ${what}`);
}

const hasText = (text: string) => () => container.textContent?.includes(text) ?? false;
const hasButton = (text: string) => () =>
  [...container.querySelectorAll('button')].some((b) => b.textContent?.trim() === text);

function buttonByText(text: string): HTMLButtonElement {
  const btn = [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text
  );
  if (!(btn instanceof HTMLButtonElement)) {
    throw new Error(`No se encontró botón «${text}»`);
  }
  return btn;
}

describe('TabsLibrary (Spec 009 / Spec 011 / Spec 022 §2.2)', () => {
  it('lista los 26 ejercicios de fábrica, filtra por instrumento e importa un archivo .alphatex', async () => {
    const db = new TabsLibraryService(createMemoryTabsBackend());
    const initialEntries = await db.listLibraryEntries();
    expect(initialEntries).toHaveLength(26);

    act(() => {
      root.render(<LibraryHarness libraryService={db} initialEntries={initialEntries} />);
    });

    expect(buttonByText('Todos (26)')).toBeTruthy();
    expect(buttonByText('Fábrica (26)')).toBeTruthy();
    expect(container.querySelectorAll('.library-item')).toHaveLength(26);

    // Filtrar por instrumento: Bajo
    const bassEntriesCount = initialEntries.filter((e) =>
      e.tracks.some((t) => t.family === 'bass')
    ).length;
    expect(bassEntriesCount).toBeGreaterThan(0);
    expect(bassEntriesCount).toBeLessThan(26);

    const instGroup = container.querySelector('[role="group"][aria-label="Filtro por instrumento"]')!;
    const bassBtn = [...instGroup.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Bajo'
    ) as HTMLButtonElement;
    act(() => {
      bassBtn.click();
    });
    expect(container.querySelectorAll('.library-item')).toHaveLength(bassEntriesCount);

    // Volver a Todos antes de importar
    const allInstBtn = [...instGroup.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Todos'
    ) as HTMLButtonElement;
    act(() => {
      allInstBtn.click();
    });
    expect(container.querySelectorAll('.library-item')).toHaveLength(26);

    // Importar un .alphatex desde el selector de archivos
    const tex = `
      \\title "Riff Prueba 022"
      \\artist "Endurend Test"
      \\tempo (120)
      .
      0.6.4 3.6.4 5.6.2 |
    `;
    const file = new File([tex], 'riff-prueba.alphatex', { type: 'text/plain' });
    const fileInput = container.querySelector('.dropzone-card input[type="file"][multiple]') as HTMLInputElement;
    Object.defineProperty(fileInput, 'files', {
      value: [file],
      configurable: true,
    });

    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitForUi(
      () => container.querySelector('.instant-drop-preview')?.textContent?.includes('120 BPM') ?? false,
      'vista previa del archivo soltado'
    );

    const preview = container.querySelector('.instant-drop-preview');
    expect(preview?.textContent).toContain('Riff Prueba 022');
    expect(preview?.textContent).toContain('120 BPM');

    await act(async () => {
      buttonByText('Importar a Mi Biblioteca').click();
    });
    await waitForUi(hasButton('Todos (27)'), 'biblioteca con la pieza importada');

    expect(buttonByText('Todos (27)')).toBeTruthy();
    expect(container.querySelectorAll('.library-item')).toHaveLength(27);

    // Cambiar a la pestaña «Mis Tabs» muestra solo la pieza importada
    act(() => {
      buttonByText('Mis Tabs').click();
    });
    const userItems = [...container.querySelectorAll('.library-item')];
    expect(userItems).toHaveLength(1);
    expect(userItems[0]?.textContent).toContain('Riff Prueba 022');
  });

  it('soporta favoritos, filtros secundarios, edición/borrado de metadatos, setlists e historial (Spec 022 §2.3)', async () => {
    const db = new TabsLibraryService(createMemoryTabsBackend());
    const tex = `
      \\title "Tema Editable"
      \\artist "Autor Inicial"
      \\tempo (110)
      .
      0.6.4 2.5.4 |
    `;
    const imported = await db.importFileBytes(
      new TextEncoder().encode(tex),
      'tema-editable.alphatex'
    );
    expect(imported.status).toBe('imported');
    const initialEntries = await db.listLibraryEntries();

    act(() => {
      root.render(<LibraryHarness libraryService={db} initialEntries={initialEntries} />);
    });

    // Ir a Mis Tabs, marcar favorito y editar metadatos
    act(() => {
      buttonByText('Mis Tabs').click();
    });
    expect(container.querySelectorAll('.library-item')).toHaveLength(1);

    const favBtn = container.querySelector('button[aria-label="Marcar favorito"]') as HTMLButtonElement;
    await act(async () => {
      favBtn.click();
    });
    await waitForUi(
      () => container.querySelector('button[aria-label="Quitar favorito"]') !== null,
      'favorito marcado'
    );
    expect(container.querySelector('button[aria-label="Quitar favorito"]')).not.toBeNull();

    // Pestaña Favoritos muestra el tema marcado
    act(() => {
      buttonByText('Favoritos').click();
    });
    expect(container.querySelectorAll('.library-item')).toHaveLength(1);
    expect(container.textContent).toContain('Tema Editable');

    // Abrir panel de Filtros secundarios y probar filtro de origen/compás
    act(() => {
      buttonByText('Todos (27)').click();
    });
    act(() => {
      buttonByText('Filtros').click();
    });
    expect(container.querySelector('.secondary-filters-panel')).not.toBeNull();

    // Editar metadatos del tema importado
    act(() => {
      buttonByText('Mis Tabs').click();
    });
    act(() => {
      buttonByText('Metadatos').click();
    });
    const titleInput = container.querySelector('input[aria-label="Editar título"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(titleInput, 'Tema Renombrado');
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      buttonByText('Guardar').click();
    });
    await waitForUi(hasText('Tema Renombrado'), 'título editado');
    expect(container.textContent).toContain('Tema Renombrado');

    // Crear Setlist, asignar el tema desde la vista principal y administrarlo en Setlists
    act(() => {
      buttonByText('Setlists (0)').click();
    });
    const setlistInput = container.querySelector('.setlists-panel input[type="text"]') as HTMLInputElement;
    act(() => {
      setter?.call(setlistInput, 'Ensayo Sábado');
      setlistInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      buttonByText('Crear Setlist').click();
    });
    await waitForUi(hasButton('Setlists (1)'), 'setlist creado');
    expect(buttonByText('Setlists (1)')).toBeTruthy();

    act(() => {
      buttonByText('Mis Tabs').click();
    });
    const addSelect = container.querySelector('select[aria-label="Agregar a setlist"]') as HTMLSelectElement;
    const setlistOption = addSelect.options[1]!.value;
    await act(async () => {
      addSelect.value = setlistOption;
      addSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    act(() => {
      buttonByText('Setlists (1)').click();
    });
    await waitForUi(hasText('Ensayo Sábado (1 temas)'), 'tema agregado al setlist');

    await act(async () => {
      buttonByText('Quitar').click();
    });
    await waitForUi(hasText('Ensayo Sábado (0 temas)'), 'tema quitado del setlist');
    expect(container.textContent).toContain('Ensayo Sábado (0 temas)');

    await act(async () => {
      buttonByText('Eliminar').click();
    });
    await act(async () => {
      buttonByText('Borrar setlist').click();
    });
    await waitForUi(hasButton('Setlists (0)'), 'setlist eliminado');
    expect(buttonByText('Setlists (0)')).toBeTruthy();

    // Eliminar tema de Mis Tabs
    act(() => {
      buttonByText('Mis Tabs').click();
    });
    // «Borrar» pregunta antes: cancelar no toca nada (auditoría U7).
    const deleteDialog = () => container.querySelector('[role="dialog"]');
    await act(async () => {
      buttonByText('Borrar').click();
    });
    expect(deleteDialog()!.textContent).toContain('No se puede deshacer');
    expect(document.activeElement?.textContent).toBe('Cancelar');
    await act(async () => {
      buttonByText('Cancelar').click();
    });
    expect(deleteDialog()).toBeNull();
    expect(buttonByText('Todos (27)')).toBeTruthy();
    await act(async () => {
      buttonByText('Borrar').click();
    });
    await act(async () => {
      buttonByText('Borrar partitura').click();
    });
    await waitForUi(hasButton('Todos (26)'), 'tema borrado');
    expect(buttonByText('Todos (26)')).toBeTruthy();

    // Pestaña Historial vacía
    act(() => {
      buttonByText('Historial (0)').click();
    });
    expect(container.textContent).toContain('Todavía no practicaste ningún tema en esta sesión.');
  });

  it('muestra estado del almacenamiento, aviso nativo APK y recordatorio de backup con >= 10 partituras propias (Spec 023)', async () => {
    resetPersistentStorageSessionForTests();
    const originalStorageDesc = Object.getOwnPropertyDescriptor(navigator, 'storage');
    const originalCapacitor = (window as { Capacitor?: unknown }).Capacitor;

    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persisted: vi.fn().mockResolvedValue(false),
        persist: vi.fn().mockResolvedValue(false),
        estimate: vi.fn().mockResolvedValue({
          usage: Math.round(12.4 * 1024 * 1024),
          quota: Math.round(1.2 * 1024 * 1024 * 1024),
        }),
      },
    });

    try {
      const db = new TabsLibraryService(createMemoryTabsBackend());
      const factoryEntries = await db.listLibraryEntries();
      const ownEntries: TabIndexEntry[] = Array.from({ length: 10 }, (_, idx) => {
        const d = createEmptyScoreDocument({
          id: `own-rem-${idx}`,
          title: `Propia ${idx + 1}`,
          origin: { kind: 'byot', importedAt: '2026-12-01T00:00:00.000Z' },
        });
        return indexEntryFromDocument(d);
      });

      act(() => {
        root.render(
          <LibraryHarness libraryService={db} initialEntries={[...ownEntries, ...factoryEntries]} />
        );
      });
      await waitForUi(
        () => hasText('Usás 12,4 MB de 1,2 GB disponibles')() && hasText('El navegador podría borrar')(),
        'estado del almacenamiento'
      );

      expect(container.textContent).toContain(
        'El navegador podría borrar tu biblioteca si le falta espacio. Instalá la app o hacé un backup'
      );
      expect(container.textContent).toContain('Usás 12,4 MB de 1,2 GB disponibles');
      expect(container.querySelector('.backup-reminder-banner')).not.toBeNull();

      // Descartar por 30 días oculta el recordatorio
      act(() => {
        buttonByText('Recordarme en 30 días').click();
      });
      expect(container.querySelector('.backup-reminder-banner')).toBeNull();

      // Al marcar backup hecho y probar nuevamente con storage vacío no reaparece
      recordBackupExported();

      // Simular entorno nativo APK (Capacitor)
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor = {
        isNativePlatform: () => true,
      };
      act(() => root.unmount());
      root = createRoot(container);
      act(() => {
        root.render(
          <LibraryHarness libraryService={db} initialEntries={[...ownEntries, ...factoryEntries]} />
        );
      });
      await waitForUi(hasText('Los datos se guardan en la app'), 'aviso de la app nativa');

      expect(container.textContent).toContain('Los datos se guardan en la app');
      expect(container.querySelector('.backup-reminder-banner')).toBeNull();
    } finally {
      (window as { Capacitor?: unknown }).Capacitor = originalCapacitor;
      if (originalStorageDesc) {
        Object.defineProperty(navigator, 'storage', originalStorageDesc);
      } else {
        delete (navigator as unknown as { storage?: unknown }).storage;
      }
      resetPersistentStorageSessionForTests();
    }
  });
});

