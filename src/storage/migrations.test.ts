// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Garantías de las migraciones de la biblioteca (Spec 023 §2.4) que no cubre la prueba de punta a
 * punta de `tabs-db.test.ts`: hoy no hay ninguna migración registrada, así que este código corre por
 * primera vez en el teléfono de cada usuario el día que cambie el esquema. Un error ahí borra
 * partituras propias, por eso se prueba ya: vuelta atrás si un paso falla, cadena de varios pasos y
 * el camino real de IndexedDB (leer, migrar y escribir solo las diferencias, con borrados).
 */
import { describe, expect, it } from 'vitest';
import { createMemoryTabsBackend, type TabsStoreName } from './kv-backend';
import {
  BACKUP_PRE_PREFIX,
  META_MIGRATION_STATE,
  recordSuccessfulDbBoot,
  runIdbUpgradeMigrations,
  runMigrationsInOrder,
  type DbMigrationStep,
  type MigrationSnapshot,
  type MigrationStateRecord,
} from './migrations';

function context() {
  return {
    indices: new Map<string, unknown>([['doc-1', { title: 'Mía', tags: [] }]]),
    payloads: new Map<string, unknown>([['doc-1', { bytes: [1, 2, 3] }]]),
    meta: new Map<string, unknown>([['ajuste', 'x']]),
  };
}

const addTag = (from: number, tag: string): DbMigrationStep => ({
  fromVersion: from,
  toVersion: from + 1,
  description: tag,
  migrate: ({ indices }) => {
    for (const [k, v] of indices) {
      const entry = v as { tags: string[] };
      indices.set(k, { ...entry, tags: [...entry.tags, tag] });
    }
  },
});

describe('runMigrationsInOrder', () => {
  it('si un paso falla, deja los datos exactamente como estaban y propaga el error', () => {
    const ctx = context();
    const before = structuredClone({
      indices: [...ctx.indices],
      payloads: [...ctx.payloads],
      meta: [...ctx.meta],
    });
    const broken: DbMigrationStep = {
      fromVersion: 2,
      toVersion: 3,
      description: 'rompe a mitad de camino',
      migrate: ({ indices, payloads }) => {
        indices.delete('doc-1');
        payloads.set('basura', 1);
        throw new Error('falla v2 → v3');
      },
    };

    expect(() => runMigrationsInOrder(ctx, 1, 3, [addTag(1, 'v2'), broken])).toThrow('falla v2 → v3');
    // Vuelve al estado previo al paso que falló (el de v1 → v2 ya aplicado se conserva con su copia).
    expect(ctx.indices.get('doc-1')).toEqual({ title: 'Mía', tags: ['v2'] });
    expect(ctx.payloads.has('basura')).toBe(false);
    expect(ctx.payloads.get('doc-1')).toEqual(before.payloads[0]![1]);
    expect(ctx.meta.has(`${BACKUP_PRE_PREFIX}2`)).toBe(false);
    expect(ctx.meta.has(`${BACKUP_PRE_PREFIX}1`)).toBe(true);
  });

  it('encadena varios pasos con una copia por paso y la copia no incluye copias anteriores', () => {
    const ctx = context();
    const applied = runMigrationsInOrder(ctx, 1, 3, [addTag(2, 'v3'), addTag(1, 'v2')]);
    expect(applied).toEqual([1, 2]);
    expect(ctx.indices.get('doc-1')).toEqual({ title: 'Mía', tags: ['v2', 'v3'] });

    const second = ctx.meta.get(`${BACKUP_PRE_PREFIX}2`) as MigrationSnapshot;
    expect(second.stores.indices).toEqual([['doc-1', { title: 'Mía', tags: ['v2'] }]]);
    expect(second.stores.meta.map(([k]) => k)).toEqual(['ajuste']);
    const state = ctx.meta.get(META_MIGRATION_STATE) as MigrationStateRecord;
    expect(state.backups.map((b) => b.key)).toEqual([`${BACKUP_PRE_PREFIX}1`, `${BACKUP_PRE_PREFIX}2`]);
  });

  it('no hace nada en una base nueva, sin subir de versión o sin paso registrado', () => {
    const ctx = context();
    expect(runMigrationsInOrder(ctx, 0, 2, [addTag(1, 'v2')])).toEqual([]);
    expect(runMigrationsInOrder(ctx, 2, 2, [addTag(1, 'v2')])).toEqual([]);
    expect(runMigrationsInOrder(ctx, 1, 2, [addTag(5, 'otro')])).toEqual([]);
    expect(ctx.indices.get('doc-1')).toEqual({ title: 'Mía', tags: [] });
  });
});

/** IndexedDB mínima: `getAllKeys`/`getAll` responden después, como la real; `put`/`delete` se anotan. */
function fakeIdb(initial: Record<TabsStoreName, Map<string, unknown>>) {
  const writes: string[] = [];
  const request = <T,>(result: () => T) => {
    const req: { result?: T; onsuccess: (() => void) | null } = { onsuccess: null };
    queueMicrotask(() => {
      req.result = result();
      req.onsuccess?.();
    });
    return req;
  };
  const tx = {
    objectStore: (name: TabsStoreName) => ({
      getAllKeys: () => request(() => [...initial[name].keys()]),
      getAll: () => request(() => [...initial[name].values()]),
      put: (value: unknown, key: string) => {
        writes.push(`put ${name}/${key}`);
        initial[name].set(key, value);
      },
      delete: (key: string) => {
        writes.push(`delete ${name}/${key}`);
        initial[name].delete(key);
      },
    }),
  } as unknown as IDBTransaction;
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => undefined,
  } as unknown as IDBDatabase;
  return { db, tx, writes, stores: initial };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('runIdbUpgradeMigrations', () => {
  it('lee las tres tiendas, migra y escribe los cambios, también los borrados', async () => {
    const idb = fakeIdb({
      indices: new Map<string, unknown>([
        ['doc-1', { title: 'Mía', tags: [] }],
        ['viejo', { title: 'Obsoleto', tags: [] }],
      ]),
      payloads: new Map<string, unknown>([['doc-1', { bytes: [1] }]]),
      meta: new Map<string, unknown>(),
    });
    const dropOld: DbMigrationStep = {
      fromVersion: 1,
      toVersion: 2,
      description: 'quita un índice obsoleto',
      migrate: ({ indices }) => {
        indices.delete('viejo');
      },
    };

    runIdbUpgradeMigrations(idb.db, idb.tx, 1, 2, [dropOld]);
    await flush();

    expect(idb.writes).toContain('delete indices/viejo');
    expect(idb.stores.indices.has('viejo')).toBe(false);
    expect(idb.stores.indices.get('doc-1')).toEqual({ title: 'Mía', tags: [] });
    expect(idb.stores.payloads.get('doc-1')).toEqual({ bytes: [1] });
    const backup = idb.stores.meta.get(`${BACKUP_PRE_PREFIX}1`) as MigrationSnapshot;
    expect(backup.stores.indices.map(([k]) => k).sort()).toEqual(['doc-1', 'viejo']);
  });

  it('sin pasos para esas versiones no lee ni escribe nada', async () => {
    const idb = fakeIdb({ indices: new Map(), payloads: new Map(), meta: new Map() });
    runIdbUpgradeMigrations(idb.db, idb.tx, 1, 2, [addTag(4, 'otro')]);
    await flush();
    expect(idb.writes).toEqual([]);
  });
});

describe('recordSuccessfulDbBoot', () => {
  it('también limpia copias que quedaron sin registro de estado, al tercer arranque', async () => {
    const backend = createMemoryTabsBackend();
    await backend.put('meta', `${BACKUP_PRE_PREFIX}1`, { fromVersion: 1, toVersion: 2, createdAt: 'x' });

    await recordSuccessfulDbBoot(backend);
    await recordSuccessfulDbBoot(backend);
    expect(await backend.get('meta', `${BACKUP_PRE_PREFIX}1`)).toBeDefined();
    await recordSuccessfulDbBoot(backend);
    expect(await backend.get('meta', `${BACKUP_PRE_PREFIX}1`)).toBeUndefined();
  });

  it('sin copias no escribe nada', async () => {
    const backend = createMemoryTabsBackend();
    await recordSuccessfulDbBoot(backend);
    expect(await backend.get('meta', META_MIGRATION_STATE)).toBeUndefined();
  });
});
