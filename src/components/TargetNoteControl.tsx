// SPDX-License-Identifier: GPL-3.0-or-later
import { useMemo, type CSSProperties } from 'react';
import {
  CHROMATIC_NOTE_OPTIONS,
  OCTAVE_OPTIONS,
  describeMidiNote,
  midiFromNoteAndOctave,
} from '../core/music/notes';
import {
  LETTERS,
  defaultSharpPitchName,
  formatPitchName,
  formatSpelledNote,
  letterIndex,
  spelledToMidi,
  type PitchName,
} from '../core/music/spelling';
import type { TunerMode } from '../core/music/tuner-reading';
import {
  changesFromStandard,
  formatTuningNotes,
  raisesTension,
  stringLabel,
  uniformShiftFromStandard,
  type InstrumentId,
  type TuningDefinition,
} from '../core/music/tunings';
import { TuningPicker } from './TuningPicker';

interface TargetNoteControlProps {
  mode: TunerMode;
  /** Cuerda reconocida en el modo Cuerdas (1 = la más aguda), para resaltarla. */
  detectedStringNumber?: number | null;
  targetMidi: number;
  a4Hz: number;
  instrumentId: InstrumentId;
  tuning: TuningDefinition;
  /** Ortografía de la nota objetivo cuando pertenece a la afinación elegida. */
  targetSpelling: PitchName | null;
  onSelectMode: (mode: TunerMode) => void;
  onSelectTargetMidi: (midi: number) => void;
  onSelectTuning: (instrumentId: InstrumentId, tuningId: string) => void;
  /** En el celular las cuerdas se muestran en la pantalla principal y no dentro de los ajustes (Spec 042). */
  showStringButtons?: boolean;
}

/** Teclas negras con ambos nombres enarmónicos (C♯ / D♭); teclas blancas solo con su letra. */
function enharmonicOptionLabel(noteIndex: number): string {
  const sharp = defaultSharpPitchName(noteIndex);
  if (sharp.accidental === 0) {
    return formatPitchName(sharp);
  }
  const flatLetter = LETTERS[(letterIndex(sharp.letter) + 1) % 7]!;
  return `${formatPitchName(sharp)} / ${formatPitchName({ letter: flatLetter, accidental: -1 })}`;
}

const MODE_BUTTONS: readonly { readonly mode: TunerMode; readonly label: string }[] = [
  { mode: 'strings', label: 'CUERDAS' },
  { mode: 'chromatic', label: 'CROMÁTICO' },
  { mode: 'manual', label: 'MANUAL' },
];

const MODE_RANGE_TEXT: Readonly<Record<TunerMode, string>> = {
  strings: 'Cuerdas · Reconoce la cuerda de la afinación',
  chromatic: 'Cromático · Cualquier nota (25–2000 Hz)',
  manual: 'Manual · Detecta hasta −11.5 / +5 st',
};

function formatSemitones(semitones: number): string {
  return semitones > 0 ? `+${semitones}` : `−${Math.abs(semitones)}`;
}

export function TargetNoteControl({
  mode,
  detectedStringNumber = null,
  targetMidi,
  a4Hz,
  instrumentId,
  tuning,
  targetSpelling,
  onSelectMode,
  onSelectTargetMidi,
  onSelectTuning,
  showStringButtons = true,
}: TargetNoteControlProps) {
  const isManual = mode === 'manual';
  // En Cuerdas, tocar una cuerda la fija: pasa a Manual con esa cuerda (Spec 044 §2.4).
  const handlePickString = (midi: number) => {
    if (!isManual) onSelectMode('manual');
    onSelectTargetMidi(midi);
  };
  const currentNote = useMemo(
    () => describeMidiNote(targetMidi, a4Hz, targetSpelling),
    [targetMidi, a4Hz, targetSpelling]
  );

  const changes = useMemo(() => changesFromStandard(tuning), [tuning]);
  const uniformShift = useMemo(() => uniformShiftFromStandard(tuning), [tuning]);
  const tensionWarning = useMemo(() => raisesTension(tuning), [tuning]);

  const currentNoteIndex = ((targetMidi % 12) + 12) % 12;
  const currentOctave = Math.floor(targetMidi / 12) - 1;

  return (
    <section
      className="target-card"
      aria-label="Selector del modo de afinación"
    >
      <div className="target-header">
        <div className="calibration-title-group">
          <span className="calibration-label">MODO DE AFINACIÓN</span>
          <span className="calibration-range">{MODE_RANGE_TEXT[mode]}</span>
        </div>

        <div
          className="mode-switch is-three"
          role="group"
          aria-label="Modo de detección"
        >
          {MODE_BUTTONS.map((option) => (
            <button
              key={option.mode}
              type="button"
              className={`mode-btn ${mode === option.mode ? 'is-active' : ''}`}
              onClick={() => onSelectMode(option.mode)}
              aria-pressed={mode === option.mode}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {mode !== 'chromatic' && (
        <div className="target-select-row">
          <div className="target-summary-header">
            <span className="target-select-label">Afinación</span>
            {tensionWarning && (
              <span className="tuning-warning">↑ Sube la tensión</span>
            )}
            {tuning.requiresDedicatedStrings && (
              <span className="tuning-warning is-info">
                Requiere juego de cuerdas específico
              </span>
            )}
          </div>

          <TuningPicker
            instrumentId={instrumentId}
            tuningId={tuning.id}
            a4Hz={a4Hz}
            onChange={onSelectTuning}
          />

          <div className="tuning-summary">
            <span className="tuning-notes">{formatTuningNotes(tuning)}</span>
            {tuning.description && (
              <span className="tuning-description">{tuning.description}</span>
            )}
            {changes.length > 0 && (
              <span className="tuning-changes">
                {uniformShift !== null
                  ? `Todas las cuerdas ${formatSemitones(uniformShift)} st respecto de la estándar`
                  : changes
                      .map(
                        (c) =>
                          `${c.stringNumber}ª: ${formatSpelledNote(c.from)} → ${formatSpelledNote(c.to)} (${formatSemitones(c.semitones)} st)`
                      )
                      .join(' · ')}
              </span>
            )}
          </div>

          {showStringButtons && (
            <TuningStringButtons
              tuning={tuning}
              targetMidi={isManual ? targetMidi : null}
              detectedStringNumber={isManual ? null : detectedStringNumber}
              onSelectTargetMidi={handlePickString}
            />
          )}
          {isManual && (
            <>
              <div className="target-summary-header">
                <span className="target-select-label">Nota objetivo</span>
                <span className="target-hz-badge">
                  {currentNote.fullName} —{' '}
                  {currentNote.frequency.toFixed(1)} Hz
                </span>
              </div>

              <div className="note-octave-grid">
                <select
                  className="target-select"
                  value={currentNoteIndex}
                  onChange={(e) =>
                    onSelectTargetMidi(
                      midiFromNoteAndOctave(
                        Number.parseInt(e.target.value, 10),
                        currentOctave
                      )
                    )
                  }
                  aria-label="Nota objetivo (nombre)"
                >
                  {CHROMATIC_NOTE_OPTIONS.map((opt) => (
                    <option
                      key={opt.noteIndex}
                      value={opt.noteIndex}
                      disabled={currentOctave === 0 && opt.noteIndex < 9}
                    >
                      {enharmonicOptionLabel(opt.noteIndex)}
                    </option>
                  ))}
                </select>

                <select
                  className="target-select"
                  value={currentOctave}
                  onChange={(e) =>
                    onSelectTargetMidi(
                      midiFromNoteAndOctave(
                        currentNoteIndex,
                        Number.parseInt(e.target.value, 10)
                      )
                    )
                  }
                  aria-label="Octava objetivo"
                >
                  {OCTAVE_OPTIONS.map((opt) => (
                    <option key={opt.octave} value={opt.octave}>
                      Octava {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

interface TuningStringButtonsProps {
  readonly tuning: TuningDefinition;
  /** Nota objetivo del modo Manual (`null` en Cuerdas: ninguna cuerda queda fija). */
  readonly targetMidi: number | null;
  /** Cuerda reconocida en el modo Cuerdas (1 = la más aguda): se resalta sin quedar presionada. */
  readonly detectedStringNumber?: number | null;
  readonly onSelectTargetMidi: (midi: number) => void;
}

/** Botones de las cuerdas de la afinación elegida (Manual: fijan la cuerda; Cuerdas: muestran la reconocida). */
export function TuningStringButtons({
  tuning,
  targetMidi,
  detectedStringNumber = null,
  onSelectTargetMidi,
}: TuningStringButtonsProps) {
  const stringCount = tuning.notes.length;
  const stringGridStyle = {
    '--string-cols': stringCount,
    '--string-cols-mobile': stringCount > 6 ? 4 : stringCount,
  } as CSSProperties;
  return (
    <div
      className="string-btns"
      role="group"
      aria-label="Cuerdas de la afinación"
      style={stringGridStyle}
    >
      {tuning.notes.map((note, index) => {
        const midi = spelledToMidi(note);
        const active = midi === targetMidi;
        const detected = detectedStringNumber === stringCount - index;
        return (
          <button
            key={`${tuning.id}-${index}`}
            type="button"
            className={`string-btn ${active ? 'is-active' : ''} ${detected ? 'is-detected' : ''}`}
            onClick={() => onSelectTargetMidi(midi)}
            aria-pressed={active}
            aria-label={`Cuerda ${stringLabel(tuning, index)}: ${formatSpelledNote(note)}`}
          >
            <span className="string-btn-num">
              {stringLabel(tuning, index)}
            </span>
            <span className="string-btn-note">
              {formatSpelledNote(note)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
