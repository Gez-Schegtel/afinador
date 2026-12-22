// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Paneles desplegables del Modo Práctica (Spec 009): Speed Trainer, mezclador, transposición,
 * bucles guardados y ajustes del visor. Son presentacionales: el estado y el motor de audio
 * viven en `PracticePlayer`, que les pasa valores y acciones.
 */

import { useRef, type ChangeEvent } from 'react';
import type { PracticeLayoutMode, PracticePreferences } from '../../audio/tab-audio-engine';
import type { ScoreTrack } from '../../core/tabs/model';
import { MAX_TRANSPOSITION_ST, MIN_TRANSPOSITION_ST } from '../../core/tabs/practice-state';
import {
  MAX_PLAYBACK_SPEED_PCT,
  MIN_PLAYBACK_SPEED_PCT,
  formatSpeedTrainerProgress,
  normalizeSpeedTrainerConfig,
  type SpeedTrainerConfig,
  type SpeedTrainerState,
} from '../../core/tabs/speed-trainer';
import type { SavedLoopPreset } from '../../storage/tabs-db';

export type PracticeDrawerId =
  | 'none'
  | 'mixer'
  | 'speed-trainer'
  | 'loops'
  | 'transpose'
  | 'settings';

export const PRACTICE_DRAWER_TITLES: Readonly<Record<Exclude<PracticeDrawerId, 'none'>, string>> = {
  mixer: 'Mezclador Multipista y SoundFont (.sf2)',
  'speed-trainer': 'Entrenador Progresivo de Velocidad (Speed Trainer)',
  loops: 'Bucles A–B Guardados',
  transpose: 'Transposición (−12 a +12 semitonos)',
  settings: 'Ajustes de Visor y Atajos',
};

export interface TrackMixState {
  volume: number; // 0..1.5
  pan: number; // -1..+1
  mute: boolean;
  solo: boolean;
}

const DEFAULT_MIX: TrackMixState = { volume: 1, pan: 0, mute: false, solo: false };

type Updater<T> = (update: (prev: T) => T) => void;

export function SpeedTrainerDrawer({
  config,
  state,
  onConfigChange,
  onToggle,
}: {
  config: SpeedTrainerConfig;
  state: SpeedTrainerState;
  onConfigChange: Updater<SpeedTrainerConfig>;
  onToggle: () => void;
}) {
  const patch = (p: Partial<SpeedTrainerConfig>) =>
    onConfigChange((c) => normalizeSpeedTrainerConfig({ ...c, ...p }));
  return (
    <div className="practice-drawer-grid">
      <label className="tuning-field">
        <span>Inicio ({config.initialPct}%)</span>
        <input
          type="range"
          min={MIN_PLAYBACK_SPEED_PCT}
          max={MAX_PLAYBACK_SPEED_PCT}
          step={5}
          value={config.initialPct}
          onChange={(e) => patch({ initialPct: Number(e.target.value) })}
        />
      </label>
      <label className="tuning-field">
        <span>Meta ({config.targetPct}%)</span>
        <input
          type="range"
          min={MIN_PLAYBACK_SPEED_PCT}
          max={MAX_PLAYBACK_SPEED_PCT}
          step={5}
          value={config.targetPct}
          onChange={(e) => patch({ targetPct: Number(e.target.value) })}
        />
      </label>
      <label className="tuning-field">
        <span>Paso (+{config.stepPct}%)</span>
        <input
          type="number"
          className="target-select"
          min={1}
          max={50}
          value={config.stepPct}
          onChange={(e) => patch({ stepPct: Number(e.target.value) })}
        />
      </label>
      <label className="tuning-field">
        <span>Vueltas por etapa</span>
        <input
          type="number"
          className="target-select"
          min={1}
          max={16}
          value={config.loopsPerStage}
          onChange={(e) => patch({ loopsPerStage: Number(e.target.value) })}
        />
      </label>
      <div className="tabs-toolbar-actions">
        <button
          type="button"
          className={`chip-btn ${state.active ? 'is-active' : ''}`}
          onClick={onToggle}
        >
          {state.active ? 'Desactivar Speed Trainer' : 'Iniciar Speed Trainer'}
        </button>
        <span className="origin-badge">{formatSpeedTrainerProgress(config, state)}</span>
      </div>
    </div>
  );
}

export function MixerDrawer({
  tracks,
  mixStates,
  masterVol,
  onMasterVolChange,
  metronomeVol,
  onMetronomeVolChange,
  onTrackMix,
  manualTrackChanges,
  onManualTrackChangesChange,
  userSoundFontName,
  onPickSoundFont,
  onUseBuiltInSoundFont,
}: {
  tracks: readonly ScoreTrack[];
  mixStates: readonly TrackMixState[];
  masterVol: number;
  onMasterVolChange: (volume: number) => void;
  metronomeVol: number;
  onMetronomeVolChange: (volume: number) => void;
  onTrackMix: (trackIdx: number, patch: Partial<TrackMixState>) => void;
  manualTrackChanges: boolean;
  onManualTrackChangesChange: (enabled: boolean) => void;
  userSoundFontName?: string | null;
  onPickSoundFont: (e: ChangeEvent<HTMLInputElement>) => void;
  /** Ausente si no se puede volver al SoundFont integrado. */
  onUseBuiltInSoundFont?: () => void;
}) {
  const sfInputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="mixer-panel">
      <div className="practice-drawer-grid">
        <label className="tuning-field">
          <span>Volumen Maestro ({Math.round(masterVol * 100)}%)</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={masterVol}
            onChange={(e) => onMasterVolChange(Number(e.target.value))}
          />
        </label>
        <label className="tuning-field">
          <span>Volumen Metrónomo ({Math.round(metronomeVol * 100)}%)</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={metronomeVol}
            onChange={(e) => onMetronomeVolChange(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="mixer-tracks-list">
        {tracks.map((track, idx) => {
          const mix = mixStates[idx] ?? DEFAULT_MIX;
          return (
            <div key={track.id} className="mixer-track-row">
              <strong>{track.name}</strong>
              <label className="tabs-theme-label">
                <span>Vol {Math.round(mix.volume * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={mix.volume}
                  onChange={(e) => onTrackMix(idx, { volume: Number(e.target.value) })}
                />
              </label>
              <label className="tabs-theme-label">
                <span>Pan {mix.pan === 0 ? 'C' : mix.pan < 0 ? 'L' : 'R'}</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.25}
                  value={mix.pan}
                  onChange={(e) => onTrackMix(idx, { pan: Number(e.target.value) })}
                />
              </label>
              <div className="tabs-toolbar-actions">
                <button
                  type="button"
                  className={`chip-btn ${mix.mute ? 'is-active' : ''}`}
                  onClick={() => onTrackMix(idx, { mute: !mix.mute })}
                >
                  Mute
                </button>
                <button
                  type="button"
                  className={`chip-btn ${mix.solo ? 'is-active' : ''}`}
                  onClick={() => onTrackMix(idx, { solo: !mix.solo })}
                >
                  Solo
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="tabs-toolbar-actions">
        <button
          type="button"
          className="chip-btn"
          onClick={() => tracks.forEach((_, idx) => onTrackMix(idx, DEFAULT_MIX))}
        >
          Restablecer mezcla
        </button>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={manualTrackChanges}
            onChange={(e) => onManualTrackChangesChange(e.target.checked)}
          />
          <span>Marcadores manuales de cambio de pista</span>
        </label>

        <input ref={sfInputRef} type="file" hidden accept=".sf2" onChange={onPickSoundFont} />
        <button type="button" className="chip-btn" onClick={() => sfInputRef.current?.click()}>
          Cargar .sf2 propio {userSoundFontName ? `(${userSoundFontName})` : ''}
        </button>
        {userSoundFontName && onUseBuiltInSoundFont && (
          <button type="button" className="chip-btn" onClick={onUseBuiltInSoundFont}>
            Usar el sonido de la app
          </button>
        )}
      </div>
    </div>
  );
}

export function TransposeDrawer({
  semitones,
  onChange,
  soundingLabel,
}: {
  semitones: number;
  onChange: (semitones: number) => void;
  soundingLabel: string;
}) {
  return (
    <div className="practice-drawer-grid">
      <label className="tuning-field">
        <span>Semitonos ({semitones > 0 ? `+${semitones}` : semitones} st)</span>
        <input
          type="range"
          min={MIN_TRANSPOSITION_ST}
          max={MAX_TRANSPOSITION_ST}
          step={1}
          value={semitones}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </label>
      <div className="tabs-toolbar-actions">
        <button type="button" className="chip-btn" onClick={() => onChange(semitones - 1)}>
          -1 st
        </button>
        <button type="button" className="chip-btn" onClick={() => onChange(0)}>
          0 (Original)
        </button>
        <button type="button" className="chip-btn" onClick={() => onChange(semitones + 1)}>
          +1 st
        </button>
      </div>
      <p className="tuning-changes">Sonando en: {soundingLabel}</p>
    </div>
  );
}

export function LoopsDrawer({
  startBar,
  endBar,
  newLoopName,
  onNewLoopNameChange,
  onSave,
  savedLoops,
  onSelectLoop,
  onDeleteLoop,
}: {
  startBar: number;
  endBar: number;
  newLoopName: string;
  onNewLoopNameChange: (name: string) => void;
  /** Ausente si no se pueden guardar bucles (p. ej. partitura temporal). */
  onSave?: () => void;
  savedLoops: readonly SavedLoopPreset[];
  onSelectLoop: (loop: SavedLoopPreset) => void;
  onDeleteLoop?: (loopId: string) => void;
}) {
  return (
    <div className="mixer-panel">
      {onSave && (
        <div className="library-filter-row">
          <input
            type="text"
            className="target-select"
            placeholder={`Nombre (Compases ${startBar + 1}–${endBar + 1})`}
            value={newLoopName}
            onChange={(e) => onNewLoopNameChange(e.target.value)}
          />
          <button type="button" className="chip-btn is-active" onClick={onSave}>
            Guardar bucle A–B actual
          </button>
        </div>
      )}
      {savedLoops.length === 0 ? (
        <p className="tuning-changes">No hay bucles guardados para este tema todavía.</p>
      ) : (
        <div className="preset-chips">
          {savedLoops.map((lp) => (
            <span key={lp.id} className="saved-loop-pill">
              <button type="button" className="chip-btn" onClick={() => onSelectLoop(lp)}>
                {lp.name} ({lp.startBar + 1}–{lp.endBar + 1})
              </button>
              {onDeleteLoop && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => onDeleteLoop(lp.id)}
                  aria-label={`Borrar ${lp.name}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function SettingsDrawer({
  prefs,
  onPrefsChange,
}: {
  prefs: PracticePreferences;
  onPrefsChange: Updater<PracticePreferences>;
}) {
  return (
    <div className="practice-drawer-grid">
      <label className="tuning-field">
        <span>Zoom ({prefs.zoomPct}%)</span>
        <input
          type="range"
          min={50}
          max={200}
          step={10}
          value={prefs.zoomPct}
          onChange={(e) => onPrefsChange((p) => ({ ...p, zoomPct: Number(e.target.value) }))}
        />
      </label>
      <label className="tuning-field">
        <span>Orientación</span>
        <select
          className="target-select"
          value={prefs.layoutMode}
          onChange={(e) =>
            onPrefsChange((p) => ({ ...p, layoutMode: e.target.value as PracticeLayoutMode }))
          }
        >
          <option value="page">Multipágina vertical</option>
          <option value="horizontal">Tira horizontal continua</option>
        </select>
      </label>
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={prefs.autoScroll}
          onChange={(e) => onPrefsChange((p) => ({ ...p, autoScroll: e.target.checked }))}
        />
        <span>Auto-scroll inteligente</span>
      </label>
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={prefs.leftHanded}
          onChange={(e) => onPrefsChange((p) => ({ ...p, leftHanded: e.target.checked }))}
        />
        <span>Modo para zurdos</span>
      </label>
      <p className="tuning-changes desktop-shortcut-hint">
        Atajos: Espacio (Play/Pausa) · ←/→ (Compás) · Home (Inicio) · L (Loop) · [ / ]
        (Velocidad) · M (Metrónomo) · C (Count-in) · S (Solo) · Shift+M (Silenciar mi pista) · E
        (Editar).
      </p>
    </div>
  );
}
