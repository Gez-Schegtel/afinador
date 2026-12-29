// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Modo Práctica estilo Songsterr (Spec 009).
 * Consumidor de solo lectura de ScoreDocument dividido en 3 zonas fijas ergonómicas:
 * Zona 1 (Barra superior), Zona 2 (Lienzo central con auto-scroll/bucle A–B),
 * Zona 3 (Consola inferior, Speed Trainer, Count-in, Metrónomo, Transposición y Mezclador).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import { staveProfileToAlphaTab } from '../../audio/alphatab-runtime';
import type { SoundFontSession } from '../../audio/score-soundfonts';
import {
  ScreenWakeController,
  computeBarStartTicks,
  loadPracticePreferences,
  savePracticePreferences,
  type ActiveBeatSnapshot,
  type PracticePreferences,
} from '../../audio/tab-audio-engine';
import type { BeatSyncMap } from '../../core/tabs/beat-sync';
import type { ScoreDocument } from '../../core/tabs/model';
import {
  computeLoopTickRange,
  effectiveBpmAtSpeed,
  formatEffectiveTuningLabel,
  resolveSetlistAdjacent,
} from '../../core/tabs/practice-state';
import { SeekGuard } from '../../core/tabs/seek-guard';
import {
  createSpeedTrainerState,
  normalizeSpeedTrainerConfig,
  type SpeedTrainerConfig,
  type SpeedTrainerState,
} from '../../core/tabs/speed-trainer';
import { HeaderActions, HeaderSubtitle } from '../../shell/AppShell';
import { useLatestRef } from '../../shell/useLatestRef';
import { usePrefersReducedMotion } from '../../shell/usePrefersReducedMotion';
import type { SavedLoopPreset, ScoreRevisionRecord, SetlistRecord } from '../../storage/tabs-db';
import { ScoreSheetHeader } from './ScoreSheetHeader';
import type { PracticeDrawerId, TrackMixState } from './PracticeDrawers';
import { PracticeConsole } from './PracticeConsole';
import { PracticeDrawerPanel } from './PracticeDrawerPanel';
import { PracticeSectionStrip } from './PracticeSectionStrip';
import { PracticeSidePanels } from './PracticeSidePanels';
import { PracticeTopBar } from './PracticeTopBar';
import { usePracticeAlphaTab } from './usePracticeAlphaTab';
import { usePracticeControls } from './usePracticeControls';

export interface PracticePlayerProps {
  doc: ScoreDocument;
  activeTrackIndex: number;
  onChangeTrackIndex: (index: number) => void;
  chordProText?: string;
  isTemporary?: boolean;
  isFavorite?: boolean;
  setlists?: readonly SetlistRecord[];
  activeSetlist?: SetlistRecord | null;
  resumeBarIndex?: number;
  userSoundFontBytes?: Uint8Array | null;
  userSoundFontName?: string | null;
  savedLoops?: readonly SavedLoopPreset[];
  onBackToLibrary: () => void;
  onNavigateSetlist?: (docId: string) => void;
  onKeepTemporaryDocument?: (doc: ScoreDocument) => Promise<void>;
  onToggleFavorite?: () => Promise<void>;
  onAddToSetlist?: (setlistId: string) => Promise<void>;
  onSaveLoop?: (name: string, startBar: number, endBar: number) => Promise<void>;
  onDeleteLoop?: (loopId: string) => Promise<void>;
  onLoadUserSoundFont?: (name: string, bytes: Uint8Array) => Promise<void>;
  onClearUserSoundFont?: () => Promise<void>;
  onProgressSave?: (trackIndex: number, barIndex: number, speedPct: number) => void;
  onFilterByArtist?: (artist: string) => void;
  beatSyncMap?: BeatSyncMap | null;
  revisions?: readonly ScoreRevisionRecord[];
  onSaveBeatSyncMap?: (map: BeatSyncMap) => Promise<void>;
  onSaveRevision?: (label: string, snapshot: ScoreDocument) => Promise<void>;
  onDeleteRevision?: (revId: string) => Promise<void>;
  onRestoreRevision?: (snapshot: ScoreDocument, label: string) => void;
  onOpenEditor?: () => void;
  onOpenTuner?: () => void;
}

function initialMixForDoc(doc: ScoreDocument): TrackMixState[] {
  return doc.tracks.map((t) => ({
    volume: t.mix.volume,
    pan: t.mix.pan,
    mute: t.mix.mute,
    solo: t.mix.solo,
  }));
}

export function PracticePlayer({
  doc,
  activeTrackIndex,
  onChangeTrackIndex,
  chordProText,
  isTemporary = false,
  isFavorite = false,
  setlists = [],
  activeSetlist = null,
  resumeBarIndex,
  userSoundFontBytes = null,
  userSoundFontName = null,
  savedLoops = [],
  onBackToLibrary,
  onNavigateSetlist,
  onKeepTemporaryDocument,
  onToggleFavorite,
  onAddToSetlist,
  onSaveLoop,
  onDeleteLoop,
  onLoadUserSoundFont,
  onClearUserSoundFont,
  onProgressSave,
  onFilterByArtist,
  beatSyncMap = null,
  revisions = [],
  onSaveBeatSyncMap,
  onSaveRevision,
  onDeleteRevision,
  onRestoreRevision,
  onOpenEditor,
  onOpenTuner,
}: PracticePlayerProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const scrollFrameRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const wakeRef = useRef(new ScreenWakeController());

  // Refs imperativos para lectura de posición a 60Hz sin re-renderizar React en cada sub-pulso
  const counterElRef = useRef<HTMLSpanElement | null>(null);
  const scrubElRef = useRef<HTMLInputElement | null>(null);
  const livePosRef = useRef({
    currentTime: 0,
    endTime: 1,
    currentTick: 0,
    endTick: 1,
    barIndex: 0,
  });
  const seekGuardRef = useRef(new SeekGuard());
  const prevTickRef = useRef(0);
  const draggingScrubRef = useRef(false);
  const trackIdxRef = useLatestRef(activeTrackIndex);

  const [prefs, setPrefs] = useState<PracticePreferences>(loadPracticePreferences);
  const [ready, setReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [practiceAnnouncement, setPracticeAnnouncement] = useState('');
  const prefersReducedMotion = usePrefersReducedMotion();
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  useEffect(() => {
    prefersReducedMotionRef.current = prefersReducedMotion;
  }, [prefersReducedMotion]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<PracticeDrawerId>('none');
  const [scrolledAway, setScrolledAway] = useState(false);
  const [showLiveInstrument, setShowLiveInstrument] = useState(false);
  const [showChordPro, setShowChordPro] = useState(false);
  const [showBeatMapper, setShowBeatMapper] = useState(false);
  const [showDiffViewer, setShowDiffViewer] = useState(false);
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [showPdfDialog, setShowPdfDialog] = useState(false);
  const beatMapperPlayingRef = useRef(false);
  const [activeBeatDisplay, setActiveBeatDisplay] = useState<ActiveBeatSnapshot>({
    key: 'none',
    fretNotes: [],
    midis: [],
  });
  const showLiveInstrumentRef = useLatestRef(showLiveInstrument);
  const lastBeatKeyRef = useRef('none');

  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStartBar, setLoopStartBar] = useState(0);
  const [loopEndBar, setLoopEndBar] = useState(() => Math.max(0, doc.masterBars.length - 1));
  const [newLoopName, setNewLoopName] = useState('');

  const [transposeSt, setTransposeSt] = useState(0);
  const [masterVol, setMasterVol] = useState(1);
  const [metronomeVol, setMetronomeVol] = useState(0.7);
  const [mixStates, setMixStates] = useState<TrackMixState[]>(() => initialMixForDoc(doc));

  const [trainerConfig, setTrainerConfig] = useState<SpeedTrainerConfig>(() =>
    normalizeSpeedTrainerConfig({ initialPct: 50, targetPct: 100, stepPct: 5, loopsPerStage: 2 })
  );
  const [trainerState, setTrainerState] = useState<SpeedTrainerState>(() =>
    createSpeedTrainerState(trainerConfig, false)
  );

  // Refs mutables para handlers de eventos alphaTab
  const loopEnabledRef = useLatestRef(loopEnabled);
  const trainerConfigRef = useLatestRef(trainerConfig);
  const trainerStateRef = useLatestRef(trainerState);
  const prefsRef = useLatestRef(prefs);
  const userSoundFontRef = useLatestRef(userSoundFontBytes);
  const soundFontsRef = useRef<SoundFontSession | null>(null);
  const resumeBarRef = useLatestRef(resumeBarIndex);
  const onProgressSaveRef = useLatestRef(onProgressSave);

  const barStarts = useMemo(() => computeBarStartTicks(doc.masterBars), [doc.masterBars]);
  const barStartsRef = useLatestRef(barStarts);

  const totalBars = Math.max(1, doc.masterBars.length);
  const baseBpm = doc.masterBars[0]?.tempoChanges[0]?.bpm ?? 100;
  const effectiveBpm = effectiveBpmAtSpeed(baseBpm, prefs.speedPct);
  const activeTrack = doc.tracks[activeTrackIndex] ?? doc.tracks[0];
  const staveProfile = staveProfileToAlphaTab(prefs.staveProfile, activeTrack?.isPercussion);
  const staveProfileRef = useLatestRef(staveProfile);

  const sectionMarkers = useMemo(() => {
    const out: { barIndex: number; label: string; tick: number }[] = [];
    doc.masterBars.forEach((mb, idx) => {
      const label = mb.section?.text.trim();
      if (label) {
        out.push({
          barIndex: idx,
          label,
          tick: barStarts[idx] ?? 0,
        });
      }
    });
    return out;
  }, [doc.masterBars, barStarts]);

  const setlistPrevId = useMemo(
    () =>
      activeSetlist
        ? resolveSetlistAdjacent(
            activeSetlist.items.map((i) => i.docId),
            doc.id,
            -1
          )
        : null,
    [activeSetlist, doc.id]
  );

  const setlistNextId = useMemo(
    () =>
      activeSetlist
        ? resolveSetlistAdjacent(
            activeSetlist.items.map((i) => i.docId),
            doc.id,
            1
          )
        : null,
    [activeSetlist, doc.id]
  );

  // Persistir preferencias
  useEffect(() => {
    savePracticePreferences(prefs);
  }, [prefs]);

  // Reiniciar estados locales dependientes de la canción al cambiar de documento (durante el render)
  const [stateDoc, setStateDoc] = useState(doc);
  if (stateDoc !== doc) {
    setStateDoc(doc);
    setMixStates(initialMixForDoc(doc));
    setTransposeSt(0);
    setLoopEnabled(false);
    setLoopStartBar(0);
    setLoopEndBar(Math.max(0, doc.masterBars.length - 1));
    setTrainerState((prev) => createSpeedTrainerState(trainerConfig, prev.active));
    setScrolledAway(false);
    setErrorMsg(null);
    setStatusMsg(null);
  }

  // Sincronizar bucle UI -> alphaTab
  const computedRange = useMemo(
    () => computeLoopTickRange(doc.masterBars, loopStartBar, loopEndBar),
    [doc.masterBars, loopStartBar, loopEndBar]
  );
  const loopRangeRef = useLatestRef<{ startTick: number; endTick: number } | null>(
    computedRange ? { startTick: computedRange.startTick, endTick: computedRange.endTick } : null
  );

  usePracticeAlphaTab({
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
  });

  const { togglePlayback, jumpToBar, applyTrackMix, applyTransposition, toggleSpeedTrainer, openGuidedTuner, chordProDoc, handleBeatMapperSynthControl, toggleLiveInstrument, handleSaveLoopSubmit, handleSoundFontPick } = usePracticeControls({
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
  });

  const activeMix = mixStates[activeTrackIndex] ?? {
    volume: 1,
    pan: 0,
    mute: false,
    solo: false,
  };

  const tuningBadgeText = activeTrack
    ? activeTrack.isPercussion
      ? 'Kit de Batería GM'
      : formatEffectiveTuningLabel(activeTrack.tuning, activeTrack.capo, transposeSt)
    : 'Sin pista';

  return (
    <>
      <HeaderSubtitle>
        {doc.title} · {effectiveBpm} BPM ({prefs.speedPct}%)
      </HeaderSubtitle>
      <HeaderActions>
        <span className="desktop-shortcut-hint">
          Espacio: Play · ←/→: Compás · L: Loop · S: Solo · F: Diapasón · E: Editar
        </span>
      </HeaderActions>

      <div className="practice-shell">
        {/* ZONA 1: BARRA SUPERIOR */}
        <PracticeTopBar
          doc={doc}
          activeTrackIndex={activeTrackIndex}
          onChangeTrackIndex={onChangeTrackIndex}
          isTemporary={isTemporary}
          isFavorite={isFavorite}
          setlists={setlists}
          activeSetlist={activeSetlist}
          onBackToLibrary={onBackToLibrary}
          onNavigateSetlist={onNavigateSetlist}
          onKeepTemporaryDocument={onKeepTemporaryDocument}
          onToggleFavorite={onToggleFavorite}
          onAddToSetlist={onAddToSetlist}
          onFilterByArtist={onFilterByArtist}
          onOpenEditor={onOpenEditor}
          prefs={prefs}
          setPrefs={setPrefs}
          setShowPdfDialog={setShowPdfDialog}
          setlistPrevId={setlistPrevId}
          setlistNextId={setlistNextId}
          applyTrackMix={applyTrackMix}
          openGuidedTuner={openGuidedTuner}
          activeMix={activeMix}
          tuningBadgeText={tuningBadgeText}
        />

        {errorMsg && (
          <div className="error-banner" role="alert">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <p className="info-banner tabs-subroute-note" role="status">
            {statusMsg}
          </p>
        )}

        {/* ZONA 2: LIENZO CENTRAL INTERACTIVO */}
        <div
          className="visually-hidden"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="practice-score-live"
        >
          {practiceAnnouncement}
        </div>
        <section
          className={`score-stage theme-${prefs.theme} practice-canvas-zone`}
          aria-label={`Partitura: ${doc.title}, ${totalBars} compases`}
        >
          {/* Barra rápida de secciones y Bucle A-B */}
          <PracticeSectionStrip
            savedLoops={savedLoops}
            drawer={drawer}
            setDrawer={setDrawer}
            loopEnabled={loopEnabled}
            setLoopEnabled={setLoopEnabled}
            loopStartBar={loopStartBar}
            setLoopStartBar={setLoopStartBar}
            loopEndBar={loopEndBar}
            setLoopEndBar={setLoopEndBar}
            trainerState={trainerState}
            totalBars={totalBars}
            sectionMarkers={sectionMarkers}
            jumpToBar={jumpToBar}
            toggleSpeedTrainer={toggleSpeedTrainer}
          />

          {prefs.leftHanded && (
            <p className="tuning-changes">
              Modo para zurdos activo: lectura invertida horizontalmente en el visor de mástil/guía.
            </p>
          )}

          <div className="practice-viewport-wrapper">
            {scrolledAway && (
              <button
                type="button"
                className="chip-btn is-active practice-return-cursor"
                onClick={() => setScrolledAway(false)}
              >
                Volver al cursor
              </button>
            )}
            <div
              ref={scrollFrameRef}
              className="practice-scroll-frame"
              tabIndex={0}
              role="group"
              aria-label={`Área desplazable de la partitura: ${doc.title}`}
              onWheel={() => {
                if (isPlaying && prefs.autoScroll && !scrolledAway) setScrolledAway(true);
              }}
              onTouchMove={() => {
                if (isPlaying && prefs.autoScroll && !scrolledAway) setScrolledAway(true);
              }}
            >
              <ScoreSheetHeader doc={doc} />
              <div ref={viewportRef} className={`score-viewport ${prefs.leftHanded ? 'is-lefthanded' : ''}`} />
            </div>
          </div>
        </section>

        <PracticeSidePanels
          doc={doc}
          activeTrackIndex={activeTrackIndex}
          beatSyncMap={beatSyncMap}
          revisions={revisions}
          onSaveBeatSyncMap={onSaveBeatSyncMap}
          onSaveRevision={onSaveRevision}
          onDeleteRevision={onDeleteRevision}
          onRestoreRevision={onRestoreRevision}
          prefs={prefs}
          setPrefs={setPrefs}
          isPlaying={isPlaying}
          setStatusMsg={setStatusMsg}
          showLiveInstrument={showLiveInstrument}
          showChordPro={showChordPro}
          showBeatMapper={showBeatMapper}
          showDiffViewer={showDiffViewer}
          setShowDiffViewer={setShowDiffViewer}
          showExportPanel={showExportPanel}
          setShowExportPanel={setShowExportPanel}
          showPdfDialog={showPdfDialog}
          setShowPdfDialog={setShowPdfDialog}
          activeBeatDisplay={activeBeatDisplay}
          activeTrack={activeTrack}
          togglePlayback={togglePlayback}
          jumpToBar={jumpToBar}
          chordProDoc={chordProDoc}
          handleBeatMapperSynthControl={handleBeatMapperSynthControl}
        />

        {/* PANELES DESLIZABLES / DRAWERS CONTEXTUALES */}
        {drawer !== 'none' && (
          <PracticeDrawerPanel
            doc={doc}
            userSoundFontName={userSoundFontName}
            savedLoops={savedLoops}
            onSaveLoop={onSaveLoop}
            onDeleteLoop={onDeleteLoop}
            onClearUserSoundFont={onClearUserSoundFont}
            soundFontsRef={soundFontsRef}
            apiRef={apiRef}
            prefs={prefs}
            setPrefs={setPrefs}
            setStatusMsg={setStatusMsg}
            drawer={drawer}
            setDrawer={setDrawer}
            setLoopEnabled={setLoopEnabled}
            loopStartBar={loopStartBar}
            setLoopStartBar={setLoopStartBar}
            loopEndBar={loopEndBar}
            setLoopEndBar={setLoopEndBar}
            newLoopName={newLoopName}
            setNewLoopName={setNewLoopName}
            transposeSt={transposeSt}
            masterVol={masterVol}
            setMasterVol={setMasterVol}
            metronomeVol={metronomeVol}
            setMetronomeVol={setMetronomeVol}
            mixStates={mixStates}
            trainerConfig={trainerConfig}
            setTrainerConfig={setTrainerConfig}
            trainerState={trainerState}
            applyTrackMix={applyTrackMix}
            applyTransposition={applyTransposition}
            toggleSpeedTrainer={toggleSpeedTrainer}
            handleSaveLoopSubmit={handleSaveLoopSubmit}
            handleSoundFontPick={handleSoundFontPick}
            tuningBadgeText={tuningBadgeText}
          />
        )}

        {/* ZONA 3: CONSOLA INFERIOR DE PRÁCTICA */}
        <PracticeConsole
          revisions={revisions}
          apiRef={apiRef}
          counterElRef={counterElRef}
          scrubElRef={scrubElRef}
          livePosRef={livePosRef}
          draggingScrubRef={draggingScrubRef}
          prefs={prefs}
          setPrefs={setPrefs}
          ready={ready}
          isPlaying={isPlaying}
          drawer={drawer}
          setDrawer={setDrawer}
          showLiveInstrument={showLiveInstrument}
          showChordPro={showChordPro}
          setShowChordPro={setShowChordPro}
          showBeatMapper={showBeatMapper}
          setShowBeatMapper={setShowBeatMapper}
          showDiffViewer={showDiffViewer}
          setShowDiffViewer={setShowDiffViewer}
          showExportPanel={showExportPanel}
          setShowExportPanel={setShowExportPanel}
          transposeSt={transposeSt}
          trainerState={trainerState}
          totalBars={totalBars}
          effectiveBpm={effectiveBpm}
          activeTrack={activeTrack}
          togglePlayback={togglePlayback}
          jumpToBar={jumpToBar}
          toggleLiveInstrument={toggleLiveInstrument}
        />
      </div>
    </>
  );
}
