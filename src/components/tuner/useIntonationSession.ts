// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Máquina de estados de la sesión guiada de Octavación (Spec 026 §2.1):
 * Paso 1 (cuerda al aire o armónico traste 12) → Paso 2 (traste 12) → diagnóstico de silleta.
 * Muestreo en buffers `Float64Array` preasignados sin asignaciones por cuadro.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SmoothedPitch } from '../../core/dsp/smoother';
import {
  INTONATION_ATTACK_DISCARD_MS,
  INTONATION_MIN_CLARITY,
  INTONATION_MIN_WINDOW_MS,
  INTONATION_TOLERANCE_CENTS,
  intonationAdvice,
  octaveDeviationCents,
  stableReadingFromBuffers,
  type IntonationAdvice,
  type IntonationReference,
} from '../../core/music/intonation';
import { centsBetween, midiToFrequency } from '../../core/music/notes';
import { spelledToMidi, type PitchName, type SpelledNote } from '../../core/music/spelling';
import type { TuningDefinition } from '../../core/music/tunings';
import {
  STORAGE_INTONATION_REF_KEY,
  loadInitialIntonationReference,
  saveToStorage,
} from './tuner-storage';

export type IntonationStep = 'ref' | 'fret12' | 'result';

export interface IntonationMeasurement {
  readonly stringIndex: number;
  readonly reference: IntonationReference;
  readonly referenceHz: number;
  readonly fret12Hz: number;
  readonly advice: IntonationAdvice;
}

interface InternalSampleBuffers {
  readonly times: Float64Array;
  readonly freqs: Float64Array;
  readonly clarities: Float64Array;
  readonly scratch: Float64Array;
  count: number;
  lastValidTimeMs: number;
}

const SAMPLE_CAP = 128;
const CAPTURE_TARGET_MS = INTONATION_ATTACK_DISCARD_MS + INTONATION_MIN_WINDOW_MS;
const TARGET_WINDOW_CENTS = 150;
const STALE_GAP_MS = 300;

function targetNoteForStep(
  tuning: TuningDefinition,
  stringIndex: number,
  reference: IntonationReference,
  step: IntonationStep
): { midi: number; spelling: PitchName; octaveNote: SpelledNote } {
  const safeIdx = Math.max(0, Math.min(tuning.notes.length - 1, stringIndex));
  const base = tuning.notes[safeIdx]!;
  const openMidi = spelledToMidi(base);
  const useOctave = step !== 'ref' || reference === 'harmonic';
  const midi = useOctave ? openMidi + 12 : openMidi;
  return {
    midi,
    spelling: { letter: base.letter, accidental: base.accidental },
    octaveNote: useOctave ? { ...base, octave: base.octave + 1 } : base,
  };
}

export function useIntonationSession(tuning: TuningDefinition) {
  const [active, setActive] = useState(false);
  const [reference, setReferenceState] = useState<IntonationReference>(
    loadInitialIntonationReference
  );
  const [selectedStringIndex, setSelectedStringIndex] = useState(0);
  const [step, setStep] = useState<IntonationStep>('ref');
  const [awaitingRelease, setAwaitingRelease] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [refHz, setRefHz] = useState<number | null>(null);
  const [measurementMap, setMeasurementMap] = useState<{
    tuningId: string;
    items: Record<number, IntonationMeasurement>;
  }>(() => ({ tuningId: tuning.id, items: {} }));

  const measurements: Record<number, IntonationMeasurement> =
    measurementMap.tuningId === tuning.id ? measurementMap.items : {};

  const safeStringIndex = Math.max(0, Math.min(tuning.notes.length - 1, selectedStringIndex));
  const stepTarget = targetNoteForStep(tuning, safeStringIndex, reference, step);

  const buffersRef = useRef<InternalSampleBuffers>({
    times: new Float64Array(SAMPLE_CAP),
    freqs: new Float64Array(SAMPLE_CAP),
    clarities: new Float64Array(SAMPLE_CAP),
    scratch: new Float64Array(SAMPLE_CAP),
    count: 0,
    lastValidTimeMs: -Infinity,
  });

  const stateRef = useRef({
    active,
    reference,
    tuning,
    selectedStringIndex: safeStringIndex,
    step,
    awaitingRelease,
    refHz,
    progressStep: 0,
  });

  useEffect(() => {
    stateRef.current.active = active;
    stateRef.current.reference = reference;
    stateRef.current.tuning = tuning;
    stateRef.current.selectedStringIndex = safeStringIndex;
    stateRef.current.step = step;
    stateRef.current.awaitingRelease = awaitingRelease;
    stateRef.current.refHz = refHz;
  }, [active, reference, tuning, safeStringIndex, step, awaitingRelease, refHz]);

  const resetBuffers = useCallback(() => {
    const b = buffersRef.current;
    b.count = 0;
    b.lastValidTimeMs = -Infinity;
    stateRef.current.progressStep = 0;
    setCaptureProgress(0);
  }, []);

  const enter = useCallback(() => {
    resetBuffers();
    stateRef.current.active = true;
    stateRef.current.step = 'ref';
    stateRef.current.awaitingRelease = false;
    stateRef.current.refHz = null;
    setActive(true);
    setStep('ref');
    setAwaitingRelease(false);
    setRefHz(null);
  }, [resetBuffers]);

  const exit = useCallback(() => {
    resetBuffers();
    stateRef.current.active = false;
    setActive(false);
  }, [resetBuffers]);

  const selectString = useCallback(
    (index: number) => {
      resetBuffers();
      stateRef.current.selectedStringIndex = index;
      stateRef.current.step = 'ref';
      stateRef.current.awaitingRelease = false;
      stateRef.current.refHz = null;
      setSelectedStringIndex(index);
      setStep('ref');
      setAwaitingRelease(false);
      setRefHz(null);
    },
    [resetBuffers]
  );

  const setReference = useCallback(
    (nextRef: IntonationReference) => {
      saveToStorage(STORAGE_INTONATION_REF_KEY, nextRef);
      resetBuffers();
      stateRef.current.reference = nextRef;
      stateRef.current.step = 'ref';
      stateRef.current.awaitingRelease = false;
      stateRef.current.refHz = null;
      setReferenceState(nextRef);
      setStep('ref');
      setAwaitingRelease(false);
      setRefHz(null);
    },
    [resetBuffers]
  );

  const repeatStep = useCallback(() => {
    resetBuffers();
    stateRef.current.awaitingRelease = false;
    setAwaitingRelease(false);
    if (stateRef.current.step === 'result') {
      stateRef.current.step = 'ref';
      stateRef.current.refHz = null;
      setStep('ref');
      setRefHz(null);
    }
  }, [resetBuffers]);

  const continueToFret12 = useCallback(() => {
    resetBuffers();
    stateRef.current.awaitingRelease = false;
    setAwaitingRelease(false);
  }, [resetBuffers]);

  const resetString = useCallback(
    (index: number) => {
      setMeasurementMap((prev) => {
        if (prev.tuningId !== tuning.id) return { tuningId: tuning.id, items: {} };
        const copy = { ...prev.items };
        delete copy[index];
        return { tuningId: tuning.id, items: copy };
      });
      if (index === safeStringIndex) {
        resetBuffers();
        stateRef.current.step = 'ref';
        stateRef.current.awaitingRelease = false;
        stateRef.current.refHz = null;
        setStep('ref');
        setAwaitingRelease(false);
        setRefHz(null);
      }
    },
    [resetBuffers, safeStringIndex, tuning.id]
  );

  const onStopListening = useCallback(() => {
    resetBuffers();
    if (stateRef.current.awaitingRelease) {
      stateRef.current.awaitingRelease = false;
      setAwaitingRelease(false);
    }
  }, [resetBuffers]);

  const processPitchFrame = useCallback(
    (reading: SmoothedPitch, nowMs: number, a4Hz: number) => {
      const s = stateRef.current;
      if (!s.active || s.step === 'result') return;

      const targetInfo = targetNoteForStep(s.tuning, s.selectedStringIndex, s.reference, s.step);
      const targetHz = midiToFrequency(targetInfo.midi, a4Hz);
      const b = buffersRef.current;

      if (s.awaitingRelease) {
        const isSilent = reading.frequency === null || reading.isHolding;
        const alreadyInFret12 =
          s.reference === 'open' &&
          s.step === 'fret12' &&
          reading.frequency !== null &&
          !reading.isHolding &&
          Math.abs(centsBetween(reading.frequency, targetHz)) <= TARGET_WINDOW_CENTS;

        if (isSilent || alreadyInFret12) {
          s.awaitingRelease = false;
          setAwaitingRelease(false);
          if (!alreadyInFret12) return;
        } else {
          return;
        }
      }

      if (
        reading.frequency === null ||
        reading.isHolding ||
        reading.clarity < INTONATION_MIN_CLARITY ||
        Math.abs(centsBetween(reading.frequency, targetHz)) > TARGET_WINDOW_CENTS
      ) {
        if (b.count > 0 && nowMs - b.lastValidTimeMs > STALE_GAP_MS) {
          resetBuffers();
        }
        return;
      }

      if (b.count > 0 && nowMs - b.lastValidTimeMs > STALE_GAP_MS) {
        b.count = 0;
        s.progressStep = 0;
      }

      if (b.count < SAMPLE_CAP) {
        b.times[b.count] = nowMs;
        b.freqs[b.count] = reading.frequency;
        b.clarities[b.count] = reading.clarity;
        b.count++;
      }
      b.lastValidTimeMs = nowMs;

      const elapsed = b.count > 1 ? nowMs - b.times[0]! : 0;
      const pct = Math.min(1, Math.max(0, elapsed / CAPTURE_TARGET_MS));
      const quant = Math.round(pct * 20);
      if (quant !== s.progressStep) {
        s.progressStep = quant;
        setCaptureProgress(quant / 20);
      }

      const stable = stableReadingFromBuffers(
        b.times,
        b.freqs,
        b.clarities,
        b.count,
        b.scratch
      );
      if (!stable) return;

      if (s.step === 'ref') {
        resetBuffers();
        s.refHz = stable.frequencyHz;
        s.step = 'fret12';
        s.awaitingRelease = true;
        setRefHz(stable.frequencyHz);
        setStep('fret12');
        setAwaitingRelease(true);
        return;
      }

      if (s.refHz !== null) {
        const deviation = octaveDeviationCents(s.refHz, stable.frequencyHz, s.reference);
        const advice = intonationAdvice(deviation, INTONATION_TOLERANCE_CENTS);
        const measurement: IntonationMeasurement = {
          stringIndex: s.selectedStringIndex,
          reference: s.reference,
          referenceHz: s.refHz,
          fret12Hz: stable.frequencyHz,
          advice,
        };
        resetBuffers();
        s.step = 'result';
        setStep('result');
        setMeasurementMap((prev) => ({
          tuningId: s.tuning.id,
          items: {
            ...(prev.tuningId === s.tuning.id ? prev.items : {}),
            [s.selectedStringIndex]: measurement,
          },
        }));
      }
    },
    [resetBuffers]
  );

  return {
    active,
    reference,
    selectedStringIndex: safeStringIndex,
    step,
    awaitingRelease,
    captureProgress,
    refHz,
    targetMidi: stepTarget.midi,
    targetSpelling: stepTarget.spelling,
    targetNoteLabel: stepTarget.octaveNote,
    measurements,
    currentMeasurement: measurements[safeStringIndex] ?? null,
    enter,
    exit,
    selectString,
    setReference,
    repeatStep,
    continueToFret12,
    resetString,
    onStopListening,
    processPitchFrame,
  };
}
