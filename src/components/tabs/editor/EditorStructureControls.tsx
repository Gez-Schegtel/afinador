// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import type { Accidental } from '../../../core/music/spelling';
import {
  createSetNoteAccidentalCommand,
  createToggleEnharmonicCommand,
  createUpdateMasterBarCommand,
  createUpdateMasterBarRangeCommand,
  type CursorPosition,
  type MasterBarRangeScope,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import type { MasterBar, ScoreNote, ScoreTrack } from '../../../core/tabs/model';
import { KEY_SIGNATURE_OPTIONS } from '../../../core/tabs/staff-notation';

interface EditorStructureControlsProps {
  readonly cursor: CursorPosition;
  readonly activeTrack?: ScoreTrack;
  readonly activeNote: ScoreNote | undefined;
  readonly selectedNoteId?: string;
  readonly currentMasterBar: MasterBar | undefined;
  readonly maxFret: number;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
}

const ACCIDENTAL_BUTTONS: ReadonlyArray<{ value: Accidental | 'auto'; label: string; title: string }> = [
  { value: 'auto', label: 'Auto', title: 'Según armadura' },
  { value: -1, label: '♭', title: 'Bemol' },
  { value: 0, label: '♮', title: 'Becuadro' },
  { value: 1, label: '♯', title: 'Sostenido' },
  { value: -2, label: '𝄫', title: 'Doble bemol' },
  { value: 2, label: '𝄪', title: 'Doble sostenido' },
];

export function EditorStructureControls({
  cursor,
  activeTrack,
  activeNote,
  selectedNoteId,
  currentMasterBar,
  maxFret,
  onDispatchCommand,
}: EditorStructureControlsProps) {
  const [scope, setScope] = useState<MasterBarRangeScope>('from-here');

  const noteAccidentalDisabled = !activeNote || Boolean(activeTrack?.isPercussion);
  const currentFifths = currentMasterBar?.keySignature.fifths ?? 0;
  const currentMode = currentMasterBar?.keySignature.mode ?? 'major';
  const currentNum = currentMasterBar?.timeSignature.numerator ?? 4;
  const currentDen = currentMasterBar?.timeSignature.denominator ?? 4;
  const currentEndingsKey = (currentMasterBar?.alternateEndings ?? []).join(',');

  return (
    <>
      <strong>Alteración de la nota</strong>
      <div className="preset-chips">
        {ACCIDENTAL_BUTTONS.map((btn) => {
          const isActive =
            !noteAccidentalDisabled &&
            (btn.value === 'auto'
              ? activeNote?.spelledAccidental === undefined
              : activeNote?.spelledAccidental === btn.value);
          return (
            <button
              key={String(btn.value)}
              type="button"
              className={`chip-btn ${isActive ? 'is-active' : ''}`}
              disabled={noteAccidentalDisabled}
              title={btn.title}
              aria-label={`Alteración ${btn.title}`}
              onClick={() =>
                onDispatchCommand(
                  createSetNoteAccidentalCommand(cursor, btn.value, {
                    noteId: selectedNoteId,
                    maxFret,
                  })
                )
              }
            >
              {btn.label}
            </button>
          );
        })}
        <button
          type="button"
          className="chip-btn"
          disabled={noteAccidentalDisabled}
          title="Cambiar ortografía enarmónica (J)"
          onClick={() =>
            onDispatchCommand(createToggleEnharmonicCommand(cursor, { noteId: selectedNoteId }))
          }
        >
          Enarm.
        </button>
      </div>

      <strong>Tonalidad y compás</strong>
      <label className="gym-field">
        <span>Armadura</span>
        <select
          className="target-select"
          value={currentFifths}
          onChange={(e) =>
            onDispatchCommand(
              createUpdateMasterBarRangeCommand(
                cursor.barIndex,
                {
                  keySignature: {
                    fifths: Number(e.target.value),
                    mode: currentMode,
                  },
                },
                scope
              )
            )
          }
        >
          {KEY_SIGNATURE_OPTIONS.map((opt) => (
            <option key={opt.fifths} value={opt.fifths}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Modo tonal</span>
          <select
            className="target-select"
            value={currentMode}
            onChange={(e) =>
              onDispatchCommand(
                createUpdateMasterBarRangeCommand(
                  cursor.barIndex,
                  {
                    keySignature: {
                      fifths: currentFifths,
                      mode: e.target.value as 'major' | 'minor',
                    },
                  },
                  scope
                )
              )
            }
          >
            <option value="major">Mayor</option>
            <option value="minor">Menor</option>
          </select>
        </label>

        <label className="gym-field">
          <span>Alcance</span>
          <select
            className="target-select"
            value={scope}
            onChange={(e) => setScope(e.target.value as MasterBarRangeScope)}
          >
            <option value="from-here">Desde este compás</option>
            <option value="all">Toda la partitura</option>
            <option value="single">Solo este compás</option>
          </select>
        </label>
      </div>

      <label className="gym-field">
        <span>Compás</span>
        <div className="gym-row-2">
          <input
            type="number"
            className="target-select"
            aria-label="Numerador de compás"
            min={1}
            max={16}
            value={currentNum}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isInteger(n) && n >= 1 && n <= 16) {
                onDispatchCommand(
                  createUpdateMasterBarRangeCommand(
                    cursor.barIndex,
                    { timeSignature: { numerator: n, denominator: currentDen } },
                    scope
                  )
                );
              }
            }}
          />
          <select
            className="target-select"
            aria-label="Denominador de compás"
            value={currentDen}
            onChange={(e) =>
              onDispatchCommand(
                createUpdateMasterBarRangeCommand(
                  cursor.barIndex,
                  {
                    timeSignature: {
                      numerator: currentNum,
                      denominator: Number(e.target.value),
                    },
                  },
                  scope
                )
              )
            }
          >
            <option value={2}>2</option>
            <option value={4}>4</option>
            <option value={8}>8</option>
            <option value={16}>16</option>
          </select>
        </div>
      </label>

      <div className="preset-chips">
        <button
          type="button"
          className={`chip-btn ${currentMasterBar?.repeatStart ? 'is-active' : ''}`}
          aria-pressed={Boolean(currentMasterBar?.repeatStart)}
          onClick={() =>
            onDispatchCommand(
              createUpdateMasterBarCommand(cursor.barIndex, {
                repeatStart: !(currentMasterBar?.repeatStart ?? false),
              })
            )
          }
        >
          Inicio |:
        </button>

        <label className="tabs-theme-label">
          <span>Fin :|</span>
          <select
            className="target-select tabs-theme-select"
            value={currentMasterBar?.repeatEndCount ?? 0}
            onChange={(e) =>
              onDispatchCommand(
                createUpdateMasterBarCommand(cursor.barIndex, {
                  repeatEndCount: Number(e.target.value),
                })
              )
            }
          >
            <option value={0}>Sin cierre</option>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n} pasadas
              </option>
            ))}
          </select>
        </label>

        <label className="tabs-theme-label">
          <span>Casilla</span>
          <select
            className="target-select tabs-theme-select"
            value={currentEndingsKey}
            onChange={(e) => {
              const raw = e.target.value;
              const endings = raw ? raw.split(',').map(Number) : [];
              onDispatchCommand(
                createUpdateMasterBarCommand(cursor.barIndex, {
                  alternateEndings: endings,
                })
              );
            }}
          >
            <option value="">Ninguna</option>
            <option value="1">1.</option>
            <option value="2">2.</option>
            <option value="1,2">1. y 2.</option>
          </select>
        </label>

        <button
          type="button"
          className={`chip-btn ${currentMasterBar?.isDoubleBar ? 'is-active' : ''}`}
          aria-pressed={Boolean(currentMasterBar?.isDoubleBar)}
          onClick={() =>
            onDispatchCommand(
              createUpdateMasterBarCommand(cursor.barIndex, {
                isDoubleBar: !(currentMasterBar?.isDoubleBar ?? false),
              })
            )
          }
        >
          Doble barra ||
        </button>

        <button
          type="button"
          className={`chip-btn ${currentMasterBar?.fermata ? 'is-active' : ''}`}
          aria-pressed={Boolean(currentMasterBar?.fermata)}
          onClick={() =>
            onDispatchCommand(
              createUpdateMasterBarCommand(cursor.barIndex, {
                fermata: !(currentMasterBar?.fermata ?? false),
              })
            )
          }
        >
          Calderón 𝄐
        </button>
      </div>
    </>
  );
}
