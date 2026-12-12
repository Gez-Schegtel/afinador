// SPDX-License-Identifier: GPL-3.0-or-later
/** Barra de secciones y bucle A–B sobre la partitura (Spec 012). */

import type { Dispatch, SetStateAction } from 'react';
import type { SpeedTrainerState } from '../../core/tabs/speed-trainer';
import type { SavedLoopPreset } from '../../storage/tabs-db';
import type { PracticeDrawerId } from './PracticeDrawers';

export interface PracticeSectionStripProps {
  readonly savedLoops: readonly SavedLoopPreset[];
  readonly drawer: PracticeDrawerId;
  readonly setDrawer: Dispatch<SetStateAction<PracticeDrawerId>>;
  readonly loopEnabled: boolean;
  readonly setLoopEnabled: Dispatch<SetStateAction<boolean>>;
  readonly loopStartBar: number;
  readonly setLoopStartBar: Dispatch<SetStateAction<number>>;
  readonly loopEndBar: number;
  readonly setLoopEndBar: Dispatch<SetStateAction<number>>;
  readonly trainerState: SpeedTrainerState;
  readonly totalBars: number;
  readonly sectionMarkers: { barIndex: number; label: string; tick: number }[];
  readonly jumpToBar: (barIdx: number) => void;
  readonly toggleSpeedTrainer: (enable?: boolean) => void;
}

export function PracticeSectionStrip({
  savedLoops,
  drawer,
  setDrawer,
  loopEnabled,
  setLoopEnabled,
  loopStartBar,
  setLoopStartBar,
  loopEndBar,
  setLoopEndBar,
  trainerState,
  totalBars,
  sectionMarkers,
  jumpToBar,
  toggleSpeedTrainer,
}: PracticeSectionStripProps) {
  return (
    <div className="practice-section-strip">
      <div className="preset-chips">
        {sectionMarkers.map((sec) => (
          <button
            key={`${sec.barIndex}-${sec.label}`}
            type="button"
            className="chip-btn"
            onClick={() => jumpToBar(sec.barIndex)}
          >
            {sec.label} ({sec.barIndex + 1})
          </button>
        ))}
      </div>

      <div className="practice-loop-bar">
        <button
          type="button"
          className={`chip-btn ${loopEnabled ? 'is-active' : ''}`}
          onClick={() => {
            const next = !loopEnabled;
            setLoopEnabled(next);
            if (!next && trainerState.active) toggleSpeedTrainer(false);
          }}
        >
          {loopEnabled ? 'Bucle A–B ON' : 'Bucle A–B'}
        </button>
        <label className="tabs-theme-label">
          <span>A</span>
          <input
            type="number"
            className="target-select bar-num-input"
            min={1}
            max={totalBars}
            value={loopStartBar + 1}
            onChange={(e) => {
              const a = Math.max(0, Math.min(totalBars - 1, Number(e.target.value) - 1));
              setLoopStartBar(Math.min(a, loopEndBar));
              setLoopEnabled(true);
            }}
            aria-label="Compás inicial del bucle"
          />
        </label>
        <label className="tabs-theme-label">
          <span>B</span>
          <input
            type="number"
            className="target-select bar-num-input"
            min={1}
            max={totalBars}
            value={loopEndBar + 1}
            onChange={(e) => {
              const b = Math.max(0, Math.min(totalBars - 1, Number(e.target.value) - 1));
              setLoopEndBar(Math.max(b, loopStartBar));
              setLoopEnabled(true);
            }}
            aria-label="Compás final del bucle"
          />
        </label>
        {loopEnabled && (
          <button
            type="button"
            className="chip-btn"
            onClick={() => {
              setLoopEnabled(false);
              if (trainerState.active) toggleSpeedTrainer(false);
            }}
          >
            Limpiar
          </button>
        )}
        <button
          type="button"
          className={`chip-btn ${drawer === 'loops' ? 'is-active' : ''}`}
          onClick={() => setDrawer((d) => (d === 'loops' ? 'none' : 'loops'))}
        >
          Bucles ({savedLoops.length})
        </button>
      </div>
    </div>
  );
}
