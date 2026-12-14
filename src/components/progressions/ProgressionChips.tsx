// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { parseChordSymbol } from '../../core/music/capo';
import { findQuality } from '../../core/music/chords';
import { CHIP_BARS, capoShape, chordRoman, type ChipBars } from '../../core/music/progressions';
import { formatPitchName } from '../../core/music/spelling';
import { routeToHash, type ChordDictionaryParams } from '../../navigation/routes';
import type { ProgressionState } from '../../storage/progression-storage';
import type { SoundingProgression, useProgressionState } from './useProgressionState';

type Actions = ReturnType<typeof useProgressionState>['actions'];

const BARS_TEXT: Readonly<Record<ChipBars, string>> = { 0.5: '½', 1: '1', 2: '2', 4: '4' };

export function barsLabel(bars: ChipBars): string {
  if (bars === 0.5) return 'medio compás';
  return bars === 1 ? '1 compás' : `${bars} compases`;
}

/** Parámetros del diccionario para un cifrado (mismo enlace que el panel de armonía del Gimnasio). */
export function dictionaryParamsFor(symbol: string): ChordDictionaryParams | null {
  const parsed = parseChordSymbol(symbol);
  if (!parsed?.quality || !findQuality(parsed.quality.id)) return null;
  return {
    root: formatPitchName(parsed.root),
    qualityId: parsed.quality.id,
    ...(parsed.bass ? { bass: formatPitchName(parsed.bass) } : {}),
  };
}

interface ProgressionChipsProps {
  readonly state: ProgressionState;
  readonly sounding: SoundingProgression;
  readonly actions: Actions;
  readonly playingIndex: number | null;
  readonly onOpenInDictionary: (params: ChordDictionaryParams) => void;
}

/**
 * Fichas de la progresión (Spec 036 §2.2–§2.4): cifrado y grado, duración, forma con capo y, para
 * la ficha elegida, mover, quitar y abrir en el diccionario.
 */
export function ProgressionChips({ state, sounding, actions, playingIndex, onOpenInDictionary }: ProgressionChipsProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const current = selected !== null && selected < state.chips.length ? selected : null;
  const chip = current !== null ? state.chips[current]! : null;
  const symbol = current !== null ? sounding.symbols[current]! : '';
  const roman = current !== null ? chordRoman(symbol, sounding.key) : null;
  const params = current !== null ? dictionaryParamsFor(symbol) : null;

  if (state.chips.length === 0) {
    return <p className="prog-empty">La progresión está vacía: agregá acordes por grados, con una plantilla o escribiéndolos.</p>;
  }

  return (
    <div className="prog-chips-wrap">
      <ol className="prog-chips" aria-label="Acordes de la progresión">
        {state.chips.map((c, i) => {
          const s = sounding.symbols[i]!;
          const r = chordRoman(s, sounding.key);
          const shape = state.capo > 0 ? capoShape(s, state.capo, sounding.key) : null;
          const span = Math.max(1, Math.min(4, Math.floor(c.bars)));
          return (
            <li key={i} className="prog-chip-cell" style={{ gridColumn: `span ${span}` }}>
              <button
                type="button"
                className={`prog-chip ${current === i ? 'is-selected' : ''} ${playingIndex === i ? 'is-playing' : ''}`}
                aria-pressed={current === i}
                aria-label={`${s}${r ? ` (${r})` : ''}, ${barsLabel(c.bars)}${shape ? `, con capo ${state.capo}: ${shape}` : ''}${playingIndex === i ? ', sonando' : ''}`}
                onClick={() => setSelected(current === i ? null : i)}
              >
                <span className="prog-chip-symbol">
                  {s}
                  {r && <span className="prog-chip-roman"> · {r}</span>}
                </span>
                <span className="prog-chip-meta">
                  {BARS_TEXT[c.bars]} {c.bars <= 1 ? 'compás' : 'compases'}
                </span>
                {shape && (
                  <span className="prog-chip-shape">
                    con capo {state.capo}: {shape}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {chip && current !== null && (
        <div className="prog-chip-editor" role="group" aria-label={`Ficha elegida: ${symbol}`}>
          <p className="prog-chip-editor-title">
            {symbol}
            {roman && ` · ${roman}`}
          </p>
          <label className="prog-field">
            <span>Duración</span>
            <select
              value={chip.bars}
              aria-label={`Duración de ${symbol}`}
              onChange={(e) => actions.setBars(current, Number(e.target.value) as ChipBars)}
            >
              {CHIP_BARS.map((b) => (
                <option key={b} value={b}>
                  {barsLabel(b)}
                </option>
              ))}
            </select>
          </label>
          <div className="prog-chip-actions">
            <button
              type="button"
              className="chip-btn"
              aria-label={`Mover ${symbol} a la izquierda`}
              disabled={current === 0}
              onClick={() => {
                actions.move(current, -1);
                setSelected(current - 1);
              }}
            >
              ←
            </button>
            <button
              type="button"
              className="chip-btn"
              aria-label={`Mover ${symbol} a la derecha`}
              disabled={current === state.chips.length - 1}
              onClick={() => {
                actions.move(current, 1);
                setSelected(current + 1);
              }}
            >
              →
            </button>
            <button
              type="button"
              className="chip-btn"
              aria-label={`Quitar ${symbol}`}
              onClick={() => {
                actions.remove(current);
                setSelected(null);
              }}
            >
              Quitar
            </button>
            {params && (
              <a
                className="chip-btn"
                href={routeToHash({ section: 'chords', tab: 'dictionary', params })}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenInDictionary(params);
                }}
              >
                Ver en el diccionario
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
