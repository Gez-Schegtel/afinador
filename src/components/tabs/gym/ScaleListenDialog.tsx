// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useId, useRef } from 'react';
import {
  formatListenPlace,
  hardestNotes,
  nameHeardNote,
  type ListenNote,
} from '../../../core/practice/listen-notes';
import type { FollowFeedback, FollowSummary } from '../../../core/practice/note-follower';
import { formatPitchName, spokenPitchName, type PitchName } from '../../../core/music/spelling';
import { formatExerciseSeconds } from '../../../core/tabs/scale-multi-position';
import { routeToHash } from '../../../navigation/routes';
import { useDialogFocusTrap } from '../../../shell/useDialogFocusTrap';
import { InfoTip } from '../../InfoTip';
import { ScaleListenNeck, type ScaleListenNeckProps } from './ScaleListenNeck';
import { useScaleListener } from './useScaleListener';

interface ScaleListenDialogProps extends Omit<ScaleListenNeckProps, 'target' | 'ariaLabel'> {
  readonly title: string;
  readonly subtitle: string;
  /** Notas de la escala, para nombrar lo que se oye con la misma escritura. */
  readonly spelledNotes: readonly PitchName[];
  readonly isBass: boolean;
  readonly onClose: () => void;
}

const TUNER_HASH = routeToHash({ section: 'tuner' });
const HELP_TEXT =
  'Tocá la nota que se pide, a tu ritmo: al acertar, pasa sola a la siguiente. La app oye notas, no dedos: si tocás la misma nota en otra cuerda, también vale. El sonido no se graba ni sale de este dispositivo.';

function feedbackText(
  feedback: FollowFeedback | null,
  target: PitchName,
  scale: readonly PitchName[],
  name: (pitch: PitchName) => string
): string | null {
  switch (feedback?.kind) {
    case 'wrong':
      return `Sonó ${name(nameHeardNote(feedback.heardMidi, scale))}: va ${name(target)}`;
    case 'octave':
      return `Es ${name(target)}, pero en otra octava`;
    case 'silent':
      return 'No te escucho: acercá el instrumento al micrófono o tocá más fuerte';
    default:
      return null;
  }
}

function summaryText(summary: FollowSummary): string {
  const skipped = summary.skipped > 0 ? ` Salteadas: ${summary.skipped}.` : '';
  return `Terminaste: ${summary.notes} notas en ${formatExerciseSeconds(summary.ms / 1000)}. A la primera: ${summary.firstTry}.${skipped}`;
}

/** «Que me escuche»: tocás la escala y la app avanza cuando acertás cada nota (Spec 050). */
export function ScaleListenDialog({
  title,
  subtitle,
  spelledNotes,
  isBass,
  onClose,
  ...neck
}: ScaleListenDialogProps) {
  const { notes, tuning } = neck;
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocusTrap(dialogRef, onClose);
  const { mic, error, notice, progress, summary, skip, restart, listenAgain } = useScaleListener(notes);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') skip();
      else if (e.key.toLowerCase() === 'r') restart();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [skip, restart]);

  const target = notes[progress.index];
  const place = target ? formatListenPlace(target, tuning.length) : '';
  const visibleFeedback = target
    ? feedbackText(progress.feedback, target.pitch, spelledNotes, formatPitchName)
    : null;
  const spokenFeedback = target
    ? feedbackText(progress.feedback, target.pitch, spelledNotes, spokenPitchName)
    : null;
  const announcement = summary
    ? summaryText(summary)
    : (spokenFeedback ??
      (target ? `${notice ? `${notice} ` : ''}Va ${spokenPitchName(target.pitch)}, ${place.replace(' · ', ', ')}` : ''));

  return (
    <div
      ref={dialogRef}
      className="modal-backdrop listen-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className="panel-card listen-modal">
        <div className="listen-head">
          <div className="listen-heading">
            <h3 id={titleId}>{title}</h3>
            <span>{subtitle}</span>
          </div>
          <InfoTip label="Cómo funciona «Que me escuche»" text={HELP_TEXT} className="listen-help" />
          <button type="button" className="chip-btn listen-close" aria-label="Cerrar «Que me escuche»" onClick={onClose}>
            ✕
          </button>
        </div>

        <p className="visually-hidden" aria-live="polite">
          {announcement}
        </p>

        {summary || !target ? (
          summary && (
            <ListenSummary
              notes={notes}
              summary={summary}
              stringCount={tuning.length}
              onRepeat={() => {
                dialogRef.current?.focus();
                restart();
              }}
              onClose={onClose}
            />
          )
        ) : (
          <>
            <div className="listen-progress">
              <progress max={notes.length} value={progress.index} aria-label="Notas tocadas" />
              <span>
                {progress.index + 1} de {notes.length}
              </span>
            </div>

            <div className="listen-stage">
              <span className="listen-kicker">Tocá</span>
              <strong className="listen-note">{formatPitchName(target.pitch)}</strong>
              <span className="listen-place">{place}</span>
            </div>

            <ScaleListenNeck {...neck} target={target} ariaLabel={`${title}: va ${spokenPitchName(target.pitch)}, ${place}`} />

            {error || mic === 'idle' ? (
              <div className="listen-mic-off">
                <p className="error-banner" role="alert">
                  {error ?? 'El micrófono se apagó porque arrancó otro sonido.'}
                </p>
                <button type="button" className="chip-btn is-active" onClick={listenAgain}>
                  Volver a escuchar
                </button>
              </div>
            ) : (
              <p className="listen-feedback" data-kind={progress.feedback?.kind}>
                {visibleFeedback ??
                  notice ??
                  (mic !== 'running'
                    ? 'Prendiendo el micrófono…'
                    : progress.index === 0
                      ? 'Te escucho: tocá a tu ritmo'
                      : '')}
              </p>
            )}

            {progress.outOfTune && (
              <p className="listen-tuning">
                {isBass ? 'El bajo parece desafinado.' : 'La guitarra parece desafinada.'}{' '}
                <a href={TUNER_HASH}>Ir al afinador</a>
              </p>
            )}

            <div className="listen-actions">
              <button type="button" className="chip-btn" onClick={skip}>
                Saltar nota
              </button>
              <button type="button" className="chip-btn" onClick={restart}>
                Empezar de nuevo
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ListenSummary({
  notes,
  summary,
  stringCount,
  onRepeat,
  onClose,
}: {
  readonly notes: readonly ListenNote[];
  readonly summary: FollowSummary;
  readonly stringCount: number;
  readonly onRepeat: () => void;
  readonly onClose: () => void;
}) {
  const repeatRef = useRef<HTMLButtonElement>(null);
  useEffect(() => repeatRef.current?.focus(), []);
  const hardest = hardestNotes(notes, summary);
  return (
    <div className="listen-summary">
      <p className="listen-result">{summaryText(summary)}</p>
      {hardest.length > 0 ? (
        <>
          <h4>Las que más te costaron</h4>
          <ul>
            {hardest.map((n) => (
              <li key={`${n.stringIndex}:${n.fret}`}>
                <strong>{formatPitchName(n.pitch)}</strong> {formatListenPlace(n, stringCount)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>¡Todas a la primera!</p>
      )}
      <div className="listen-actions">
        <button ref={repeatRef} type="button" className="chip-btn is-active" onClick={onRepeat}>
          Repetir
        </button>
        <button type="button" className="chip-btn" onClick={onClose}>
          Volver a Escalas
        </button>
      </div>
    </div>
  );
}
