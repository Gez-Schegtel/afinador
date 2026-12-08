// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPracticePreferences,
  savePracticePreferences,
} from '../../../audio/tab-audio-engine';
import { DICTIONARY_ROOTS, chordPitchClasses, findQuality } from '../../../core/music/chords';
import { modalProgression } from '../../../core/music/harmony';
import {
  SCALES_CATALOG,
  findScale,
  spellScale,
  type ScaleCategory,
  type ScaleDefinition,
} from '../../../core/music/scales';
import {
  defaultSharpPitchName,
  formatPitchName,
  mod12,
  parsePitchName,
  pitchClassOf,
  totalAccidentals,
  type PitchName,
} from '../../../core/music/spelling';
import {
  defaultFretCount,
  findTuning,
  isNeckFretCount,
  resolveTuningSelection,
  type InstrumentId,
  type NeckFretCount,
  type TuningDefinition,
} from '../../../core/music/tunings';
import {
  FINGERING_SYSTEM_LABELS,
  formatStartRoot,
  isFingeringSystemAvailable,
  listScalePositions,
  migrateLegacyPosition,
  type FingeringSystem,
} from '../../../core/tabs/scale-fingering';
import {
  MELODIC_PATTERN_LABELS,
  buildDiagonal3npsSequence,
  buildNeckTourSequence,
  generateScaleExercise,
  type DrumBackingStyle,
  type MelodicPatternId,
  type ScaleArticulation,
  type ScaleBackingMode,
  type ScaleRhythmFigure,
} from '../../../core/tabs/scale-generator';
import type { ScaleGymParams } from '../../../navigation/routes';
import { getCurrentCustomTunings, useCustomTunings } from '../../../shell/useCustomTunings';

export const STORAGE_SCALE_GYM_KEY = 'endurend_scale_gym';

export interface ScaleGymState {
  category: ScaleCategory;
  scaleId: string;
  rootPc: number;
  instrument: InstrumentId;
  tuningId: string;
  neckFrets: NeckFretCount;
  system: FingeringSystem;
  position: number;
  stringIndex: number;
  sweepStrings: 3 | 4 | 5;
  pattern: MelodicPatternId;
  diagonal3nps: boolean;
  rhythm: ScaleRhythmFigure;
  articulation: ScaleArticulation;
  drumStyle: DrumBackingStyle;
  backing: ScaleBackingMode;
  modalDrone?: boolean;
  fromRoot: boolean;
  repeatTurn: boolean;
  bpm: number;
  harmonyMode: 'triads' | 'sevenths';
  labelMode: 'degree' | 'note' | 'interval';
  verticalNeck: boolean;
}

export const DEFAULT_GYM_STATE: ScaleGymState = {
  category: 'pentatonic-exotic',
  scaleId: 'pentatonic-minor',
  rootPc: 9, // A
  instrument: 'guitar6',
  tuningId: 'guitar6-standard',
  neckFrets: 22,
  system: 'caged',
  position: 1,
  stringIndex: 0,
  sweepStrings: 5,
  pattern: 'asc-desc',
  diagonal3nps: false,
  rhythm: 'eighth',
  articulation: 'alternate',
  drumStyle: 'rock',
  backing: 'pedal',
  fromRoot: true,
  repeatTurn: true,
  bpm: 100,
  harmonyMode: 'sevenths',
  labelMode: 'degree',
  verticalNeck: false,
};

export const ROOTS_BY_PC = Array.from({ length: 12 }, (_, pc) => {
  const candidates = DICTIONARY_ROOTS.filter((r) => pitchClassOf(r) === pc);
  return {
    pc,
    label: candidates.map(formatPitchName).join(' / '),
    candidates,
    preferred: candidates[0] ?? defaultSharpPitchName(pc),
  };
});

/**
 * Entre los nombres enarmónicos de la tónica (A♯ / B♭), elige el que escribe la escala con
 * menos alteraciones: Si♭ mayor (2 ♭) y no La♯ mayor; Do♯ menor y no Re♭ menor.
 */
export function preferredRootForScale(rootPc: number, scale: ScaleDefinition): PitchName {
  const { candidates, preferred } = ROOTS_BY_PC[mod12(rootPc)]!;
  let best = preferred;
  let bestCost = Infinity;
  for (const c of candidates) {
    const cost = totalAccidentals(spellScale(c, scale));
    if (cost < bestCost) {
      best = c;
      bestCost = cost;
    }
  }
  return best;
}

export function loadInitialGymState(customTunings: readonly TuningDefinition[]): ScaleGymState {
  try {
    const raw = localStorage.getItem(STORAGE_SCALE_GYM_KEY);
    if (!raw) return DEFAULT_GYM_STATE;
    const parsed = JSON.parse(raw) as Partial<ScaleGymState>;
    const resolved = resolveTuningSelection(parsed.instrument, parsed.tuningId, customTunings);
    const scale = findScale(parsed.scaleId) ?? findScale(DEFAULT_GYM_STATE.scaleId)!;
    const rootPc = typeof parsed.rootPc === 'number' ? mod12(parsed.rootPc) : DEFAULT_GYM_STATE.rootPc;
    const system: FingeringSystem =
      parsed.system &&
      ['3nps', 'caged', 'two-octaves', 'single-string', 'sweep'].includes(parsed.system) &&
      isFingeringSystemAvailable(parsed.system, scale)
        ? parsed.system
        : DEFAULT_GYM_STATE.system;
    const neckFrets = isNeckFretCount(parsed.neckFrets)
      ? parsed.neckFrets
      : defaultFretCount(resolved.instrument);
    const sweepStrings =
      parsed.sweepStrings === 3 || parsed.sweepStrings === 4 || parsed.sweepStrings === 5
        ? parsed.sweepStrings
        : DEFAULT_GYM_STATE.sweepStrings;
    const needsMigration = parsed.neckFrets === undefined && typeof parsed.position === 'number';
    const position = needsMigration
      ? migrateLegacyPosition(
          {
            tuning: resolved.tuning.notes,
            root: preferredRootForScale(rootPc, scale),
            scale,
            system,
            sweepStrings,
            maxFret: neckFrets,
          },
          parsed.position!
        )
      : typeof parsed.position === 'number' && Number.isFinite(parsed.position)
        ? Math.max(1, Math.trunc(parsed.position))
        : DEFAULT_GYM_STATE.position;

    const validPattern =
      typeof parsed.pattern === 'string' && parsed.pattern in MELODIC_PATTERN_LABELS
        ? (parsed.pattern as MelodicPatternId)
        : DEFAULT_GYM_STATE.pattern;
    const backing: ScaleBackingMode =
      parsed.backing === 'none' || parsed.backing === 'pedal' || parsed.backing === 'progression'
        ? parsed.backing
        : parsed.modalDrone === false
          ? 'none'
          : DEFAULT_GYM_STATE.backing;

    return {
      ...DEFAULT_GYM_STATE,
      ...parsed,
      scaleId: scale.id,
      category: scale.category,
      instrument: resolved.instrument,
      tuningId: resolved.tuning.id,
      neckFrets,
      rootPc,
      system,
      sweepStrings,
      position,
      pattern: validPattern,
      diagonal3nps: parsed.diagonal3nps === true,
      repeatTurn: parsed.repeatTurn !== false,
      backing,
      harmonyMode: parsed.harmonyMode === 'triads' ? 'triads' : 'sevenths',
      labelMode:
        parsed.labelMode === 'note' || parsed.labelMode === 'interval' ? parsed.labelMode : 'degree',
      verticalNeck: parsed.verticalNeck === true,
      bpm:
        typeof parsed.bpm === 'number' && Number.isFinite(parsed.bpm)
          ? Math.max(40, Math.min(240, Math.round(parsed.bpm)))
          : DEFAULT_GYM_STATE.bpm,
    };
  } catch {
    return DEFAULT_GYM_STATE;
  }
}

/**
 * Aplica la tónica y la escala de la ruta (`?raiz=A&escala=aeolian`, Spec 035 §2.3) y vuelve a la
 * primera posición. Devuelve el mismo estado si ninguno de los dos parámetros es válido.
 */
export function applyScaleGymParams(
  state: ScaleGymState,
  params: ScaleGymParams | undefined
): ScaleGymState {
  if (!params) return state;
  let rootPc: number | null = null;
  if (params.root) {
    try {
      rootPc = pitchClassOf(parsePitchName(params.root.replace(/♯/g, '#').replace(/♭/g, 'b')));
    } catch {
      rootPc = null;
    }
  }
  const scale = params.scaleId ? findScale(params.scaleId) : undefined;
  if (rootPc === null && !scale) return state;
  const nextScale = scale ?? findScale(state.scaleId) ?? findScale(DEFAULT_GYM_STATE.scaleId)!;
  return {
    ...state,
    ...(rootPc !== null ? { rootPc } : {}),
    scaleId: nextScale.id,
    category: nextScale.category,
    system: isFingeringSystemAvailable(state.system, nextScale) ? state.system : 'caged',
    position: 1,
  };
}

/** Estado persistido, posiciones calculadas y generador de ejercicio del Gimnasio de Escalas. */
export function useScaleGymState(params?: ScaleGymParams) {
  const { customTunings } = useCustomTunings();
  const [state, setState] = useState<ScaleGymState>(() =>
    applyScaleGymParams(loadInitialGymState(getCurrentCustomTunings()), params)
  );
  // Los parámetros de la ruta se aplican una vez por navegación (al montar o si cambian).
  const appliedParamsRef = useRef<ScaleGymParams | undefined>(params);
  useEffect(() => {
    if (!params || params === appliedParamsRef.current) return;
    appliedParamsRef.current = params;
    setState((prev) => applyScaleGymParams(prev, params));
  }, [params]);
  const [leftHanded, setLeftHanded] = useState<boolean>(() => loadPracticePreferences().leftHanded);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCALE_GYM_KEY, JSON.stringify(state));
    } catch {
      // Ignorar si almacenamiento restringido
    }
  }, [state]);

  const tuningDef = useMemo(
    () =>
      findTuning(state.tuningId, customTunings) ??
      resolveTuningSelection(state.instrument, state.tuningId, customTunings).tuning,
    [state.tuningId, state.instrument, customTunings]
  );
  const scaleDef = findScale(state.scaleId) ?? SCALES_CATALOG[0]!;
  // Entre los nombres enarmónicos de la tónica (A♯ / B♭), el que escribe la escala con menos
  // alteraciones: Si♭ mayor (2 ♭) y no La♯ mayor (con dobles sostenidos); Do♯ menor y no Re♭ menor.
  const rootPitch = useMemo(
    () => preferredRootForScale(state.rootPc, scaleDef),
    [state.rootPc, scaleDef]
  );
  const spelledNotes = useMemo(() => spellScale(rootPitch, scaleDef), [rootPitch, scaleDef]);

  const system: FingeringSystem = isFingeringSystemAvailable(state.system, scaleDef)
    ? state.system
    : 'caged';
  const sweepStringOptions = ([3, 4, 5] as const).filter((n) => n <= tuningDef.notes.length);
  const sweepStrings = sweepStringOptions.includes(state.sweepStrings)
    ? state.sweepStrings
    : sweepStringOptions[sweepStringOptions.length - 1]!;
  const positions = useMemo(
    () =>
      listScalePositions({
        tuning: tuningDef.notes,
        root: rootPitch,
        scale: scaleDef,
        system,
        stringIndex: state.stringIndex,
        sweepStrings,
        maxFret: state.neckFrets,
      }),
    [tuningDef, rootPitch, scaleDef, system, state.stringIndex, sweepStrings, state.neckFrets]
  );
  const position = Math.max(1, Math.min(Math.max(1, positions.length), state.position));
  const sweepChordLabels = scaleDef.chordDegreeIndices
    .map((i) => scaleDef.displayDegreeLabels[i])
    .join('-');

  const activeSequence = useMemo(
    () => positions[position - 1]?.notes ?? [],
    [positions, position]
  );

  const canDiagonal = isFingeringSystemAvailable('3nps', scaleDef);
  const isNeckTour = state.pattern === 'neck-tour';
  const useDiagonal = isNeckTour && canDiagonal && state.diagonal3nps;

  const diagonalSequence = useMemo(
    () =>
      useDiagonal
        ? buildDiagonal3npsSequence(
            {
              tuning: tuningDef.notes,
              root: rootPitch,
              scale: scaleDef,
              maxFret: state.neckFrets,
            },
            state.fromRoot
          )
        : [],
    [useDiagonal, tuningDef, rootPitch, scaleDef, state.neckFrets, state.fromRoot]
  );

  const tourNoteCount = useMemo(() => {
    if (useDiagonal) return diagonalSequence.length;
    if (isNeckTour) {
      return buildNeckTourSequence(positions, system === 'sweep' ? false : state.fromRoot).length;
    }
    return activeSequence.length;
  }, [useDiagonal, diagonalSequence, isNeckTour, positions, system, state.fromRoot, activeSequence]);

  const highlightSummary = useMemo(() => {
    if (!useDiagonal || diagonalSequence.length === 0) return undefined;
    const minFret = Math.min(...diagonalSequence.map((n) => n.fret));
    const maxFretUsed = Math.max(...diagonalSequence.map((n) => n.fret));
    return `Escala diagonal (3NPS) · trastes ${minFret}–${maxFretUsed}`;
  }, [useDiagonal, diagonalSequence]);

  const maxFret = Math.max(state.neckFrets, ...activeSequence.map((n) => n.fret));

  const chordPcs = useMemo(() => {
    const q = findQuality(scaleDef.droneQualityId);
    return q ? new Set(chordPitchClasses(rootPitch, q)) : new Set<number>();
  }, [scaleDef, rootPitch]);

  const progressionChords = useMemo(
    () => modalProgression(rootPitch, scaleDef),
    [rootPitch, scaleDef]
  );

  const handleToggleLeftHanded = (next: boolean) => {
    setLeftHanded(next);
    const currentPrefs = loadPracticePreferences();
    savePracticePreferences({ ...currentPrefs, leftHanded: next });
  };

  // Tónica de partida en el título (Spec 029 §2.3), solo si el ejercicio de verdad empieza ahí.
  const startRoot = state.fromRoot ? positions[position - 1]?.startRoot : undefined;
  const startText = startRoot ? ` (desde ${formatStartRoot(startRoot, tuningDef.notes.length)})` : '';

  const buildCurrentDoc = () =>
    generateScaleExercise({
      id: `gym-${scaleDef.id}-${formatPitchName(rootPitch)}-${state.system}-${Date.now().toString(36)}`,
      title: `${scaleDef.name} en ${formatPitchName(rootPitch)}`,
      subtitle: useDiagonal
        ? `Escala diagonal (3NPS) · ${tuningDef.name}`
        : isNeckTour
          ? `${FINGERING_SYSTEM_LABELS[system]} · Recorrido (${positions.length} pos.) · ${tuningDef.name}`
          : `${FINGERING_SYSTEM_LABELS[system]} · Pos. ${position}${startText} · ${tuningDef.name}`,
      bpm: state.bpm,
      tuning: tuningDef.notes,
      instrumentFamily: tuningDef.instrument.startsWith('bass') ? 'bass' : 'guitar',
      root: rootPitch,
      scale: scaleDef,
      system,
      position,
      maxFret: state.neckFrets,
      stringIndex: state.stringIndex,
      sweepStrings,
      pattern: state.pattern,
      diagonal3nps: useDiagonal,
      rhythm: state.rhythm,
      articulation: state.articulation,
      drumStyle: state.drumStyle,
      backing: state.backing,
      modalDrone: state.backing !== 'none',
      fromRoot: state.fromRoot,
      repeatTurn: state.repeatTurn,
      origin: { kind: 'studio', sourceName: 'Gimnasio de Escalas' },
    });

  return {
    state,
    setState,
    leftHanded,
    handleToggleLeftHanded,
    statusMsg,
    setStatusMsg,
    tuningDef,
    scaleDef,
    rootPitch,
    spelledNotes,
    system,
    sweepStringOptions,
    sweepStrings,
    positions,
    position,
    sweepChordLabels,
    canDiagonal,
    isNeckTour,
    useDiagonal,
    diagonalSequence,
    tourNoteCount,
    highlightSummary,
    maxFret,
    chordPcs,
    progressionChords,
    buildCurrentDoc,
  };
}
