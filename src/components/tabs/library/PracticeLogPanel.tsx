// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useId, useRef, useState } from 'react';
import {
  PRACTICE_ACTIVITIES,
  PRACTICE_ACTIVITY_LABELS,
  formatPracticeTime,
  lastDays,
  metronomeProgress,
  scoreProgress,
  summarize,
  type EarExerciseId,
  type PracticeLog,
} from '../../../core/practice/practice-log';
import { practiceTracker } from '../../../shell/practice-tracker';
import { useDialogFocusTrap } from '../../../shell/useDialogFocusTrap';

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;
const EAR_LABELS: Readonly<Record<EarExerciseId, string>> = {
  intervals: 'intervalos',
  chords: 'acordes',
  modes: 'modos',
};

/** «mié 9» a partir de `2026-12-09`. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y!, m! - 1, d!).getDay()]} ${d}`;
}

const streakText = (n: number) => (n === 1 ? '1 día seguido' : `${n} días seguidos`);

function ConfirmClearDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocusTrap(ref, onCancel);
  return (
    <div ref={ref} className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <section className="panel-card practice-confirm-card">
        <h3 id={titleId}>¿Borrar el registro de práctica?</h3>
        <p>Se borran todos los días guardados en este dispositivo. No se puede deshacer.</p>
        <div className="practice-confirm-actions">
          <button type="button" className="chip-btn" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="chip-btn practice-danger-btn" onClick={onConfirm}>
            Borrar registro
          </button>
        </div>
      </section>
    </div>
  );
}

/** Vista «Mi práctica» de la Biblioteca (Spec 037 §2.2): todo queda en el dispositivo. */
export function PracticeLogPanel() {
  const [log, setLog] = useState<PracticeLog | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [range, setRange] = useState<7 | 30>(7);
  const [enabled, setEnabled] = useState(() => practiceTracker.isEnabled());
  const [warning, setWarning] = useState(() => practiceTracker.getWarning());
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState('');
  const headingId = useId();

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void practiceTracker.getLog().then((next) => {
        if (!alive) return;
        setLog(next);
        setNow(Date.now());
        setWarning(practiceTracker.getWarning());
      });
    };
    refresh();
    const off = practiceTracker.subscribe(refresh);
    return () => {
      alive = false;
      off();
    };
  }, []);

  if (!log) return <p className="panel-card practice-log-loading">Cargando el registro…</p>;

  const summary = summarize(log, now);
  const bars = lastDays(log, now, range);
  const maxSec = Math.max(60, ...bars.map((b) => b.totalSec));
  const scores = scoreProgress(log);
  const metronome = metronomeProgress(log);
  const earDays = bars.filter((b) => Object.keys(log.days[b.date]?.ear ?? {}).length > 0).reverse();
  const hasAny = Object.keys(log.days).length > 0;

  return (
    <section className="panel-card practice-log" aria-labelledby={headingId}>
      <div className="practice-log-head">
        <h2 id={headingId}>Mi práctica</h2>
        <p className="practice-summary">
          Hoy: {formatPracticeTime(summary.todaySec)} · Esta semana: {formatPracticeTime(summary.weekSec)} · Racha:{' '}
          {streakText(summary.streak)}
        </p>
        <label className="practice-toggle">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              practiceTracker.setEnabled(e.target.checked);
              setEnabled(e.target.checked);
            }}
          />
          <span>Registrar mi práctica</span>
        </label>
        <p className="practice-privacy">
          Cuenta el tiempo mientras suena una partitura o el metrónomo y mientras respondés en Oído. Se guarda solo en
          este dispositivo (y en el backup, si lo exportás).
        </p>
        {warning && (
          <p className="practice-warning" role="alert">
            {warning}
          </p>
        )}
      </div>

      {!hasAny && (
        <p className="practice-note">
          Todavía no hay práctica registrada. Los tramos de menos de 10 segundos no cuentan, y afinar tampoco.
        </p>
      )}

      <div className="practice-range" role="group" aria-label="Días a mostrar">
        {([7, 30] as const).map((n) => (
          <button
            key={n}
            type="button"
            className={`chip-btn ${range === n ? 'is-active' : ''}`}
            aria-pressed={range === n}
            onClick={() => setRange(n)}
          >
            Últimos {n} días
          </button>
        ))}
      </div>

      <div className={`practice-bars ${range === 30 ? 'is-30' : ''}`} aria-hidden="true">
        {bars.map((b, i) => (
          <div key={b.date} className={`practice-bar-col ${(bars.length - 1 - i) % 5 === 0 ? 'is-tick' : ''}`}>
            <span className="practice-bar-value">{b.totalSec > 0 ? formatPracticeTime(b.totalSec) : ''}</span>
            <div className="practice-bar-track">
              <div
                className="practice-bar-fill"
                style={{ height: `${b.totalSec > 0 ? Math.max(4, (b.totalSec / maxSec) * 100) : 0}%` }}
              />
            </div>
            <span className="practice-bar-day">{range === 30 ? b.date.slice(8).replace(/^0/, '') : dayLabel(b.date)}</span>
          </div>
        ))}
      </div>

      <div className="practice-columns">
        <div className="practice-table-wrap" role="region" aria-label="Tabla de tiempo por actividad" tabIndex={0}>
          <table className="practice-table">
            <caption>Tiempo por actividad, últimos {range} días</caption>
            <thead>
              <tr>
                <th scope="col">Día</th>
                {PRACTICE_ACTIVITIES.map((a) => (
                  <th key={a} scope="col">
                    {PRACTICE_ACTIVITY_LABELS[a]}
                  </th>
                ))}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {[...bars].reverse().map((b) => (
                <tr key={b.date}>
                  <th scope="row">{dayLabel(b.date)}</th>
                  {PRACTICE_ACTIVITIES.map((a) => (
                    <td key={a}>{formatPracticeTime(b.seconds[a])}</td>
                  ))}
                  <td>{formatPracticeTime(b.totalSec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="practice-progress">
          <h3>Progreso de velocidad</h3>
          {scores.length === 0 && metronome.length === 0 && (
            <p className="practice-note">
              Todavía no hay velocidades: cuentan al completar una vuelta entera del bucle o de la partitura, o 4
              compases seguidos del metrónomo.
            </p>
          )}
          {scores.map((s) => (
            <details key={s.key} className="practice-details">
              <summary>
                {s.title}: {s.points.map((p) => `${p.pct} %`).join(' → ')}
              </summary>
              <ul>
                {s.points.map((p) => (
                  <li key={p.date}>
                    {dayLabel(p.date)}: {p.pct} % · {p.bpm} BPM
                  </li>
                ))}
              </ul>
            </details>
          ))}
          {metronome.length > 0 && (
            <details className="practice-details">
              <summary>
                Metrónomo: {metronome.map((m) => `${m.bpm ?? m.trainerBpm}`).join(' → ')} BPM
              </summary>
              <ul>
                {metronome.map((m) => (
                  <li key={m.date}>
                    {dayLabel(m.date)}: {m.bpm !== undefined ? `${m.bpm} BPM sostenido` : ''}
                    {m.bpm !== undefined && m.trainerBpm !== undefined ? ' · ' : ''}
                    {m.trainerBpm !== undefined ? `${m.trainerBpm} BPM con el entrenador` : ''}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {earDays.length > 0 && (
            <>
              <h3>Oído</h3>
              <ul className="practice-ear-list">
                {earDays.map((b) => (
                  <li key={b.date}>
                    {dayLabel(b.date)}:{' '}
                    {Object.entries(log.days[b.date]!.ear)
                      .map(([ex, st]) => `${EAR_LABELS[ex as EarExerciseId]} ${st!.correct} de ${st!.answered}`)
                      .join(' · ')}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <div className="practice-footer">
        <button type="button" className="chip-btn practice-danger-btn" onClick={() => setConfirming(true)}>
          Borrar registro
        </button>
        <p className="practice-note" role="status">
          {status}
        </p>
      </div>

      {confirming && (
        <ConfirmClearDialog
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void practiceTracker.clear().then(() => setStatus('Registro de práctica borrado.'));
          }}
        />
      )}
    </section>
  );
}
