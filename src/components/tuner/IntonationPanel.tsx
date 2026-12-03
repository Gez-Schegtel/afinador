// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Panel guiado de Octavación por cuerda (Spec 026 §2.1 y §2.4):
 * reemplaza el selector estándar al activarse, guía Paso 1 → Paso 2, muestra el consejo exacto
 * hacia atrás / hacia adelante y ofrece la tabla resumen plegable de todas las cuerdas medidas.
 */

import { useState, type CSSProperties } from 'react';
import type { IntonationReference } from '../../core/music/intonation';
import { formatSpelledNote } from '../../core/music/spelling';
import { stringLabel, type TuningDefinition } from '../../core/music/tunings';
import type { IntonationMeasurement, IntonationStep } from './useIntonationSession';

interface IntonationPanelProps {
  readonly tuning: TuningDefinition;
  readonly reference: IntonationReference;
  readonly selectedStringIndex: number;
  readonly step: IntonationStep;
  readonly awaitingRelease: boolean;
  readonly captureProgress: number;
  readonly refHz: number | null;
  readonly targetNote: { readonly letter: string; readonly accidental: number; readonly octave: number };
  readonly isListening: boolean;
  readonly measurements: Readonly<Record<number, IntonationMeasurement | undefined>>;
  readonly currentMeasurement: IntonationMeasurement | null;
  readonly onExit: () => void;
  readonly onSelectString: (index: number) => void;
  readonly onChangeReference: (reference: IntonationReference) => void;
  readonly onRepeatStep: () => void;
  readonly onContinueToFret12: () => void;
  readonly onResetString: (index: number) => void;
}

export function IntonationPanel({
  tuning,
  reference,
  selectedStringIndex,
  step,
  awaitingRelease,
  captureProgress,
  refHz,
  targetNote,
  isListening,
  measurements,
  currentMeasurement,
  onExit,
  onSelectString,
  onChangeReference,
  onRepeatStep,
  onContinueToFret12,
  onResetString,
}: IntonationPanelProps) {
  const [tableOpen, setTableOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 900
  );

  const stringCount = tuning.notes.length;
  const stringGridStyle = {
    '--string-cols': stringCount,
    '--string-cols-mobile': stringCount > 6 ? 4 : stringCount,
  } as CSSProperties;

  const progressPct = Math.round(captureProgress * 100);
  const formattedTarget = formatSpelledNote({
    letter: targetNote.letter as 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B',
    accidental: targetNote.accidental as -2 | -1 | 0 | 1 | 2,
    octave: targetNote.octave,
  });
  const activeStringNum = stringLabel(tuning, selectedStringIndex);
  const measuredCount = Object.keys(measurements).length;

  return (
    <section className="target-card intonation-card" aria-label="Modo octavación">
      <div className="target-header">
        <div className="calibration-title-group">
          <span className="calibration-label">MODO OCTAVACIÓN</span>
          <span className="calibration-range">{tuning.name} · Tolerancia ±2 cents</span>
        </div>
        <button type="button" className="chip-btn" onClick={onExit}>
          Salir
        </button>
      </div>

      <div className="mode-switch intonation-ref-switch" role="group" aria-label="Referencia del paso 1">
        <button
          type="button"
          className={`mode-btn ${reference === 'open' ? 'is-active' : ''}`}
          aria-pressed={reference === 'open'}
          onClick={() => onChangeReference('open')}
        >
          Cuerda al aire
        </button>
        <button
          type="button"
          className={`mode-btn ${reference === 'harmonic' ? 'is-active' : ''}`}
          aria-pressed={reference === 'harmonic'}
          onClick={() => onChangeReference('harmonic')}
        >
          Usar armónico del traste 12
        </button>
      </div>

      <div
        className="string-btns"
        role="group"
        aria-label="Cuerdas para octavar"
        style={stringGridStyle}
      >
        {tuning.notes.map((note, idx) => {
          const active = idx === selectedStringIndex;
          const m = measurements[idx];
          const badge = m ? m.advice.symbol : '';
          return (
            <button
              key={`${tuning.id}-int-${idx}`}
              type="button"
              className={`string-btn ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => onSelectString(idx)}
            >
              <span className="string-btn-num">
                {stringLabel(tuning, idx)} {badge}
              </span>
              <span className="string-btn-note">{formatSpelledNote(note)}</span>
            </button>
          );
        })}
      </div>

      <div className="intonation-step-box">
        {step === 'ref' && (
          <>
            <div className="tabs-toolbar">
              <strong>
                Paso 1 de 2 · Cuerda {activeStringNum} ({formattedTarget})
              </strong>
              <span className="origin-badge">
                {reference === 'harmonic' ? 'Armónico traste 12' : 'Cuerda al aire'}
              </span>
            </div>
            <p className="tuning-changes">
              {reference === 'harmonic'
                ? `Afiná la ${activeStringNum} cuerda, tocá el armónico natural sobre la varilla del traste 12 (${formattedTarget}) y dejalo sonar 1 s.`
                : `Afiná la ${activeStringNum} cuerda al aire (${formattedTarget}) y dejala sonar estable 1 s.`}
            </p>
          </>
        )}

        {step === 'fret12' && (
          <>
            <div className="tabs-toolbar">
              <strong>
                Paso 2 de 2 · Traste 12 ({formattedTarget})
              </strong>
              {refHz !== null && <span className="origin-badge">Ref: {refHz.toFixed(2)} Hz</span>}
            </div>
            <p className="tuning-changes">
              {awaitingRelease
                ? 'Paso 1 medido. Apagá la cuerda un instante, pisá el traste 12 con presión normal y dejala sonar 1 s.'
                : `Pisá la ${activeStringNum} cuerda en el traste 12 con presión normal (${formattedTarget}) y sostenela 1 s.`}
            </p>
            <div className="tabs-toolbar-actions">
              {awaitingRelease && (
                <button type="button" className="chip-btn is-active" onClick={onContinueToFret12}>
                  Medir traste 12 ahora
                </button>
              )}
              <button type="button" className="chip-btn" onClick={onRepeatStep}>
                Repetir paso 1
              </button>
            </div>
          </>
        )}

        {step !== 'result' && (
          <div className="intonation-progress-wrap">
            <div
              className="intonation-progress"
              role="progressbar"
              aria-label="Estabilidad de lectura"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
            >
              <div className="intonation-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <span className="calibration-range">
              {!isListening
                ? 'Activá el afinador abajo para medir.'
                : progressPct > 0
                  ? `Midiendo estabilidad… ${progressPct}%`
                  : 'Esperando nota estable (descarta 150 ms de ataque)'}
            </span>
          </div>
        )}

        {step === 'result' && currentMeasurement && (
          <div className={`intonation-result is-${currentMeasurement.advice.direction}`} role="status">
            <div className="tabs-toolbar">
              <strong>
                {currentMeasurement.advice.symbol} {currentMeasurement.advice.headline}
              </strong>
              <span className="origin-badge">{currentMeasurement.advice.formattedCents}</span>
            </div>
            <p className="tuning-changes">{currentMeasurement.advice.detail}</p>
            <p className="intonation-reminder">{currentMeasurement.advice.reminder}</p>
            <div className="tabs-toolbar-actions">
              <button type="button" className="chip-btn is-active" onClick={onRepeatStep}>
                Repetir cuerda
              </button>
              {stringCount > 1 && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => onSelectString((selectedStringIndex + 1) % stringCount)}
                >
                  Siguiente cuerda →
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="intonation-summary-wrap">
        <button
          type="button"
          className="chip-btn intonation-summary-toggle"
          aria-expanded={tableOpen}
          onClick={() => setTableOpen((v) => !v)}
        >
          Resumen de cuerdas ({measuredCount}/{stringCount}) {tableOpen ? '▲' : '▼'}
        </button>

        {tableOpen && (
          <div className="intonation-table-scroll">
            <table className="intonation-table">
              <thead>
                <tr>
                  <th>Cuerda</th>
                  <th>Desviación</th>
                  <th>Silleta</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {tuning.notes.map((note, idx) => {
                  const m = measurements[idx];
                  const moveLabel = !m
                    ? '—'
                    : m.advice.saddleMove === 'back'
                      ? 'Hacia atrás'
                      : m.advice.saddleMove === 'forward'
                        ? 'Hacia adelante'
                        : 'Correcta';
                  return (
                    <tr key={`row-${idx}`} className={idx === selectedStringIndex ? 'is-selected' : undefined}>
                      <td>
                        {stringLabel(tuning, idx)} {formatSpelledNote(note)}
                      </td>
                      <td>{m ? `${m.advice.symbol} ${m.advice.formattedCents}` : 'Pendiente'}</td>
                      <td>{moveLabel}</td>
                      <td>
                        {m ? (
                          <button
                            type="button"
                            className="link-inline-btn"
                            onClick={() => onResetString(idx)}
                          >
                            Reiniciar
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
