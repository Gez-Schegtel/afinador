// SPDX-License-Identifier: GPL-3.0-or-later
/** Consola inferior de Práctica (Spec 012): transporte, posición, velocidad y accesos a las herramientas. */

import type { Dispatch, RefObject, SetStateAction } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import type { ScoreTrack } from '../../core/tabs/model';
import type { PracticePreferences } from '../../audio/tab-audio-engine';
import { nextCountInBars } from '../../core/tabs/practice-shortcuts';
import { SPEED_PRESETS_PCT, clampSpeedPct, type SpeedTrainerState } from '../../core/tabs/speed-trainer';
import type { ScoreRevisionRecord } from '../../storage/tabs-db';
import type { PracticeDrawerId } from './PracticeDrawers';

export interface PracticeConsoleProps {
  readonly revisions: readonly ScoreRevisionRecord[];
  readonly apiRef: RefObject<alphaTab.AlphaTabApi | null>;
  readonly counterElRef: RefObject<HTMLSpanElement | null>;
  readonly scrubElRef: RefObject<HTMLInputElement | null>;
  readonly livePosRef: RefObject<{ currentTime: number; endTime: number; currentTick: number; endTick: number; barIndex: number }>;
  readonly draggingScrubRef: RefObject<boolean>;
  readonly prefs: PracticePreferences;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly ready: boolean;
  readonly isPlaying: boolean;
  readonly drawer: PracticeDrawerId;
  readonly setDrawer: Dispatch<SetStateAction<PracticeDrawerId>>;
  readonly showLiveInstrument: boolean;
  readonly showChordPro: boolean;
  readonly setShowChordPro: Dispatch<SetStateAction<boolean>>;
  readonly showBeatMapper: boolean;
  readonly setShowBeatMapper: Dispatch<SetStateAction<boolean>>;
  readonly showDiffViewer: boolean;
  readonly setShowDiffViewer: Dispatch<SetStateAction<boolean>>;
  readonly showExportPanel: boolean;
  readonly setShowExportPanel: Dispatch<SetStateAction<boolean>>;
  readonly transposeSt: number;
  readonly trainerState: SpeedTrainerState;
  readonly totalBars: number;
  readonly effectiveBpm: number;
  readonly activeTrack: ScoreTrack | undefined;
  readonly togglePlayback: () => void;
  readonly jumpToBar: (barIdx: number) => void;
  readonly toggleLiveInstrument: () => void;
}

export function PracticeConsole({
  revisions,
  apiRef,
  counterElRef,
  scrubElRef,
  livePosRef,
  draggingScrubRef,
  prefs,
  setPrefs,
  ready,
  isPlaying,
  drawer,
  setDrawer,
  showLiveInstrument,
  showChordPro,
  setShowChordPro,
  showBeatMapper,
  setShowBeatMapper,
  showDiffViewer,
  setShowDiffViewer,
  showExportPanel,
  setShowExportPanel,
  transposeSt,
  trainerState,
  totalBars,
  effectiveBpm,
  activeTrack,
  togglePlayback,
  jumpToBar,
  toggleLiveInstrument,
}: PracticeConsoleProps) {
  return (
    <footer className="panel-card practice-console">
      <div className="practice-transport-row">
        <div className="tabs-toolbar-actions">
          <button
            type="button"
            className="chip-btn"
            onClick={() => jumpToBar(0)}
            title="Volver al inicio (Home)"
          >
            ⏮ Inicio
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => jumpToBar(livePosRef.current.barIndex - 1)}
            title="Compás anterior (←)"
          >
            ◀
          </button>
          <button
            type="button"
            className={`chip-btn ${isPlaying ? 'is-active' : ''}`}
            onClick={togglePlayback}
            disabled={!ready}
          >
            {isPlaying ? '⏸ Pausar' : '▶ Reproducir'}
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => jumpToBar(livePosRef.current.barIndex + 1)}
            title="Compás siguiente (→)"
          >
            ▶|
          </button>
        </div>

        <input
          ref={scrubElRef}
          type="range"
          className="practice-scrub"
          min={0}
          max={1}
          defaultValue={0}
          aria-label="Posición de reproducción"
          onPointerDown={() => {
            draggingScrubRef.current = true;
          }}
          onPointerUp={() => {
            draggingScrubRef.current = false;
          }}
          onChange={(e) => {
            const tick = Number(e.target.value);
            if (apiRef.current) apiRef.current.tickPosition = tick;
          }}
        />

        <span ref={counterElRef} className="practice-time-counter">
          00:00 / 00:00 · Compás 1/{totalBars}
        </span>
      </div>

      <div className="practice-tools-row">
        <div className="preset-chips" aria-label="Velocidad de reproducción">
          {SPEED_PRESETS_PCT.map((pct) => (
            <button
              key={pct}
              type="button"
              className={`chip-btn ${prefs.speedPct === pct ? 'is-active' : ''}`}
              onClick={() => setPrefs((p) => ({ ...p, speedPct: pct }))}
            >
              {pct}%
            </button>
          ))}
          <button
            type="button"
            className="chip-btn"
            onClick={() =>
              setPrefs((p) => ({ ...p, speedPct: clampSpeedPct(p.speedPct - 5) }))
            }
          >
            -5%
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() =>
              setPrefs((p) => ({ ...p, speedPct: clampSpeedPct(p.speedPct + 5) }))
            }
          >
            +5%
          </button>
          <span className="origin-badge">
            {prefs.speedPct}% · {effectiveBpm} BPM
          </span>
        </div>

        <div className="tabs-toolbar-actions">
          <button
            type="button"
            className={`chip-btn ${trainerState.active || drawer === 'speed-trainer' ? 'is-active' : ''}`}
            onClick={() =>
              setDrawer((d) => (d === 'speed-trainer' ? 'none' : 'speed-trainer'))
            }
          >
            Speed Trainer {trainerState.active ? `(${trainerState.currentPct}%)` : ''}
          </button>

          <button
            type="button"
            className={`chip-btn ${prefs.countInBars > 0 ? 'is-active' : ''}`}
            onClick={() =>
              setPrefs((p) => ({
                ...p,
                countInBars: nextCountInBars(p.countInBars),
              }))
            }
            title="Conteo previo (C)"
          >
            Count-in: {prefs.countInBars === 0 ? 'Off' : `${prefs.countInBars} comp.`}
          </button>

          <button
            type="button"
            className={`chip-btn ${prefs.metronomeEnabled ? 'is-active' : ''}`}
            onClick={() =>
              setPrefs((p) => ({ ...p, metronomeEnabled: !p.metronomeEnabled }))
            }
            title="Metrónomo de partitura (M)"
          >
            Metrónomo {prefs.metronomeEnabled ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            className={`chip-btn ${transposeSt !== 0 || drawer === 'transpose' ? 'is-active' : ''}`}
            onClick={() =>
              setDrawer((d) => (d === 'transpose' ? 'none' : 'transpose'))
            }
          >
            Tono {transposeSt === 0 ? '0' : transposeSt > 0 ? `+${transposeSt}` : transposeSt}
          </button>

          <button
            type="button"
            className={`chip-btn ${drawer === 'mixer' ? 'is-active' : ''}`}
            onClick={() => setDrawer((d) => (d === 'mixer' ? 'none' : 'mixer'))}
          >
            Mezclador
          </button>

          <button
            type="button"
            className={`chip-btn ${drawer === 'settings' ? 'is-active' : ''}`}
            onClick={() => setDrawer((d) => (d === 'settings' ? 'none' : 'settings'))}
          >
            Zoom {prefs.zoomPct}% · Ajustes
          </button>

          {activeTrack && !activeTrack.isPercussion && (
            <button
              type="button"
              className={`chip-btn ${showLiveInstrument ? 'is-active' : ''}`}
              onClick={toggleLiveInstrument}
              title="Mostrar u ocultar instrumento en vivo (F)"
            >
              {activeTrack.family === 'keyboard' ? 'Teclado en vivo' : 'Diapasón en vivo'}
            </button>
          )}

          <button
            type="button"
            className={`chip-btn ${showChordPro ? 'is-active' : ''}`}
            onClick={() => setShowChordPro((s) => !s)}
          >
            Acordes / Capo
          </button>

          <button
            type="button"
            className={`chip-btn ${showBeatMapper ? 'is-active' : ''}`}
            onClick={() => setShowBeatMapper((s) => !s)}
          >
            Beat-Mapper
          </button>

          <button
            type="button"
            className={`chip-btn ${showDiffViewer ? 'is-active' : ''}`}
            onClick={() => setShowDiffViewer((s) => !s)}
          >
            Revisiones ({revisions.length})
          </button>

          <button
            type="button"
            className={`chip-btn ${showExportPanel ? 'is-active' : ''}`}
            onClick={() => setShowExportPanel((s) => !s)}
          >
            Exportar
          </button>
        </div>
      </div>
    </footer>
  );
}
