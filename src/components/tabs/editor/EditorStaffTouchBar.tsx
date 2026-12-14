// SPDX-License-Identifier: GPL-3.0-or-later
import { keySignatureAccidental } from '../../../core/music/key-signature';
import { LETTERS, accidentalSymbol, type Accidental, type Letter } from '../../../core/music/spelling';
import { DURATION_OPTIONS, type EditorInputMode } from '../../../core/tabs/editor-shortcuts';
import type { BaseDuration, TupletRatio } from '../../../core/tabs/rhythm';
import type { EditorStaveProfileMode } from './editor-prefs';

interface EditorModeBarProps {
  readonly editorMode: EditorInputMode;
  readonly canUseTab: boolean;
  readonly isPercussion: boolean;
  readonly autoAdvance: boolean;
  readonly chordMode: boolean;
  readonly staveProfile: EditorStaveProfileMode;
  readonly playChordBacking?: boolean;
  readonly hasAnyChords?: boolean;
  readonly onChangeMode: (mode: EditorInputMode) => void;
  readonly onToggleAutoAdvance: () => void;
  readonly onToggleChordMode: () => void;
  readonly onToggleChordBacking?: () => void;
  readonly onChangeStaveProfile: (profile: EditorStaveProfileMode) => void;
}

export function EditorModeBar({
  editorMode,
  canUseTab,
  isPercussion,
  autoAdvance,
  chordMode,
  staveProfile,
  playChordBacking = false,
  hasAnyChords = false,
  onChangeMode,
  onToggleAutoAdvance,
  onToggleChordMode,
  onToggleChordBacking,
  onChangeStaveProfile,
}: EditorModeBarProps) {
  return (
    <div className="panel-card editor-mode-bar">
      <div className="tabs-toolbar-actions" role="group" aria-label="Modo de edición">
        <button
          type="button"
          className={`chip-btn ${editorMode === 'tab' ? 'is-active' : ''}`}
          aria-pressed={editorMode === 'tab'}
          disabled={!canUseTab}
          title={
            canUseTab
              ? 'Editar por cuerdas y trastes'
              : 'Esta pista no tiene cuerdas; se edita en Modo Partitura'
          }
          onClick={() => onChangeMode('tab')}
        >
          Modo Tablatura
        </button>
        <button
          type="button"
          className={`chip-btn ${editorMode === 'staff' ? 'is-active' : ''}`}
          aria-pressed={editorMode === 'staff'}
          disabled={isPercussion}
          title="Editar directamente sobre el pentagrama"
          onClick={() => onChangeMode('staff')}
        >
          Modo Partitura
        </button>
      </div>

      <div className="tabs-toolbar-actions">
        <button
          type="button"
          className={`chip-btn ${autoAdvance ? 'is-active' : ''}`}
          aria-pressed={autoAdvance}
          onClick={onToggleAutoAdvance}
        >
          Avance automático
        </button>
        {editorMode === 'staff' && (
          <button
            type="button"
            className={`chip-btn ${chordMode ? 'is-active' : ''}`}
            aria-pressed={chordMode}
            title="Apilar varias notas simultáneas en el pulso activo"
            onClick={onToggleChordMode}
          >
            Modo acorde
          </button>
        )}
        {onToggleChordBacking && (
          <button
            type="button"
            className={`chip-btn ${playChordBacking ? 'is-active' : ''}`}
            aria-pressed={playChordBacking}
            title={
              hasAnyChords
                ? 'Reproduce un acompañamiento suave de teclado con los cifrados (no altera la partitura)'
                : 'Activá esta opción y agregá cifrados arriba de los pulsos para escuchar acompañamiento'
            }
            onClick={onToggleChordBacking}
          >
            Acompañar acordes
          </button>
        )}
      </div>

      <label className="tabs-theme-label">
        <span>Vista</span>
        <select
          className="target-select tabs-theme-select"
          aria-label="Vista de partitura"
          value={!canUseTab || isPercussion ? 'Score' : staveProfile}
          disabled={!canUseTab || isPercussion}
          onChange={(e) => onChangeStaveProfile(e.target.value as EditorStaveProfileMode)}
        >
          <option value="ScoreTab">Pentagrama + Tab</option>
          <option value="Score">Solo pentagrama</option>
          <option value="Tab">Solo tablatura</option>
        </select>
      </label>
    </div>
  );
}

interface EditorStaffTouchBarProps {
  readonly stickyDuration: BaseDuration;
  readonly stickyDots: 0 | 1 | 2;
  readonly stickyTuplet: TupletRatio | undefined;
  readonly isRest: boolean;
  readonly keyFifths: number;
  readonly entryOctave: number;
  readonly hasActiveNote: boolean;
  readonly activeAccidental: Accidental | undefined;
  readonly activeChordSymbol?: string;
  readonly onSelectDuration: (dur: BaseDuration) => void;
  readonly onCycleDots: () => void;
  readonly onInsertTriplet: () => void;
  readonly onToggleRest: () => void;
  readonly onOpenChordModal?: () => void;
  readonly onPressLetter: (letter: Letter) => void;
  readonly onChangeOctave: (delta: -1 | 1) => void;
  readonly onSetAccidental: (acc: Accidental) => void;
  readonly onStepPitch: (steps: -1 | 1) => void;
}

const TOUCH_DURATIONS = DURATION_OPTIONS.slice(0, 5);

export function EditorStaffTouchBar({
  stickyDuration,
  stickyDots,
  stickyTuplet,
  isRest,
  keyFifths,
  entryOctave,
  hasActiveNote,
  activeAccidental,
  activeChordSymbol,
  onSelectDuration,
  onCycleDots,
  onInsertTriplet,
  onToggleRest,
  onOpenChordModal,
  onPressLetter,
  onChangeOctave,
  onSetAccidental,
  onStepPitch,
}: EditorStaffTouchBarProps) {
  return (
    <section
      className="panel-card editor-staff-touch-bar"
      aria-label="Controles táctiles de partitura"
    >
      <div className="preset-chips">
        {TOUCH_DURATIONS.map((opt) => (
          <button
            key={opt.dur}
            type="button"
            className={`chip-btn ${stickyDuration === opt.dur ? 'is-active' : ''}`}
            aria-label={opt.shortName}
            title={opt.label}
            onClick={() => onSelectDuration(opt.dur)}
          >
            {opt.symbol}
          </button>
        ))}
        <button
          type="button"
          className={`chip-btn ${stickyDots > 0 ? 'is-active' : ''}`}
          aria-label={`Puntillo (${stickyDots})`}
          onClick={onCycleDots}
        >
          Puntillo
        </button>
        <button
          type="button"
          className={`chip-btn ${stickyTuplet?.enter === 3 ? 'is-active' : ''}`}
          onClick={onInsertTriplet}
        >
          + Tresillo
        </button>
        <button
          type="button"
          className={`chip-btn ${isRest ? 'is-active' : ''}`}
          onClick={onToggleRest}
        >
          Silencio
        </button>
        {onOpenChordModal && (
          <button
            type="button"
            className={`chip-btn ${activeChordSymbol ? 'is-active' : ''}`}
            aria-label="Elegir cifrado de acorde"
            onClick={onOpenChordModal}
          >
            {activeChordSymbol ? `Acorde: ${activeChordSymbol}` : 'Acorde'}
          </button>
        )}
      </div>

      <div className="preset-chips">
        {LETTERS.map((letter) => {
          const acc = keySignatureAccidental(keyFifths, letter);
          const sym = accidentalSymbol(acc);
          return (
            <button
              key={letter}
              type="button"
              className="chip-btn"
              aria-label={`Escribir ${letter}${sym}${entryOctave}`}
              onClick={() => onPressLetter(letter)}
            >
              {letter}
              {sym}
            </button>
          );
        })}
      </div>

      <div className="editor-touch-controls-pair">
        <div className="preset-chips">
          <button
            type="button"
            className="chip-btn"
            aria-label="Bajar octava"
            disabled={entryOctave <= 1}
            onClick={() => onChangeOctave(-1)}
          >
            Oct −
          </button>
          <span className="origin-badge" aria-label={`Octava activa ${entryOctave}`}>
            Oct {entryOctave}
          </span>
          <button
            type="button"
            className="chip-btn"
            aria-label="Subir octava"
            disabled={entryOctave >= 6}
            onClick={() => onChangeOctave(1)}
          >
            Oct +
          </button>
        </div>

        <div className="preset-chips">
          {([-1, 0, 1] as const).map((acc) => (
            <button
              key={acc}
              type="button"
              className={`chip-btn ${hasActiveNote && activeAccidental === acc ? 'is-active' : ''}`}
              disabled={!hasActiveNote}
              aria-label={acc === -1 ? 'Bemol' : acc === 0 ? 'Becuadro' : 'Sostenido'}
              onClick={() => onSetAccidental(acc)}
            >
              {acc === -1 ? '♭' : acc === 0 ? '♮' : '♯'}
            </button>
          ))}

          <button
            type="button"
            className="chip-btn"
            disabled={!hasActiveNote}
            aria-label="Subir un grado"
            onClick={() => onStepPitch(1)}
          >
            ↑
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={!hasActiveNote}
            aria-label="Bajar un grado"
            onClick={() => onStepPitch(-1)}
          >
            ↓
          </button>
        </div>
      </div>
    </section>
  );
}
