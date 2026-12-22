// SPDX-License-Identifier: GPL-3.0-or-later
/** Panel deslizable de Práctica (Spec 012): Speed Trainer, mezclador, transposición, bucles y ajustes. */

import type { ChangeEvent, Dispatch, RefObject, SetStateAction } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import type { PracticePreferences } from '../../audio/tab-audio-engine';
import type { SoundFontSession } from '../../audio/score-soundfonts';
import type { ScoreDocument } from '../../core/tabs/model';
import type { SpeedTrainerConfig, SpeedTrainerState } from '../../core/tabs/speed-trainer';
import type { SavedLoopPreset } from '../../storage/tabs-db';
import {
  LoopsDrawer,
  MixerDrawer,
  PRACTICE_DRAWER_TITLES,
  SettingsDrawer,
  SpeedTrainerDrawer,
  TransposeDrawer,
  type PracticeDrawerId,
  type TrackMixState,
} from './PracticeDrawers';

export interface PracticeDrawerPanelProps {
  readonly doc: ScoreDocument;
  readonly userSoundFontName: string | null;
  readonly savedLoops: readonly SavedLoopPreset[];
  readonly onSaveLoop: ((name: string, startBar: number, endBar: number) => Promise<void>) | undefined;
  readonly onDeleteLoop: ((loopId: string) => Promise<void>) | undefined;
  readonly onClearUserSoundFont: (() => Promise<void>) | undefined;
  readonly soundFontsRef: RefObject<SoundFontSession | null>;
  readonly apiRef: RefObject<alphaTab.AlphaTabApi | null>;
  readonly prefs: PracticePreferences;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly setStatusMsg: Dispatch<SetStateAction<string | null>>;
  readonly drawer: Exclude<PracticeDrawerId, 'none'>;
  readonly setDrawer: Dispatch<SetStateAction<PracticeDrawerId>>;
  readonly setLoopEnabled: Dispatch<SetStateAction<boolean>>;
  readonly loopStartBar: number;
  readonly setLoopStartBar: Dispatch<SetStateAction<number>>;
  readonly loopEndBar: number;
  readonly setLoopEndBar: Dispatch<SetStateAction<number>>;
  readonly newLoopName: string;
  readonly setNewLoopName: Dispatch<SetStateAction<string>>;
  readonly transposeSt: number;
  readonly masterVol: number;
  readonly setMasterVol: Dispatch<SetStateAction<number>>;
  readonly metronomeVol: number;
  readonly setMetronomeVol: Dispatch<SetStateAction<number>>;
  readonly mixStates: TrackMixState[];
  readonly trainerConfig: SpeedTrainerConfig;
  readonly setTrainerConfig: Dispatch<SetStateAction<SpeedTrainerConfig>>;
  readonly trainerState: SpeedTrainerState;
  readonly applyTrackMix: (trackIdx: number, patch: Partial<TrackMixState>) => void;
  readonly applyTransposition: (nextSt: number) => void;
  readonly toggleSpeedTrainer: (enable?: boolean) => void;
  readonly handleSaveLoopSubmit: () => Promise<void>;
  readonly handleSoundFontPick: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  readonly tuningBadgeText: string;
}

export function PracticeDrawerPanel({
  doc,
  userSoundFontName,
  savedLoops,
  onSaveLoop,
  onDeleteLoop,
  onClearUserSoundFont,
  soundFontsRef,
  apiRef,
  prefs,
  setPrefs,
  setStatusMsg,
  drawer,
  setDrawer,
  setLoopEnabled,
  loopStartBar,
  setLoopStartBar,
  loopEndBar,
  setLoopEndBar,
  newLoopName,
  setNewLoopName,
  transposeSt,
  masterVol,
  setMasterVol,
  metronomeVol,
  setMetronomeVol,
  mixStates,
  trainerConfig,
  setTrainerConfig,
  trainerState,
  applyTrackMix,
  applyTransposition,
  toggleSpeedTrainer,
  handleSaveLoopSubmit,
  handleSoundFontPick,
  tuningBadgeText,
}: PracticeDrawerPanelProps) {
  return (
    <section className="panel-card practice-drawer" aria-label="Panel de herramienta">
      <div className="tabs-toolbar">
        <strong>{PRACTICE_DRAWER_TITLES[drawer]}</strong>
        <button type="button" className="chip-btn" onClick={() => setDrawer('none')}>
          Cerrar
        </button>
      </div>

      {drawer === 'speed-trainer' && (
        <SpeedTrainerDrawer
          config={trainerConfig}
          state={trainerState}
          onConfigChange={setTrainerConfig}
          onToggle={() => toggleSpeedTrainer()}
        />
      )}

      {drawer === 'mixer' && (
        <MixerDrawer
          tracks={doc.tracks}
          mixStates={mixStates}
          masterVol={masterVol}
          onMasterVolChange={(v) => {
            setMasterVol(v);
            if (apiRef.current) apiRef.current.masterVolume = v;
          }}
          metronomeVol={metronomeVol}
          onMetronomeVolChange={setMetronomeVol}
          onTrackMix={applyTrackMix}
          manualTrackChanges={prefs.manualTrackChanges}
          onManualTrackChangesChange={(enabled) =>
            setPrefs((p) => ({ ...p, manualTrackChanges: enabled }))
          }
          userSoundFontName={userSoundFontName}
          onPickSoundFont={(e) => void handleSoundFontPick(e)}
          {...(onClearUserSoundFont
            ? {
                onUseBuiltInSoundFont: () => {
                  void soundFontsRef.current?.load(null);
                  void onClearUserSoundFont();
                  setStatusMsg('Volviste al sonido de la app.');
                },
              }
            : {})}
        />
      )}

      {drawer === 'transpose' && (
        <TransposeDrawer
          semitones={transposeSt}
          onChange={applyTransposition}
          soundingLabel={tuningBadgeText}
        />
      )}

      {drawer === 'loops' && (
        <LoopsDrawer
          startBar={loopStartBar}
          endBar={loopEndBar}
          newLoopName={newLoopName}
          onNewLoopNameChange={setNewLoopName}
          {...(onSaveLoop ? { onSave: () => void handleSaveLoopSubmit() } : {})}
          savedLoops={savedLoops}
          onSelectLoop={(lp) => {
            setLoopStartBar(lp.startBar);
            setLoopEndBar(lp.endBar);
            setLoopEnabled(true);
          }}
          {...(onDeleteLoop
            ? { onDeleteLoop: (loopId: string) => void onDeleteLoop(loopId) }
            : {})}
        />
      )}

      {drawer === 'settings' && <SettingsDrawer prefs={prefs} onPrefsChange={setPrefs} />}
    </section>
  );
}
