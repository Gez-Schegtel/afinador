// SPDX-License-Identifier: GPL-3.0-or-later
import { useMemo, useState } from 'react';
import { loadConfiguredA4Hz } from '../audio/reference-tone';
import { resolveRecentTunings } from '../core/music/custom-tunings';
import {
  INSTRUMENTS,
  TUNING_GROUP_LABELS,
  TUNING_GROUP_ORDER,
  standardTuningFor,
  tuningsForInstrument,
  type InstrumentFamily,
  type InstrumentId,
  type TuningDefinition,
} from '../core/music/tunings';
import { useCustomTunings } from '../shell/useCustomTunings';
import { TuningEditor } from './TuningEditor';

const ALL_FAMILIES: readonly InstrumentFamily[] = ['guitar', 'bass'];
const CREATE_TUNING_OPTION = '__create_custom_tuning__';
const RECENT_OPTION_PREFIX = '__recent__:';

interface TuningPickerProps {
  instrumentId: InstrumentId;
  tuningId: string;
  onChange: (instrumentId: InstrumentId, tuningId: string) => void;
  /** Familias de instrumentos ofrecidas (por defecto, guitarra y bajo). */
  families?: readonly InstrumentFamily[];
  /** Referencia A4 vigente para mostrar frecuencias dentro del editor. */
  a4Hz?: number;
}

/**
 * Selector Instrumento + Afinación (Specs 002 y 019), reutilizable en todas las secciones.
 */
export function TuningPicker({
  instrumentId,
  tuningId,
  onChange,
  families = ALL_FAMILIES,
  a4Hz,
}: TuningPickerProps) {
  const {
    customTunings,
    recents,
    corruptNotice,
    saveCustomTuning,
    deleteCustomTuning,
    recordRecent,
    dismissCorruptNotice,
  } = useCustomTunings();

  const [editorState, setEditorState] = useState<
    | { readonly mode: 'create' }
    | { readonly mode: 'edit'; readonly tuning: TuningDefinition }
    | null
  >(null);

  const instruments = useMemo(
    () => INSTRUMENTS.filter((inst) => families.includes(inst.family)),
    [families]
  );

  const groupedTunings = useMemo(() => {
    const list = tuningsForInstrument(instrumentId, customTunings);
    return TUNING_GROUP_ORDER.map((group) => ({
      group,
      label: TUNING_GROUP_LABELS[group],
      tunings: list.filter((t) => t.group === group),
    })).filter((g) => g.tunings.length > 0);
  }, [instrumentId, customTunings]);

  const recentTunings = useMemo(
    () => resolveRecentTunings(recents, instrumentId, customTunings),
    [recents, instrumentId, customTunings]
  );

  const activeCustomTuning = useMemo(
    () =>
      customTunings.find((t) => t.id === tuningId && t.instrument === instrumentId),
    [customTunings, tuningId, instrumentId]
  );

  const effectiveA4 = a4Hz ?? loadConfiguredA4Hz();

  const handleTuningSelect = (rawValue: string) => {
    if (rawValue === CREATE_TUNING_OPTION) {
      setEditorState({ mode: 'create' });
      return;
    }
    const realId = rawValue.startsWith(RECENT_OPTION_PREFIX)
      ? rawValue.slice(RECENT_OPTION_PREFIX.length)
      : rawValue;
    recordRecent(instrumentId, realId);
    onChange(instrumentId, realId);
  };

  return (
    <div className="tuning-picker-wrap">
      <div className={`tuning-picker ${activeCustomTuning ? 'has-edit-btn' : ''}`}>
        <select
          className="target-select"
          value={instrumentId}
          onChange={(e) => {
            const next = e.target.value as InstrumentId;
            onChange(next, standardTuningFor(next).id);
          }}
          aria-label="Instrumento"
        >
          {instruments.map((inst) => (
            <option key={inst.id} value={inst.id}>
              {inst.label}
            </option>
          ))}
        </select>

        <select
          className="target-select"
          value={tuningId}
          onChange={(e) => handleTuningSelect(e.target.value)}
          aria-label="Afinación"
        >
          {recentTunings.length > 0 && (
            <optgroup label="Recientes">
              {recentTunings.map((t) => (
                <option key={`recent-${t.id}`} value={`${RECENT_OPTION_PREFIX}${t.id}`}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          )}
          {groupedTunings.map((g) => (
            <optgroup key={g.group} label={g.label}>
              {g.tunings.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CREATE_TUNING_OPTION}>+ Crear afinación…</option>
        </select>

        {activeCustomTuning && (
          <button
            type="button"
            className="chip-btn tuning-edit-btn"
            aria-label="Editar afinación propia"
            onClick={() => setEditorState({ mode: 'edit', tuning: activeCustomTuning })}
          >
            Editar
          </button>
        )}
      </div>

      {corruptNotice && (
        <div className="info-banner tuning-corrupt-notice" role="status">
          <span>{corruptNotice}</span>
          <button type="button" className="chip-btn" onClick={dismissCorruptNotice}>
            Entendido
          </button>
        </div>
      )}

      {editorState && (
        <TuningEditor
          mode={editorState.mode}
          initialInstrument={instrumentId}
          editingTuning={editorState.mode === 'edit' ? editorState.tuning : undefined}
          families={families}
          customTunings={customTunings}
          a4Hz={effectiveA4}
          onSave={(draft) => {
            const saved = saveCustomTuning(draft);
            recordRecent(saved.instrument, saved.id);
            setEditorState(null);
            onChange(saved.instrument, saved.id);
          }}
          onDelete={(id) => {
            deleteCustomTuning(id);
            setEditorState(null);
            onChange(instrumentId, standardTuningFor(instrumentId).id);
          }}
          onCancel={() => setEditorState(null)}
        />
      )}
    </div>
  );
}
