// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Anuncios `aria-live` con limitación <= 1/s y avisos sonoros opcionales con ventana
 * anti-retroalimentación de 150 ms para el afinador (Spec 024 §2.2, §2.3, §6.2).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReferenceToneEngine } from '../../audio/reference-tone';
import {
  INITIAL_TUNER_ANNOUNCEMENT,
  stepTunerAnnouncement,
  type TunerAnnouncementState,
} from '../../core/music/a11y-descriptions';
import type { ChromaticMatch, TuningDirection } from '../../core/music/notes';
import {
  STORAGE_AUDIO_CUES_KEY,
  loadInitialAudioCues,
  saveToStorage,
} from './tuner-storage';

const AUDIO_CUE_DELAY_MS = 50;
const MIC_MUTE_WINDOW_MS = 150;

export function useTunerAccessibility(
  toneEngineRef: React.RefObject<ReferenceToneEngine | null>
) {
  const [announcementState, setAnnouncementState] = useState<TunerAnnouncementState>(
    INITIAL_TUNER_ANNOUNCEMENT
  );
  const [audioCuesEnabled, setAudioCuesEnabled] = useState<boolean>(loadInitialAudioCues);

  const audioCuesEnabledRef = useRef(audioCuesEnabled);
  const prevDirectionRef = useRef<TuningDirection | null>(null);
  const cueTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ignorePitchUntilRef = useRef<number>(0);

  const clearPendingCue = useCallback(() => {
    if (cueTimerRef.current !== null) {
      clearTimeout(cueTimerRef.current);
      cueTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    audioCuesEnabledRef.current = audioCuesEnabled;
    if (!audioCuesEnabled) {
      clearPendingCue();
    }
  }, [audioCuesEnabled, clearPendingCue]);

  useEffect(() => () => clearPendingCue(), [clearPendingCue]);

  const toggleAudioCues = useCallback((enabled: boolean) => {
    setAudioCuesEnabled(enabled);
    saveToStorage(STORAGE_AUDIO_CUES_KEY, enabled ? '1' : '0');
  }, []);

  const scheduleCue = useCallback(
    (kind: 'in-tune' | 'out-of-tune') => {
      clearPendingCue();
      cueTimerRef.current = setTimeout(() => {
        cueTimerRef.current = null;
        ignorePitchUntilRef.current = performance.now() + MIC_MUTE_WINDOW_MS;
        void toneEngineRef.current?.playCue(kind);
      }, AUDIO_CUE_DELAY_MS);
    },
    [clearPendingCue, toneEngineRef]
  );

  const notifyPitch = useCallback(
    (match: ChromaticMatch | null, nowMs: number) => {
      setAnnouncementState((prev) => stepTunerAnnouncement(prev, match, nowMs));

      const nextDir = match?.direction ?? null;
      const prevDir = prevDirectionRef.current;
      prevDirectionRef.current = nextDir;

      if (!audioCuesEnabledRef.current || nextDir === null) return;
      if (nextDir === 'in-tune' && prevDir !== 'in-tune') {
        scheduleCue('in-tune');
      } else if (nextDir !== 'in-tune' && prevDir === 'in-tune') {
        scheduleCue('out-of-tune');
      }
    },
    [scheduleCue]
  );

  const resetOnStop = useCallback(
    (nowMs: number) => {
      clearPendingCue();
      prevDirectionRef.current = null;
      ignorePitchUntilRef.current = 0;
      setAnnouncementState((prev) => stepTunerAnnouncement(prev, null, nowMs));
    },
    [clearPendingCue]
  );

  const shouldIgnorePitch = useCallback(
    (nowMs: number) => nowMs < ignorePitchUntilRef.current,
    []
  );

  return {
    announcement: announcementState.text,
    audioCuesEnabled,
    setAudioCuesEnabled: toggleAudioCues,
    notifyPitch,
    resetOnStop,
    shouldIgnorePitch,
  };
}
