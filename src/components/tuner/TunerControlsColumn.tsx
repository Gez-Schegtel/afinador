// SPDX-License-Identifier: GPL-3.0-or-later
/** Columna derecha de controles del afinador (modo normal, octavación, calibración, opciones y pedal). */

import type { IntonationReference } from '../../core/music/intonation';
import type { NoteDescriptor } from '../../core/music/notes';
import type { PitchName } from '../../core/music/spelling';
import type { InstrumentId, TuningDefinition } from '../../core/music/tunings';
import { CalibrationControl } from '../CalibrationControl';
import { TargetNoteControl } from '../TargetNoteControl';
import { IntonationPanel } from './IntonationPanel';
import type { IntonationMeasurement, IntonationStep } from './useIntonationSession';

interface TunerControlsColumnProps {
  readonly isManual: boolean;
  readonly targetMidi: number;
  readonly effectiveIsManual: boolean;
  readonly effectiveTargetMidi: number;
  readonly a4Hz: number;
  readonly instrumentId: InstrumentId;
  readonly tuning: TuningDefinition;
  readonly targetSpelling: PitchName | null;
  readonly lockedNote: NoteDescriptor | null;
  readonly isListening: boolean;
  readonly isBusy: boolean;
  readonly footswitchLabel: string;
  readonly showStabilityGraph: boolean;
  readonly audioCuesEnabled: boolean;
  readonly intonation: {
    readonly active: boolean;
    readonly reference: IntonationReference;
    readonly selectedStringIndex: number;
    readonly step: IntonationStep;
    readonly awaitingRelease: boolean;
    readonly captureProgress: number;
    readonly refHz: number | null;
    readonly targetNoteLabel: { readonly letter: string; readonly accidental: number; readonly octave: number };
    readonly measurements: Readonly<Record<number, IntonationMeasurement | undefined>>;
    readonly currentMeasurement: IntonationMeasurement | null;
    readonly enter: () => void;
    readonly exit: () => void;
    readonly selectString: (idx: number) => void;
    readonly setReference: (ref: IntonationReference) => void;
    readonly repeatStep: () => void;
    readonly continueToFret12: () => void;
    readonly resetString: (idx: number) => void;
  };
  readonly onToggleMode: (manual: boolean) => void;
  readonly onSelectTargetMidi: (midi: number) => void;
  readonly onSelectTuning: (instrumentId: InstrumentId, tuningId: string) => void;
  readonly onChangeA4: (a4Hz: number) => void;
  readonly onToggleStabilityGraph: (enabled: boolean) => void;
  readonly onEnterIntonation: () => void;
  readonly onToggleAudioCues: (enabled: boolean) => void;
  readonly onPlayReferenceTone: (midi: number) => void;
  readonly onToggleListening: () => void;
}

export function TunerControlsColumn({
  isManual,
  targetMidi,
  effectiveIsManual,
  effectiveTargetMidi,
  a4Hz,
  instrumentId,
  tuning,
  targetSpelling,
  lockedNote,
  isListening,
  isBusy,
  footswitchLabel,
  showStabilityGraph,
  audioCuesEnabled,
  intonation,
  onToggleMode,
  onSelectTargetMidi,
  onSelectTuning,
  onChangeA4,
  onToggleStabilityGraph,
  onEnterIntonation,
  onToggleAudioCues,
  onPlayReferenceTone,
  onToggleListening,
}: TunerControlsColumnProps) {
  return (
    <div className="pedal-controls-col">
      {intonation.active ? (
        <IntonationPanel
          tuning={tuning}
          reference={intonation.reference}
          selectedStringIndex={intonation.selectedStringIndex}
          step={intonation.step}
          awaitingRelease={intonation.awaitingRelease}
          captureProgress={intonation.captureProgress}
          refHz={intonation.refHz}
          targetNote={intonation.targetNoteLabel}
          isListening={isListening}
          measurements={intonation.measurements}
          currentMeasurement={intonation.currentMeasurement}
          onExit={intonation.exit}
          onSelectString={intonation.selectString}
          onChangeReference={intonation.setReference}
          onRepeatStep={intonation.repeatStep}
          onContinueToFret12={intonation.continueToFret12}
          onResetString={intonation.resetString}
        />
      ) : (
        <TargetNoteControl
          isManual={isManual}
          targetMidi={targetMidi}
          a4Hz={a4Hz}
          instrumentId={instrumentId}
          tuning={tuning}
          targetSpelling={targetSpelling}
          onToggleMode={onToggleMode}
          onSelectTargetMidi={onSelectTargetMidi}
          onSelectTuning={onSelectTuning}
        />
      )}

      <CalibrationControl a4Hz={a4Hz} onChange={onChangeA4} />

      <div className="panel-card tuner-options-card">
        <div className="tabs-toolbar">
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={showStabilityGraph}
              onChange={(e) => onToggleStabilityGraph(e.target.checked)}
            />
            <span>Curva de afinación</span>
          </label>

          {!intonation.active && (
            <button type="button" className="chip-btn" onClick={onEnterIntonation}>
              Octavación
            </button>
          )}
        </div>

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={audioCuesEnabled}
            onChange={(e) => onToggleAudioCues(e.target.checked)}
          />
          <span>Avisos sonoros de afinado</span>
        </label>
      </div>

      {effectiveIsManual && (
        <div className="tabs-toolbar-actions">
          <button
            type="button"
            className="chip-btn"
            onClick={() => onPlayReferenceTone(effectiveTargetMidi)}
          >
            🔊 Tono de referencia ({lockedNote?.fullName ?? effectiveTargetMidi})
          </button>
        </div>
      )}

      <footer className="pedal-footswitch-area">
        <button
          type="button"
          className={`footswitch-btn ${isListening ? 'is-listening' : ''}`}
          onClick={onToggleListening}
          disabled={isBusy}
          aria-busy={isBusy}
        >
          <span className="footswitch-led" />
          {footswitchLabel}
        </button>
      </footer>
    </div>
  );
}
