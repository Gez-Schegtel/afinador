// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Estado de la pestaña «Progresiones» (Spec 036): la progresión actual y las guardadas, con lo que
 * suena (tonalidad y cifrados transpuestos) y las alturas MIDI preparadas al editar la lista.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseChordSymbol, transposeChordSymbolToKey } from '../../core/music/capo';
import { tokenizeChordList } from '../../core/music/chord-parser';
import type { KeyMode } from '../../core/music/key-finder';
import {
  MAX_TRANSPOSE,
  MIN_TRANSPOSE,
  keyFifths,
  strumMidisForSymbol,
  transposeProgression,
  type ChipBars,
  type ProgressionChip,
  type ProgressionKey,
} from '../../core/music/progressions';
import { formatPitchName, pitchClassOf } from '../../core/music/spelling';
import {
  MAX_PROGRESSION_CHIPS,
  MAX_SAVED_PROGRESSIONS,
  loadProgressionStore,
  parseTonic,
  saveProgressionStore,
  type ProgressionState,
  type ProgressionStore,
  type SavedProgression,
} from '../../storage/progression-storage';

export interface SoundingProgression {
  /** Tonalidad escrita (sin transponer), la de los botones por grados. */
  readonly baseKey: ProgressionKey;
  /** Tonalidad y cifrados que suenan, con «Transponer». */
  readonly key: ProgressionKey;
  readonly symbols: readonly string[];
  readonly midis: readonly (readonly number[] | null)[];
}

function keyOf(state: ProgressionState): ProgressionKey {
  return { tonic: parseTonic(state.tonic)!, mode: state.mode };
}

function newId(): string {
  return `prog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useProgressionState() {
  const [store, setStore] = useState<ProgressionStore>(loadProgressionStore);
  const state = store.current;

  useEffect(() => saveProgressionStore(store), [store]);

  const update = useCallback((patch: Partial<ProgressionState>) => {
    setStore((prev) => ({ ...prev, current: { ...prev.current, ...patch } }));
  }, []);

  const updateChips = useCallback((fn: (chips: readonly ProgressionChip[]) => ProgressionChip[]) => {
    setStore((prev) => ({
      ...prev,
      current: { ...prev.current, chips: fn(prev.current.chips).slice(0, MAX_PROGRESSION_CHIPS) },
    }));
  }, []);

  const sounding = useMemo<SoundingProgression>(() => {
    const baseKey = keyOf(state);
    const t = transposeProgression(
      baseKey,
      state.chips.map((c) => c.symbol),
      state.transpose
    );
    return { baseKey, key: t.key, symbols: t.symbols, midis: t.symbols.map(strumMidisForSymbol) };
  }, [state]);

  /** Cifrado que suena → cifrado escrito (deshace «Transponer»), con la armadura de la tonalidad escrita. */
  const toWritten = useCallback(
    (symbol: string) => {
      if (state.transpose === 0) return symbol;
      const written = keyOf(state);
      return transposeChordSymbolToKey(symbol, sounding.key.tonic, written.tonic, keyFifths(written) < 0);
    },
    [state, sounding.key]
  );

  const actions = useMemo(
    () => ({
      setKey: (tonic: string, mode: KeyMode) => update({ tonic, mode }),
      setSize: (size: 3 | 4) => update({ size }),
      setStrum: (strum: ProgressionState['strum']) => update({ strum }),
      setVolume: (volume: number) => update({ volume }),
      setMetronomeClick: (metronomeClick: boolean) => update({ metronomeClick }),
      setTranspose: (transpose: number) =>
        update({ transpose: Math.max(MIN_TRANSPOSE, Math.min(MAX_TRANSPOSE, transpose)) }),
      setCapo: (capo: number) => update({ capo }),
      addWritten: (symbols: readonly string[]) =>
        updateChips((chips) => [...chips, ...symbols.map((symbol) => ({ symbol, bars: 1 as ChipBars }))]),
      replaceAll: (key: ProgressionKey, chips: readonly ProgressionChip[]) =>
        update({ tonic: formatPitchName(key.tonic), mode: key.mode, chips: [...chips] }),
      setBars: (index: number, bars: ChipBars) =>
        updateChips((chips) => chips.map((c, i) => (i === index ? { ...c, bars } : c))),
      remove: (index: number) => updateChips((chips) => chips.filter((_, i) => i !== index)),
      move: (index: number, delta: -1 | 1) =>
        updateChips((chips) => {
          const target = index + delta;
          if (target < 0 || target >= chips.length) return [...chips];
          const next = [...chips];
          [next[index], next[target]] = [next[target]!, next[index]!];
          return next;
        }),
      clear: () => updateChips(() => []),
    }),
    [update, updateChips]
  );

  /** Guarda la progresión actual con nombre; `false` si ya hay 50 guardadas. */
  const saveCurrent = useCallback(
    (name: string): boolean => {
      if (store.saved.length >= MAX_SAVED_PROGRESSIONS) return false;
      const entry: SavedProgression = {
        id: newId(),
        name: name.trim().slice(0, 60),
        savedAt: new Date().toISOString(),
        tonic: state.tonic,
        mode: state.mode,
        chips: state.chips,
      };
      setStore((prev) => ({ ...prev, saved: [...prev.saved, entry] }));
      return true;
    },
    [store.saved.length, state]
  );

  const loadSaved = useCallback((id: string) => {
    setStore((prev) => {
      const p = prev.saved.find((s) => s.id === id);
      if (!p) return prev;
      return { ...prev, current: { ...prev.current, tonic: p.tonic, mode: p.mode, chips: p.chips, transpose: 0 } };
    });
  }, []);

  const deleteSaved = useCallback((id: string) => {
    setStore((prev) => ({ ...prev, saved: prev.saved.filter((s) => s.id !== id) }));
  }, []);

  return { state, saved: store.saved, sounding, toWritten, actions, saveCurrent, loadSaved, deleteSaved };
}

/** Lee «C G Am F» (separados por espacios, comas o barras): los reconocidos y los que no. */
export function parseTypedChords(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const token of tokenizeChordList(text, true)) {
    const parsed = token.length <= 32 ? parseChordSymbol(token) : null;
    if (parsed?.quality) {
      const bass = parsed.bass ? `/${formatPitchName(parsed.bass)}` : '';
      valid.push(`${formatPitchName(parsed.root)}${parsed.qualityRaw}${bass}`);
    } else {
      invalid.push(token);
    }
  }
  return { valid, invalid };
}

/** Clase de altura de la tónica escrita (para el selector). */
export function tonicPc(state: ProgressionState): number {
  return pitchClassOf(parseTonic(state.tonic)!);
}
