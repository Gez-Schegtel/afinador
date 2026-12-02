// SPDX-License-Identifier: GPL-3.0-or-later
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { mergeCustomTunings } from '../core/music/custom-tunings';
import { formatSpelledNote, parseSpelledNote } from '../core/music/spelling';
import type { TuningDefinition } from '../core/music/tunings';
import { createEmptyBeatSyncMap } from '../core/tabs/beat-sync';
import { buildExampleCatalogPackage } from '../core/tabs/catalog-export';
import { getFactoryExamples } from '../core/tabs/factory-examples';
import { TabsLibraryService, catalogDocId, createMemoryTabsBackend } from './tabs-db';

describe('Biblioteca BYOT y almacenamiento local (Spec 009)', () => {
  const sampleTexA = `
    \\title "Tema A"
    \\artist "Banda Prueba"
    \\tempo (110)
    .
    0.6.4 2.5.4 2.4.2 |
  `;
  const sampleTexB = `
    \\title "Tema B"
    \\artist "Banda Dos"
    \\tempo (125)
    .
    0.6.4 3.6.4 5.6.2 |
  `;

  it('importa por lote y .zip aislando errores, detectando duplicados y editando metadatos', async () => {
    const db = new TabsLibraryService(createMemoryTabsBackend());

    const zipBytes = zipSync({
      'tema-a.alphatex': strToU8(sampleTexA),
      'tema-b.alphatex': strToU8(sampleTexB),
      'roto.tg': new Uint8Array([1, 2, 3]),
      '__MACOSX/basura.alphatex': strToU8(sampleTexA),
    });

    const summary = await db.importBatchOrZip([{ name: 'coleccion.zip', bytes: zipBytes }]);
    expect(summary.imported).toHaveLength(2);
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]?.fileName).toBe('roto.tg');

    // Reimportar archivo idéntico se detecta como duplicado
    const dup = await db.importFileBytes(strToU8(sampleTexA), 'tema-a-copia.alphatex');
    expect(dup.status).toBe('duplicate');

    const firstId = summary.imported[0]!.id;
    const edited = await db.updateEntryMetadata(firstId, {
      title: 'Tema A Corregido',
      tags: ['stoner', 'ensayo'],
    });
    expect(edited?.title).toBe('Tema A Corregido');
    expect(edited?.tags).toEqual(['stoner', 'ensayo']);
  });

  it('exporta y reimporta Setlist portable (.zip) y Backup completo', async () => {
    const backendA = createMemoryTabsBackend();
    const dbA = new TabsLibraryService(backendA);

    const imp = await dbA.importFileBytes(strToU8(sampleTexA), 'tema-a.alphatex');
    const idA = imp.entry!.id;

    await dbA.toggleFavorite(idA);
    await dbA.saveLoopPreset(idA, { id: 'loop-1', name: 'Solo', startBar: 0, endBar: 0 });
    await dbA.recordRecentPlayback({
      docId: idA,
      title: 'Tema A',
      artist: 'Banda Prueba',
      trackIndex: 0,
      speedPct: 80,
      barIndex: 0,
    });
    await dbA.saveSetlist({
      id: 'set-1',
      name: 'Ensayo Viernes',
      items: [{ docId: idA, note: 'Bajar volumen en intro' }],
      updatedAt: '',
    });

    const setlistZip = await dbA.exportSetlistZip('set-1');
    const backupZip = await dbA.exportFullBackupZip();

    // Restaurar Setlist en instancia limpia
    const dbB = new TabsLibraryService(createMemoryTabsBackend());
    const restoredSetlist = await dbB.importSetlistZip(setlistZip);
    expect(restoredSetlist.name).toBe('Ensayo Viernes');
    expect(await dbB.getLoopsForDoc(idA)).toHaveLength(1);
    expect((await dbB.getDocument(idA))?.document.title).toBe('Tema A');

    // Restaurar Backup completo en instancia limpia
    const dbC = new TabsLibraryService(createMemoryTabsBackend());
    const backupRes = await dbC.importFullBackupZip(backupZip);
    expect(backupRes.restoredCount).toBe(1);
    expect(backupRes.customTunings).toEqual([]);
    expect((await dbC.listLibraryEntries()).find((e) => e.id === idA)?.favorite).toBe(true);
    expect((await dbC.getHistory())[0]?.speedPct).toBe(80);
  });

  it('exporta e importa afinaciones propias en el backup completo sin duplicarlas (Spec 019)', async () => {
    const dbA = new TabsLibraryService(createMemoryTabsBackend());
    await dbA.importFileBytes(strToU8(sampleTexA), 'tema-a.alphatex');

    const openC6: TuningDefinition = {
      id: 'custom-open-c6',
      instrument: 'guitar6',
      name: 'Open C6',
      description: '',
      group: 'custom',
      notes: ['C2', 'A2', 'C3', 'G3', 'C4', 'E4'].map(parseSpelledNote),
      requiresDedicatedStrings: false,
    };

    const backupZip = await dbA.exportFullBackupZip({ customTunings: [openC6] });

    const dbClean = new TabsLibraryService(createMemoryTabsBackend());
    const firstRestore = await dbClean.importFullBackupZip(backupZip);
    expect(firstRestore.restoredCount).toBe(1);
    expect(firstRestore.customTunings).toHaveLength(1);
    expect(firstRestore.customTunings[0]!.name).toBe('Open C6');
    expect(firstRestore.customTunings[0]!.notes.map(formatSpelledNote)).toEqual([
      'C2',
      'A2',
      'C3',
      'G3',
      'C4',
      'E4',
    ]);

    // Reimportar sobre una colección que ya tiene Open C6 no genera duplicados
    const mergedFirst = mergeCustomTunings([], firstRestore.customTunings);
    expect(mergedFirst.addedCount).toBe(1);
    const mergedAgain = mergeCustomTunings(mergedFirst.tunings, firstRestore.customTunings);
    expect(mergedAgain.addedCount).toBe(0);
    expect(mergedAgain.skippedDuplicates).toBe(1);
    expect(mergedAgain.tunings).toHaveLength(1);
  });

  it('gestiona revisiones A/B, beat-sync, SoundFont, bucles, clonado y borrado de entradas y setlists (Spec 022 §2.3)', async () => {
    const db = new TabsLibraryService(createMemoryTabsBackend());
    const imp = await db.importFileBytes(strToU8(sampleTexA), 'tema-a.alphatex');
    const idA = imp.entry!.id;
    const loaded = (await db.getDocument(idA))!;

    // Revisiones A/B
    const revs1 = await db.saveRevision(idA, 'Toma 1', loaded.document);
    const revs2 = await db.saveRevision(idA, '', loaded.document);
    expect(revs1).toHaveLength(1);
    expect(revs2).toHaveLength(2);
    expect((await db.listRevisions(idA)).map((r) => r.label)).toContain('Toma 1');
    const afterDelRev = await db.deleteRevision(idA, revs1[0]!.id);
    expect(afterDelRev).toHaveLength(1);

    // Beat-Sync
    expect(await db.getBeatSync(idA)).toBeNull();
    const syncMap = {
      ...createEmptyBeatSyncMap(idA),
      audioFileName: 'pista.wav',
      anchors: [{ barIndex: 0, timeSec: 0.5 }],
    };
    await db.saveBeatSync(syncMap);
    expect(await db.getBeatSync(idA)).toEqual(syncMap);
    expect((await db.listLibraryEntries()).find((e) => e.id === idA)?.hasSyncAudio).toBe(true);

    // SoundFont usuario
    const sfBytes = new Uint8Array([82, 73, 70, 70]);
    await db.saveUserSoundFont('mi-banco.sf2', sfBytes);
    const loadedSf = await db.loadUserSoundFont();
    expect(loadedSf?.name).toBe('mi-banco.sf2');
    expect(Array.from(loadedSf?.bytes ?? [])).toEqual([82, 73, 70, 70]);
    await db.clearUserSoundFont();
    expect(await db.loadUserSoundFont()).toBeNull();

    // Bucles y setlists: borrar bucle y borrar setlist
    await db.saveLoopPreset(idA, { id: 'loop-1', name: 'Intro', startBar: 0, endBar: 0 });
    expect(await db.deleteLoopPreset(idA, 'loop-1')).toEqual([]);
    await db.saveSetlist({ id: 'set-del', name: 'Temporal', items: [], updatedAt: '' });
    const afterDelSet = await db.deleteSetlist('set-del');
    expect(afterDelSet.some((s) => s.id === 'set-del')).toBe(false);

    // Clonar a biblioteca del usuario y borrar entrada
    const cloned = await db.cloneEntryToUserLibrary(idA);
    expect(cloned.id).not.toBe(idA);
    expect(cloned.originKind).toBe('byot');
    await db.deleteEntry(idA);
    expect((await db.listLibraryEntries()).some((e) => e.id === idA)).toBe(false);
    expect((await db.listLibraryEntries()).some((e) => e.id === cloned.id)).toBe(true);
  });

  it('importa paquetes de catálogo .zip, activa/desactiva, clona, valida HTTPS y elimina fuentes sin red real (Spec 022 §2.3)', async () => {
    const db = new TabsLibraryService(createMemoryTabsBackend());
    const examples = getFactoryExamples().slice(0, 2);
    const { zipBytes, manifest } = buildExampleCatalogPackage(examples);

    const record = await db.importCatalogZipPackage(zipBytes);
    expect(record.id).toBe(manifest.catalog.id);
    expect(record.cachedSongIds).toHaveLength(2);
    expect(await db.listCatalogSources()).toHaveLength(1);

    // Las canciones del catálogo habilitado aparecen en listLibraryEntries y se pueden clonar
    const firstCatDocId = catalogDocId(record.id, record.cachedSongIds[0]!);
    expect((await db.listLibraryEntries()).some((e) => e.id === firstCatDocId)).toBe(true);
    const clonedFromCat = await db.cloneEntryToUserLibrary(firstCatDocId);
    expect(clonedFromCat.originKind).toBe('byot');

    // Desactivar catálogo oculta sus temas sin borrar la copia clonada
    await db.toggleCatalogSource(record.id, false);
    expect((await db.listLibraryEntries()).some((e) => e.id === firstCatDocId)).toBe(false);
    expect((await db.listLibraryEntries()).some((e) => e.id === clonedFromCat.id)).toBe(true);

    // Eliminar fuente del catálogo
    await db.deleteCatalogSource(record.id);
    expect(await db.listCatalogSources()).toHaveLength(0);

    // Catálogo remoto por JSON: exige https:// y rechaza http://
    await expect(db.connectRemoteCatalogFromJson('http://inseguro.test/catalog.json', manifest)).rejects.toThrow(
      'https://'
    );
    const remoteManifest = {
      ...manifest,
      catalog: {
        ...manifest.catalog,
        id: 'remoto-test',
        name: 'Remoto Test',
        baseUrl: 'https://ejemplo.org/',
      },
      songs: manifest.songs.map((s, idx) => ({
        ...s,
        scoreUrl: `https://ejemplo.org/tabs/tema-${idx}.alphatex`,
        scoreFormat: 'alphatex' as const,
      })),
    };
    const connected = await db.connectRemoteCatalogFromJson(
      'https://ejemplo.org/catalog.json',
      remoteManifest
    );
    expect(connected.kind).toBe('remote');
    expect((await db.listCatalogSources()).some((s) => s.id === 'remoto-test')).toBe(true);
  });
});
