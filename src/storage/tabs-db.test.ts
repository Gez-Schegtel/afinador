// SPDX-License-Identifier: GPL-3.0-or-later
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_PRACTICE_LOG, addSpan } from '../core/practice/practice-log';
import { mergeCustomTunings } from '../core/music/custom-tunings';
import { formatSpelledNote, parseSpelledNote } from '../core/music/spelling';
import type { TuningDefinition } from '../core/music/tunings';
import { createEmptyBeatSyncMap } from '../core/tabs/beat-sync';
import { buildExampleCatalogPackage } from '../core/tabs/catalog-export';
import { getFactoryExamples } from '../core/tabs/factory-examples';
import { createEmptyScoreDocument } from '../core/tabs/model';
import {
  BACKUP_PRE_PREFIX,
  META_MIGRATION_STATE,
  StorageQuotaError,
  TabsLibraryService,
  catalogDocId,
  checkCatalogQuotaWarning,
  countUserOwnedEntries,
  createMemoryTabsBackend,
  dismissBackupReminder,
  ensurePersistentStorage,
  estimateCatalogDownloadBytes,
  formatStorageUsageText,
  loadBackupReminderMeta,
  recordBackupExported,
  recordSuccessfulDbBoot,
  resetPersistentStorageSessionForTests,
  runIdbUpgradeMigrations,
  runMigrationsInOrder,
  shouldShowBackupReminder,
  storageStatus,
  type DbMigrationStep,
  type TabIndexEntry,
  type TabPayloadRecord,
} from './tabs-db';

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

  it('lleva las progresiones guardadas en el backup y acepta backups sin ese campo (Spec 036)', async () => {
    const dbA = new TabsLibraryService(createMemoryTabsBackend());
    await dbA.importFileBytes(strToU8(sampleTexA), 'tema-a.alphatex');
    const blues = {
      id: 'prog-1',
      name: 'Blues en A',
      savedAt: '2026-12-09T10:00:00.000Z',
      tonic: 'A',
      mode: 'major' as const,
      chips: [
        { symbol: 'A7', bars: 4 as const },
        { symbol: 'D7', bars: 2 as const },
      ],
    };
    const withProgressions = await dbA.exportFullBackupZip({ progressions: [blues] });
    const restored = await new TabsLibraryService(createMemoryTabsBackend()).importFullBackupZip(
      withProgressions
    );
    expect(restored.progressions).toEqual([blues]);

    const withoutProgressions = await dbA.exportFullBackupZip();
    const old = await new TabsLibraryService(createMemoryTabsBackend()).importFullBackupZip(
      withoutProgressions
    );
    expect(old.progressions).toEqual([]);
    expect(old.restoredCount).toBe(1);
  });

  it('lleva el registro de práctica en el backup y lo une sin duplicar minutos (Spec 037)', async () => {
    const t = new Date(2026, 11, 9, 10).getTime();
    const dbA = new TabsLibraryService(createMemoryTabsBackend());
    await dbA.savePracticeLog(addSpan(EMPTY_PRACTICE_LOG, 'metronome', t, t + 600_000));
    const zip = await dbA.exportFullBackupZip();

    const dbB = new TabsLibraryService(createMemoryTabsBackend());
    await dbB.savePracticeLog(addSpan(EMPTY_PRACTICE_LOG, 'tabs', t - 86_400_000, t - 86_000_000));
    await dbB.importFullBackupZip(zip);
    await dbB.importFullBackupZip(zip);
    const merged = await dbB.loadPracticeLog();
    expect(merged.days['2026-12-09']!.seconds.metronome).toBe(600);
    expect(merged.days['2026-12-08']!.seconds.tabs).toBe(400);

    // Un backup sin registro (versiones anteriores) no toca el guardado.
    const empty = await new TabsLibraryService(createMemoryTabsBackend()).exportFullBackupZip();
    await dbB.importFullBackupZip(empty);
    expect(await dbB.loadPracticeLog()).toEqual(merged);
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

function createMemoryKeyValueStore(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('Datos seguros, cuota, persistencia y migraciones (Spec 023 §5)', () => {
  it('atrapa QuotaExceededError con el título y no deja registros a medias en índices ni payloads', async () => {
    const quotaBackend = createMemoryTabsBackend({ maxBytes: 1200 });
    const db = new TabsLibraryService(quotaBackend);

    const bigDoc = createEmptyScoreDocument({
      id: 'big-score-01',
      title: 'Sinfonía Pesada',
      origin: { kind: 'byot', importedAt: '2026-12-01T00:00:00.000Z' },
    });

    await expect(db.saveDocument(bigDoc)).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof StorageQuotaError &&
        err.message.includes('No hay espacio suficiente para guardar "Sinfonía Pesada"') &&
        err.message.includes('Liberá espacio borrando partituras o catálogos descargados.')
    );

    expect(await quotaBackend.get('indices', bigDoc.id)).toBeUndefined();
    expect(await quotaBackend.get('payloads', bigDoc.id)).toBeUndefined();
  });

  it('un lote parcial conserva las partituras que entraron y lista exactamente la que excedió cuota', async () => {
    const tex1 = `\n\\title "Tema Uno"\n\\artist "Art A"\n\\tempo (110)\n.\n0.6.4 2.5.4 |\n`;
    const tex2 = `\n\\title "Tema Dos"\n\\artist "Art B"\n\\tempo (115)\n.\n0.6.4 3.5.4 |\n`;
    const tex3 = `\n\\title "Tema Tres Largo"\n\\artist "Art C"\n\\tempo (120)\n.\n0.6.4 2.5.4 3.4.4 5.3.4 |\n`;

    // Calcular dinámicamente el espacio ocupado por 2 temas para cortar justo antes del 3º
    const measureBackend = createMemoryTabsBackend();
    const measureDb = new TabsLibraryService(measureBackend);
    await measureDb.importFileBytes(new TextEncoder().encode(tex1), 'uno.alphatex');
    await measureDb.importFileBytes(new TextEncoder().encode(tex2), 'dos.alphatex');
    const twoIndices = await measureBackend.getAll<TabIndexEntry>('indices');
    const twoPayloads = await measureBackend.getAll<TabPayloadRecord>('payloads');
    const approxTwoBytes =
      JSON.stringify(twoIndices).length + JSON.stringify(twoPayloads).length + 600;

    const limitedBackend = createMemoryTabsBackend({ maxBytes: approxTwoBytes });
    const db = new TabsLibraryService(limitedBackend);
    const summary = await db.importBatchOrZip([
      { name: 'uno.alphatex', bytes: new TextEncoder().encode(tex1) },
      { name: 'dos.alphatex', bytes: new TextEncoder().encode(tex2) },
      { name: 'tres.alphatex', bytes: new TextEncoder().encode(tex3) },
    ]);

    expect(summary.imported.map((e) => e.title)).toEqual(['Tema Uno', 'Tema Dos']);
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]?.fileName).toBe('tres.alphatex');
    expect(summary.errors[0]?.message).toContain('No hay espacio suficiente para guardar "Tema Tres Largo"');

    const storedIndices = await limitedBackend.getAll<TabIndexEntry>('indices');
    const storedPayloads = await limitedBackend.getAll<TabPayloadRecord>('payloads');
    expect(storedIndices).toHaveLength(2);
    expect(storedPayloads).toHaveLength(2);
    expect(storedIndices.some((e) => e.title === 'Tema Tres Largo')).toBe(false);
  });

  it('la migración v1 → v2 conserva todas las partituras, guarda backup_pre_v1 y lo limpia tras 3 arranques', async () => {
    const backend = createMemoryTabsBackend();
    const db = new TabsLibraryService(backend);

    const docA = createEmptyScoreDocument({
      id: 'mig-a',
      title: 'Preludio Uno',
      origin: { kind: 'byot', importedAt: '2026-12-01T00:00:00.000Z' },
    });
    const docB = createEmptyScoreDocument({
      id: 'mig-b',
      title: 'Preludio Dos',
      origin: { kind: 'studio', importedAt: '2026-12-01T00:00:00.000Z' },
    });
    await db.saveDocument(docA);
    await db.saveDocument(docB);

    const testMigration: DbMigrationStep = {
      fromVersion: 1,
      toVersion: 2,
      description: 'Agrega etiqueta v2 conservando todas las partituras',
      migrate: ({ indices }) => {
        for (const [key, value] of indices) {
          const entry = value as TabIndexEntry;
          indices.set(key, {
            ...entry,
            tags: [...entry.tags, 'migrado-v2'],
          });
        }
      },
    };

    const indicesEntries = await backend.getAllEntries!<TabIndexEntry>('indices');
    const payloadsEntries = await backend.getAllEntries!<TabPayloadRecord>('payloads');
    const metaEntries = await backend.getAllEntries!('meta');

    const ctx = {
      indices: new Map<string, unknown>(indicesEntries.map((e) => [e.key, e.value])),
      payloads: new Map<string, unknown>(payloadsEntries.map((e) => [e.key, e.value])),
      meta: new Map<string, unknown>(metaEntries.map((e) => [e.key, e.value])),
    };

    const applied = runMigrationsInOrder(ctx, 1, 2, [testMigration]);
    expect(applied).toEqual([1]);

    // Guardar el estado migrado en el backend
    for (const [k, v] of ctx.indices) await backend.put('indices', k, v);
    for (const [k, v] of ctx.payloads) await backend.put('payloads', k, v);
    for (const [k, v] of ctx.meta) await backend.put('meta', k, v);

    // Todas las partituras e índices se conservan íntegros tras migrar a v2
    const afterEntries = (await db.listLibraryEntries()).filter((e) => e.originKind !== 'factory');
    expect(afterEntries.map((e) => e.id).sort()).toEqual(['mig-a', 'mig-b']);
    expect(afterEntries.every((e) => e.tags.includes('migrado-v2'))).toBe(true);
    expect((await db.getDocument('mig-a'))?.document.title).toBe('Preludio Uno');
    expect((await db.getDocument('mig-b'))?.document.title).toBe('Preludio Dos');

    // Existe la copia automática backup_pre_v1 en meta y se borra recién al 3er arranque exitoso
    const preBackup = await backend.get(`${'backup_pre_v'}1` === BACKUP_PRE_PREFIX + '1' ? 'meta' : 'meta', `${BACKUP_PRE_PREFIX}1`);
    expect(preBackup).toBeDefined();

    await recordSuccessfulDbBoot(backend);
    expect(await backend.get('meta', `${BACKUP_PRE_PREFIX}1`)).toBeDefined();

    await recordSuccessfulDbBoot(backend);
    expect(await backend.get('meta', `${BACKUP_PRE_PREFIX}1`)).toBeDefined();

    await recordSuccessfulDbBoot(backend);
    expect(await backend.get('meta', `${BACKUP_PRE_PREFIX}1`)).toBeUndefined();
    const migState = await backend.get<{ backups: readonly unknown[] }>('meta', META_MIGRATION_STATE);
    expect(migState?.backups).toEqual([]);

    // También ejercita runIdbUpgradeMigrations creando los object stores iniciales
    const createdStores: string[] = [];
    const fakeDb = {
      objectStoreNames: { contains: (name: string) => createdStores.includes(name) },
      createObjectStore: (name: string) => {
        createdStores.push(name);
      },
    } as unknown as IDBDatabase;
    runIdbUpgradeMigrations(fakeDb, null, 0, 1, []);
    expect(createdStores).toEqual(['indices', 'payloads', 'meta']);
  });

  it('gestiona almacenamiento persistente, cuota estimada de catálogos y recordatorio de backup', async () => {
    resetPersistentStorageSessionForTests();
    const persistMock = vi.fn().mockResolvedValue(false);
    const persistedMock = vi.fn().mockResolvedValue(false);
    const estimateMock = vi
      .fn()
      .mockResolvedValue({ usage: Math.round(12.4 * 1024 * 1024), quota: Math.round(1.2 * 1024 * 1024 * 1024) });
    const fakeStorageManager = {
      persist: persistMock,
      persisted: persistedMock,
      estimate: estimateMock,
    };

    // Si rechaza una vez, no vuelve a pedir en la misma sesión
    expect(await ensurePersistentStorage({ storageManager: fakeStorageManager, isNative: false })).toBe(
      false
    );
    expect(await ensurePersistentStorage({ storageManager: fakeStorageManager, isNative: false })).toBe(
      false
    );
    expect(persistMock).toHaveBeenCalledTimes(1);

    // En APK (Capacitor) nunca pide persist() e informa isNative
    expect(await ensurePersistentStorage({ storageManager: fakeStorageManager, isNative: true })).toBe(
      true
    );
    expect(persistMock).toHaveBeenCalledTimes(1);

    const status = await storageStatus({ storageManager: fakeStorageManager, isNative: false });
    expect(status.persisted).toBe(false);
    expect(formatStorageUsageText(status)).toBe('Usás 12,4 MB de 1,2 GB disponibles');

    // Recordatorio de backup: 10+ partituras propias, no persistente, >30 días sin backup
    const memStorage = createMemoryKeyValueStore();
    const ownEntries = Array.from({ length: 10 }, (_, i) => ({
      id: `user-${i}`,
      originKind: i % 2 === 0 ? ('byot' as const) : ('studio' as const),
    }));
    const factoryEntries = Array.from({ length: 26 }, (_, i) => ({
      id: `fac-${i}`,
      originKind: 'factory' as const,
    }));
    expect(countUserOwnedEntries([...ownEntries, ...factoryEntries])).toBe(10);

    const nowMs = Date.parse('2026-12-03T00:00:00.000Z');
    expect(
      shouldShowBackupReminder({
        status,
        ownScoreCount: 10,
        meta: loadBackupReminderMeta(memStorage),
        nowMs,
      })
    ).toBe(true);

    // Descartar por 30 días oculta el aviso hasta pasados los 30 días
    dismissBackupReminder(nowMs, memStorage);
    expect(
      shouldShowBackupReminder({
        status,
        ownScoreCount: 10,
        meta: loadBackupReminderMeta(memStorage),
        nowMs: nowMs + 10 * 24 * 60 * 60 * 1000,
      })
    ).toBe(false);
    expect(
      shouldShowBackupReminder({
        status,
        ownScoreCount: 10,
        meta: loadBackupReminderMeta(memStorage),
        nowMs: nowMs + 31 * 24 * 60 * 60 * 1000,
      })
    ).toBe(true);

    // Exportar backup reinicia el plazo de 30 días
    recordBackupExported(nowMs + 31 * 24 * 60 * 60 * 1000, memStorage);
    expect(
      shouldShowBackupReminder({
        status,
        ownScoreCount: 10,
        meta: loadBackupReminderMeta(memStorage),
        nowMs: nowMs + 32 * 24 * 60 * 60 * 1000,
      })
    ).toBe(false);

    // Estimación de descarga de catálogo (200 KB por defecto o sizeBytes declarado) y umbral 80 %
    const estimated = estimateCatalogDownloadBytes(
      [
        { id: 's1', sizeBytes: 500_000 },
        { id: 's2' },
        { id: 's3' },
      ],
      ['s1']
    );
    expect(estimated).toBe(400 * 1024);
    const tightQuota = checkCatalogQuotaWarning(estimated, {
      persisted: false,
      usage: 500_000,
      quota: 950_000,
      isNative: false,
      supported: true,
    });
    expect(tightQuota.warns).toBe(true);
    expect(tightQuota.message).toContain('80 %');
  });
});

