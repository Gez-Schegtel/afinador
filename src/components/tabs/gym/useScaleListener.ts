// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useRef, useState } from 'react';
import { MIC_LOST_MESSAGE, TunerEngine, type TunerEngineStatus } from '../../../audio/tuner-engine';
import type { ListenNote } from '../../../core/practice/listen-notes';
import {
  NoteFollower,
  type FollowProgress,
  type FollowSummary,
} from '../../../core/practice/note-follower';
import { audioArbitrator, METRONOME_STOPPED_FOR_MIC_MESSAGE } from '../../../shell/audio-arbitrator';
import { practiceTracker } from '../../../shell/practice-tracker';
import { loadInitialA4 } from '../../tuner/tuner-storage';

/** Como el aviso del afinador, pero sin nombrar su botón: acá se vuelve con «Volver a escuchar». */
const LISTEN_MIC_LOST_MESSAGE = 'Se perdió el micrófono (desconectado o en uso por otra app).';

export interface ScaleListener {
  readonly mic: TunerEngineStatus;
  /** Permiso denegado, micrófono perdido, etc.: el mismo mensaje del afinador. */
  readonly error: string | null;
  /** Aviso de que se detuvo el metrónomo, hasta que cambie algo de lo que se toca. */
  readonly notice: string | null;
  readonly progress: FollowProgress;
  /** Resumen al terminar; `null` mientras se toca. */
  readonly summary: FollowSummary | null;
  readonly skip: () => void;
  readonly restart: () => void;
  /** Vuelve a prender el micrófono si se apagó. */
  readonly listenAgain: () => void;
}

/**
 * Micrófono y avance de «Que me escuche» (Spec 050). El micrófono se prende al montar y se apaga al
 * terminar, al cerrar o si arranca otro sonido. React solo se entera cuando cambia algo que se
 * muestra, no en cada lectura. El audio no se graba.
 */
export function useScaleListener(notes: readonly ListenNote[]): ScaleListener {
  const [follower] = useState(() => new NoteFollower(notes.map((n) => n.midi), loadInitialA4()));
  const [view, setView] = useState<{ progress: FollowProgress; summary: FollowSummary | null }>(() => ({
    progress: follower.getProgress(),
    summary: null,
  }));
  const [mic, setMic] = useState<TunerEngineStatus>('starting');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const engineRef = useRef<TunerEngine | null>(null);

  const refresh = useCallback(() => {
    const progress = follower.getProgress();
    setView({ progress, summary: progress.finished ? follower.getSummary() : null });
    setNotice(null);
    // Terminado: el micrófono no hace más falta.
    if (progress.finished) void engineRef.current?.stop();
  }, [follower]);

  useEffect(() => {
    let disposed = false;
    // Para «Mi práctica» cuenta el rato en que se toca, no la pantalla abierta en silencio.
    let playing = false;
    // Al apagarse, el motor todavía entrega alguna lectura: ya no cuenta.
    let listening = false;
    const setPlaying = (next: boolean) => {
      if (next === playing) return;
      playing = next;
      if (next) practiceTracker.start('tabs');
      else practiceTracker.stop('tabs');
    };

    const engine = new TunerEngine({
      onPitch: () => undefined,
      onRawPitch: (frequency, nowMs) => {
        if (!listening) return;
        const changed = follower.push(frequency, nowMs);
        if (frequency !== null) setPlaying(true);
        if (!changed) return;
        if (follower.getProgress().feedback?.kind === 'silent') setPlaying(false);
        refresh();
      },
      onStatusChange: (status) => {
        listening = status === 'running';
        if (disposed) return;
        if (status !== 'running') setPlaying(false);
        if (status === 'starting') {
          const stopped = audioArbitrator.stopConflictsSync('listen');
          if (stopped.includes('metronome')) setNotice(METRONOME_STOPPED_FOR_MIC_MESSAGE);
        }
        audioArbitrator.setActive('listen', status !== 'idle');
        setMic(status);
      },
      onError: (message) =>
        setError(message === MIC_LOST_MESSAGE ? LISTEN_MIC_LOST_MESSAGE : message),
    });
    engineRef.current = engine;
    const unregister = audioArbitrator.register('listen', { stop: () => engine.stop() });
    void engine.start();

    return () => {
      disposed = true;
      setPlaying(false);
      unregister();
      engineRef.current = null;
      void engine.stop();
    };
  }, [follower, refresh]);

  const listenAgain = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.isRunning()) return;
    setError(null);
    void engine.start();
  }, []);

  const skip = useCallback(() => {
    follower.skip(performance.now());
    refresh();
  }, [follower, refresh]);

  const restart = useCallback(() => {
    follower.restart();
    refresh();
    listenAgain();
  }, [follower, refresh, listenAgain]);

  return { mic, error, notice, ...view, skip, restart, listenAgain };
}
