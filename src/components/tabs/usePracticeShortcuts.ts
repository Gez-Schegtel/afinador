// SPDX-License-Identifier: GPL-3.0-or-later
/** Hook de atajos de teclado contextuales del Modo Práctica (Specs 009 y 024). */

import { useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { PracticePreferences } from '../../audio/tab-audio-engine';
import { nextCountInBars, practiceShortcutFor } from '../../core/tabs/practice-shortcuts';
import { clampSpeedPct, type SpeedTrainerState } from '../../core/tabs/speed-trainer';
import type { PracticeDrawerId, TrackMixState } from './PracticeDrawers';

interface UsePracticeShortcutsOptions {
  readonly activeTrackIndex: number;
  readonly mixStates: readonly TrackMixState[];
  readonly livePosRef: RefObject<{ readonly barIndex: number }>;
  readonly trainerStateRef: RefObject<SpeedTrainerState>;
  readonly applyTrackMix: (trackIdx: number, patch: Partial<TrackMixState>) => void;
  readonly jumpToBar: (barIdx: number) => void;
  readonly toggleSpeedTrainer: (enable?: boolean) => void;
  readonly setLoopEnabled: Dispatch<SetStateAction<boolean>>;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly setDrawer: Dispatch<SetStateAction<PracticeDrawerId>>;
  readonly onToggleLiveInstrument: () => void;
  readonly onOpenEditor?: () => void;
  readonly onOpenTuner: () => void;
}

export function usePracticeShortcuts({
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
  onToggleLiveInstrument,
  onOpenEditor,
  onOpenTuner,
}: UsePracticeShortcutsOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const action = practiceShortcutFor(e);
      if (!action) return;
      const cur = mixStates[activeTrackIndex];
      switch (action) {
        case 'prev-bar':
          e.preventDefault();
          jumpToBar(livePosRef.current.barIndex - 1);
          break;
        case 'next-bar':
          e.preventDefault();
          jumpToBar(livePosRef.current.barIndex + 1);
          break;
        case 'home':
          e.preventDefault();
          jumpToBar(0);
          break;
        case 'toggle-loop':
          setLoopEnabled((prev) => {
            const next = !prev;
            if (!next && trainerStateRef.current.active) {
              toggleSpeedTrainer(false);
            }
            return next;
          });
          break;
        case 'toggle-metronome':
          setPrefs((prev) => ({ ...prev, metronomeEnabled: !prev.metronomeEnabled }));
          break;
        case 'toggle-mute-own-track':
          if (cur) applyTrackMix(activeTrackIndex, { mute: !cur.mute });
          break;
        case 'toggle-solo':
          if (cur) applyTrackMix(activeTrackIndex, { solo: !cur.solo });
          break;
        case 'cycle-count-in':
          setPrefs((prev) => ({ ...prev, countInBars: nextCountInBars(prev.countInBars) }));
          break;
        case 'slower':
          setPrefs((prev) => ({ ...prev, speedPct: clampSpeedPct(prev.speedPct - 5) }));
          break;
        case 'faster':
          setPrefs((prev) => ({ ...prev, speedPct: clampSpeedPct(prev.speedPct + 5) }));
          break;
        case 'open-editor':
          onOpenEditor?.();
          break;
        case 'toggle-fretboard':
          onToggleLiveInstrument();
          break;
        case 'open-tuner':
          onOpenTuner();
          break;
        case 'close-drawer':
          setDrawer('none');
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTrackIndex,
    applyTrackMix,
    jumpToBar,
    livePosRef,
    mixStates,
    onOpenEditor,
    onOpenTuner,
    onToggleLiveInstrument,
    setDrawer,
    setLoopEnabled,
    setPrefs,
    toggleSpeedTrainer,
    trainerStateRef,
  ]);
}
