// SPDX-License-Identifier: GPL-3.0-or-later
import { useId } from 'react';
import {
  EAR_EXERCISES,
  EAR_EXERCISE_LABELS,
  EAR_LEVELS,
  EAR_MIN_OPTIONS,
  EAR_OPTIONS,
  type ChordPlayback,
  type EarExercise,
  type IntervalPlayback,
} from '../../core/music/ear-training';
import type { EarLevel, EarSettings } from './ear-training-storage';

const INTERVAL_PLAYBACK_LABELS: Readonly<Record<IntervalPlayback, string>> = {
  ascending: 'Ascendente',
  descending: 'Descendente',
  harmonic: 'Armónico',
};

const CHORD_PLAYBACK_LABELS: Readonly<Record<ChordPlayback, string>> = {
  strum: 'Rasgueado',
  arpeggio: 'Arpegiado',
};

interface EarSettingsPanelProps {
  settings: EarSettings;
  onChange: (patch: Partial<EarSettings>) => void;
}

function levelSummary(exercise: EarExercise, level: number): string {
  const ids = EAR_LEVELS[exercise][level]!;
  return `Nivel ${level + 1} (${ids.length} opciones)`;
}

/** Ejercicio, nivel, opciones personalizadas y forma de tocar (Spec 034 §2.2). */
export function EarSettingsPanel({ settings, onChange }: EarSettingsPanelProps) {
  const exerciseId = useId();
  const levelId = useId();
  const { exercise, level, custom } = settings;
  const chosen = custom[exercise];

  const toggleCustom = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    if (next.length < EAR_MIN_OPTIONS) return;
    const ordered = EAR_OPTIONS[exercise].map((o) => o.id).filter((x) => next.includes(x));
    onChange({ custom: { ...custom, [exercise]: ordered } });
  };

  return (
    <div className="ear-settings">
      <div className="ear-field">
        <label htmlFor={exerciseId} className="calibration-label">
          Ejercicio
        </label>
        <select
          id={exerciseId}
          className="target-select"
          value={exercise}
          onChange={(e) => onChange({ exercise: e.target.value as EarExercise })}
        >
          {EAR_EXERCISES.map((ex) => (
            <option key={ex} value={ex}>
              {EAR_EXERCISE_LABELS[ex]}
            </option>
          ))}
        </select>
      </div>
      <div className="ear-field">
        <label htmlFor={levelId} className="calibration-label">
          Nivel
        </label>
        <select
          id={levelId}
          className="target-select"
          value={String(level)}
          onChange={(e) => {
            const v = e.target.value;
            onChange({ level: (v === 'custom' ? 'custom' : Number(v)) as EarLevel });
          }}
        >
          {EAR_LEVELS[exercise].map((_, i) => (
            <option key={i} value={i}>
              {levelSummary(exercise, i)}
            </option>
          ))}
          <option value="custom">Personalizado</option>
        </select>
      </div>

      {level === 'custom' && (
        <fieldset className="ear-custom">
          <legend className="calibration-label">Elegir opciones (mínimo {EAR_MIN_OPTIONS})</legend>
          {EAR_OPTIONS[exercise].map((o) => {
            const checked = chosen.includes(o.id);
            return (
              <label key={o.id} className="ear-check">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={checked && chosen.length <= EAR_MIN_OPTIONS}
                  onChange={() => toggleCustom(o.id)}
                />
                {o.label}
              </label>
            );
          })}
        </fieldset>
      )}

      {exercise === 'intervals' && (
        <fieldset className="ear-radios">
          <legend className="calibration-label">Forma de tocar</legend>
          {(Object.keys(INTERVAL_PLAYBACK_LABELS) as IntervalPlayback[]).map((p) => (
            <label key={p} className="ear-check">
              <input
                type="radio"
                name="ear-interval-playback"
                checked={settings.intervalPlayback === p}
                onChange={() => onChange({ intervalPlayback: p })}
              />
              {INTERVAL_PLAYBACK_LABELS[p]}
            </label>
          ))}
        </fieldset>
      )}
      {exercise === 'chords' && (
        <fieldset className="ear-radios">
          <legend className="calibration-label">Forma de tocar</legend>
          {(Object.keys(CHORD_PLAYBACK_LABELS) as ChordPlayback[]).map((p) => (
            <label key={p} className="ear-check">
              <input
                type="radio"
                name="ear-chord-playback"
                checked={settings.chordPlayback === p}
                onChange={() => onChange({ chordPlayback: p })}
              />
              {CHORD_PLAYBACK_LABELS[p]}
            </label>
          ))}
        </fieldset>
      )}
      {exercise === 'modes' && (
        <p className="tuning-changes">
          Suena la escala ascendente desde la tónica (una octava) y después el acorde de la tónica.
        </p>
      )}
    </div>
  );
}

export default EarSettingsPanel;
