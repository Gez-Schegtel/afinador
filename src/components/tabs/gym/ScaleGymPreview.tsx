// SPDX-License-Identifier: GPL-3.0-or-later
import { useMemo } from 'react';
import {
  DIMINISHED_SCALE_IDS,
  DIMINISHED_SPELLING_NOTE,
  displayDegreeSpellings,
  doubleAccidentalNote,
  type ScaleCategory,
  type ScaleDefinition,
} from '../../../core/music/scales';
import { formatPitchName, pitchClassOf, spelledToMidi, spokenPitchName, type PitchName } from '../../../core/music/spelling';
import type { TuningDefinition } from '../../../core/music/tunings';
import {
  buildFretboardScaleMap,
  type FrettedScaleNote,
  type ScalePosition,
} from '../../../core/tabs/scale-fingering';
import { formatExerciseSeconds, type TonalCenter } from '../../../core/tabs/scale-multi-position';
import type { ChordDictionaryParams } from '../../../navigation/routes';
import { InfoTip } from '../../InfoTip';
import { ScaleNeckMap, type NeckLabelMode, type NeckSelection } from '../ScaleNeckMap';
import { ScaleHarmonyPanel } from './ScaleHarmonyPanel';

interface ScaleGymPreviewProps {
  readonly scaleDef: ScaleDefinition;
  readonly rootPitch: PitchName;
  readonly spelledNotes: readonly PitchName[];
  readonly tuningDef: TuningDefinition;
  readonly maxFret: number;
  readonly positions: readonly ScalePosition[];
  readonly position: number;
  readonly chordPcs: ReadonlySet<number>;
  readonly harmonyMode: 'triads' | 'sevenths';
  readonly labelMode: NeckLabelMode;
  readonly leftHanded: boolean;
  readonly verticalNeck: boolean;
  readonly highlightNotes?: readonly FrettedScaleNote[];
  /** Con «Varias» o «Todo el mástil»: qué posiciones entran y si se marcan tocando el mástil. */
  readonly selection?: NeckSelection;
  /** Par de tónicas de las relativas enlazadas, la elegida primero (Spec 049 §2.3). */
  readonly relatives: readonly [TonalCenter, TonalCenter] | null;
  readonly length: { readonly notes: number; readonly seconds: number };
  readonly bpm: number;
  /** Aviso breve al tocar una tónica que no empieza ninguna posición (Spec 029 §2.2). */
  readonly neckNotice?: string | null;
  readonly onChangeHarmonyMode: (mode: 'triads' | 'sevenths') => void;
  readonly onSelectRelativeScale: (
    scaleId: string,
    category: ScaleCategory | undefined,
    rootPc: number
  ) => void;
  readonly onOpenInDictionary?: (params: ChordDictionaryParams) => void;
  readonly onSelectPosition: (nextPos: number, origin?: { exact: boolean }) => void;
  readonly onChangeLabelMode: (mode: NeckLabelMode) => void;
  readonly onToggleLeftHanded: (next: boolean) => void;
  readonly onToggleVerticalNeck: (next: boolean) => void;
}

/** Vista de ficha teórica, armonía y diapasón completo del Gimnasio de Escalas. */
export function ScaleGymPreview({
  scaleDef,
  rootPitch,
  spelledNotes,
  tuningDef,
  maxFret,
  positions,
  position,
  chordPcs,
  harmonyMode,
  labelMode,
  leftHanded,
  verticalNeck,
  highlightNotes,
  selection,
  relatives,
  length,
  bpm,
  neckNotice,
  onChangeHarmonyMode,
  onSelectRelativeScale,
  onOpenInDictionary,
  onSelectPosition,
  onChangeLabelMode,
  onToggleLeftHanded,
  onToggleVerticalNeck,
}: ScaleGymPreviewProps) {
  // El diagrama muestra siempre el mástil entero desde el traste 0 hasta el último configurado.
  const fullMap = useMemo(
    () => buildFretboardScaleMap(tuningDef.notes, rootPitch, scaleDef, maxFret),
    [tuningDef, rootPitch, scaleDef, maxFret]
  );

  const dominantSpellings = useMemo(
    () => displayDegreeSpellings(rootPitch, scaleDef),
    [rootPitch, scaleDef]
  );
  // Disminuidas: por qué repiten una letra (Spec 041); el resto, con qué nota suena cada 𝄫/𝄪 (Spec 043).
  const spellingNote = DIMINISHED_SCALE_IDS.has(scaleDef.id)
    ? DIMINISHED_SPELLING_NOTE
    : doubleAccidentalNote(spelledNotes);

  return (
    <div className="panel-card gym-preview">
      <div className="chord-info-card">
        <div className="gym-theory-head">
          <strong className="chord-name">
            {scaleDef.name} en {formatPitchName(rootPitch)}
          </strong>
          <span className="chord-alt">
            {scaleDef.description}
            {spellingNote && <InfoTip label={`Cómo se escribe la ${scaleDef.name}`} text={spellingNote} />}
          </span>
        </div>
        <dl className="chord-facts">
          <div>
            <dt>Fórmula de grados</dt>
            <dd>{scaleDef.displayDegreeLabels.join('  ')}</dd>
          </div>
          <div>
            <dt>Notas escritas</dt>
            <dd>{spelledNotes.map(formatPitchName).join('  ')}</dd>
          </div>
        </dl>
        {dominantSpellings.length > 0 && (
          <p className="chord-alt" data-dominant-spelling="true">
            Sobre el dominante:{' '}
            {dominantSpellings
              .map(
                (r) =>
                  `${r.label} = ${formatPitchName(r.written)}${
                    r.soundsAs ? ` (suena como ${formatPitchName(r.soundsAs)})` : ''
                  }`
              )
              .join(', ')}
          </p>
        )}
        {scaleDef.characteristicDegrees.length > 0 && (
          <p className="chord-alt">
            Nota(s) característica(s): <strong>{scaleDef.characteristicDegrees.join(', ')}</strong>
          </p>
        )}
      </div>

      <ScaleHarmonyPanel
        rootPitch={rootPitch}
        scaleDef={scaleDef}
        spelledNotes={spelledNotes}
        tuningId={tuningDef.id}
        harmonyMode={harmonyMode}
        onChangeHarmonyMode={onChangeHarmonyMode}
        onSelectRelativeScale={onSelectRelativeScale}
        onOpenInDictionary={onOpenInDictionary}
      />

      <div className="gym-legend">
        {relatives ? (
          <>
            <span className="legend-pill is-root">Tónica de {relatives[0].label}</span>
            <span className="legend-pill is-relative-root">Tónica de {relatives[1].label}</span>
          </>
        ) : (
          <span className="legend-pill is-root">1 Tónica</span>
        )}
        <span className="legend-pill is-chord">Acorde base</span>
        <span className="legend-pill is-char">Característica modal</span>
        <span className="legend-pill is-scale">{selection ? 'Posiciones elegidas (opaco = mástil)' : 'Posición elegida (opaco = mástil)'}</span>
      </div>

      <ScaleNeckMap
        tuning={tuningDef.notes}
        maxFret={maxFret}
        fullMap={fullMap}
        positions={positions}
        activePosition={position}
        chordPcs={chordPcs}
        scaleName={scaleDef.name}
        rootLabel={spokenPitchName(rootPitch)}
        labelMode={labelMode}
        leftHanded={leftHanded}
        verticalNeck={verticalNeck}
        highlightNotes={highlightNotes}
        selection={selection}
        relativeRootPc={relatives ? pitchClassOf(relatives[1].root) : undefined}
        onSelectPosition={onSelectPosition}
        onChangeLabelMode={onChangeLabelMode}
        onToggleLeftHanded={onToggleLeftHanded}
        onToggleVerticalNeck={onToggleVerticalNeck}
      />
      <p className="info-banner neck-root-notice" role="status">
        {neckNotice ?? ''}
      </p>

      <p className="tuning-changes">
        {length.notes} notas · {formatExerciseSeconds(length.seconds)} a {bpm} BPM · Afinación:{' '}
        {tuningDef.notes
          .map(
            (n) =>
              `${n.letter}${n.accidental === -1 ? '♭' : n.accidental === 1 ? '♯' : ''}${n.octave}`
          )
          .join(' ')}{' '}
        ({spelledToMidi(tuningDef.notes[0]!)})
      </p>
    </div>
  );
}
