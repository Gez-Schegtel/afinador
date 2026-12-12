// SPDX-License-Identifier: GPL-3.0-or-later
/** Columna izquierda del afinador: visor principal, curva de estabilidad 4 s y diagnóstico desktop. */

import type { AudioInputDiagnostics } from '../../audio/tuner-engine';
import type { AttackSustainSummary, StabilityRingBuffer } from '../../core/music/intonation';
import type { ChromaticMatch, NoteDescriptor } from '../../core/music/notes';
import { TunerGauge, type GaugeFrameData } from '../TunerGauge';
import { AudioDiagnosticsPanel } from './AudioDiagnosticsPanel';
import { StabilityGraph } from './StabilityGraph';

interface TunerScreenColumnProps {
  readonly frameRef: React.RefObject<GaugeFrameData>;
  readonly displayMatch: ChromaticMatch | null;
  readonly lockedNote: NoteDescriptor | null;
  readonly wideRange: boolean;
  readonly idleHint: string | null;
  readonly isListening: boolean;
  readonly isHolding: boolean;
  readonly a4Hz: number;
  readonly announcement: string;
  readonly showStabilityGraph: boolean;
  readonly stabilityBufferRef: React.RefObject<StabilityRingBuffer>;
  readonly stabilitySummary: AttackSustainSummary | null;
  readonly diagnostics: AudioInputDiagnostics | null;
}

export function TunerScreenColumn({
  frameRef,
  displayMatch,
  lockedNote,
  wideRange,
  idleHint,
  isListening,
  isHolding,
  a4Hz,
  announcement,
  showStabilityGraph,
  stabilityBufferRef,
  stabilitySummary,
  diagnostics,
}: TunerScreenColumnProps) {
  return (
    <div className="pedal-screen-col">
      <TunerGauge
        frameRef={frameRef}
        displayMatch={displayMatch}
        lockedNote={lockedNote}
        wideRange={wideRange}
        idleHint={idleHint}
        isListening={isListening}
        isHolding={isHolding}
        a4Hz={a4Hz}
        announcement={announcement}
      />

      {showStabilityGraph && (
        <StabilityGraph
          bufferRef={stabilityBufferRef}
          summary={stabilitySummary}
          isListening={isListening}
        />
      )}

      <AudioDiagnosticsPanel diagnostics={diagnostics} />
    </div>
  );
}
