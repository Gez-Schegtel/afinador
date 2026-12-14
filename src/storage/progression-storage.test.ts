// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PROGRESSION_STATE,
  MAX_SAVED_PROGRESSIONS,
  STORAGE_PROGRESSION,
  importSavedProgressions,
  loadProgressionStore,
  mergeSavedProgressions,
  resolveProgressionState,
  sanitizeSavedProgressions,
  saveProgressionStore,
  type SavedProgression,
} from './progression-storage';

const saved = (id: string, name = `P ${id}`): SavedProgression => ({
  id,
  name,
  savedAt: '',
  tonic: 'C',
  mode: 'major',
  chips: [{ symbol: 'C', bars: 1 }],
});

afterEach(() => localStorage.clear());

describe('progression-storage (Spec 036 §2.6)', () => {
  it('por defecto: Pop (I–V–vi–IV) en C mayor', () => {
    expect(DEFAULT_PROGRESSION_STATE.chips.map((c) => c.symbol)).toEqual(['C', 'G', 'Am', 'F']);
    expect(DEFAULT_PROGRESSION_STATE.metronomeClick).toBe(true);
    expect(loadProgressionStore().current).toEqual(DEFAULT_PROGRESSION_STATE);
  });

  it('corrige valores guardados inválidos y descarta fichas que no son acordes', () => {
    const state = resolveProgressionState({
      tonic: 'H',
      mode: 'dorian',
      chips: [{ symbol: 'Am', bars: 3 }, { symbol: 'nada' }, { symbol: 'B♭7', bars: 0.5 }],
      size: 5,
      strum: 'x',
      volume: 140,
      transpose: 9,
      capo: -2,
    });
    expect(state.tonic).toBe('C');
    expect(state.chips).toEqual([
      { symbol: 'Am', bars: 1 },
      { symbol: 'B♭7', bars: 0.5 },
    ]);
    expect(state).toMatchObject({ size: 3, strum: 'pulse', volume: 100, metronomeClick: true, transpose: 6, capo: 0 });
    expect(resolveProgressionState({ tonic: 'E♭', mode: 'minor' })).toMatchObject({ tonic: 'E♭', mode: 'minor' });
  });

  it('guarda y vuelve a leer la progresión actual y las guardadas', () => {
    const store = {
      current: { ...DEFAULT_PROGRESSION_STATE, transpose: 2, metronomeClick: false },
      saved: [saved('a')],
    };
    saveProgressionStore(store);
    expect(JSON.parse(localStorage.getItem(STORAGE_PROGRESSION)!).v).toBe(1);
    expect(loadProgressionStore()).toEqual(store);
  });

  it('sanea las guardadas (sin id, sin nombre o repetidas) y no pasa de 50', () => {
    expect(
      sanitizeSavedProgressions([saved('a'), { ...saved('b'), name: '' }, saved('a'), { id: 'c' }, 'x'])
    ).toEqual([saved('a')]);
    const many = Array.from({ length: 60 }, (_, i) => saved(String(i)));
    expect(sanitizeSavedProgressions(many)).toHaveLength(MAX_SAVED_PROGRESSIONS);
  });

  it('al importar un backup suma solo las nuevas', () => {
    const merged = mergeSavedProgressions([saved('a')], [saved('a'), { ...saved('z'), name: 'P a' }, saved('b')]);
    expect(merged.added).toBe(1);
    expect(merged.saved.map((p) => p.id)).toEqual(['a', 'b']);

    saveProgressionStore({ current: DEFAULT_PROGRESSION_STATE, saved: [saved('a')] });
    expect(importSavedProgressions([saved('b'), saved('c')])).toBe(2);
    expect(loadProgressionStore().saved).toHaveLength(3);
    expect(importSavedProgressions([saved('b')])).toBe(0);
  });
});
