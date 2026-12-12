// SPDX-License-Identifier: GPL-3.0-or-later
import { MAX_BPM, MIN_BPM } from '../../core/rhythm/meters';

export interface MetronomeTempoCardProps {
  readonly bpm: number;
  /** Lo que muestra el campo: el borrador mientras se escribe o el tempo vigente. */
  readonly bpmInput: string;
  readonly unitSymbol: string;
  readonly beatUnitName: string;
  readonly onStep: (delta: number) => void;
  readonly onDraftChange: (text: string) => void;
  readonly onCommit: () => void;
  readonly onTap: () => void;
}

/** Tarjeta «TEMPO» del metrónomo (Spec 017 §2.8): pasos de ±1 y ±5, campo de BPM y Tap. */
export function MetronomeTempoCard({
  bpm,
  bpmInput,
  unitSymbol,
  beatUnitName,
  onStep,
  onDraftChange,
  onCommit,
  onTap,
}: MetronomeTempoCardProps) {
  return (
    <section className="calibration-card" aria-label="Tempo">
      <div className="calibration-header">
        <div className="calibration-title-group">
          <span className="calibration-label">TEMPO</span>
          <span className="calibration-range">
            {MIN_BPM}–{MAX_BPM} · BPM de {beatUnitName} ({unitSymbol})
          </span>
        </div>
        <div className="calibration-stepper">
          <button
            type="button"
            className="step-btn"
            onClick={() => onStep(-5)}
            disabled={bpm <= MIN_BPM}
            aria-label="Bajar 5 BPM"
          >
            −5
          </button>
          <button
            type="button"
            className="step-btn step-btn-fine"
            onClick={() => onStep(-1)}
            disabled={bpm <= MIN_BPM}
            aria-label="Bajar 1 BPM"
          >
            −1
          </button>
          <label className="hz-input-wrap">
            <span className="hz-prefix">{unitSymbol}</span>
            <input
              type="number"
              inputMode="numeric"
              min={MIN_BPM}
              max={MAX_BPM}
              step="1"
              value={bpmInput}
              onChange={(e) => onDraftChange(e.target.value)}
              onBlur={onCommit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              aria-label="Tempo en BPM"
            />
            <span className="hz-suffix">BPM</span>
          </label>
          <button
            type="button"
            className="step-btn step-btn-fine"
            onClick={() => onStep(1)}
            disabled={bpm >= MAX_BPM}
            aria-label="Subir 1 BPM"
          >
            +1
          </button>
          <button
            type="button"
            className="step-btn"
            onClick={() => onStep(5)}
            disabled={bpm >= MAX_BPM}
            aria-label="Subir 5 BPM"
          >
            +5
          </button>
          <button
            type="button"
            className="step-btn tap-btn"
            onClick={onTap}
            title="Marcar tempo manualmente (tecla T)"
          >
            Tap
          </button>
        </div>
      </div>
    </section>
  );
}
