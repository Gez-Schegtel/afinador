// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { progressionPlayer, type ProgressionPosition } from '../../audio/progression-player';
import { loadConfiguredA4Hz } from '../../audio/reference-tone';
import type { StrumPattern } from '../../core/music/progressions';
import { routeToHash, sectionRoute, type ChordDictionaryParams } from '../../navigation/routes';
import { useSpaceShortcut } from '../../shell/AppShell';
import { useMetronome } from '../../shell/MetronomeContext';
import { MAX_SAVED_PROGRESSIONS } from '../../storage/progression-storage';
import { ProgressionBuilder } from './ProgressionBuilder';
import { ProgressionChips } from './ProgressionChips';
import { SavedProgressions } from './SavedProgressions';
import { useProgressionState } from './useProgressionState';

const STRUM_LABELS: Readonly<Record<StrumPattern, string>> = {
  bar: 'Un golpe por compás',
  pulse: 'Uno por pulso',
  eighths: 'Abajo–arriba en corcheas',
};

const METRONOME_HASH = routeToHash(sectionRoute('metronome'));

/** Ficha que suena, leída del reproductor sin re-renderizar en cada pulso (solo cuando cambia). */
function usePlayingPosition(playing: boolean): ProgressionPosition | null {
  const [position, setPosition] = useState<ProgressionPosition | null>(null);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const next = progressionPlayer.getPosition();
      setPosition((prev) =>
        prev?.chipIndex === next?.chipIndex && prev?.bar === next?.bar && prev?.totalBars === next?.totalBars
          ? prev
          : next
      );
    }, 60);
    return () => clearInterval(timer);
  }, [playing]);
  return playing ? position : null;
}

interface ProgressionsPanelProps {
  readonly onOpenInDictionary: (params: ChordDictionaryParams) => void;
}

/** Pestaña «Progresiones» (Spec 036): acordes en bucle sobre el metrónomo compartido. */
export function ProgressionsPanel({ onOpenInDictionary }: ProgressionsPanelProps) {
  const metronome = useMetronome();
  const { state, saved, sounding, toWritten, actions, saveCurrent, loadSaved, deleteSaved } = useProgressionState();
  const playing = useSyncExternalStore(progressionPlayer.subscribe, progressionPlayer.isActive, () => false);
  const [touched, setTouched] = useState(false);
  const position = usePlayingPosition(playing);

  // Las alturas se preparan al editar la lista (no en cada pulso); suenan desde el compás siguiente.
  useEffect(() => {
    progressionPlayer.setProgram({
      chips: state.chips.map((c, i) => ({ midis: sounding.midis[i] ?? null, bars: c.bars })),
      strum: state.strum,
    });
  }, [state.chips, state.strum, sounding.midis]);

  useEffect(() => progressionPlayer.setVolume(state.volume), [state.volume]);

  useEffect(() => progressionPlayer.prepare(), []);

  const { setClickListener, setClickMuted, stop, start, running } = metronome;
  useEffect(() => {
    if (!playing) return;
    setClickMuted(!state.metronomeClick);
  }, [playing, state.metronomeClick, setClickMuted]);

  const empty = state.chips.length === 0;
  const toggle = useCallback(() => {
    setTouched(true);
    if (progressionPlayer.isActive()) {
      setClickListener(null);
      stop();
      return;
    }
    if (empty) return;
    progressionPlayer.setA4(loadConfiguredA4Hz());
    progressionPlayer.activate();
    setClickListener(progressionPlayer);
    setClickMuted(!state.metronomeClick);
    if (!running) start();
  }, [empty, running, setClickListener, setClickMuted, start, state.metronomeClick, stop]);
  useSpaceShortcut(toggle);

  const playingIndex = position && position.chipIndex < state.chips.length ? position.chipIndex : null;
  const nextSymbol =
    playingIndex !== null ? sounding.symbols[(playingIndex + 1) % sounding.symbols.length] : undefined;

  return (
    <div className="prog-panel">
      <ProgressionBuilder state={state} sounding={sounding} actions={actions} toWritten={toWritten} />

      <div className="prog-stage">
        <div className="prog-transport" role="group" aria-label="Reproducción de la progresión">
          <button
            type="button"
            className={`prog-play-btn ${playing ? 'is-playing' : ''}`}
            onClick={toggle}
            disabled={!playing && empty}
          >
            <span aria-hidden="true">{playing ? '■' : '▶'}</span> {playing ? 'Detener' : 'Reproducir'}
          </button>
          <div className="prog-transport-info">
            <span className="prog-transport-tempo">
              {metronome.settings.bpm} BPM · {metronome.settings.numerator}/{metronome.settings.denominator}{' '}
              <a href={METRONOME_HASH}>Cambiar tempo</a>
            </span>
            {position && (
              <span className="prog-transport-bar">
                Compás {position.bar}/{position.totalBars}
                {nextSymbol && ` · Sigue: ${nextSymbol}`}
              </span>
            )}
          </div>
        </div>
        <p className="visually-hidden" aria-live="polite">
          {playing ? 'Reproduciendo' : touched ? 'Detenido' : ''}
        </p>

        <ProgressionChips
          state={state}
          sounding={sounding}
          actions={actions}
          playingIndex={playingIndex}
          onOpenInDictionary={onOpenInDictionary}
        />

        <fieldset className="prog-fieldset">
          <legend>Sonido</legend>
          <div className="prog-row">
            <label className="prog-field prog-field-grow">
              <span>Rasgueo</span>
              <select value={state.strum} onChange={(e) => actions.setStrum(e.target.value as StrumPattern)}>
                {(Object.keys(STRUM_LABELS) as StrumPattern[]).map((s) => (
                  <option key={s} value={s}>
                    {STRUM_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="prog-field prog-field-grow">
              <span>Volumen de los acordes ({state.volume} %)</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={state.volume}
                onChange={(e) => actions.setVolume(Number(e.target.value))}
              />
            </label>
          </div>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={state.metronomeClick}
              onChange={(e) => actions.setMetronomeClick(e.target.checked)}
            />
            <span>Clic del metrónomo</span>
          </label>
          <p className="prog-note">
            Tempo y compás son los del metrónomo. Desmarcá «Clic del metrónomo» para escuchar solo los acordes
            sin cambiar el volumen del Metrónomo.
            {state.metronomeClick && metronome.settings.volume === 0
              ? ' El volumen del metrónomo está en 0 %.'
              : ''}
          </p>
        </fieldset>

        <SavedProgressions
          saved={saved}
          canSave={!empty && saved.length < MAX_SAVED_PROGRESSIONS}
          onSave={saveCurrent}
          onLoad={loadSaved}
          onDelete={deleteSaved}
        />
      </div>
    </div>
  );
}
