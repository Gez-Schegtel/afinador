// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Migraciones versionadas de `endurend_tabs_db` con respaldo previo (`backup_pre_vN`) y limpieza
 * automática tras 3 arranques exitosos (Spec 023 §2.4).
 */

import type { TabsKVBackend, TabsStoreName } from './kv-backend';

export const BACKUP_PRE_PREFIX = 'backup_pre_v';
export const MIGRATION_BACKUP_BOOT_TTL = 3;
export const META_MIGRATION_STATE = 'migration_state';

const BASE_STORES: readonly TabsStoreName[] = ['indices', 'payloads', 'meta'];

export interface MigrationStoreContext {
  readonly indices: Map<string, unknown>;
  readonly payloads: Map<string, unknown>;
  readonly meta: Map<string, unknown>;
}

export interface MigrationSnapshot {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly createdAt: string;
  readonly stores: {
    readonly indices: ReadonlyArray<readonly [string, unknown]>;
    readonly payloads: ReadonlyArray<readonly [string, unknown]>;
    readonly meta: ReadonlyArray<readonly [string, unknown]>;
  };
}

export interface MigrationStateEntry {
  readonly key: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly createdAt: string;
  readonly successfulBoots: number;
}

export interface MigrationStateRecord {
  readonly backups: readonly MigrationStateEntry[];
}

export interface DbMigrationStep {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly description: string;
  readonly migrate: (ctx: MigrationStoreContext) => void;
}

/**
 * Registro ordenado de migraciones de esquema. Cada nueva versión `N -> N + 1` sube `DB_VERSION`
 * y agrega su función pura `migrate_N_to_N+1` aquí.
 */
export const DB_MIGRATIONS: readonly DbMigrationStep[] = [];

function snapshotMaps(ctx: MigrationStoreContext): {
  indices: Map<string, unknown>;
  payloads: Map<string, unknown>;
  meta: Map<string, unknown>;
} {
  const cloneEntries = (m: Map<string, unknown>, excludeBackups = false) => {
    const out = new Map<string, unknown>();
    for (const [k, v] of m) {
      if (excludeBackups && (k.startsWith(BACKUP_PRE_PREFIX) || k === META_MIGRATION_STATE)) {
        continue;
      }
      out.set(k, structuredClone(v));
    }
    return out;
  };
  return {
    indices: cloneEntries(ctx.indices),
    payloads: cloneEntries(ctx.payloads),
    meta: cloneEntries(ctx.meta, true),
  };
}

function replaceMapContents(target: Map<string, unknown>, next: Map<string, unknown>): void {
  target.clear();
  for (const [k, v] of next) {
    target.set(k, v);
  }
}

/**
 * Ejecuta secuencialmente todas las migraciones registradas entre `oldVersion` y `newVersion`,
 * guardando `backup_pre_vN` en `ctx.meta` antes de cada salto y restaurando el estado previo
 * si algún paso falla.
 */
export function runMigrationsInOrder(
  ctx: MigrationStoreContext,
  oldVersion: number,
  newVersion: number,
  registry: readonly DbMigrationStep[] = DB_MIGRATIONS
): number[] {
  if (oldVersion <= 0 || newVersion <= oldVersion) return [];

  const applied: number[] = [];
  for (let v = oldVersion; v < newVersion; v++) {
    const step = registry.find((m) => m.fromVersion === v && m.toVersion === v + 1);
    if (!step) continue;

    const preRollback = {
      indices: new Map(
        Array.from(ctx.indices.entries()).map(([k, val]) => [k, structuredClone(val)])
      ),
      payloads: new Map(
        Array.from(ctx.payloads.entries()).map(([k, val]) => [k, structuredClone(val)])
      ),
      meta: new Map(Array.from(ctx.meta.entries()).map(([k, val]) => [k, structuredClone(val)])),
    };
    const dataSnap = snapshotMaps(ctx);
    const createdAt = new Date().toISOString();
    const backupKey = `${BACKUP_PRE_PREFIX}${v}`;

    const snapshot: MigrationSnapshot = {
      fromVersion: v,
      toVersion: v + 1,
      createdAt,
      stores: {
        indices: [...dataSnap.indices.entries()],
        payloads: [...dataSnap.payloads.entries()],
        meta: [...dataSnap.meta.entries()],
      },
    };

    try {
      step.migrate(ctx);
      ctx.meta.set(backupKey, snapshot);
      const rawState = ctx.meta.get(META_MIGRATION_STATE) as MigrationStateRecord | undefined;
      const prevBackups = (rawState?.backups ?? []).filter((b) => b.key !== backupKey);
      ctx.meta.set(META_MIGRATION_STATE, {
        backups: [
          ...prevBackups,
          {
            key: backupKey,
            fromVersion: v,
            toVersion: v + 1,
            createdAt,
            successfulBoots: 0,
          },
        ],
      } satisfies MigrationStateRecord);
      applied.push(v);
    } catch (err) {
      replaceMapContents(ctx.indices, preRollback.indices);
      replaceMapContents(ctx.payloads, preRollback.payloads);
      replaceMapContents(ctx.meta, preRollback.meta);
      throw err;
    }
  }
  return applied;
}

function readStoreIntoMap(
  tx: IDBTransaction,
  storeName: TabsStoreName,
  onDone: (map: Map<string, unknown>) => void
): void {
  const store = tx.objectStore(storeName);
  const keysReq = store.getAllKeys();
  keysReq.onsuccess = () => {
    const keys = keysReq.result ?? [];
    const valsReq = store.getAll();
    valsReq.onsuccess = () => {
      const vals = valsReq.result ?? [];
      const map = new Map<string, unknown>();
      for (let i = 0; i < keys.length; i++) {
        map.set(String(keys[i]), vals[i]);
      }
      onDone(map);
    };
  };
}

function writeDiffToStore(
  tx: IDBTransaction,
  storeName: TabsStoreName,
  before: Map<string, unknown>,
  after: Map<string, unknown>
): void {
  const store = tx.objectStore(storeName);
  for (const key of before.keys()) {
    if (!after.has(key)) store.delete(key);
  }
  for (const [key, val] of after) {
    store.put(val, key);
  }
}

/**
 * Ejecuta creación de object stores iniciales y cualquier migración `onupgradeneeded`
 * encadenando solicitudes IDB sin usar `await` (para no confirmar prematuramente la transacción).
 */
export function runIdbUpgradeMigrations(
  db: IDBDatabase,
  tx: IDBTransaction | null,
  oldVersion: number,
  newVersion: number,
  registry: readonly DbMigrationStep[] = DB_MIGRATIONS
): void {
  for (const storeName of BASE_STORES) {
    if (!db.objectStoreNames.contains(storeName)) {
      db.createObjectStore(storeName);
    }
  }

  if (!tx || oldVersion <= 0 || newVersion <= oldVersion) return;
  const hasSteps = registry.some(
    (s) => s.fromVersion >= oldVersion && s.fromVersion < newVersion && s.toVersion === s.fromVersion + 1
  );
  if (!hasSteps) return;

  readStoreIntoMap(tx, 'indices', (indices) => {
    readStoreIntoMap(tx, 'payloads', (payloads) => {
      readStoreIntoMap(tx, 'meta', (meta) => {
        const ctx: MigrationStoreContext = {
          indices: new Map(indices),
          payloads: new Map(payloads),
          meta: new Map(meta),
        };
        const applied = runMigrationsInOrder(ctx, oldVersion, newVersion, registry);
        if (applied.length === 0) return;
        writeDiffToStore(tx, 'indices', indices, ctx.indices);
        writeDiffToStore(tx, 'payloads', payloads, ctx.payloads);
        writeDiffToStore(tx, 'meta', meta, ctx.meta);
      });
    });
  });
}

/**
 * Registra un arranque exitoso tras abrir la base y elimina copias `backup_pre_vN`
 * que ya cumplieron `MIGRATION_BACKUP_BOOT_TTL` (3) arranques sanos.
 */
export async function recordSuccessfulDbBoot(backend: TabsKVBackend): Promise<void> {
  const state = (await backend.get<MigrationStateRecord>('meta', META_MIGRATION_STATE)) ?? {
    backups: [],
  };

  let knownBackups = [...state.backups];
  if (knownBackups.length === 0 && backend.getAllEntries) {
    const metaEntries = await backend.getAllEntries('meta');
    for (const entry of metaEntries) {
      if (entry.key.startsWith(BACKUP_PRE_PREFIX)) {
        const snap = entry.value as Partial<MigrationSnapshot>;
        knownBackups.push({
          key: entry.key,
          fromVersion: snap.fromVersion ?? 1,
          toVersion: snap.toVersion ?? 2,
          createdAt: snap.createdAt ?? new Date().toISOString(),
          successfulBoots: 0,
        });
      }
    }
  }

  if (knownBackups.length === 0) return;

  const remaining: MigrationStateEntry[] = [];
  for (const item of knownBackups) {
    const nextBoots = item.successfulBoots + 1;
    if (nextBoots >= MIGRATION_BACKUP_BOOT_TTL) {
      await backend.delete('meta', item.key);
    } else {
      remaining.push({ ...item, successfulBoots: nextBoots });
    }
  }

  await backend.put('meta', META_MIGRATION_STATE, {
    backups: remaining,
  } satisfies MigrationStateRecord);
}
