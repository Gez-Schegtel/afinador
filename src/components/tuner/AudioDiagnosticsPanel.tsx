// SPDX-License-Identifier: GPL-3.0-or-later
/** Panel de diagnóstico técnico de entrada de audio en escritorio (Spec 026 §2.3). */

import type { AudioInputDiagnostics } from '../../audio/tuner-engine';

interface AudioDiagnosticsPanelProps {
  readonly diagnostics: AudioInputDiagnostics | null;
}

function formatBoolFlag(val: boolean | string | undefined): string {
  if (val === undefined) return 'n/d';
  if (typeof val === 'string') return `${val} (sistema)`;
  return val ? 'ON (sistema)' : 'OFF';
}

export function AudioDiagnosticsPanel({ diagnostics }: AudioDiagnosticsPanelProps) {
  return (
    <section
      className="panel-card tuner-diagnostics-card"
      aria-label="Diagnóstico de entrada de audio"
    >
      <div className="tabs-toolbar">
        <span className="calibration-label">DIAGNÓSTICO DE ENTRADA</span>
        <span className="calibration-range">
          {diagnostics
            ? `${diagnostics.sampleRate} Hz · ×${diagnostics.decimation}`
            : 'Inactivo (encendé el pedal para inspeccionar)'}
        </span>
      </div>

      {diagnostics && (
        <dl className="tuner-diagnostics-grid">
          <div className="tuner-diag-cell">
            <dt>Muestreo / Decimación</dt>
            <dd>
              {diagnostics.sampleRate} Hz (×{diagnostics.decimation} →{' '}
              {Math.round(diagnostics.analysisRate)} Hz)
            </dd>
          </div>
          <div className="tuner-diag-cell">
            <dt>Cancelación de eco</dt>
            <dd>{formatBoolFlag(diagnostics.settings.echoCancellation)}</dd>
          </div>
          <div className="tuner-diag-cell">
            <dt>Supresión de ruido</dt>
            <dd>{formatBoolFlag(diagnostics.settings.noiseSuppression)}</dd>
          </div>
          <div className="tuner-diag-cell">
            <dt>Control automático (AGC)</dt>
            <dd>{formatBoolFlag(diagnostics.settings.autoGainControl)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
