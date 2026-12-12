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
  type ChromaticMatch,
} from '../core/music/notes';
import { spelledToMidi } from '../core/music/spelling';
import {
  TunerReadingResolver,
  type TunerMode,
  type TunerReadingConfig,
} from '../core/music/tuner-reading';
import {
  INSTRUMENTS,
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
  STORAGE_MODE_KEY,
  STORAGE_STABILITY_GRAPH_KEY,
  STORAGE_TARGET_MIDI_KEY,
  STORAGE_TUNING_KEY,
  loadInitialA4,
  loadInitialTunerMode,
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

export function TunerSection() {
  const { navigate } = useAppShell();
  const [guidedSession, setGuidedSession] = useState<GuidedTuningSession | null>(() =>
    getActiveGuidedSession()
  );
  const [a4Hz, setA4Hz] = useState<number>(loadInitialA4);
  const [mode, setMode] = useState<TunerMode>(() =>
    getActiveGuidedSession() ? 'manual' : loadInitialTunerMode()
  );
  const isManual = mode === 'manual';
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

  const effectiveMode: TunerMode = intonation.active ? 'manual' : mode;
  const effectiveIsManual = effectiveMode === 'manual';
  const effectiveTargetMidi = intonation.active ? intonation.targetMidi : targetMidi;
  const effectiveTargetSpelling = intonation.active ? intonation.targetSpelling : targetSpelling;

  const manualConfigKey = `${intonation.active ? 1 : 0}:${effectiveMode}:${tuning.id}:${effectiveTargetMidi}:${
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
  const readingConfigRef = useRef<TunerReadingConfig>({
    mode: effectiveMode,
    targetMidi: effectiveTargetMidi,
    targetSpelling: effectiveTargetSpelling,
    tuning,
  });
  const lastFrequencyRef = useRef<number | null>(null);
  // Nota o cuerda, histéresis y permanencia de 0,3 s antes del verde (Spec 044).
  const resolver = useMemo(() => new TunerReadingResolver(), []);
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

    if (readingConfigRef.current.mode === 'manual') {
      engineRef.current?.setTargetFrequency(
        midiToFrequency(readingConfigRef.current.targetMidi, nextA4Hz),
        false
      );
    }

    if (lastFrequencyRef.current !== null) {
      const now = performance.now();
      const { match: updated, inToleranceForMs } = resolver.resolve(
        lastFrequencyRef.current,
        nextA4Hz,
        readingConfigRef.current,
        now,
        gaugeFrameRef.current.isHolding
      );
      gaugeFrameRef.current.match = updated;
      notifyPitch(updated, now);
      setReadout((prev) => {
        const guided = guidedSessionRef.current;
        if (guided) {
          const nextGuided = applyGuidedTuneReading(guided, updated, prev.isHolding, inToleranceForMs);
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
  }, [notifyPitch, resolver]);

  useEffect(() => {
    saveToStorage(STORAGE_INSTRUMENT_KEY, tuningSelection.instrument);
    saveToStorage(STORAGE_TUNING_KEY, tuningSelection.tuning.id);
  }, [tuningSelection]);

  useEffect(() => {
    manualConfigKeyRef.current = manualConfigKey;
    readingConfigRef.current = {
      mode: effectiveMode,
      targetMidi: effectiveTargetMidi,
      targetSpelling: effectiveTargetSpelling,
      tuning,
    };
    // En Modo Guiado o en Octavación no sobrescribimos las preferencias permanentes de Spec 002.
    if (!guidedSessionRef.current && !intonation.active) {
      saveToStorage(STORAGE_TARGET_MIDI_KEY, String(targetMidi));
      saveToStorage(STORAGE_MODE_KEY, mode);
    }

    lastFrequencyRef.current = null;
    resolver.reset();
    gaugeFrameRef.current.match = null;
    gaugeFrameRef.current.isHolding = false;

    engineRef.current?.setTargetFrequency(
      effectiveIsManual ? midiToFrequency(effectiveTargetMidi, a4Ref.current) : null,
      true
    );
  }, [
    mode,
    targetMidi,
    effectiveMode,
    effectiveIsManual,
    tuning,
    resolver,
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
          const prevMatch = gaugeFrameRef.current.match;
          const { match, inToleranceForMs } = resolver.resolve(
            reading.frequency,
            a4Ref.current,
            readingConfigRef.current,
            now,
            reading.isHolding
          );

          const stateChanged =
            match.note.midi !== prevMatch?.note.midi ||
            match.direction !== prevMatch?.direction ||
            match.pendingInTune !== prevMatch?.pendingInTune;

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
              const nextGuided = applyGuidedTuneReading(
                guided,
                match,
                reading.isHolding,
                inToleranceForMs
              );
              if (nextGuided !== guided) {
                guidedSessionRef.current = nextGuided;
                setGuidedSession(nextGuided);
                setActiveGuidedSession(nextGuided);
              }
            }
          }
        } else {
          lastFrequencyRef.current = null;
          resolver.reset();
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
          resolver.reset();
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
    if (readingConfigRef.current.mode === 'manual') {
      engine.setTargetFrequency(
        midiToFrequency(readingConfigRef.current.targetMidi, a4Ref.current),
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
  }, [notifyPitch, resetOnStop, shouldIgnorePitch, resolver]);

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
  const instrumentLabel = INSTRUMENTS.find((inst) => inst.id === tuningSelection.instrument)?.label ?? '';
  const stringsIdleHint =
    effectiveMode === 'strings' ? `Tocá una cuerda al aire · ${instrumentLabel} · ${tuning.name}` : null;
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
            setMode('manual');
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
          wideRange={effectiveMode !== 'chromatic'}
          idleHint={stringsIdleHint}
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
          mode={mode}
          detectedStringNumber={displayMatch?.stringNumber ?? null}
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
          onSelectMode={setMode}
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
