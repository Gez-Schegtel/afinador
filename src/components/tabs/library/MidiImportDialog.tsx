// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Diálogo accesible «Importar MIDI» para elegir la afinación por pista de guitarra/bajo
 * cuando el archivo `.mid` no trae `endurend:tuning=…` (Spec 031 §2.1).
 */

import { useMemo, useRef, useState } from 'react';
import { formatSpelledNote, spelledToMidi } from '../../../core/music/spelling';
import {
  INSTRUMENTS,
  TUNINGS,
  formatTuningNotes,
  getInstrument,
  standardTuningFor,
  type TuningDefinition,
} from '../../../core/music/tunings';
import {
  findMatchingCatalogTuning,
  formatTuningDisplayName,
} from '../../../core/tabs/bridge/midi-fretting';
import type {
  MidiFileInspection,
  MidiTrackInspection,
  MidiTrackTuningOverride,
  MidiTuningSource,
} from '../../../core/tabs/bridge/midi-import-report';
import { useDialogFocusTrap } from '../../../shell/useDialogFocusTrap';

const EMBEDDED_TUNING_VALUE = '__embedded__';

export interface MidiImportDialogProps {
  readonly fileName: string;
  readonly inspection: MidiFileInspection;
  readonly customTunings: readonly TuningDefinition[];
  readonly onConfirm: (trackTunings: Readonly<Record<number, MidiTrackTuningOverride>>) => void;
  readonly onCancel: () => void;
}

function initialSelectionForTrack(
  track: MidiTrackInspection,
  allTunings: readonly TuningDefinition[]
): string {
  if (track.embeddedTuning) {
    const fam = track.family === 'bass' ? 'bass' : 'guitar';
    const match = findMatchingCatalogTuning(track.embeddedTuning, fam, allTunings);
    return match ? match.id : EMBEDDED_TUNING_VALUE;
  }
  if (track.suggestedTuning) return track.suggestedTuning.id;
  return standardTuningFor(track.family === 'bass' ? 'bass4' : 'guitar6').id;
}

function sameMidiNotes(a: readonly { readonly letter: string }[], b: readonly { readonly letter: string }[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((n, i) => spelledToMidi(n as Parameters<typeof spelledToMidi>[0]) === spelledToMidi(b[i] as Parameters<typeof spelledToMidi>[0]));
}

export function MidiImportDialog({
  fileName,
  inspection,
  customTunings,
  onConfirm,
  onCancel,
}: MidiImportDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, onCancel);

  const allTunings = useMemo(() => [...TUNINGS, ...customTunings], [customTunings]);
  const frettedTracks = useMemo(
    () => inspection.tracks.filter((t) => t.family === 'guitar' || t.family === 'bass'),
    [inspection.tracks]
  );
  const nonFrettedTracks = useMemo(
    () => inspection.tracks.filter((t) => t.family !== 'guitar' && t.family !== 'bass'),
    [inspection.tracks]
  );

  const [selections, setSelections] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    for (const tr of inspection.tracks) {
      if (tr.family === 'guitar' || tr.family === 'bass') {
        initial[tr.trackIndex] = initialSelectionForTrack(tr, [...TUNINGS, ...customTunings]);
      }
    }
    return initial;
  });

  const handleSubmit = () => {
    const overrides: Record<number, MidiTrackTuningOverride> = {};
    for (const tr of frettedTracks) {
      const selected = selections[tr.trackIndex];
      if (selected === EMBEDDED_TUNING_VALUE && tr.embeddedTuning) {
        overrides[tr.trackIndex] = {
          tuning: tr.embeddedTuning,
          label: tr.embeddedTuningLabel ?? tr.embeddedTuning.map(formatSpelledNote).join(' '),
          source: 'embedded',
        };
        continue;
      }
      const chosen = allTunings.find((t) => t.id === selected) ?? tr.suggestedTuning;
      if (!chosen) continue;

      let source: MidiTuningSource;
      if (tr.embeddedTuning && sameMidiNotes(tr.embeddedTuning, chosen.notes)) {
        source = 'embedded';
      } else if (tr.suggestedTuning && chosen.id === tr.suggestedTuning.id) {
        source = 'suggested';
      } else {
        source = 'user';
      }
      overrides[tr.trackIndex] = {
        tuning: chosen.notes,
        label: formatTuningDisplayName(chosen),
        source,
      };
    }
    onConfirm(overrides);
  };

  return (
    <div
      ref={dialogRef}
      className="modal-backdrop midi-import-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="midi-import-dialog-title"
    >
      <div className="panel-card midi-import-modal">
        <div className="tabs-toolbar">
          <h3 id="midi-import-dialog-title" className="panel-title pdf-export-title">
            Importar MIDI
          </h3>
          <button
            type="button"
            className="chip-btn pdf-export-close"
            onClick={onCancel}
            aria-label="Cerrar diálogo de importación MIDI"
          >
            ✕
          </button>
        </div>

        <p className="tuning-changes">
          <strong>{fileName}</strong> · {inspection.bpm} BPM · {inspection.timeSignature}
        </p>

        <div className="midi-track-list">
          {frettedTracks.map((tr) => {
            const selected = selections[tr.trackIndex] ?? '';
            const orderedInstruments = [...INSTRUMENTS].sort((a, b) => {
              const aMatch = a.family === tr.family ? 0 : 1;
              const bMatch = b.family === tr.family ? 0 : 1;
              return aMatch - bMatch;
            });
            const isSuggested =
              !tr.embeddedTuning && Boolean(tr.suggestedTuning && selected === tr.suggestedTuning.id);
            const isEmbedded =
              Boolean(tr.embeddedTuning) &&
              (selected === EMBEDDED_TUNING_VALUE ||
                Boolean(
                  allTunings.find(
                    (t) =>
                      t.id === selected &&
                      tr.embeddedTuning &&
                      sameMidiNotes(t.notes, tr.embeddedTuning)
                  )
                ));
            const noteWord = tr.noteCount === 1 ? 'nota' : 'notas';
            const rangeText =
              tr.lowestNoteLabel && tr.highestNoteLabel
                ? `Registro: ${tr.lowestNoteLabel} – ${tr.highestNoteLabel}`
                : 'Sin notas';

            return (
              <div key={tr.trackIndex} className="midi-track-row">
                <div className="midi-track-meta">
                  <strong>{tr.name}</strong>
                  <span className="tuning-changes">
                    {tr.noteCount} {noteWord} · {rangeText}
                  </span>
                </div>

                <label className="pdf-export-field" htmlFor={`midi-tuning-${tr.trackIndex}`}>
                  <span className="pdf-export-label">Afinación</span>
                  <select
                    id={`midi-tuning-${tr.trackIndex}`}
                    className="target-select"
                    value={selected}
                    onChange={(e) =>
                      setSelections((prev) => ({ ...prev, [tr.trackIndex]: e.target.value }))
                    }
                  >
                    {tr.embeddedTuning &&
                      !findMatchingCatalogTuning(
                        tr.embeddedTuning,
                        tr.family === 'bass' ? 'bass' : 'guitar',
                        allTunings
                      ) && (
                        <option value={EMBEDDED_TUNING_VALUE}>
                          Del archivo ({tr.embeddedTuning.map(formatSpelledNote).join(' ')})
                        </option>
                      )}

                    {customTunings.length > 0 && (
                      <optgroup label="Mis afinaciones">
                        {customTunings.map((t) => (
                          <option key={t.id} value={t.id}>
                            {getInstrument(t.instrument).label} · {t.name} ({formatTuningNotes(t)})
                          </option>
                        ))}
                      </optgroup>
                    )}

                    {orderedInstruments.map((inst) => {
                      const list = TUNINGS.filter((t) => t.instrument === inst.id);
                      if (list.length === 0) return null;
                      return (
                        <optgroup key={inst.id} label={inst.label}>
                          {list.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({formatTuningNotes(t)})
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </label>

                <p className="midi-suggestion-hint">
                  {isEmbedded
                    ? 'La traía el archivo.'
                    : isSuggested && tr.lowestNoteLabel
                      ? `Sugerida: la nota más grave es ${tr.lowestNoteLabel}`
                      : 'Afinación elegida para esta pista.'}
                </p>
              </div>
            );
          })}
        </div>

        {nonFrettedTracks.length > 0 && (
          <p className="tuning-changes">
            Otras pistas:{' '}
            {nonFrettedTracks
              .map((t) => `${t.name} (${t.family === 'drums' ? 'batería' : 'teclado'})`)
              .join(', ')}
            .
          </p>
        )}

        <div className="tabs-toolbar-actions pdf-export-actions">
          <button type="button" className="chip-btn" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="chip-btn is-active" onClick={handleSubmit}>
            Importar
          </button>
        </div>
      </div>
    </div>
  );
}
