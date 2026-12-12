// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Controles del afinador (modo normal, octavación, calibración, opciones y pedal).
 * En escritorio forman la columna derecha. En el celular (`< 900px`) solo quedan a la vista los
 * controles de uso y los ajustes pasan a un panel desde abajo, para que el afinador entre en la
 * pantalla sin desplazarse (Spec 042).
 */

import { useState } from 'react';
import type { IntonationReference } from '../../core/music/intonation';
import type { NoteDescriptor } from '../../core/music/notes';
import type { PitchName } from '../../core/music/spelling';
import type { TunerMode } from '../../core/music/tuner-reading';
import { INSTRUMENTS, type InstrumentId, type TuningDefinition } from '../../core/music/tunings';
import { CalibrationControl } from '../CalibrationControl';
import { useMediaQuery } from '../../shell/useMediaQuery';
import { TargetNoteControl, TuningStringButtons } from '../TargetNoteControl';
import { IntonationPanel } from './IntonationPanel';
import { TunerSettingsSheet } from './TunerSettingsSheet';
import type { IntonationMeasurement, IntonationStep } from './useIntonationSession';

interface TunerControlsColumnProps {
  readonly mode: TunerMode;
  readonly detectedStringNumber: number | null;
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
  readonly onSelectMode: (mode: TunerMode) => void;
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
  mode,
  detectedStringNumber,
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
  onSelectMode,
  onSelectTargetMidi,
  onSelectTuning,
  onChangeA4,
  onToggleStabilityGraph,
  onEnterIntonation,
  onToggleAudioCues,
  onPlayReferenceTone,
  onToggleListening,
}: TunerControlsColumnProps) {
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Si la ventana pasa a escritorio con el panel abierto, el panel se cierra (Spec 042 §2.3).
  if (isDesktop && settingsOpen) setSettingsOpen(false);

  const intonationPanel = intonation.active ? (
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
  ) : null;

  const settings = (
    <>
      {!intonation.active && (
        <TargetNoteControl
          mode={mode}
          detectedStringNumber={detectedStringNumber}
          targetMidi={targetMidi}
          a4Hz={a4Hz}
          instrumentId={instrumentId}
          tuning={tuning}
          targetSpelling={targetSpelling}
          onSelectMode={onSelectMode}
          onSelectTargetMidi={onSelectTargetMidi}
          onSelectTuning={onSelectTuning}
          showStringButtons={isDesktop}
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
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                setSettingsOpen(false);
                onEnterIntonation();
              }}
            >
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
    </>
  );

  const referenceTone = effectiveIsManual && (
    <div className="tabs-toolbar-actions">
      <button
        type="button"
        className="chip-btn"
        onClick={() => onPlayReferenceTone(effectiveTargetMidi)}
      >
        🔊 Tono de referencia ({lockedNote?.fullName ?? effectiveTargetMidi})
      </button>
    </div>
  );

  const footswitch = (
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
  );

  if (isDesktop) {
    return (
      <div className="pedal-controls-col">
        {intonationPanel}
        {settings}
        {referenceTone}
        {footswitch}
      </div>
    );
  }

  const instrumentLabel = INSTRUMENTS.find((inst) => inst.id === instrumentId)?.label ?? '';
  const summary = [
    intonation.active
      ? 'Octavación'
      : mode === 'manual'
        ? `Manual · ${instrumentLabel} · ${tuning.name}`
        : mode === 'strings'
          ? `Cuerdas · ${instrumentLabel} · ${tuning.name}`
          : 'Cromático',
    `A4 ${a4Hz} Hz`,
  ].join(' · ');

  return (
    <div className="pedal-controls-col">
      {intonationPanel}
      {!intonation.active && mode === 'manual' && (
        <TuningStringButtons
          tuning={tuning}
          targetMidi={targetMidi}
          onSelectTargetMidi={onSelectTargetMidi}
        />
      )}
      <div className="tuner-settings-row">
        <button
          type="button"
          className="tuner-settings-btn"
          aria-haspopup="dialog"
          onClick={() => setSettingsOpen(true)}
        >
          <span className="tuner-settings-btn-label">⚙ Ajustes</span>
          <span className="tuner-settings-btn-summary">{summary}</span>
        </button>
        {effectiveIsManual && (
          <button
            type="button"
            className="tuner-tone-btn"
            aria-label={`Tono de referencia (${lockedNote?.fullName ?? effectiveTargetMidi})`}
            onClick={() => onPlayReferenceTone(effectiveTargetMidi)}
          >
            🔊 {lockedNote?.fullName ?? effectiveTargetMidi}
          </button>
        )}
      </div>
      {footswitch}
      {settingsOpen && (
        <TunerSettingsSheet onClose={() => setSettingsOpen(false)}>{settings}</TunerSettingsSheet>
      )}
    </div>
  );
}
