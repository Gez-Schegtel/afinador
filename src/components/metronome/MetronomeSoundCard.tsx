// SPDX-License-Identifier: GPL-3.0-or-later
import {
  DEFAULT_VOLUME,
  SOUND_LABELS,
  subdivisionLabel,
  type MeterDenominator,
  type MetronomeSettings,
  type MetronomeSound,
  type SubdivisionMode,
} from '../../core/rhythm/meters';

const SOUND_ORDER: readonly MetronomeSound[] = ['classic', 'wood', 'cowbell', 'beep'];

export interface MetronomeSoundCardProps {
  readonly subdivision: SubdivisionMode;
  readonly subdivisionOptions: readonly SubdivisionMode[];
  readonly denominator: MeterDenominator;
  readonly sound: MetronomeSound;
  readonly volume: number;
  readonly onChange: (patch: Partial<Pick<MetronomeSettings, 'subdivision' | 'sound' | 'volume'>>) => void;
}

/** Tarjeta «Subdivisión y sonido» del metrónomo (Spec 017 §2.8): subdivisión, sonido del clic y volumen. */
export function MetronomeSoundCard({
  subdivision,
  subdivisionOptions,
  denominator,
  sound,
  volume,
  onChange,
}: MetronomeSoundCardProps) {
  return (
    <section className="target-card" aria-label="Subdivisión y sonido">
      <div className="sub-sound-block">
        <span className="meter-sub-label">Subdivisión</span>
        <div className="preset-chips" role="group" aria-label="Subdivisión">
          {subdivisionOptions.map((mode) => {
            const active = subdivision === mode;
            return (
              <button
                key={mode}
                type="button"
                className={`chip-btn ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onChange({ subdivision: mode })}
              >
                {subdivisionLabel(mode, denominator)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="sub-sound-block">
        <span className="meter-sub-label">Sonido</span>
        <div className="preset-chips" role="group" aria-label="Sonido del clic">
          {SOUND_ORDER.map((snd) => {
            const active = sound === snd;
            return (
              <button
                key={snd}
                type="button"
                className={`chip-btn ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onChange({ sound: snd })}
              >
                {SOUND_LABELS[snd]}
              </button>
            );
          })}
        </div>
      </div>

      <label className="volume-row">
        <span className="meter-sub-label">Volumen</span>
        <input
          type="range"
          min={0}
          max={100}
          value={volume}
          onChange={(e) =>
            onChange({
              volume: Number.parseInt(e.target.value, 10) || 0,
            })
          }
          aria-label="Volumen del clic"
        />
        <span className="volume-value">{volume ?? DEFAULT_VOLUME}%</span>
      </label>
    </section>
  );
}
