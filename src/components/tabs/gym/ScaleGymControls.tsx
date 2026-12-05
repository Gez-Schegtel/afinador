// SPDX-License-Identifier: GPL-3.0-or-later
import type { Dispatch, SetStateAction } from 'react';
import type { ProgressionChord } from '../../../core/music/harmony';
import {
  SCALES_CATALOG,
  SCALE_CATEGORY_LABELS,
  SCALE_CATEGORY_ORDER,
  type ScaleCategory,
  type ScaleDefinition,
} from '../../../core/music/scales';
import {
  NECK_FRET_OPTIONS,
  defaultFretCount,
  stringLabel,
  type NeckFretCount,
  type TuningDefinition,
} from '../../../core/music/tunings';
import { useMediaQuery } from '../../../shell/useMediaQuery';
import {
  FINGERING_SYSTEM_LABELS,
  formatPositionLabel,
  formatStartRoot,
  isFingeringSystemAvailable,
  type FingeringSystem,
  type ScalePosition,
} from '../../../core/tabs/scale-fingering';
import {
  DRUM_BACKING_LABELS,
  MELODIC_PATTERN_LABELS,
  SCALE_ARTICULATION_LABELS,
  SCALE_BACKING_LABELS,
  SCALE_RHYTHM_LABELS,
  type DrumBackingStyle,
  type MelodicPatternId,
  type ScaleArticulation,
  type ScaleBackingMode,
  type ScaleRhythmFigure,
} from '../../../core/tabs/scale-generator';
import { TuningPicker } from '../../TuningPicker';
import { ROOTS_BY_PC, type ScaleGymState } from './useScaleGymState';

interface ScaleGymControlsProps {
  readonly state: ScaleGymState;
  readonly setState: Dispatch<SetStateAction<ScaleGymState>>;
  readonly tuningDef: TuningDefinition;
  readonly scaleDef: ScaleDefinition;
  readonly system: FingeringSystem;
  readonly sweepStringOptions: readonly (3 | 4 | 5)[];
  readonly sweepStrings: 3 | 4 | 5;
  readonly sweepChordLabels: string;
  readonly positions: readonly ScalePosition[];
  readonly position: number;
  readonly isNeckTour: boolean;
  readonly canDiagonal: boolean;
  readonly useDiagonal: boolean;
  readonly progressionChords: readonly ProgressionChord[];
  readonly statusMsg: string | null;
  readonly onPractice: () => void;
  readonly onSave: () => Promise<void>;
  readonly onEdit?: () => void;
}

/** Columna de controles y acciones del Gimnasio de Escalas y Arpegios. */
export function ScaleGymControls({
  state,
  setState,
  tuningDef,
  scaleDef,
  system,
  sweepStringOptions,
  sweepStrings,
  sweepChordLabels,
  positions,
  position,
  isNeckTour,
  canDiagonal,
  useDiagonal,
  progressionChords,
  statusMsg,
  onPractice,
  onSave,
  onEdit,
}: ScaleGymControlsProps) {
  // En celular el nombre completo no entra en el selector: la forma CAGED queda en la leyenda del
  // diapasón (Spec 029 §2.4).
  const isMobile = useMediaQuery('(max-width: 899px)');
  const positionOptionText = (pos: ScalePosition) =>
    isMobile && pos.shapeName
      ? formatPositionLabel(
          pos.index,
          pos.minFret,
          pos.maxFret,
          undefined,
          pos.startRoot ? formatStartRoot(pos.startRoot, tuningDef.notes.length) : undefined
        )
      : pos.label;

  return (
    <div className="panel-card gym-controls">
      <div className="target-header">
        <span className="calibration-label">GIMNASIO DE ESCALAS Y ARPEGIOS</span>
        <span className="tuning-changes">Generador determinístico (PPQ = 960)</span>
      </div>

      <label className="gym-field">
        <span>Categoría</span>
        <select
          className="target-select"
          value={state.category}
          onChange={(e) => {
            const category = e.target.value as ScaleCategory;
            const first = SCALES_CATALOG.find((s) => s.category === category);
            setState((prev) => ({
              ...prev,
              category,
              scaleId: first ? first.id : prev.scaleId,
            }));
          }}
        >
          {SCALE_CATEGORY_ORDER.map((cat) => (
            <option key={cat} value={cat}>
              {SCALE_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </label>

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Escala / Arpegio</span>
          <select
            className="target-select"
            value={state.scaleId}
            onChange={(e) => setState((prev) => ({ ...prev, scaleId: e.target.value }))}
          >
            {SCALES_CATALOG.filter((s) => s.category === state.category).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className="gym-field">
          <span>Tonalidad</span>
          <select
            className="target-select"
            value={state.rootPc}
            onChange={(e) => setState((prev) => ({ ...prev, rootPc: Number(e.target.value) }))}
          >
            {ROOTS_BY_PC.map((r) => (
              <option key={r.pc} value={r.pc}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <TuningPicker
        instrumentId={state.instrument}
        tuningId={state.tuningId}
        onChange={(instrument, tuningId) =>
          setState((prev) => ({
            ...prev,
            instrument,
            tuningId,
            stringIndex: 0,
            neckFrets: instrument !== prev.instrument ? defaultFretCount(instrument) : prev.neckFrets,
          }))
        }
      />

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Digitación</span>
          <select
            className="target-select"
            value={system}
            onChange={(e) =>
              setState((prev) => ({ ...prev, system: e.target.value as FingeringSystem }))
            }
          >
            {(Object.keys(FINGERING_SYSTEM_LABELS) as FingeringSystem[])
              .filter((sys) => isFingeringSystemAvailable(sys, scaleDef))
              .map((sys) => (
                <option key={sys} value={sys}>
                  {FINGERING_SYSTEM_LABELS[sys]}
                </option>
              ))}
          </select>
        </label>

        <label className="gym-field">
          <span>Trastes</span>
          <select
            className="target-select"
            value={state.neckFrets}
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                neckFrets: Number(e.target.value) as NeckFretCount,
              }))
            }
          >
            {NECK_FRET_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} trastes
              </option>
            ))}
          </select>
        </label>
      </div>

      {system === 'single-string' ? (
        <label className="gym-field">
          <span>Cuerda</span>
          <select
            className="target-select"
            value={state.stringIndex}
            onChange={(e) =>
              setState((prev) => ({ ...prev, stringIndex: Number(e.target.value) }))
            }
          >
            {tuningDef.notes.map((_, idx) => (
              <option key={idx} value={idx}>
                {stringLabel(tuningDef, idx)} cuerda
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="gym-field">
            <span>Posición</span>
            <select
              className="target-select gym-position-select"
              value={position}
              onChange={(e) =>
                setState((prev) => ({ ...prev, position: Number(e.target.value) }))
              }
            >
              {positions.map((pos) => (
                <option key={pos.index} value={pos.index}>
                  {positionOptionText(pos)}
                </option>
              ))}
            </select>
          </label>
          {positions.some((p) => p.startRoot) && (
            <p className="tuning-changes gym-hint">
              También podés tocar una tónica del mástil para empezar desde ahí.
            </p>
          )}
        </>
      )}

      {system === 'sweep' && (
        <div className="gym-row-2">
          <label className="gym-field">
            <span>Cuerdas del sweep</span>
            <select
              className="target-select"
              value={sweepStrings}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  sweepStrings: Number(e.target.value) as 3 | 4 | 5,
                }))
              }
            >
              {sweepStringOptions.map((n) => (
                <option key={n} value={n}>
                  {n} cuerdas
                </option>
              ))}
            </select>
          </label>
          <p className="tuning-changes gym-hint">
            {scaleDef.isArpeggio
              ? 'Cada posición es una inversión del arpegio, de la más grave a la más aguda del mástil.'
              : `Se barre el arpegio de la escala (${sweepChordLabels}). Cada posición es una inversión.`}
          </p>
        </div>
      )}

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Patrón melódico</span>
          <select
            className="target-select"
            value={state.pattern}
            onChange={(e) =>
              setState((prev) => ({ ...prev, pattern: e.target.value as MelodicPatternId }))
            }
          >
            {(Object.keys(MELODIC_PATTERN_LABELS) as MelodicPatternId[]).map((pat) => (
              <option key={pat} value={pat}>
                {MELODIC_PATTERN_LABELS[pat]}
              </option>
            ))}
          </select>
        </label>

        <label className="gym-field">
          <span>Figura rítmica</span>
          <select
            className="target-select"
            value={state.rhythm}
            onChange={(e) =>
              setState((prev) => ({ ...prev, rhythm: e.target.value as ScaleRhythmFigure }))
            }
          >
            {(Object.keys(SCALE_RHYTHM_LABELS) as ScaleRhythmFigure[]).map((fig) => (
              <option key={fig} value={fig}>
                {SCALE_RHYTHM_LABELS[fig]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isNeckTour && canDiagonal && (
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={state.diagonal3nps}
            onChange={(e) =>
              setState((prev) => ({ ...prev, diagonal3nps: e.target.checked }))
            }
          />
          <span>Escala diagonal (3NPS) · una sola pasada cambiando en cada cuerda</span>
        </label>
      )}

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Articulación</span>
          <select
            className="target-select"
            value={state.articulation}
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                articulation: e.target.value as ScaleArticulation,
              }))
            }
          >
            {(Object.keys(SCALE_ARTICULATION_LABELS) as ScaleArticulation[]).map((art) => (
              <option key={art} value={art}>
                {SCALE_ARTICULATION_LABELS[art]}
              </option>
            ))}
          </select>
        </label>

        <label className="gym-field">
          <span>Tempo ({state.bpm} BPM)</span>
          <input
            type="range"
            min={40}
            max={240}
            step={5}
            value={state.bpm}
            onChange={(e) => setState((prev) => ({ ...prev, bpm: Number(e.target.value) }))}
          />
        </label>
      </div>

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Batería</span>
          <select
            className="target-select"
            value={state.drumStyle}
            onChange={(e) =>
              setState((prev) => ({ ...prev, drumStyle: e.target.value as DrumBackingStyle }))
            }
          >
            {(Object.keys(DRUM_BACKING_LABELS) as DrumBackingStyle[]).map((ds) => (
              <option key={ds} value={ds}>
                {DRUM_BACKING_LABELS[ds]}
              </option>
            ))}
          </select>
        </label>

        <label className="gym-field">
          <span>Acompañamiento</span>
          <select
            className="target-select"
            value={state.backing}
            onChange={(e) =>
              setState((prev) => ({ ...prev, backing: e.target.value as ScaleBackingMode }))
            }
          >
            {(Object.keys(SCALE_BACKING_LABELS) as ScaleBackingMode[]).map((bm) => (
              <option key={bm} value={bm}>
                {SCALE_BACKING_LABELS[bm]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {state.backing === 'progression' && (
        <p className="tuning-changes">
          {progressionChords.length > 1
            ? `Progresión: ${progressionChords.map((c) => c.symbol).join(' – ')}`
            : `Esta escala mantiene acorde pedal (${progressionChords[0]?.symbol ?? ''}).`}
        </p>
      )}

      <label className="toggle-row">
        <input
          type="checkbox"
          checked={system === 'sweep' ? false : state.fromRoot}
          disabled={system === 'sweep'}
          onChange={(e) => setState((prev) => ({ ...prev, fromRoot: e.target.checked }))}
        />
        <span>
          Empezar y terminar en la tónica
          {system === 'sweep' ? ' (en sweep manda la inversión elegida)' : ''}
        </span>
      </label>

      {!useDiagonal &&
        (state.pattern === 'thirds' ||
          state.pattern === 'groups-3' ||
          state.pattern === 'groups-4') && (
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={state.repeatTurn}
              onChange={(e) => setState((prev) => ({ ...prev, repeatTurn: e.target.checked }))}
            />
            <span>Repetir la nota del giro (arriba al empezar a bajar)</span>
          </label>
        )}

      <div className="gym-actions">
        <button type="button" className="chip-btn is-active" onClick={onPractice}>
          Practicar ahora
        </button>
        <button type="button" className="chip-btn" onClick={() => void onSave()}>
          Guardar en Mi Biblioteca
        </button>
        {onEdit && (
          <button type="button" className="chip-btn" onClick={onEdit}>
            Abrir en Editor
          </button>
        )}
      </div>

      {statusMsg && (
        <p className="info-banner tabs-subroute-note" role="status">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
