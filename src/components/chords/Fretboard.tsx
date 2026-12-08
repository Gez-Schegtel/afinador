// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { formatPitchName, spokenPitchName } from '../../core/music/spelling';
import { stringLabel, stringNumber, type TuningDefinition } from '../../core/music/tunings';
import {
  FRET_MARKERS,
  fretInlayKind,
  orderedFretNumbers,
  orderedStringIndices,
  type StringOrder,
} from '../tabs/fretboard-geometry';

export const FRETBOARD_FRETS = 15;

export interface FretboardNoteInfo {
  readonly shortName: string;
  /** Nota sin octava, visible (`C♯`). */
  readonly noteName: string;
  /** Forma hablada para lectores de pantalla (`C sostenido`, Spec 039 §2.3). */
  readonly spokenName: string;
  readonly degree: string | null;
  readonly isRoot: boolean;
}

interface FretboardProps {
  tuning: TuningDefinition;
  /** Traste marcado por cuerda (null = muda, 0 = al aire). */
  selection: readonly (number | null)[];
  maxFret?: number;
  stringOrder?: StringOrder;
  leftHanded?: boolean;
  onToggle: (stringIndex: number, fret: number) => void;
  onCycleStringState: (stringIndex: number) => void;
  /** Información de la nota en esa cuerda y traste (con la ortografía de la mejor lectura). */
  noteInfo: (stringIndex: number, fret: number) => FretboardNoteInfo;
}

/**
 * Mástil horizontal interactivo (Specs 005 y 018):
 * - Cuerdas en filas (por defecto la más grave abajo: `high-top`, como en tablaturas),
 * - Botón de estado `○` / `×` / traste por cuerda fijo junto a la cejuela,
 * - Trastes 1..maxFret en columnas con marcas hasta el 24 y modo zurdo,
 * - Navegación con flechas entre casillas y activación accesible por teclado.
 */
export function Fretboard({
  tuning,
  selection,
  maxFret = FRETBOARD_FRETS,
  stringOrder = 'high-top',
  leftHanded = false,
  onToggle,
  onCycleStringState,
  noteInfo,
}: FretboardProps) {
  const n = tuning.notes.length;
  const stringRows = orderedStringIndices(n, stringOrder);
  const fretCols = orderedFretNumbers(maxFret, leftHanded, 1);
  const viewportRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [focusCoord, setFocusCoord] = useState<{ row: number; col: number }>({ row: 0, col: 0 });

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    vp.scrollLeft = leftHanded ? vp.scrollWidth : 0;
  }, [leftHanded, maxFret]);

  const safeFocusRow = Math.min(focusCoord.row, Math.max(0, n - 1));
  const safeFocusCol = Math.min(focusCoord.col, maxFret);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(
      'button[data-grid-row][data-grid-col]'
    );
    if (!target) return;

    const row = Number(target.getAttribute('data-grid-row'));
    const col = Number(target.getAttribute('data-grid-col'));
    if (!Number.isInteger(row) || !Number.isInteger(col)) return;

    let nextRow = row;
    let nextCol = col;
    if (e.key === 'ArrowRight') nextCol = Math.min(maxFret, col + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, col - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(n - 1, row + 1);
    else if (e.key === 'ArrowUp') nextRow = Math.max(0, row - 1);
    else if (e.key === 'Home') nextCol = 0;
    else if (e.key === 'End') nextCol = maxFret;
    else return;

    if (nextRow === row && nextCol === col) return;
    e.preventDefault();
    setFocusCoord({ row: nextRow, col: nextCol });
    const nextBtn = boardRef.current?.querySelector<HTMLButtonElement>(
      `button[data-grid-row="${nextRow}"][data-grid-col="${nextCol}"]`
    );
    if (nextBtn) {
      nextBtn.focus();
      nextBtn.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  };

  const style = {
    '--strings': n,
    '--frets': maxFret,
  } as CSSProperties;

  const ctrlCssCol = leftHanded ? maxFret + 1 : 1;

  return (
    <div className="fretboard-viewport" ref={viewportRef}>
      <div
        ref={boardRef}
        className={`fretboard ${leftHanded ? 'is-left-handed' : ''}`}
        data-strings={n}
        data-dense={n >= 7 ? 'true' : undefined}
        style={style}
        role="grid"
        aria-label="Mástil horizontal"
        onKeyDown={handleKeyDown}
      >
        {/* Marcas de nácar del diapasón sobre las columnas de traste */}
        {fretCols.map((fret, colOffset) => {
          const inlay = fretInlayKind(fret);
          if (!inlay) return null;
          const fretCssCol = leftHanded ? colOffset + 1 : colOffset + 2;
          return (
            <span
              key={`inlay-${fret}`}
              className={`fb-inlay-col is-${inlay}`}
              data-fret-inlay={fret}
              style={{ gridColumn: fretCssCol, gridRow: `1 / span ${n}` }}
              aria-hidden="true"
            >
              {inlay === 'single' ? (
                <span className="fb-inlay-dot" />
              ) : (
                <>
                  <span className="fb-inlay-dot" />
                  <span className="fb-inlay-dot" />
                </>
              )}
            </span>
          );
        })}

        {/* Filas de cuerdas */}
        {stringRows.map((stringIndex, rowIndex) => {
          const state = selection[stringIndex] ?? null;
          const num = stringNumber(tuning, stringIndex);
          const openPitch = tuning.notes[stringIndex]!;
          const openName = formatPitchName(openPitch);
          const openSpoken = spokenPitchName(openPitch);
          const openInfo = noteInfo(stringIndex, 0);
          const ctrlGridCol = leftHanded ? maxFret : 0;
          const stringStateKind = state === null ? 'muted' : state === 0 ? 'open' : 'fretted';
          const stateAriaLabel =
            state === null
              ? `Cuerda ${num}: muda (${openSpoken}), tocar para al aire`
              : state === 0
                ? `Cuerda ${num}: al aire (${openInfo.spokenName})`
                : `Cuerda ${num}: traste ${state} (${openSpoken}), tocar para silenciar`;
          const gaugePx = (1 + ((n - 1 - stringIndex) / Math.max(1, n - 1)) * 1.15).toFixed(2);
          const rowStyle = {
            '--string-gauge': `${gaugePx}px`,
          } as CSSProperties;

          return (
            <div
              key={`s-${stringIndex}`}
              className="fb-row"
              role="row"
              data-string-index={stringIndex}
              style={rowStyle}
            >
              <div
                className="fb-string-ctrl"
                role="rowheader"
                style={{ gridColumn: ctrlCssCol, gridRow: rowIndex + 1 }}
              >
                <span className="fb-string-tag">
                  <span className="fb-string-num">{stringLabel(tuning, stringIndex)}</span>
                  <span className="fb-string-name">{openName}</span>
                </span>
                <button
                  type="button"
                  className={`fb-state-btn is-${stringStateKind} ${state === 0 && openInfo.isRoot ? 'is-root' : ''}`}
                  data-string-index={stringIndex}
                  data-string-state={stringStateKind}
                  data-grid-row={rowIndex}
                  data-grid-col={ctrlGridCol}
                  tabIndex={rowIndex === safeFocusRow && ctrlGridCol === safeFocusCol ? 0 : -1}
                  aria-pressed={state !== null}
                  aria-label={stateAriaLabel}
                  onFocus={() => setFocusCoord({ row: rowIndex, col: ctrlGridCol })}
                  onClick={() => onCycleStringState(stringIndex)}
                >
                  {state === null ? (
                    <span className="fb-state-symbol" aria-hidden="true">
                      ×
                    </span>
                  ) : state === 0 ? (
                    <span className="fb-state-open" aria-hidden="true">
                      <span className="fb-state-circle">○</span>
                      <span className="fb-state-open-note">{openInfo.noteName}</span>
                    </span>
                  ) : (
                    <span className="fb-state-fret" aria-hidden="true">
                      {state}
                    </span>
                  )}
                </button>
              </div>

              {fretCols.map((fret, colOffset) => {
                const selected = state === fret;
                const info = noteInfo(stringIndex, fret);
                const gridCol = leftHanded ? colOffset : colOffset + 1;
                const cssCol = leftHanded ? colOffset + 1 : colOffset + 2;
                const isMarkerCol = FRET_MARKERS.has(fret);

                return (
                  <span key={fret} role="gridcell" style={{ display: 'contents' }}>
                    <button
                      type="button"
                      className={`fb-cell ${selected ? 'is-selected' : ''} ${isMarkerCol ? 'is-marker-fret' : ''}`}
                      style={{ gridColumn: cssCol, gridRow: rowIndex + 1 }}
                      data-string-index={stringIndex}
                      data-fret={fret}
                      data-grid-row={rowIndex}
                      data-grid-col={gridCol}
                      tabIndex={rowIndex === safeFocusRow && gridCol === safeFocusCol ? 0 : -1}
                      aria-pressed={selected}
                      aria-label={`Cuerda ${num}, traste ${fret}: ${info.spokenName}`}
                      onFocus={() => setFocusCoord({ row: rowIndex, col: gridCol })}
                      onClick={() => onToggle(stringIndex, fret)}
                    >
                      {selected && (
                        <span className={`fb-dot ${info.isRoot ? 'is-root' : ''}`}>
                          {info.degree ?? info.shortName}
                        </span>
                      )}
                    </button>
                  </span>
                );
              })}
            </div>
          );
        })}

        {/* Pie fijo de números de traste */}
        <span
          className="fb-corner"
          style={{ gridColumn: ctrlCssCol, gridRow: n + 1 }}
          aria-hidden="true"
        />
        {fretCols.map((fret, colOffset) => {
          const cssCol = leftHanded ? colOffset + 1 : colOffset + 2;
          return (
            <span
              key={`fn-${fret}`}
              className={`fb-fret-num ${FRET_MARKERS.has(fret) ? 'is-marker' : ''}`}
              style={{ gridColumn: cssCol, gridRow: n + 1 }}
              aria-hidden="true"
            >
              {fret}
            </span>
          );
        })}
      </div>
    </div>
  );
}
