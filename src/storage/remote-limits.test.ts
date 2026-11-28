// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { readResponseWithLimit } from './tabs-db';

describe('Descargas de catálogos con tope de tamaño', () => {
  it('lee respuestas chicas completas', async () => {
    const bytes = await readResponseWithLimit(new Response('{"ok":true}'), 1024, 'El catálogo');
    expect(new TextDecoder().decode(bytes)).toBe('{"ok":true}');
  });

  it('corta respuestas más grandes que el tope, declaradas o no', async () => {
    const big = new Uint8Array(2048);
    await expect(readResponseWithLimit(new Response(big), 1024, 'El catálogo')).rejects.toThrow(
      /pesa más de/
    );
    const declared = new Response('x', { headers: { 'content-length': '999999999' } });
    await expect(readResponseWithLimit(declared, 1024, 'El catálogo')).rejects.toThrow(/pesa más de/);
  });
});
