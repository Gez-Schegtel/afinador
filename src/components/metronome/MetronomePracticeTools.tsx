// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import {
  MAX_BPM,
  MAX_GAP_BARS,
  MAX_TRAINER_BARS,
  MAX_TRAINER_STEP,
  MIN_BPM,
  MIN_GAP_BARS,
  MIN_TRAINER_BARS,
  MIN_TRAINER_STEP,
  type GapConfig,
  type TrainerConfig,
} from '../../core/rhythm/meters';

export interface MetronomePracticeToolsProps {
  readonly trainer: TrainerConfig;
  readonly gap: GapConfig;
  readonly onChangeTrainer: (next: TrainerConfig) => void;
  readonly onChangeGap: (next: GapConfig) => void;
}

function NumericInput({
  label,
  ariaLabel,
  value,
  min,
  max,
  onCommit,
}: {
  readonly label: string;
  readonly ariaLabel: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onCommit: (next: number) => void;
}) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number.parseInt(text, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      setText(String(clamped));
      onCommit(clamped);
    } else {
      setText(String(value));
    }
  };

  return (
    <label className="practice-field">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={text}
        aria-label={ariaLabel}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          if (/^\d+$/.test(raw.trim())) {
            const parsed = Number.parseInt(raw, 10);
            if (parsed >= min && parsed <= max) {
              onCommit(parsed);
            }
          }
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

/** Paneles plegables de subida progresiva de tempo y compases mudos (Spec 017 §2.6 y §2.8). */
export function MetronomePracticeTools({
  trainer,
  gap,
  onChangeTrainer,
  onChangeGap,
}: MetronomePracticeToolsProps) {
  const anyActive = trainer.enabled || gap.enabled;

  return (
    <details className="target-card practice-tools-card">
      <summary className="practice-tools-summary">
        <span className="calibration-label">HERRAMIENTAS DE PRÁCTICA</span>
        {anyActive && <span className="practice-active-badge">Activa</span>}
      </summary>

      <div className="practice-tools-body">
        <div className="practice-block">
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={trainer.enabled}
              onChange={(e) => onChangeTrainer({ ...trainer, enabled: e.target.checked })}
            />
            <span>Subida progresiva de tempo</span>
          </label>
          <div className="practice-fields-grid">
            <NumericInput
              label="Desde"
              ariaLabel="BPM inicial"
              value={trainer.from}
              min={MIN_BPM}
              max={MAX_BPM}
              onCommit={(from) =>
                onChangeTrainer({ ...trainer, from, to: Math.max(from, trainer.to) })
              }
            />
            <NumericInput
              label="Hasta"
              ariaLabel="BPM final"
              value={trainer.to}
              min={trainer.from}
              max={MAX_BPM}
              onCommit={(to) =>
                onChangeTrainer({ ...trainer, to: Math.max(trainer.from, to) })
              }
            />
            <NumericInput
              label="+BPM"
              ariaLabel="Incremento en BPM"
              value={trainer.step}
              min={MIN_TRAINER_STEP}
              max={MAX_TRAINER_STEP}
              onCommit={(step) => onChangeTrainer({ ...trainer, step })}
            />
            <NumericInput
              label="Compases"
              ariaLabel="Cada cuántos compases"
              value={trainer.everyBars}
              min={MIN_TRAINER_BARS}
              max={MAX_TRAINER_BARS}
              onCommit={(everyBars) => onChangeTrainer({ ...trainer, everyBars })}
            />
          </div>
        </div>

        <div className="practice-block">
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={gap.enabled}
              onChange={(e) => onChangeGap({ ...gap, enabled: e.target.checked })}
            />
            <span>Compases mudos</span>
          </label>
          <div className="practice-fields-grid practice-fields-two">
            <NumericInput
              label="Suena"
              ariaLabel="Compases que suenan"
              value={gap.playBars}
              min={MIN_GAP_BARS}
              max={MAX_GAP_BARS}
              onCommit={(playBars) => onChangeGap({ ...gap, playBars })}
            />
            <NumericInput
              label="Calla"
              ariaLabel="Compases mudos"
              value={gap.muteBars}
              min={MIN_GAP_BARS}
              max={MAX_GAP_BARS}
              onCommit={(muteBars) => onChangeGap({ ...gap, muteBars })}
            />
          </div>
        </div>
      </div>
    </details>
  );
}
