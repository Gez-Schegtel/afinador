// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Modal / pantalla completa para crear, editar y borrar afinaciones personalizadas (Spec 019).
 */

import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CUSTOM_TUNING_NAME_MAX_LENGTH,
  CUSTOM_TUNING_OCTAVES,
  TUNING_EDITOR_PITCHES,
  formatNoteFrequencyEs,
  shiftSpelledNote,
  validateCustomTuning,
  type CustomTuningDraft,
} from '../core/music/custom-tunings';
import {
  formatPitchName,
  parsePitchName,
  spelledToMidi,
  type PitchName,
  type SpelledNote,
} from '../core/music/spelling';
import {
  INSTRUMENTS,
  TUNING_GROUP_LABELS,
  TUNING_GROUP_ORDER,
  TUNINGS,
  standardTuningFor,
  tuningsForInstrument,
  type InstrumentFamily,
  type InstrumentId,
  type TuningDefinition,
} from '../core/music/tunings';

interface TuningEditorProps {
  mode: 'create' | 'edit';
  initialInstrument: InstrumentId;
  editingTuning?: TuningDefinition;
  families: readonly InstrumentFamily[];
  customTunings: readonly TuningDefinition[];
  a4Hz: number;
  onSave: (draft: CustomTuningDraft) => void;
  onDelete?: (tuningId: string) => void;
  onCancel: () => void;
}

export function TuningEditor({
  mode,
  initialInstrument,
  editingTuning,
  families,
  customTunings,
  a4Hz,
  onSave,
  onDelete,
  onCancel,
}: TuningEditorProps) {
  const titleId = useId();
  const availableInstruments = useMemo(
    () => INSTRUMENTS.filter((inst) => families.includes(inst.family)),
    [families]
  );

  const [instrument, setInstrument] = useState<InstrumentId>(() => {
    if (mode === 'edit' && editingTuning) return editingTuning.instrument;
    if (availableInstruments.some((i) => i.id === initialInstrument)) return initialInstrument;
    return availableInstruments[0]?.id ?? 'guitar6';
  });

  const [name, setName] = useState<string>(() =>
    mode === 'edit' && editingTuning ? editingTuning.name : ''
  );

  const [notes, setNotes] = useState<SpelledNote[]>(() =>
    mode === 'edit' && editingTuning
      ? [...editingTuning.notes]
      : [...standardTuningFor(instrument).notes]
  );

  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const draft: CustomTuningDraft = useMemo(
    () => ({
      id: mode === 'edit' ? editingTuning?.id : undefined,
      instrument,
      name,
      notes,
    }),
    [mode, editingTuning?.id, instrument, name, notes]
  );

  const validation = useMemo(
    () => validateCustomTuning(draft, TUNINGS, customTunings),
    [draft, customTunings]
  );

  const templateGroups = useMemo(() => {
    const all = tuningsForInstrument(instrument, customTunings).filter(
      (t) => t.id !== editingTuning?.id
    );
    return TUNING_GROUP_ORDER.map((group) => ({
      group,
      label: TUNING_GROUP_LABELS[group],
      tunings: all.filter((t) => t.group === group),
    })).filter((g) => g.tunings.length > 0);
  }, [instrument, customTunings, editingTuning?.id]);

  const handleInstrumentChange = (nextInst: InstrumentId) => {
    if (mode === 'edit') return;
    setInstrument(nextInst);
    setNotes([...standardTuningFor(nextInst).notes]);
  };

  const handleApplyTemplate = (templateId: string) => {
    if (!templateId) return;
    const found = tuningsForInstrument(instrument, customTunings).find(
      (t) => t.id === templateId
    );
    if (!found) return;
    setNotes([...found.notes]);
  };

  const updateStringPitch = (index: number, pitchText: string) => {
    let parsedPitch: PitchName;
    try {
      parsedPitch = parsePitchName(pitchText);
    } catch {
      return;
    }
    setNotes((prev) =>
      prev.map((n, i) =>
        i === index ? { letter: parsedPitch.letter, accidental: parsedPitch.accidental, octave: n.octave } : n
      )
    );
  };

  const updateStringOctave = (index: number, octave: number) => {
    setNotes((prev) =>
      prev.map((n, i) =>
        i === index ? { letter: n.letter, accidental: n.accidental, octave } : n
      )
    );
  };

  const shiftString = (index: number, delta: -1 | 1) => {
    setNotes((prev) =>
      prev.map((n, i) => (i === index ? shiftSpelledNote(n, delta) : n))
    );
  };

  const content = (
    <div
      className="modal-backdrop tuning-editor-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="panel-card tuning-editor-modal">
        <div className="tabs-toolbar">
          <strong id={titleId} className="tuning-editor-title">
            {mode === 'edit' ? 'Editar afinación' : 'Crear afinación'}
          </strong>
          <button
            type="button"
            className="chip-btn tuning-editor-close"
            onClick={onCancel}
            aria-label="Cerrar editor de afinación"
          >
            ×
          </button>
        </div>

        <div className="tuning-editor-meta">
          <label className="gym-field">
            <span className="tuning-editor-field-header">
              <span>Nombre</span>
              <span className="tuning-changes">
                {name.trim().length}/{CUSTOM_TUNING_NAME_MAX_LENGTH}
              </span>
            </span>
            <input
              type="text"
              className="target-select"
              aria-label="Nombre de la afinación"
              maxLength={CUSTOM_TUNING_NAME_MAX_LENGTH}
              placeholder="Ej.: Open C6 (Led Zeppelin)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <div className="tuning-editor-split">
            <label className="gym-field">
              <span>Instrumento</span>
              <select
                className="target-select"
                aria-label="Instrumento de la afinación"
                value={instrument}
                disabled={mode === 'edit'}
                onChange={(e) => handleInstrumentChange(e.target.value as InstrumentId)}
              >
                {availableInstruments.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="gym-field">
              <span>Partir de…</span>
              <select
                className="target-select"
                aria-label="Partir de una afinación existente"
                value=""
                onChange={(e) => handleApplyTemplate(e.target.value)}
              >
                <option value="">Elegir base…</option>
                {templateGroups.map((g) => (
                  <optgroup key={g.group} label={g.label}>
                    {g.tunings.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="tuning-editor-strings" role="list" aria-label="Cuerdas de grave a aguda">
          {notes.map((note, idx) => {
            const stringNumber = notes.length - idx;
            const currentPitchValue = formatPitchName(note);
            const hasExactOption = TUNING_EDITOR_PITCHES.some(
              (p) => formatPitchName(p) === currentPitchValue
            );
            const midi = spelledToMidi(note);
            const stringErr = validation.stringErrors[idx];
            return (
              <div
                key={idx}
                role="listitem"
                className={`tuning-editor-row ${stringErr ? 'is-invalid' : ''}`}
              >
                <div className="tuning-editor-row-main">
                  <span className="tuning-editor-str-num">{stringNumber}ª</span>

                  <select
                    className="target-select tuning-editor-note-select"
                    aria-label={`Nota cuerda ${stringNumber}ª`}
                    value={currentPitchValue}
                    onChange={(e) => updateStringPitch(idx, e.target.value)}
                  >
                    {!hasExactOption && (
                      <option value={currentPitchValue}>{currentPitchValue}</option>
                    )}
                    {TUNING_EDITOR_PITCHES.map((p) => {
                      const label = formatPitchName(p);
                      return (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>

                  <select
                    className="target-select tuning-editor-oct-select"
                    aria-label={`Octava cuerda ${stringNumber}ª`}
                    value={note.octave}
                    onChange={(e) => updateStringOctave(idx, Number.parseInt(e.target.value, 10))}
                  >
                    {CUSTOM_TUNING_OCTAVES.map((oct) => (
                      <option key={oct} value={oct}>
                        {oct}
                      </option>
                    ))}
                  </select>

                  <div className="tuning-editor-step-group">
                    <button
                      type="button"
                      className="chip-btn tuning-step-btn"
                      aria-label={`Bajar un semitono cuerda ${stringNumber}ª`}
                      disabled={midi <= 12}
                      onClick={() => shiftString(idx, -1)}
                    >
                      −1 st
                    </button>
                    <button
                      type="button"
                      className="chip-btn tuning-step-btn"
                      aria-label={`Subir un semitono cuerda ${stringNumber}ª`}
                      disabled={midi >= 83}
                      onClick={() => shiftString(idx, 1)}
                    >
                      +1 st
                    </button>
                  </div>
                </div>

                <div className="tuning-editor-row-meta">
                  <span className="tuning-editor-freq">
                    {formatNoteFrequencyEs(note, a4Hz)}
                  </span>
                  {stringErr && <span className="tuning-editor-row-err">{stringErr}</span>}
                </div>
              </div>
            );
          })}
        </div>

        {validation.errors.length > 0 && (
          <div className="error-banner tuning-editor-feedback" role="alert">
            {validation.errors[0]}
          </div>
        )}

        {validation.warnings.length > 0 && (
          <div className="info-banner tuning-editor-feedback" role="status">
            {validation.warnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        )}

        {mode === 'edit' && editingTuning && onDelete && confirmingDelete && (
          <div className="tuning-editor-delete-confirm" role="alert">
            <span>
              ¿Borrar «{editingTuning.name}»? Las partituras que la usan no se alteran.
            </span>
            <div className="tabs-toolbar-actions">
              <button
                type="button"
                className="chip-btn tuning-delete-btn"
                onClick={() => onDelete(editingTuning.id)}
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setConfirmingDelete(false)}
              >
                No borrar
              </button>
            </div>
          </div>
        )}

        <div className="tuning-editor-actions">
          <div className="tabs-toolbar-actions">
            {mode === 'edit' && editingTuning && onDelete && !confirmingDelete && (
              <button
                type="button"
                className="chip-btn tuning-delete-btn"
                onClick={() => setConfirmingDelete(true)}
              >
                Borrar
              </button>
            )}
          </div>
          <div className="tabs-toolbar-actions">
            <button type="button" className="chip-btn" onClick={onCancel}>
              Cancelar
            </button>
            <button
              type="button"
              className="chip-btn is-active"
              disabled={!validation.valid}
              onClick={() => onSave(draft)}
            >
              Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
