// SPDX-License-Identifier: GPL-3.0-or-later
import { describeVoicing } from '../../core/music/a11y-descriptions';
import { formatOmittedDegrees, type ChordQuality } from '../../core/music/chords';
import { mod12, type PitchName } from '../../core/music/spelling';
import { type TuningDefinition } from '../../core/music/tunings';
import { movableShapeName, voicingTab, type Voicing } from '../../core/music/voicings';
import { ChordDiagram } from './ChordDiagram';

export interface VoicingLabelInfo {
  readonly degree: string;
  readonly note: string;
  readonly isRoot: boolean;
}

interface VoicingGridProps {
  readonly voicings: readonly Voicing[];
  readonly hasMore: boolean;
  readonly tuning: TuningDefinition;
  readonly midis: readonly number[];
  readonly root: PitchName;
  readonly quality: ChordQuality;
  readonly bassPitch?: PitchName;
  readonly symbol: string;
  readonly labelMode: 'degree' | 'note';
  readonly labelByPc: ReadonlyMap<number, VoicingLabelInfo>;
  readonly onPlayVoicing: (v: Voicing) => void;
  readonly onShowMore: () => void;
  readonly registerCardRef: (index: number, el: HTMLElement | null) => void;
}

/** Grilla de diagramas de digitación con botón «Mostrar más digitaciones» (Specs 003, 018 y 032). */
export function VoicingGrid({
  voicings,
  hasMore,
  tuning,
  midis,
  root,
  quality,
  bassPitch,
  symbol,
  labelMode,
  labelByPc,
  onPlayVoicing,
  onShowMore,
  registerCardRef,
}: VoicingGridProps) {
  if (voicings.length === 0) {
    return (
      <p className="idle-hint">
        No hay digitaciones cómodas (≤ 4 trastes y 4 dedos) en esa zona para este acorde y bajo en
        esta afinación.
      </p>
    );
  }

  return (
    <>
      <div className="voicing-grid">
        {voicings.map((v, index) => {
          const tab = voicingTab(v.frets);
          const info = v.midis.map((m) => (m === null ? null : (labelByPc.get(mod12(m)) ?? null)));
          const shape = movableShapeName(v, midis, root);
          const diagramAria = describeVoicing(v, tuning, {
            root,
            quality,
            bass: bassPitch,
          });
          return (
            <figure
              key={tab}
              className="voicing-card"
              tabIndex={-1}
              ref={(el) => registerCardRef(index, el)}
            >
              <ChordDiagram
                frets={v.frets}
                labels={info.map((x) => (x ? (labelMode === 'degree' ? x.degree : x.note) : null))}
                rootStrings={info.map((x) => x?.isRoot ?? false)}
                barre={v.barre}
                ariaLabel={diagramAria}
              />
              <figcaption>
                <span className="voicing-tab">{tab}</span>
                <span className="voicing-position">
                  {v.position === 0 ? 'Posición abierta' : `Traste ${v.position}`}
                  {v.omittedDegrees.length > 0
                    ? ` · ${formatOmittedDegrees(v.omittedDegrees, 'short')}`
                    : ''}
                </span>
                {shape && <span className="voicing-shape-badge">{shape}</span>}
                <button
                  type="button"
                  className="chip-btn voicing-play-btn"
                  aria-label={`Escuchar ${symbol}, cifrado ${tab}`}
                  onClick={() => onPlayVoicing(v)}
                >
                  ▶ Escuchar
                </button>
              </figcaption>
            </figure>
          );
        })}
      </div>
      {hasMore && (
        <div className="voicing-more-wrap">
          <button type="button" className="chip-btn voicing-more-btn" onClick={onShowMore}>
            Mostrar más digitaciones
          </button>
        </div>
      )}
    </>
  );
}
