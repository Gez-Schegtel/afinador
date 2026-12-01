// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest';
import { createMemoryTabsBackend, TabsLibraryService } from '../../storage/tabs-db';
import { parseScoreBytes } from './alphatab-bridge';
import {
  buildCatalogPackageZip,
  buildExampleCatalogPackage,
  EXAMPLE_CATALOG_ID,
  parseCatalogPackageZip,
} from './catalog-export';
import { validateCatalogManifest } from './catalog-manifest';
import { getFactoryExamples } from './factory-examples';
import { DEFAULT_LIBRARY_FILTERS, filterLibraryEntries } from './library-filters';

describe('Exportador e importador de catálogos .zip (Spec 011)', () => {
  it('genera un paquete .zip válido y lo reimporta superando la validación de manifiesto', () => {
    const examples = getFactoryExamples().slice(0, 2);
    const { zipBytes, manifest } = buildCatalogPackageZip({
      catalog: {
        id: 'mi-repertorio',
        name: 'Repertorio de Ensayo',
        description: 'Exportado localmente',
        maintainer: 'Endurend Test',
        homepage: 'https://example.org/endurend',
        license: 'GPL-3.0-or-later',
        baseUrl: '',
      },
      items: examples.map((doc) => ({
        document: doc,
        difficulty: 'intermediate',
      })),
    });

    expect(zipBytes.byteLength).toBeGreaterThan(200);
    expect(manifest.songs.length).toBe(2);

    const parsed = parseCatalogPackageZip(zipBytes);
    expect(parsed.manifest.catalog.id).toBe('mi-repertorio');
    expect(parsed.manifest.songs.length).toBe(2);

    const firstSong = parsed.manifest.songs[0]!;
    const rawScore = parsed.scoreBytesBySongId.get(firstSong.id);
    expect(rawScore).toBeDefined();
    const reimportedDoc = parseScoreBytes(rawScore!, firstSong.scoreUrl, {
      kind: 'catalog',
      sourceId: parsed.manifest.catalog.id,
      sourceName: parsed.manifest.catalog.name,
    });
    expect(reimportedDoc.tracks.length).toBeGreaterThanOrEqual(1);
    expect(reimportedDoc.masterBars.length).toBeGreaterThan(0);
  });

  it('arma e importa el catálogo de ejemplo «Ejemplos Endurend» 100% en memoria sin red (Spec 020 §2.4)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const examples = getFactoryExamples();
      const { zipBytes, manifest } = buildExampleCatalogPackage(examples);

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(manifest.catalog.id).toBe(EXAMPLE_CATALOG_ID);
      expect(manifest.catalog.name).toBe('Ejemplos Endurend');
      expect(manifest.songs).toHaveLength(26);
      expect(validateCatalogManifest(manifest, { allowRelativeZip: true }).valid).toBe(true);

      const lib = new TabsLibraryService(createMemoryTabsBackend());
      const record = await lib.importCatalogZipPackage(zipBytes);
      expect(record.id).toBe(EXAMPLE_CATALOG_ID);
      expect(record.cachedSongIds).toHaveLength(26);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Se puede filtrar por instrumento y desactivar/borrar como cualquier catálogo
      const allEntries = await lib.listLibraryEntries();
      const catBass = filterLibraryEntries(allEntries, {
        ...DEFAULT_LIBRARY_FILTERS,
        instrumentFilter: 'bass',
        sourceFilter: `source:${EXAMPLE_CATALOG_ID}`,
      });
      expect(catBass.length).toBeGreaterThanOrEqual(4);

      await lib.toggleCatalogSource(EXAMPLE_CATALOG_ID, false);
      const afterDisable = await lib.listLibraryEntries();
      expect(
        afterDisable.some((e) => e.originKind === 'catalog' && e.sourceId === EXAMPLE_CATALOG_ID)
      ).toBe(false);

      await lib.deleteCatalogSource(EXAMPLE_CATALOG_ID);
      expect(await lib.listCatalogSources()).toHaveLength(0);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
