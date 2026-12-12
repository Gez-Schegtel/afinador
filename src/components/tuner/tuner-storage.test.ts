// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_MANUAL_MODE_KEY, STORAGE_MODE_KEY, loadInitialTunerMode } from './tuner-storage';

afterEach(() => localStorage.clear());

describe('Modo del afinador guardado (Spec 044 §2.5)', () => {
  it('sin nada guardado arranca en Cuerdas', () => {
    expect(loadInitialTunerMode()).toBe('strings');
  });

  it('migra la clave vieja: Manual sigue en Manual y el Automático de antes pasa a Cuerdas', () => {
    localStorage.setItem(STORAGE_MANUAL_MODE_KEY, '1');
    expect(loadInitialTunerMode()).toBe('manual');
    localStorage.setItem(STORAGE_MANUAL_MODE_KEY, '0');
    expect(loadInitialTunerMode()).toBe('strings');
  });

  it('la clave nueva manda y un valor inválido se ignora', () => {
    localStorage.setItem(STORAGE_MANUAL_MODE_KEY, '1');
    localStorage.setItem(STORAGE_MODE_KEY, 'chromatic');
    expect(loadInitialTunerMode()).toBe('chromatic');
    localStorage.setItem(STORAGE_MODE_KEY, 'otro');
    expect(loadInitialTunerMode()).toBe('manual');
  });
});
