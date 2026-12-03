// SPDX-License-Identifier: GPL-3.0-or-later
/** Cabecera de estado, medidor de señal y avisos del afinador. */

import type { AudioInputDiagnostics } from '../../audio/tuner-engine';
import { HeaderActions, HeaderSubtitle } from '../../shell/AppShell';

interface TunerStatusHeaderProps {
  readonly isListening: boolean;
  readonly sampleRate: number | null;
  readonly wakeLocked: boolean;
  readonly inputLevel: number;
  readonly notice: string | null;
  readonly errorMsg: string | null;
  readonly diagnostics: AudioInputDiagnostics | null;
}

export function TunerStatusHeader({
  isListening,
  sampleRate,
  wakeLocked,
  inputLevel,
  notice,
  errorMsg,
  diagnostics,
}: TunerStatusHeaderProps) {
  return (
    <>
      <HeaderSubtitle>
        {isListening && sampleRate
          ? `DSP 64-bit · ${(sampleRate / 1000).toFixed(1)} kHz${wakeLocked ? ' · Pantalla activa' : ''}`
          : 'Guitarra y Bajo · 25–2000 Hz'}
      </HeaderSubtitle>

      <HeaderActions>
        <span className="desktop-shortcut-hint">Espacio: Activar / Detener</span>
        <div className="signal-meter" title="Nivel de señal de entrada">
          <span className="signal-dot" data-active={isListening} />
          <div className="signal-track">
            <div
              className="signal-fill"
              style={{ width: `${Math.round(inputLevel * 100)}%` }}
            />
          </div>
        </div>
      </HeaderActions>

      {notice && (
        <div className="info-banner" role="status">
          {notice}
        </div>
      )}

      {errorMsg && (
        <div className="error-banner" role="alert">
          {errorMsg}
        </div>
      )}

      {diagnostics?.voiceFilterWarning && (
        <div className="info-banner voice-filter-warning" role="status">
          {diagnostics.voiceFilterWarning}
        </div>
      )}
    </>
  );
}
