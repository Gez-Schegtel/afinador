// SPDX-License-Identifier: GPL-3.0-or-later
/** Motor alphaTab del reproductor de práctica (Specs 008 y 012): crea la partitura una vez por documento,
 * escucha sus eventos (estado, posición, bucle, fin) y le aplica pista, notación, tema, zoom, velocidad,
 * metrónomo, conteo previo y bucle A–B. */

import { useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import type { TickRange } from '../../core/tabs/practice-state';
import { applyScoreTheme, createAlphaTabSettings } from '../../audio/alphatab-runtime';
import { attachSoundFonts, type SoundFontSession } from '../../audio/score-soundfonts';
import {
  ScreenWakeController,
  findActiveBeatAtTick,
  findBarIndexAtTick,
  formatPlaybackTime,
  type ActiveBeatSnapshot,
  type PracticePreferences,
} from '../../audio/tab-audio-engine';
import { formatPracticeAnnouncement } from '../../core/music/a11y-descriptions';
import { documentToAlphaTabScore } from '../../core/tabs/alphatab-bridge';
import type { ScoreDocument } from '../../core/tabs/model';
import type { SeekGuard } from '../../core/tabs/seek-guard';
import {
  advanceSpeedTrainerOnLoop,
  type SpeedTrainerConfig,
  type SpeedTrainerState,
} from '../../core/tabs/speed-trainer';
import { audioArbitrator } from '../../shell/audio-arbitrator';

function resolveScrollMode(
  autoScroll: boolean,
  scrolledAway: boolean,
  reducedMotion: boolean
): alphaTab.ScrollMode {
  if (!autoScroll || scrolledAway) return alphaTab.ScrollMode.Off;
  return reducedMotion ? alphaTab.ScrollMode.OffScreen : alphaTab.ScrollMode.Continuous;
}

export interface usePracticeAlphaTabParams {
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly viewportRef: RefObject<HTMLDivElement | null>;
  readonly scrollFrameRef: RefObject<HTMLDivElement | null>;
  readonly apiRef: RefObject<alphaTab.AlphaTabApi | null>;
  readonly wakeRef: RefObject<ScreenWakeController>;
  readonly counterElRef: RefObject<HTMLSpanElement | null>;
  readonly scrubElRef: RefObject<HTMLInputElement | null>;
  readonly livePosRef: RefObject<{ currentTime: number; endTime: number; currentTick: number; endTick: number; barIndex: number }>;
  /** Descarta los avisos de posición anteriores al último salto de compás. */
  readonly seekGuardRef: RefObject<SeekGuard>;
  readonly prevTickRef: RefObject<number>;
  readonly draggingScrubRef: RefObject<boolean>;
  readonly trackIdxRef: RefObject<number>;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly prefs: PracticePreferences;
  readonly setReady: Dispatch<SetStateAction<boolean>>;
  readonly setIsPlaying: Dispatch<SetStateAction<boolean>>;
  readonly setPracticeAnnouncement: Dispatch<SetStateAction<string>>;
  readonly prefersReducedMotion: boolean;
  readonly prefersReducedMotionRef: RefObject<boolean>;
  readonly setErrorMsg: Dispatch<SetStateAction<string | null>>;
  readonly scrolledAway: boolean;
  readonly setActiveBeatDisplay: Dispatch<SetStateAction<ActiveBeatSnapshot>>;
  readonly showLiveInstrumentRef: RefObject<boolean>;
  readonly lastBeatKeyRef: RefObject<string>;
  readonly setLoopEnabled: Dispatch<SetStateAction<boolean>>;
  readonly loopEnabled: boolean;
  readonly setLoopStartBar: Dispatch<SetStateAction<number>>;
  readonly setLoopEndBar: Dispatch<SetStateAction<number>>;
  readonly metronomeVol: number;
  readonly setTrainerState: Dispatch<SetStateAction<SpeedTrainerState>>;
  readonly loopEnabledRef: RefObject<boolean>;
  readonly trainerConfigRef: RefObject<SpeedTrainerConfig>;
  readonly trainerStateRef: RefObject<SpeedTrainerState>;
  readonly prefsRef: RefObject<PracticePreferences>;
  readonly userSoundFontRef: RefObject<Uint8Array<ArrayBufferLike> | null>;
  /** Bancos de sonido de la partitura abierta (Spec 048). */
  readonly soundFontsRef: RefObject<SoundFontSession | null>;
  readonly resumeBarRef: RefObject<number | undefined>;
  readonly onProgressSaveRef: RefObject<((trackIndex: number, barIndex: number, speedPct: number) => void) | undefined>;
  readonly barStartsRef: RefObject<number[]>;
  readonly staveProfile: alphaTab.StaveProfile;
  readonly staveProfileRef: RefObject<alphaTab.StaveProfile>;
  readonly computedRange: TickRange | null;
  readonly loopRangeRef: RefObject<{ startTick: number; endTick: number } | null>;
}

export function usePracticeAlphaTab({
  doc,
  activeTrackIndex,
  viewportRef,
  scrollFrameRef,
  apiRef,
  wakeRef,
  counterElRef,
  scrubElRef,
  livePosRef,
  seekGuardRef,
  prevTickRef,
  draggingScrubRef,
  trackIdxRef,
  setPrefs,
  prefs,
  setReady,
  setIsPlaying,
  setPracticeAnnouncement,
  prefersReducedMotion,
  prefersReducedMotionRef,
  setErrorMsg,
  scrolledAway,
  setActiveBeatDisplay,
  showLiveInstrumentRef,
  lastBeatKeyRef,
  setLoopEnabled,
  loopEnabled,
  setLoopStartBar,
  setLoopEndBar,
  metronomeVol,
  setTrainerState,
  loopEnabledRef,
  trainerConfigRef,
  trainerStateRef,
  prefsRef,
  userSoundFontRef,
  soundFontsRef,
  resumeBarRef,
  onProgressSaveRef,
  barStartsRef,
  staveProfile,
  staveProfileRef,
  computedRange,
  loopRangeRef,
}: usePracticeAlphaTabParams) {
  // Inicializar alphaTab una sola vez por documento
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;
    const wake = wakeRef.current;

    setReady(false);
    setErrorMsg(null);
    const p = prefsRef.current;
    const settings = createAlphaTabSettings(p.theme);
    settings.display.scale = p.zoomPct / 100;
    settings.display.staveProfile = staveProfileRef.current;
    settings.display.layoutMode =
      p.layoutMode === 'horizontal'
        ? alphaTab.LayoutMode.Horizontal
        : alphaTab.LayoutMode.Page;
    settings.player.enableUserInteraction = true;
    settings.player.scrollMode = resolveScrollMode(p.autoScroll, false, prefersReducedMotionRef.current);
    if (scrollFrameRef.current) {
      settings.player.scrollElement = scrollFrameRef.current;
    }

    const api = new alphaTab.AlphaTabApi(container, settings);
    apiRef.current = api;
    const seekGuard = seekGuardRef.current;
    seekGuard.reset();

    const unsubLoaded = api.scoreLoaded.on(() => {
      api.playbackSpeed = prefsRef.current.speedPct / 100;
      api.metronomeVolume = prefsRef.current.metronomeEnabled ? metronomeVol : 0;
      api.countInVolume = prefsRef.current.countInBars > 0 ? 0.85 : 0;
      if (
        typeof resumeBarRef.current === 'number' &&
        resumeBarRef.current > 0 &&
        barStartsRef.current[resumeBarRef.current] !== undefined
      ) {
        api.tickPosition = barStartsRef.current[resumeBarRef.current] ?? 0;
      }
    });

    const soundFonts = attachSoundFonts(api, {
      getUserSoundFont: () => userSoundFontRef.current,
      onReady: () => setReady(true),
      onError: setErrorMsg,
    });
    soundFontsRef.current = soundFonts;

    const unsubError = api.error.on((err) => {
      setErrorMsg(err.message || 'No se pudo procesar la partitura.');
    });

    const unsubState = api.playerStateChanged.on((args) => {
      const playing = args.state === alphaTab.synth.PlayerState.Playing;
      setIsPlaying(playing);
      audioArbitrator.setActive('tabs', playing);
      if (playing) {
        void wakeRef.current.acquire();
      } else {
        void wakeRef.current.release();
        const pos = livePosRef.current;
        onProgressSaveRef.current?.(trackIdxRef.current, pos.barIndex, prefsRef.current.speedPct);
        if (args.state === alphaTab.synth.PlayerState.Paused) {
          setPracticeAnnouncement(
            formatPracticeAnnouncement(
              'paused',
              pos.barIndex,
              barStartsRef.current.length,
              `${formatPlaybackTime(pos.currentTime)} / ${formatPlaybackTime(pos.endTime)}`
            )
          );
        }
      }
    });

    const handleLoopStep = () => {
      const st = trainerStateRef.current;
      if (!st.active || !loopEnabledRef.current) return;
      const next = advanceSpeedTrainerOnLoop(trainerConfigRef.current, st);
      trainerStateRef.current = next;
      setTrainerState(next);
      if (next.currentPct !== prefsRef.current.speedPct) {
        api.playbackSpeed = next.currentPct / 100;
        setPrefs((prev) => ({ ...prev, speedPct: next.currentPct }));
      }
    };

    const unsubPosition = api.playerPositionChanged.on((args) => {
      if (!seekGuard.accepts(args, performance.now())) return;
      const barIdx = findBarIndexAtTick(barStartsRef.current, args.currentTick);
      livePosRef.current = {
        currentTime: args.currentTime,
        endTime: Math.max(1, args.endTime),
        currentTick: args.currentTick,
        endTick: Math.max(1, args.endTick),
        barIndex: barIdx,
      };
      // Detectar vuelta de bucle A–B para avanzar el Speed Trainer
      const activeRange = loopRangeRef.current;
      if (
        loopEnabledRef.current &&
        activeRange &&
        prevTickRef.current > activeRange.endTick - 360 &&
        args.currentTick < prevTickRef.current - 480
      ) {
        handleLoopStep();
      }
      prevTickRef.current = args.currentTick;
    });

    const unsubRange = api.playbackRangeChanged.on((ev) => {
      if (!ev.playbackRange) return;
      const starts = barStartsRef.current;
      const a = findBarIndexAtTick(starts, ev.playbackRange.startTick);
      const b = findBarIndexAtTick(
        starts,
        Math.max(ev.playbackRange.startTick, ev.playbackRange.endTick - 1)
      );
      setLoopStartBar(Math.min(a, b));
      setLoopEndBar(Math.max(a, b));
      setLoopEnabled(true);
      api.isLooping = true;
    });

    const unsubFinished = api.playerFinished.on(() => {
      if (loopEnabledRef.current && !loopRangeRef.current) {
        handleLoopStep();
      }
    });

    const unregisterAudio = audioArbitrator.register('tabs', {
      stop: () => {
        api.pause();
        audioArbitrator.setActive('tabs', false);
        void wakeRef.current.release();
      },
    });

    // Directo con la pista activa (y su perfil de notación), sin dibujar antes la primera.
    api.renderScore(documentToAlphaTabScore(doc), [doc.tracks[trackIdxRef.current] ? trackIdxRef.current : 0]);

    // Animación RAF ligera solo para actualizar el texto de contador y barra sin re-renders
    let rafId = 0;
    let lastCounterText = '';
    const tickUi = () => {
      const pos = livePosRef.current;
      const txt = `${formatPlaybackTime(pos.currentTime)} / ${formatPlaybackTime(pos.endTime)} · Compás ${pos.barIndex + 1}/${Math.max(1, doc.masterBars.length)}`;
      if (counterElRef.current && txt !== lastCounterText) {
        counterElRef.current.textContent = txt;
        lastCounterText = txt;
      }
      if (scrubElRef.current && !draggingScrubRef.current && pos.endTick > 0) {
        scrubElRef.current.max = String(pos.endTick);
        scrubElRef.current.value = String(pos.currentTick);
      }
      if (showLiveInstrumentRef.current) {
        const snap = findActiveBeatAtTick(doc, trackIdxRef.current, barStartsRef.current, pos.currentTick);
        if (snap.key !== lastBeatKeyRef.current) {
          lastBeatKeyRef.current = snap.key;
          setActiveBeatDisplay(snap);
        }
      }
      rafId = requestAnimationFrame(tickUi);
    };
    rafId = requestAnimationFrame(tickUi);

    return () => {
      cancelAnimationFrame(rafId);
      unregisterAudio();
      audioArbitrator.release('tabs');
      void wake.release();
      soundFonts.dispose();
      soundFontsRef.current = null;
      unsubLoaded();
      unsubError();
      unsubState();
      unsubPosition();
      unsubRange();
      unsubFinished();
      api.destroy();
      apiRef.current = null;
      setIsPlaying(false);
    };
    // Motivo: la instancia AlphaTabApi solo debe recrearse cuando cambia el documento (`doc`);
    // el resto del estado (pista, bucle, velocidad, metrónomo) se lee por refs o efectos propios.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  // Cambio de pista sin detener reproducción ni perder posición
  useEffect(() => {
    const api = apiRef.current;
    if (!api?.score) return;
    const track = api.score.tracks[activeTrackIndex];
    if (track) {
      api.settings.display.staveProfile = staveProfileRef.current;
      api.updateSettings();
      api.renderTracks([track]);
    }
  }, [activeTrackIndex, staveProfileRef, apiRef]);

  // Actualizar ajustes visuales en alphaTab (tema, notación, zoom, layout, auto-scroll)
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    applyScoreTheme(api.settings, prefs.theme);
    api.settings.display.scale = prefs.zoomPct / 100;
    api.settings.display.staveProfile = staveProfile;
    api.settings.display.layoutMode =
      prefs.layoutMode === 'horizontal'
        ? alphaTab.LayoutMode.Horizontal
        : alphaTab.LayoutMode.Page;
    api.settings.player.scrollMode = resolveScrollMode(
      prefs.autoScroll,
      scrolledAway,
      prefersReducedMotion
    );
    api.updateSettings();
    api.render();
  }, [prefs.theme, prefs.zoomPct, staveProfile, prefs.layoutMode, prefs.autoScroll, scrolledAway, prefersReducedMotion, apiRef]);

  // Actualizar velocidad, metrónomo, count-in y bucle
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.playbackSpeed = prefs.speedPct / 100;
  }, [prefs.speedPct, apiRef]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.metronomeVolume = prefs.metronomeEnabled ? metronomeVol : 0;
  }, [prefs.metronomeEnabled, metronomeVol, apiRef]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.countInVolume = prefs.countInBars > 0 ? 0.85 : 0;
  }, [prefs.countInBars, apiRef]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.isLooping = loopEnabled;
    api.playbackRange = loopEnabled && computedRange
      ? { startTick: computedRange.startTick, endTick: computedRange.endTick }
      : null;
  }, [loopEnabled, computedRange, apiRef]);
}
