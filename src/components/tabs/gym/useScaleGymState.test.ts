// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DEFAULT_GYM_STATE, applyScaleGymParams } from './useScaleGymState';

describe('applyScaleGymParams (Spec 035 §2.3: abrir el Gimnasio en una tonalidad)', () => {
  it('elige la tónica y la escala de la ruta y vuelve a la primera posición', () => {
    const start = { ...DEFAULT_GYM_STATE, position: 4 };
    const next = applyScaleGymParams(start, { root: 'A', scaleId: 'aeolian' });
    expect(next.rootPc).toBe(9);
    expect(next.scaleId).toBe('aeolian');
    expect(next.category).toBe('diatonic');
    expect(next.position).toBe(1);
  });

  it('acepta alteraciones escritas con símbolo o con letra', () => {
    expect(applyScaleGymParams(DEFAULT_GYM_STATE, { root: 'E♭', scaleId: 'ionian' }).rootPc).toBe(3);
    expect(applyScaleGymParams(DEFAULT_GYM_STATE, { root: 'F#' }).rootPc).toBe(6);
  });

  it('ignora una tónica o una escala que no existen', () => {
    expect(applyScaleGymParams(DEFAULT_GYM_STATE, { root: 'H', scaleId: 'nada' })).toBe(DEFAULT_GYM_STATE);
    expect(applyScaleGymParams(DEFAULT_GYM_STATE, undefined)).toBe(DEFAULT_GYM_STATE);
  });

  it('cambia a un sistema de digitación disponible para la escala nueva', () => {
    const nps = { ...DEFAULT_GYM_STATE, system: '3nps' as const, scaleId: 'aeolian' };
    expect(applyScaleGymParams(nps, { scaleId: 'arp-maj' }).system).toBe('caged');
    expect(applyScaleGymParams(nps, { scaleId: 'dorian' }).system).toBe('3nps');
  });
});
