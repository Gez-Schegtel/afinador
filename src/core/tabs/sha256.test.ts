// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { strToU8 } from 'fflate';
import { sha256Hex } from './sha256';

describe('SHA-256 en JS puro (huella de duplicados sin crypto.subtle)', () => {
  it('coincide con los vectores de FIPS 180-4', () => {
    expect(sha256Hex(new Uint8Array(0))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(sha256Hex(strToU8('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(sha256Hex(strToU8('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'
    );
  });

  it('coincide con el SHA-256 nativo en tamaños que cruzan los bloques de 64 bytes', async () => {
    for (const len of [55, 56, 63, 64, 65, 1000, 70_000]) {
      const bytes = Uint8Array.from({ length: len }, (_, i) => (i * 31 + 7) & 0xff);
      const native = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
      const hex = Array.from(native, (b) => b.toString(16).padStart(2, '0')).join('');
      expect(sha256Hex(bytes), `${len}`).toBe(hex);
    }
  });
});
