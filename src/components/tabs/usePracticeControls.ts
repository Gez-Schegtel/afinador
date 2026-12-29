// SPDX-License-Identifier: GPL-3.0-or-later
/** Acciones del reproductor de práctica (Specs 008, 012 y 024): reproducir, saltar de compás, mezcla,
 * transposición, Speed Trainer, afinador guiado, Beat-Mapper, atajos, bucles guardados y SoundFont propio. */

import { useCallback, useMemo, type ChangeEvent, type Dispatch, type RefObject, type SetStateAction } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import { formatPlaybackTime, type PracticePreferences } from '../../audio/tab-audio-engine';
import type { SoundFontSession } from '../../audio/score-soundfonts';
import { formatPracticeAnnouncement } from '../../core/music/a11y-descriptions';
import { extractChordProFromDocument, parseChordProText } from '../../core/music/chordpro';
import { createGuidedTuningSession, setActiveGuidedSession } from '../../core/music/guided-tuning';
import { applyTrackPan } from '../../core/tabs/alphatab-bridge';
import type { ScoreDocument, ScoreTrack } from '../../core/tabs/model';
import { clampTranspositionSemitones } from '../../core/tabs/practice-state';
import type { SeekGuard } from '../../core/tabs/seek-guard';
import {
  createSpeedTrainerState,
  type SpeedTrainerConfig,
  type SpeedTrainerState,
} from '../../core/tabs/speed-trainer';
import { useSpaceShortcut } from '../../shell/AppShell';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import type { PracticeDrawerId, TrackMixState } from './PracticeDrawers';
import { usePracticeShortcuts } from './usePracticeShortcuts';
import { usePracticeTracking } from './usePracticeTracking';

const METRONOME_STOPPED_MSG = 'Se detuvo el metrónomo para reproducir la tablatura.';

export interface usePracticeControlsParams {
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly chordProText: string | undefined;
  readonly onSaveLoop: ((name: string, startBar: number, endBar: number) => Promise<void>) | undefined;
  readonly onLoadUserSoundFont: ((name: string, bytes: Uint8Array) => Promise<void>) | undefined;
  readonly onOpenEditor: (() => void) | undefined;
  readonly onOpenTuner: (() => void) | undefined;
  readonly apiRef: RefObject<alphaTab.AlphaTabApi | null>;
  readonly soundFontsRef: RefObject<SoundFontSession | null>;
  readonly livePosRef: RefObject<{ currentTime: number; endTime: number; currentTick: number; endTick: number; barIndex: number }>;
  readonly seekGuardRef: RefObject<SeekGuard>;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly ready: boolean;
  readonly isPlaying: boolean;
  readonly setPracticeAnnouncement: Dispatch<SetStateAction<string>>;
  readonly setStatusMsg: Dispatch<SetStateAction<string | null>>;
  readonly setDrawer: Dispatch<SetStateAction<PracticeDrawerId>>;
  readonly setShowLiveInstrument: Dispatch<SetStateAction<boolean>>;
  readonly beatMapperPlayingRef: RefObject<boolean>;
  readonly setLoopEnabled: Dispatch<SetStateAction<boolean>>;
  readonly loopStartBar: number;
  readonly loopEndBar: number;
  readonly newLoopName: string;
  readonly setNewLoopName: Dispatch<SetStateAction<string>>;
  readonly setTransposeSt: Dispatch<SetStateAction<number>>;
  readonly setMixStates: Dispatch<SetStateAction<TrackMixState[]>>;
  readonly mixStates: TrackMixState[];
  readonly trainerConfig: SpeedTrainerConfig;
  readonly trainerState: SpeedTrainerState;
  readonly setTrainerState: Dispatch<SetStateAction<SpeedTrainerState>>;
  readonly trainerStateRef: RefObject<SpeedTrainerState>;
  readonly barStarts: number[];
  readonly totalBars: number;
  readonly activeTrack: ScoreTrack | undefined;
}

export function usePracticeControls({
  doc,
  activeTrackIndex,
  chordProText,
  onSaveLoop,
  onLoadUserSoundFont,
  onOpenEditor,
  onOpenTuner,
  apiRef,
  soundFontsRef,
  livePosRef,
  seekGuardRef,
  setPrefs,
  ready,
  isPlaying,
  setPracticeAnnouncement,
  setStatusMsg,
  setDrawer,
  setShowLiveInstrument,
  beatMapperPlayingRef,
  setLoopEnabled,
  loopStartBar,
  loopEndBar,
  newLoopName,
  setNewLoopName,
  setTransposeSt,
  setMixStates,
  mixStates,
  trainerConfig,
  trainerState,
  setTrainerState,
  trainerStateRef,
  barStarts,
  totalBars,
  activeTrack,
}: usePracticeControlsParams) {
  const togglePlayback = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    if (isPlaying) {
      api.pause();
      return;
    }
    void audioArbitrator.acquire('tabs').then((stopped) => {
      if (stopped.includes('metronome')) setStatusMsg(METRONOME_STOPPED_MSG);
      api.play();
    });
  }, [isPlaying, setStatusMsg, apiRef]);

  useSpaceShortcut(togglePlayback);

  const jumpToBar = useCallback(
    (barIdx: number) => {
      const api = apiRef.current;
      if (!api) return;
      const clamped = Math.max(0, Math.min(totalBars - 1, barIdx));
      const tick = barStarts[clamped] ?? 0;
      seekGuardRef.current.request(tick, performance.now());
      api.tickPosition = tick;
      const nextPos = { ...livePosRef.current, currentTick: tick, barIndex: clamped };
      livePosRef.current = nextPos;
      setPracticeAnnouncement(
        formatPracticeAnnouncement(
          'jump',
          clamped,
          totalBars,
          `${formatPlaybackTime(nextPos.currentTime)} / ${formatPlaybackTime(nextPos.endTime)}`
        )
      );
    },
    [barStarts, totalBars, setPracticeAnnouncement, livePosRef, seekGuardRef, apiRef]
  );

  const applyTrackMix = useCallback(
    (trackIdx: number, patch: Partial<TrackMixState>) => {
      setMixStates((prev) =>
        prev.map((item, idx) => (idx === trackIdx ? { ...item, ...patch } : item))
      );
      const api = apiRef.current;
      const abTrack = api?.score?.tracks[trackIdx];
      if (!api || !abTrack) return;
      if (patch.volume !== undefined) {
        api.changeTrackVolume([abTrack], patch.volume);
      }
      if (patch.mute !== undefined) {
        api.changeTrackMute([abTrack], patch.mute);
      }
      if (patch.solo !== undefined) {
        api.changeTrackSolo([abTrack], patch.solo);
      }
      if (patch.pan !== undefined) {
        applyTrackPan(abTrack, patch.pan);
        if (!isPlaying) {
          api.loadMidiForScore();
        }
      }
    },
    [isPlaying, setMixStates, apiRef]
  );

  const applyTransposition = useCallback(
    (nextSt: number) => {
      const clamped = clampTranspositionSemitones(nextSt);
      setTransposeSt(clamped);
      const api = apiRef.current;
      if (!api?.score) return;
      const pitchedTracks = api.score.tracks.filter((_, idx) => !doc.tracks[idx]?.isPercussion);
      if (pitchedTracks.length > 0) {
        api.changeTrackTranspositionPitch(pitchedTracks, clamped);
      }
    },
    [doc.tracks, setTransposeSt, apiRef]
  );

  const toggleSpeedTrainer = useCallback(
    (enable?: boolean) => {
      const nextActive = enable ?? !trainerState.active;
      const next = createSpeedTrainerState(trainerConfig, nextActive);
      setTrainerState(next);
      trainerStateRef.current = next;
      if (nextActive) {
        setLoopEnabled(true);
        setPrefs((prev) => ({ ...prev, speedPct: next.currentPct }));
      }
    },
    [trainerConfig, trainerState.active, trainerStateRef, setLoopEnabled, setPrefs, setTrainerState]
  );

  const openGuidedTuner = useCallback(() => {
    if (activeTrack && !activeTrack.isPercussion && activeTrack.tuning.length > 0) {
      setActiveGuidedSession(
        createGuidedTuningSession({
          docId: doc.id,
          songTitle: doc.title,
          trackName: activeTrack.name,
          tuning: activeTrack.tuning,
          capo: activeTrack.capo,
        })
      );
    }
    onOpenTuner?.();
  }, [activeTrack, doc.id, doc.title, onOpenTuner]);

  const chordProDoc = useMemo(
    () =>
      chordProText
        ? parseChordProText(chordProText)
        : extractChordProFromDocument(doc, activeTrackIndex),
    [chordProText, doc, activeTrackIndex]
  );

  const handleBeatMapperSynthControl = useCallback(
    ({
      playing,
      tick,
      speedRatio,
      synthVol,
    }: {
      playing: boolean;
      tick: number;
      speedRatio: number;
      synthVol: number;
    }) => {
      const api = apiRef.current;
      if (!api) return;
      api.masterVolume = synthVol;
      api.playbackSpeed = speedRatio;
      const wasPlaying = beatMapperPlayingRef.current;
      beatMapperPlayingRef.current = playing;
      if (playing && !wasPlaying) {
        api.tickPosition = tick;
        void audioArbitrator.acquire('tabs').then((stopped) => {
          if (stopped.includes('metronome')) setStatusMsg(METRONOME_STOPPED_MSG);
          apiRef.current?.play();
        });
      } else if (!playing && wasPlaying) {
        api.pause();
      }
    },
    [beatMapperPlayingRef, setStatusMsg, apiRef]
  );

  const toggleLiveInstrument = useCallback(() => {
    setShowLiveInstrument((s) => !s);
  }, [setShowLiveInstrument]);

  usePracticeTracking(apiRef, ready, doc);
  usePracticeShortcuts({
    activeTrackIndex,
    mixStates,
    livePosRef,
    trainerStateRef,
    applyTrackMix,
    jumpToBar,
    toggleSpeedTrainer,
    setLoopEnabled,
    setPrefs,
    setDrawer,
    onToggleLiveInstrument: toggleLiveInstrument,
    onOpenEditor,
    onOpenTuner: openGuidedTuner,
  });

  const handleSaveLoopSubmit = async () => {
    if (!onSaveLoop) return;
    const label =
      newLoopName.trim() || `Compases ${loopStartBar + 1}–${loopEndBar + 1}`;
    await onSaveLoop(label, loopStartBar, loopEndBar);
    setNewLoopName('');
    setStatusMsg(`Bucle guardado: ${label}`);
  };

  const handleSoundFontPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    void soundFontsRef.current?.load(bytes);
    if (onLoadUserSoundFont) {
      await onLoadUserSoundFont(file.name, bytes);
    }
    setStatusMsg(`SoundFont activo: ${file.name}`);
  };

  return { togglePlayback, jumpToBar, applyTrackMix, applyTransposition, toggleSpeedTrainer, openGuidedTuner, chordProDoc, handleBeatMapperSynthControl, toggleLiveInstrument, handleSaveLoopSubmit, handleSoundFontPick };
}
