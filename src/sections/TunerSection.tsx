// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReferenceToneEngine } from '../audio/reference-tone';
import {
  TunerEngine,
  type AudioInputDiagnostics,
  type TunerEngineStatus,
} from '../audio/tuner-engine';
import {
  applyGuidedTuneReading,
  effectiveGuidedStringMidi,
  getActiveGuidedSession,
  setActiveGuidedSession,
  type GuidedTuningSession,
} from '../core/music/guided-tuning';
import {
  StabilityRingBuffer,
  type AttackSustainSummary,
} from '../core/music/intonation';
import {
  describeMidiNote,
  midiToFrequency,
  resolveChromaticNote,
  type ChromaticMatch,
  type HysteresisContext,
} from '../core/music/notes';
import { spelledToMidi, type PitchName } from '../core/music/spelling';
import {
  resolveTuningSelection,
  spellingForMidi,
  tuningMidis,
  type InstrumentId,
} from '../core/music/tunings';
import { type GaugeFrameData } from '../components/TunerGauge';
import { GuidedTuningBanner } from '../components/tuner/GuidedTuningBanner';
import { TunerControlsColumn } from '../components/tuner/TunerControlsColumn';
import { TunerScreenColumn } from '../components/tuner/TunerScreenColumn';
import { TunerStatusHeader } from '../components/tuner/TunerStatusHeader';
import {
  STORAGE_A4_KEY,
  STORAGE_INSTRUMENT_KEY,
  STORAGE_MANUAL_MODE_KEY,
  STORAGE_STABILITY_GRAPH_KEY,
  STORAGE_TARGET_MIDI_KEY,
  STORAGE_TUNING_KEY,
  loadInitialA4,
  loadInitialManualMode,
  loadInitialStabilityGraph,
  loadInitialTargetMidi,
  loadInitialTuning,
  saveToStorage,
} from '../components/tuner/tuner-storage';
import { useIntonationSession } from '../components/tuner/useIntonationSession';
import { useTunerAccessibility } from '../components/tuner/useTunerAccessibility';
import {
  useAppShell,
  useSpaceShortcut,
} from '../shell/AppShell';
import { audioArbitrator } from '../shell/audio-arbitrator';
import { getCurrentCustomTunings, useCustomTunings } from '../shell/useCustomTunings';

const UI_READOUT_INTERVAL_MS = 85; // ~12 Hz para lectura digital calma y legible

interface ManualConfig {
  isManual: boolean;
  targetMidi: number;
  spelling: PitchName | null;
}

export function TunerSection() {
  const { navigate } = useAppShell();
  const [guidedSession, setGuidedSession] = useState<GuidedTuningSession | null>(() =>
    getActiveGuidedSession()
  );
  const [a4Hz, setA4Hz] = useState<number>(loadInitialA4);
  const [isManual, setIsManual] = useState<boolean>(() =>
    getActiveGuidedSession() ? true : loadInitialManualMode()
  );
  const [targetMidi, setTargetMidi] = useState<number>(() => {
    const g = getActiveGuidedSession();
    return g ? effectiveGuidedStringMidi(g, g.activeStringIndex) : loadInitialTargetMidi();
  });
  const { customTunings } = useCustomTunings();
  const [tuningSelectionIds, setTuningSelectionIds] = useState<{
    instrument: InstrumentId;
    tuningId: string;
  }>(() => {
    const initial = loadInitialTuning();
    return { instrument: initial.instrument, tuningId: initial.tuning.id };
  });
  const tuningSelection = useMemo(
    () =>
      resolveTuningSelection(
        tuningSelectionIds.instrument,
        tuningSelectionIds.tuningId,
        customTunings
      ),
    [tuningSelectionIds.instrument, tuningSelectionIds.tuningId, customTunings]
  );
  const tuning = tuningSelection.tuning;

  const toneEngineRef = useRef<ReferenceToneEngine | null>(null);
  const guidedSessionRef = useRef<GuidedTuningSession | null>(guidedSession);
  const {
    announcement,
    audioCuesEnabled,
    setAudioCuesEnabled,
    notifyPitch,
    resetOnStop,
    shouldIgnorePitch,
  } = useTunerAccessibility(toneEngineRef);

  useEffect(() => {
    guidedSessionRef.current = guidedSession;
  }, [guidedSession]);

  // La nota objetivo se escribe con la ortografía de la afinación si es una de sus cuerdas.
  const targetSpelling = useMemo(
    () =>
      guidedSession
        ? guidedSession.tuning[guidedSession.activeStringIndex] ?? null
        : isManual
          ? spellingForMidi(tuning, targetMidi)
          : null,
    [guidedSession, isManual, tuning, targetMidi]
  );

  const intonation = useIntonationSession(tuning);
  const [showStabilityGraph, setShowStabilityGraph] = useState<boolean>(loadInitialStabilityGraph);
  const [stabilitySummary, setStabilitySummary] = useState<AttackSustainSummary | null>(null);
  const [diagnostics, setDiagnostics] = useState<AudioInputDiagnostics | null>(null);
  const stabilityBufferRef = useRef(new StabilityRingBuffer());

  const effectiveIsManual = intonation.active ? true : isManual;
  const effectiveTargetMidi = intonation.active ? intonation.targetMidi : targetMidi;
  const effectiveTargetSpelling = intonation.active ? intonation.targetSpelling : targetSpelling;

  const manualConfigKey = `${intonation.active ? 1 : 0}:${effectiveIsManual ? 1 : 0}:${effectiveTargetMidi}:${
    effectiveTargetSpelling ? `${effectiveTargetSpelling.letter}${effectiveTargetSpelling.accidental}` : ''
  }`;
  const manualConfigKeyRef = useRef(manualConfigKey);

  const [isListening, setIsListening] = useState(false);
  const [engineStatus, setEngineStatus] = useState<TunerEngineStatus>('idle');
  const [sampleRate, setSampleRate] = useState<number | null>(null);
  const [wakeLocked, setWakeLocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [readout, setReadout] = useState<{
    configKey: string;
    match: ChromaticMatch | null;
    isHolding: boolean;
  }>(() => ({ configKey: manualConfigKey, match: null, isHolding: false }));
  const displayMatch = readout.configKey === manualConfigKey ? readout.match : null;
  const isHolding = readout.configKey === manualConfigKey ? readout.isHolding : false;
  const [inputLevel, setInputLevel] = useState(0);

  const a4Ref = useRef<number>(a4Hz);
  const manualConfigRef = useRef<ManualConfig>({
    isManual,
    targetMidi,
    spelling: targetSpelling,
  });
  const lastFrequencyRef = useRef<number | null>(null);
  const hysteresisRef = useRef<HysteresisContext>({
    previousMidi: null,
    previousDirection: null,
  });
  const lastUiUpdateTimeRef = useRef<number>(0);

  const gaugeFrameRef = useRef<GaugeFrameData>({
    match: null,
    isHolding: false,
    rms: 0,
    isListening: false,
  });

  const lockedNote = useMemo(
    () =>
      effectiveIsManual
        ? describeMidiNote(effectiveTargetMidi, a4Hz, effectiveTargetSpelling)
        : null,
    [effectiveIsManual, effectiveTargetMidi, a4Hz, effectiveTargetSpelling]
  );

  const intonationProcessRef = useRef(intonation.processPitchFrame);
  const intonationStopRef = useRef(intonation.onStopListening);
  useEffect(() => {
    intonationProcessRef.current = intonation.processPitchFrame;
    intonationStopRef.current = intonation.onStopListening;
  }, [intonation.processPitchFrame, intonation.onStopListening]);

  const engineRef = useRef<TunerEngine | null>(null);

  const handleChangeA4 = useCallback((nextA4Hz: number) => {
    a4Ref.current = nextA4Hz;
    setA4Hz(nextA4Hz);
    saveToStorage(STORAGE_A4_KEY, String(nextA4Hz));

    if (manualConfigRef.current.isManual) {
      engineRef.current?.setTargetFrequency(
        midiToFrequency(manualConfigRef.current.targetMidi, nextA4Hz),
        false
      );
    }

    if (lastFrequencyRef.current !== null) {
      const forcedMidi = manualConfigRef.current.isManual
        ? manualConfigRef.current.targetMidi
        : null;
      const updated = resolveChromaticNote(
        lastFrequencyRef.current,
        nextA4Hz,
        hysteresisRef.current,
        forcedMidi,
        manualConfigRef.current.spelling
      );
      hysteresisRef.current = {
        previousMidi: updated.note.midi,
        previousDirection: updated.direction,
      };
      gaugeFrameRef.current.match = updated;
      notifyPitch(updated, performance.now());
      setReadout((prev) => {
        const guided = guidedSessionRef.current;
        if (guided) {
          const nextGuided = applyGuidedTuneReading(guided, updated, prev.isHolding);
          if (nextGuided !== guided) {
            guidedSessionRef.current = nextGuided;
            setGuidedSession(nextGuided);
            setActiveGuidedSession(nextGuided);
          }
        }
        return {
          configKey: manualConfigKeyRef.current,
          match: updated,
          isHolding: prev.isHolding,
        };
      });
    }
  }, [notifyPitch]);

  useEffect(() => {
    saveToStorage(STORAGE_INSTRUMENT_KEY, tuningSelection.instrument);
    saveToStorage(STORAGE_TUNING_KEY, tuningSelection.tuning.id);
  }, [tuningSelection]);

  useEffect(() => {
    manualConfigKeyRef.current = manualConfigKey;
    manualConfigRef.current = {
      isManual: effectiveIsManual,
      targetMidi: effectiveTargetMidi,
      spelling: effectiveTargetSpelling,
    };
    // En Modo Guiado o en Octavación no sobrescribimos las preferencias permanentes de Spec 002.
    if (!guidedSessionRef.current && !intonation.active) {
      saveToStorage(STORAGE_TARGET_MIDI_KEY, String(targetMidi));
      saveToStorage(STORAGE_MANUAL_MODE_KEY, isManual ? '1' : '0');
    }

    lastFrequencyRef.current = null;
    hysteresisRef.current = {
      previousMidi: null,
      previousDirection: null,
    };
    gaugeFrameRef.current.match = null;
    gaugeFrameRef.current.isHolding = false;

    engineRef.current?.setTargetFrequency(
      effectiveIsManual ? midiToFrequency(effectiveTargetMidi, a4Ref.current) : null,
      true
    );
  }, [
    isManual,
    targetMidi,
    effectiveIsManual,
    effectiveTargetMidi,
    effectiveTargetSpelling,
    intonation.active,
    manualConfigKey,
  ]);

  useEffect(() => {
    const engine = new TunerEngine({
      onPitch: (reading) => {
        const now = performance.now();
        if (shouldIgnorePitch(now)) return;
        const level = Math.min(1, Math.sqrt(reading.rms * 12));

        if (reading.frequency !== null) {
          lastFrequencyRef.current = reading.frequency;
          const prevCtx = hysteresisRef.current;
          const forcedMidi = manualConfigRef.current.isManual
            ? manualConfigRef.current.targetMidi
            : null;
          const match = resolveChromaticNote(
            reading.frequency,
            a4Ref.current,
            prevCtx,
            forcedMidi,
            manualConfigRef.current.spelling
          );

          const stateChanged =
            match.note.midi !== prevCtx.previousMidi ||
            match.direction !== prevCtx.previousDirection;

          hysteresisRef.current = {
            previousMidi: match.note.midi,
            previousDirection: match.direction,
          };

          gaugeFrameRef.current = {
            match,
            isHolding: reading.isHolding,
            rms: reading.rms,
            isListening: true,
          };

          if (!reading.isHolding) {
            const completed = stabilityBufferRef.current.push(now, match.note.midi, match.cents);
            if (completed) {
              setStabilitySummary(completed);
            }
          }
          intonationProcessRef.current(reading, now, a4Ref.current);

          if (
            stateChanged ||
            now - lastUiUpdateTimeRef.current >= UI_READOUT_INTERVAL_MS
          ) {
            lastUiUpdateTimeRef.current = now;
            setReadout({
              configKey: manualConfigKeyRef.current,
              match,
              isHolding: reading.isHolding,
            });
            setInputLevel(level);
            notifyPitch(match, now);
            const guided = guidedSessionRef.current;
            if (guided) {
              const nextGuided = applyGuidedTuneReading(guided, match, reading.isHolding);
              if (nextGuided !== guided) {
                guidedSessionRef.current = nextGuided;
                setGuidedSession(nextGuided);
                setActiveGuidedSession(nextGuided);
              }
            }
          }
        } else {
          lastFrequencyRef.current = null;
          hysteresisRef.current = {
            previousMidi: null,
            previousDirection: null,
          };
          gaugeFrameRef.current = {
            match: null,
            isHolding: false,
            rms: reading.rms,
            isListening: true,
          };
          setReadout({
            configKey: manualConfigKeyRef.current,
            match: null,
            isHolding: false,
          });
          const finished = stabilityBufferRef.current.finishNote();
          if (finished) {
            setStabilitySummary(finished);
          }
          intonationProcessRef.current(reading, now, a4Ref.current);
          notifyPitch(null, now);
          if (now - lastUiUpdateTimeRef.current >= UI_READOUT_INTERVAL_MS) {
            lastUiUpdateTimeRef.current = now;
            setInputLevel(level);
          }
        }
      },
      onStateChange: (running, sr) => {
        setIsListening(running);
        setSampleRate(sr);
        if (!running) {
          lastFrequencyRef.current = null;
          hysteresisRef.current = {
            previousMidi: null,
            previousDirection: null,
          };
          gaugeFrameRef.current = {
            match: null,
            isHolding: false,
            rms: 0,
            isListening: false,
          };
          setReadout({
            configKey: manualConfigKeyRef.current,
            match: null,
            isHolding: false,
          });
          setInputLevel(0);
          const finished = stabilityBufferRef.current.finishNote();
          if (finished) {
            setStabilitySummary(finished);
          }
          intonationStopRef.current();
          resetOnStop(performance.now());
        }
      },
      onStatusChange: setEngineStatus,
      onWakeLockChange: setWakeLocked,
      onDiagnosticsChange: setDiagnostics,
      onError: setErrorMsg,
    });

    engineRef.current = engine;
    // El efecto de modo Manual corre antes que este: enviar la configuración vigente al
    // motor recién creado (modo Manual persistido entre sesiones).
    if (manualConfigRef.current.isManual) {
      engine.setTargetFrequency(
        midiToFrequency(manualConfigRef.current.targetMidi, a4Ref.current),
        true
      );
    }
    const unregisterAudio = audioArbitrator.register('tuner', {
      stop: () => engine.stop(),
    });
    return () => {
      unregisterAudio();
      void engine.stop();
    };
  }, [notifyPitch, resetOnStop, shouldIgnorePitch]);

  useEffect(() => {
    const toneEngine = new ReferenceToneEngine();
    toneEngineRef.current = toneEngine;
    return () => {
      toneEngine.dispose();
      toneEngineRef.current = null;
    };
  }, []);

  const handlePlayReferenceTone = useCallback(
    (midi: number) => {
      setNotice(null);
      void toneEngineRef.current?.play(midi, a4Hz);
    },
    [a4Hz]
  );

  const handleSelectTuning = useCallback(
    (instrument: InstrumentId, tuningId: string) => {
      const next = resolveTuningSelection(instrument, tuningId, getCurrentCustomTunings());
      setTuningSelectionIds({ instrument: next.instrument, tuningId: next.tuning.id });
      // Conservar la nota objetivo si pertenece a la nueva afinación; si no, ir a la cuerda más grave.
      setTargetMidi((current) =>
        tuningMidis(next.tuning).includes(current)
          ? current
          : spelledToMidi(next.tuning.notes[0]!)
      );
    },
    []
  );

  const toggleListening = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const status = engine.getStatus();
    // Mientras arranca o se detiene, los toques extra se ignoran (no crean otro motor).
    if (status === 'running') {
      void engine.stop();
    } else if (status === 'idle') {
      setErrorMsg(null);
      const stopped = audioArbitrator.stopConflictsSync('tuner');
      if (stopped.includes('metronome')) {
        setNotice('Se detuvo el metrónomo para que el micrófono no capte sus clics.');
      } else if (stopped.includes('tabs')) {
        setNotice('Se detuvo la reproducción de tablatura para abrir el micrófono.');
      } else if (stopped.includes('tone')) {
        setNotice('Se detuvo el tono de referencia para abrir el micrófono.');
      } else {
        setNotice(null);
      }
      // Invocación síncrona en el evento del usuario para conservar permiso/gesto en móvil.
      void engine.start();
    }
  }, []);

  useSpaceShortcut(toggleListening);

  useEffect(() => {
    audioArbitrator.setActive('tuner', engineStatus !== 'idle');
  }, [engineStatus]);

  useEffect(() => () => audioArbitrator.release('tuner'), []);

  const isBusy = engineStatus === 'starting' || engineStatus === 'stopping';
  const footswitchLabel =
    engineStatus === 'starting'
      ? 'INICIANDO…'
      : engineStatus === 'stopping'
        ? 'DETENIENDO…'
        : isListening
          ? 'DETENER ENTRADA'
          : 'ACTIVAR AFINADOR';

  return (
    <>
      <TunerStatusHeader
        isListening={isListening}
        sampleRate={sampleRate}
        wakeLocked={wakeLocked}
        inputLevel={inputLevel}
        notice={notice}
        errorMsg={errorMsg}
        diagnostics={diagnostics}
      />

      {guidedSession && (
        <GuidedTuningBanner
          session={guidedSession}
          onPlayStringTone={handlePlayReferenceTone}
          onNavigate={navigate}
          onSelectString={(updated, midi) => {
            guidedSessionRef.current = updated;
            setGuidedSession(updated);
            setActiveGuidedSession(updated);
            setIsManual(true);
            setTargetMidi(midi);
          }}
          onExit={() => {
            guidedSessionRef.current = null;
            setActiveGuidedSession(null);
            setGuidedSession(null);
          }}
        />
      )}

      {/* En el celular, sin Octavación ni Modo Guiado, el afinador ocupa justo el alto de la pantalla (Spec 042). */}
      <div className={`pedal-workspace ${intonation.active || guidedSession ? '' : 'is-fit'}`}>
        <TunerScreenColumn
          frameRef={gaugeFrameRef}
          displayMatch={displayMatch}
          lockedNote={lockedNote}
          isManual={effectiveIsManual}
          isListening={isListening}
          isHolding={isHolding}
          a4Hz={a4Hz}
          announcement={announcement}
          showStabilityGraph={showStabilityGraph}
          stabilityBufferRef={stabilityBufferRef}
          stabilitySummary={stabilitySummary}
          diagnostics={diagnostics}
        />

        <TunerControlsColumn
          isManual={isManual}
          targetMidi={targetMidi}
          effectiveIsManual={effectiveIsManual}
          effectiveTargetMidi={effectiveTargetMidi}
          a4Hz={a4Hz}
          instrumentId={tuningSelection.instrument}
          tuning={tuning}
          targetSpelling={targetSpelling}
          lockedNote={lockedNote}
          isListening={isListening}
          isBusy={isBusy}
          footswitchLabel={footswitchLabel}
          showStabilityGraph={showStabilityGraph}
          audioCuesEnabled={audioCuesEnabled}
          intonation={intonation}
          onToggleMode={setIsManual}
          onSelectTargetMidi={setTargetMidi}
          onSelectTuning={handleSelectTuning}
          onChangeA4={handleChangeA4}
          onToggleStabilityGraph={(next) => {
            setShowStabilityGraph(next);
            saveToStorage(STORAGE_STABILITY_GRAPH_KEY, next ? '1' : '0');
          }}
          onEnterIntonation={() => {
            if (guidedSessionRef.current) {
              guidedSessionRef.current = null;
              setActiveGuidedSession(null);
              setGuidedSession(null);
            }
            intonation.enter();
          }}
          onToggleAudioCues={setAudioCuesEnabled}
          onPlayReferenceTone={handlePlayReferenceTone}
          onToggleListening={toggleListening}
        />
      </div>
    </>
  );
}

export default TunerSection;
