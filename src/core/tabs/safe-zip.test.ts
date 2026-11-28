// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { unzipWithLimits } from './safe-zip';

describe('Descompresión ZIP con límites (bombas ZIP)', () => {
  // 4 MB de ceros comprimen a unos pocos KB: el caso típico de una bomba ZIP.
  const bomb = zipSync({ 'a.bin': new Uint8Array(4 * 1024 * 1024), 'b.txt': new Uint8Array(10) });

  it('descomprime paquetes dentro de los límites', () => {
    const files = unzipWithLimits(bomb);
    expect(Object.keys(files).sort()).toEqual(['a.bin', 'b.txt']);
    expect(files['a.bin']!.byteLength).toBe(4 * 1024 * 1024);
  });

  it('rechaza antes de extraer si lo descomprimido o la cantidad de archivos superan el tope', () => {
    expect(bomb.byteLength).toBeLessThan(64 * 1024);
    expect(() => unzipWithLimits(bomb, { maxBytes: 1024 * 1024 })).toThrow(/descomprimido/);
    expect(() => unzipWithLimits(bomb, { maxEntries: 1 })).toThrow(/archivos/);
  });
});
