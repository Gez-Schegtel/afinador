// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReferenceToneEngine, loadConfiguredA4Hz } from '../../audio/reference-tone';
import {
  EAR_EXERCISE_LABELS,
  EAR_OPTIONS,
  EMPTY_EAR_SCORE,
  answerText,
  buildQuestion,
  checkAnswer,
  createQuestion,
  optionLabel,
  recordAnswer,
  type EarQuestion,
  type EarScore,
  type ToneEvent,
} from '../../core/music/ear-training';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import { practiceTracker } from '../../shell/practice-tracker';
import { useSpaceShortcut } from '../../shell/AppShell';
import { EarSettingsPanel } from './EarSettingsPanel';
import {
  activeOptionIds,
  loadEarSettings,
  saveEarSettings,
  type EarSettings,
} from './ear-training-storage';
import { useEarShortcuts } from './useEarShortcuts';

/** Estado de la pregunta en curso: opciones erradas y cómo terminó. */
interface Attempt {
  readonly wrong: readonly string[];
  readonly resolved: 'correct' | 'revealed' | null;
  /** La pregunta ya sumó al puntaje (cuenta una sola vez). */
  readonly recorded: boolean;
}

const FRESH_ATTEMPT: Attempt = { wrong: [], resolved: null, recorded: false };
const TUNER_BUSY = 'Detené el afinador para escuchar.';
const REFERENCE_SEC = 1.4;

function scoreKey(question: EarQuestion, id: string): string {
  return `${question.exercise}:${id}`;
}

/** Pestaña «Oído» de Acordes: reconocer intervalos, acordes y modos (Spec 034). */
export function EarTrainer() {
  const [settings, setSettings] = useState<EarSettings>(() => loadEarSettings());
  const [question, setQuestion] = useState<EarQuestion | null>(null);
  const [attempt, setAttempt] = useState<Attempt>(FRESH_ATTEMPT);
  const [score, setScore] = useState<EarScore>(EMPTY_EAR_SCORE);
  const [announcement, setAnnouncement] = useState('');
  const [audioMessage, setAudioMessage] = useState('');
  const toneEngineRef = useRef<ReferenceToneEngine | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    toneEngineRef.current = new ReferenceToneEngine(undefined, { voice: 'guitar' });
    return () => {
      toneEngineRef.current?.dispose();
      toneEngineRef.current = null;
    };
  }, []);

  useEffect(() => saveEarSettings(settings), [settings]);

  const optionIds = activeOptionIds(settings);
  const options = useMemo(
    () => EAR_OPTIONS[settings.exercise].filter((o) => optionIds.includes(o.id)),
    [settings.exercise, optionIds]
  );

  const play = useCallback((timeline: readonly ToneEvent[]) => {
    if (audioArbitrator.isActive('tuner')) {
      setAudioMessage(TUNER_BUSY);
      return;
    }
    // La pregunta se oye sola: la pestaña pausa el metrónomo (decisión del 09/12/2026, Spec 034 §6).
    const pausedMetronome = audioArbitrator.stopChannel('metronome');
    setAudioMessage(pausedMetronome ? 'Pausé el metrónomo para que se oiga la pregunta.' : '');
    void toneEngineRef.current?.playTimeline(timeline, loadConfiguredA4Hz());
  }, []);

  const newQuestion = useCallback(
    (previous: EarQuestion | null) => {
      const q = createQuestion(settings.exercise, optionIds, settings, Math.random, previous);
      setQuestion(q);
      setAttempt(FRESH_ATTEMPT);
      setAnnouncement('');
      play(q.timeline);
    },
    [settings, optionIds, play]
  );

  const listen = useCallback(() => {
    if (question) play(question.timeline);
    else newQuestion(null);
  }, [question, play, newQuestion]);
  useSpaceShortcut(listen);

  const updateSettings = (patch: Partial<EarSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    // Otro ejercicio, nivel o forma de tocar: la pregunta en curso deja de valer.
    setQuestion(null);
    setAttempt(FRESH_ATTEMPT);
    setAnnouncement('');
  };

  const focusNext = () => requestAnimationFrame(() => nextButtonRef.current?.focus());

  /** Suma la pregunta al puntaje y al registro de práctica (Spec 037), una sola vez. */
  const countAnswer = (q: EarQuestion, correct: boolean) => {
    setScore((s) => recordAnswer(s, scoreKey(q, q.answerId), correct));
    practiceTracker.earAnswer(q.exercise, correct);
  };

  const choose = (id: string) => {
    if (!question || attempt.resolved) return;
    const label = optionLabel(question.exercise, id);
    if (checkAnswer(question, id)) {
      if (!attempt.recorded) countAnswer(question, true);
      setAttempt({ ...attempt, resolved: 'correct', recorded: true });
      setAnnouncement(`Correcto: ${answerText(question)}`);
      focusNext();
      return;
    }
    if (!attempt.recorded) countAnswer(question, false);
    setAttempt({
      ...attempt,
      wrong: attempt.wrong.includes(id) ? attempt.wrong : [...attempt.wrong, id],
      recorded: true,
    });
    setAnnouncement(`Incorrecto, elegiste ${label}. Probá de nuevo o mostrá la respuesta.`);
    play(buildQuestion(question.exercise, id, question.rootPc, settings).timeline);
  };

  const reveal = () => {
    if (!question || attempt.resolved) return;
    if (!attempt.recorded) countAnswer(question, false);
    setAttempt({ ...attempt, resolved: 'revealed', recorded: true });
    setAnnouncement(`La respuesta era: ${answerText(question)}`);
    focusNext();
  };

  const next = () => {
    if (question && attempt.resolved) newQuestion(question);
  };

  useEarShortcuts({
    onChoose: (index) => {
      const option = options[index];
      if (option) choose(option.id);
    },
    onNext: next,
  });

  const perOption = options
    .map((o) => ({ o, s: score.perOption[`${settings.exercise}:${o.id}`] }))
    .filter((x) => x.s);

  return (
    <div className="ear-trainer">
      <section className="ear-side target-card" aria-label="Ejercicio y puntaje">
        <EarSettingsPanel settings={settings} onChange={updateSettings} />
        <div className="ear-score" aria-label="Puntaje de la sesión" role="group">
          <p className="ear-score-main">
            Aciertos: <strong>{score.correct}</strong> de <strong>{score.asked}</strong>
            <span className="ear-score-streak"> · Racha: {score.streak}</span>
          </p>
          {perOption.length > 0 && (
            <ul className="ear-score-list" aria-label={`Resultados por opción en ${EAR_EXERCISE_LABELS[settings.exercise]}`}>
              {perOption.map(({ o, s }) => (
                <li key={o.id}>
                  {o.label}: {s!.correct}/{s!.total}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="ear-main identify-result" aria-label="Pregunta">
        <span className="calibration-label">
          {EAR_EXERCISE_LABELS[settings.exercise].toUpperCase()} DE OÍDO
        </span>
        <div className="ear-play-row">
          <button type="button" className="step-btn ear-listen" onClick={listen}>
            <span aria-hidden="true">▶ </span>
            {question ? 'Repetir' : 'Escuchar'}
          </button>
          {question && question.referenceMidi !== null && (
            <button
              type="button"
              className="chip-btn ear-secondary"
              onClick={() =>
                play([{ midi: question.referenceMidi!, atSec: 0, durationSec: REFERENCE_SEC }])
              }
            >
              Tocar la referencia
            </button>
          )}
        </div>
        {audioMessage && (
          <p className="ear-audio-msg" role="status">
            {audioMessage}
          </p>
        )}
        <p className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>

        {!question ? (
          <p className="idle-hint">Tocá «Escuchar» (o Espacio) para la primera pregunta.</p>
        ) : (
          <>
            <ul className="ear-options" aria-label="Opciones">
              {options.map((o, i) => {
                const isWrong = attempt.wrong.includes(o.id);
                const isAnswer = attempt.resolved !== null && o.id === question.answerId;
                const state = isAnswer ? ' is-correct' : isWrong ? ' is-wrong' : '';
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      className={`chip-btn ear-option${state}`}
                      aria-disabled={attempt.resolved !== null}
                      aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                      onClick={() => choose(o.id)}
                    >
                      {isAnswer && <span aria-hidden="true">✓ </span>}
                      {isWrong && <span aria-hidden="true">✗ </span>}
                      {o.label}
                      {isAnswer && <span className="visually-hidden"> (correcta)</span>}
                      {isWrong && <span className="visually-hidden"> (incorrecta)</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {attempt.resolved && (
              <p className={`ear-result ${attempt.resolved === 'correct' ? 'is-correct' : 'is-revealed'}`}>
                <span aria-hidden="true">{attempt.resolved === 'correct' ? '✓ ' : '→ '}</span>
                {answerText(question)}
              </p>
            )}
            <div className="ear-actions">
              <button
                type="button"
                className="chip-btn ear-secondary"
                disabled={attempt.resolved !== null}
                onClick={reveal}
              >
                Mostrar respuesta
              </button>
              <button
                ref={nextButtonRef}
                type="button"
                className="step-btn ear-next"
                disabled={attempt.resolved === null}
                onClick={next}
              >
                Siguiente
              </button>
            </div>
          </>
        )}
        <p className="tuning-changes ear-keys">
          Teclado: Espacio escucha o repite, 1–9 eligen una opción y Enter pasa a la siguiente.
        </p>
      </section>
    </div>
  );
}

export default EarTrainer;
