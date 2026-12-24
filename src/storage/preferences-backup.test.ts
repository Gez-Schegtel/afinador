// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  LOCAL_ONLY_KEYS,
  PORTABLE_PREFERENCE_KEYS,
  applyPreferences,
  preferencesDiffer,
  readPreferences,
  sanitizePreferences,
} from './preferences-backup';

beforeEach(() => localStorage.clear());

describe('ajustes en el backup (auditoría Q11)', () => {
  it('toda clave que guarda la app está en una de las dos listas', () => {
    const found = new Set<string>();
    for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
      if (file.endsWith('preferences-backup.ts')) continue;
      const source = readFileSync(join('src', file), 'utf8');
      for (const m of source.matchAll(/KEY\w*\s*=\s*'((?:afinador|endurend)_\w+)'/g)) found.add(m[1]!);
      for (const m of source.matchAll(/STORAGE_\w+\s*=\s*'((?:afinador|endurend)_\w+)'/g)) found.add(m[1]!);
    }
    const known = [...PORTABLE_PREFERENCE_KEYS, ...Object.keys(LOCAL_ONLY_KEYS)];
    expect([...found].sort()).toEqual([...known].sort());
  });

  it('lee solo los ajustes, no lo que es de este dispositivo', () => {
    localStorage.setItem('afinador_a4_hz', '442');
    localStorage.setItem('endurend_backup_reminder_v1', '{}');
    localStorage.setItem('ajena', 'x');
    expect(readPreferences()).toEqual({ afinador_a4_hz: '442' });
  });

  it('descarta claves desconocidas, valores que no son texto y los desmedidos', () => {
    expect(
      sanitizePreferences({
        afinador_a4_hz: '441',
        afinador_mode: 3,
        endurend_scale_gym: 'x'.repeat(20_001),
        endurend_practice_tracking: '0',
        ajena: 'x',
      })
    ).toEqual({ afinador_a4_hz: '441' });
    for (const raw of [null, undefined, 'x', 3, ['a']]) expect(sanitizePreferences(raw)).toEqual({});
  });

  it('aplicar reemplaza los que trae y no borra los demás', () => {
    localStorage.setItem('afinador_a4_hz', '440');
    localStorage.setItem('afinador_mode', 'manual');
    const incoming = { afinador_a4_hz: '442', ajena: 'x' };
    expect(preferencesDiffer(incoming)).toBe(true);
    applyPreferences(incoming);
    expect(localStorage.getItem('afinador_a4_hz')).toBe('442');
    expect(localStorage.getItem('afinador_mode')).toBe('manual');
    expect(localStorage.getItem('ajena')).toBeNull();
    expect(preferencesDiffer({ afinador_a4_hz: '442' })).toBe(false);
  });
});
