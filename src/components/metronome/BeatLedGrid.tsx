// SPDX-License-Identifier: GPL-3.0-or-later
import type { CSSProperties } from 'react';
import {
  PULSE_ACCENT_LABELS,
  type BarPattern,
  type PulseAccent,
} from '../../core/rhythm/meters';

export interface BeatLedGridProps {
  readonly meterId: string;
  readonly pattern: BarPattern;
  readonly accents: readonly PulseAccent[];
  readonly litUnit: number | null;
  readonly barMuted: boolean;
  readonly hasCustomAccents: boolean;
  readonly onTogglePulse: (pulseIndex: number) => void;
  readonly onResetAccents: () => void;
}

/**
 * Rejilla táctil de pulsos y subdivisiones del metrónomo (Spec 017 §2.3 y §2.4).
 * Cada LED es un botón (`>= 44×44 px`) que rota fuerte → normal → silencio → fuerte; con más de
 * 8 pulsos pasa automáticamente a disposición en dos filas (p. ej. 13/8 = 7 + 6).
 */
export function BeatLedGrid({
  meterId,
  pattern,
  accents,
  litUnit,
  barMuted,
  hasCustomAccents,
  onTogglePulse,
  onResetAccents,
}: BeatLedGridProps) {
  const pulseCount = pattern.pulseLengths.length;
  const twoRows = pulseCount > 8;
  const mobileCols = Math.min(7, Math.ceil(pulseCount / 2));
  const desktopCols = pulseCount <= 16 ? Math.ceil(pulseCount / 2) : 8;

  const gridStyle = twoRows
    ? ({
        '--led-cols-mobile': mobileCols,
        '--led-cols-desktop': desktopCols,
      } as CSSProperties)
    : undefined;

  return (
    <div className="beat-leds-wrap">
      <div
        className={[
          'beat-leds',
          twoRows ? 'is-two-rows' : '',
          barMuted ? 'is-bar-muted' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={gridStyle}
        role="group"
        aria-label={`Pulsos del compás ${meterId}`}
      >
        {pattern.pulseLengths.map((_length, pulseIndex) => {
          const pulseSlots = pattern.slots.filter((slot) => slot.pulseIndex === pulseIndex);
          const headSlot = pulseSlots[0];
          const subSlots = pulseSlots.slice(1);
          const accent = accents[pulseIndex] ?? (pulseIndex === 0 ? 'strong' : 'normal');
          const headLit = headSlot !== undefined && litUnit === headSlot.unit;

          return (
            <div key={pulseIndex} className="beat-group">
              <button
                type="button"
                className={[
                  'beat-led-btn',
                  `is-accent-${accent}`,
                  headLit ? 'is-lit' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={`Pulso ${pulseIndex + 1}: ${PULSE_ACCENT_LABELS[accent]}`}
                aria-pressed={accent === 'strong' || accent === 'group'}
                onClick={() => onTogglePulse(pulseIndex)}
              >
                <span className="beat-led-disc" aria-hidden="true">
                  {accent === 'mute' ? '×' : ''}
                </span>
              </button>

              {subSlots.length > 0 && (
                <div className="beat-sub-dots" aria-hidden="true">
                  {subSlots.map((slot) => (
                    <span
                      key={slot.unit}
                      className={[
                        'beat-led',
                        'is-sub',
                        !slot.visual ? 'is-silent' : '',
                        litUnit === slot.unit ? 'is-lit' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    />
                  ))}
                </div>
              )}

              <span className="beat-group-label">{pulseIndex + 1}</span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="chip-btn beat-reset-btn"
        onClick={onResetAccents}
        disabled={!hasCustomAccents}
      >
        Restablecer acentos
      </button>
    </div>
  );
}
