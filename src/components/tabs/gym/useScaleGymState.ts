// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPracticePreferences,
  savePracticePreferences,
} from '../../../audio/tab-audio-engine';
import { DICTIONARY_ROOTS, chordPitchClasses, chordSymbol, findQuality } from '../../../core/music/chords';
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
  generateScaleExercise,
  type DrumBackingStyle,
  type MelodicPatternId,
  type ScaleArticulation,
  type ScaleBackingMode,
  type ScaleRhythmFigure,
} from '../../../core/tabs/scale-generator';
import {
  POSITION_JOIN_LABELS,
  availableJoins,
  buildJoinedSegments,
  exerciseLength,
  relativePair,
  type PositionJoin,
} from '../../../core/tabs/scale-multi-position';
import type { ScaleGymParams } from '../../../navigation/routes';
import { getCurrentCustomTunings, useCustomTunings } from '../../../shell/useCustomTunings';
import { describeSelection, validSelection, type PositionScope } from './scale-gym-selection';

export const STORAGE_SCALE_GYM_KEY = 'endurend_scale_gym';

export interface ScaleGymState {
  category: ScaleCategory;
  scaleId: string;
  rootPc: number;
  instrument: InstrumentId;
  tuningId: string;
  neckFrets: NeckFretCount;
  system: FingeringSystem;
  /** Posición de «Una»; en «Varias», la última que se tocó. */
  position: number;
  scope: PositionScope;
  selectedPositions: readonly number[];
  join: PositionJoin;
  stringIndex: number;
  sweepStrings: 3 | 4 | 5;
  pattern: MelodicPatternId;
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
  scope: 'one',
  selectedPositions: [],
  join: 'relatives',
  stringIndex: 0,
  sweepStrings: 5,
  pattern: 'asc-desc',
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
    const { diagonal3nps, ...parsed } = JSON.parse(raw) as Partial<ScaleGymState> & {
      diagonal3nps?: boolean;
    };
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

    // «Recorrido por el mástil» dejó de ser un patrón melódico (Spec 049 §2.5).
    const wasNeckTour = parsed.pattern === 'neck-tour';
    const scope: PositionScope = wasNeckTour
      ? 'neck'
      : parsed.scope === 'several' || parsed.scope === 'neck'
        ? parsed.scope
        : 'one';
    const join: PositionJoin = wasNeckTour
      ? diagonal3nps === true
        ? 'diagonal'
        : 'chained'
      : typeof parsed.join === 'string' && parsed.join in POSITION_JOIN_LABELS
        ? parsed.join
        : DEFAULT_GYM_STATE.join;
    const validPattern =
      !wasNeckTour && typeof parsed.pattern === 'string' && parsed.pattern in MELODIC_PATTERN_LABELS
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
      scope,
      selectedPositions: Array.isArray(parsed.selectedPositions)
        ? parsed.selectedPositions.filter((p) => Number.isInteger(p) && p > 0)
        : [],
      join,
      pattern: validPattern,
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

  // Qué posiciones entran en el ejercicio y cómo se unen (Spec 049).
  const canJoin = system !== 'single-string' && positions.length > 1;
  const scope: PositionScope = canJoin ? state.scope : 'one';
  const selected = useMemo(() => {
    if (scope === 'neck') return positions.map((p) => p.index);
    if (scope === 'several') return validSelection(state.selectedPositions, positions.length, position);
    return [position];
  }, [scope, positions, state.selectedPositions, position]);
  const isMulti = selected.length > 1;
  const joins = useMemo(
    () => availableJoins(rootPitch, scaleDef, system, scope === 'neck'),
    [rootPitch, scaleDef, system, scope]
  );
  const join: PositionJoin = joins.includes(state.join) ? state.join : 'chained';
  const relatives = useMemo(() => relativePair(rootPitch, scaleDef), [rootPitch, scaleDef]);
  const usesRelatives = isMulti && join === 'relatives' && relatives !== null;
  const useDiagonal = isMulti && join === 'diagonal';
  /** «Una tras otra» repite el patrón melódico; las demás uniones tienen su propio recorrido. */
  const usesPattern = !isMulti || join === 'one-by-one';

  const diagonalNotes = useMemo(
    () =>
      useDiagonal
        ? buildJoinedSegments({
            join: 'diagonal',
            positions,
            tuning: tuningDef.notes,
            root: rootPitch,
            scale: scaleDef,
            maxFret: state.neckFrets,
            pattern: state.pattern,
            fromRoot: state.fromRoot,
            repeatTurn: state.repeatTurn,
          }).flatMap((segment) => segment.notes)
        : undefined,
    [useDiagonal, positions, tuningDef, rootPitch, scaleDef, state.neckFrets, state.pattern, state.fromRoot, state.repeatTurn]
  );

  /** Resumen de lo elegido debajo del diagrama; con «Una» alcanza el nombre de la posición. */
  const selectionSummary = useMemo(() => {
    if (scope === 'one') return undefined;
    const frets = diagonalNotes
      ? diagonalNotes.map((n) => n.fret)
      : positions.filter((p) => selected.includes(p.index)).flatMap((p) => [p.minFret, p.maxFret]);
    const what = diagonalNotes
      ? 'Escala diagonal (3NPS)'
      : scope === 'neck'
        ? `Todo el mástil · ${positions.length} posiciones`
        : describeSelection(selected);
    return `${what} · trastes ${Math.min(...frets)}–${Math.max(...frets)}`;
  }, [scope, diagonalNotes, positions, selected]);

  const maxFret = Math.max(
    state.neckFrets,
    ...positions.filter((p) => selected.includes(p.index)).flatMap((p) => p.notes.map((n) => n.fret))
  );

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

  /** Acordes que se alternan en el acompañamiento de las relativas enlazadas (`Am7 / C`). */
  const relativeChords = useMemo(() => {
    if (!usesRelatives) return null;
    return relatives
      .map((c) => {
        const quality = findQuality(c.scale.droneQualityId);
        return quality ? chordSymbol(c.root, quality) : c.label;
      })
      .join(' / ');
  }, [usesRelatives, relatives]);

  // Tónica de partida en el título (Spec 029 §2.3), solo si el ejercicio de verdad empieza ahí.
  const startRoot = state.fromRoot ? positions[selected[0]! - 1]?.startRoot : undefined;
  const startText = startRoot ? ` (desde ${formatStartRoot(startRoot, tuningDef.notes.length)})` : '';
  const selectionText = isMulti
    ? `${POSITION_JOIN_LABELS[join]} · ${scope === 'neck' ? `Todo el mástil (${positions.length} pos.)` : describeSelection(selected)}`
    : `Pos. ${selected[0]}${startText}`;
  const subtitle = useDiagonal
    ? `Escala diagonal (3NPS) · ${tuningDef.name}`
    : `${FINGERING_SYSTEM_LABELS[system]} · ${selectionText} · ${tuningDef.name}`;

  // El ejercicio tal como se va a practicar: de acá salen también las notas y la duración que se muestran.
  const exercise = useMemo(
    () =>
      generateScaleExercise({
        title: `${scaleDef.name} en ${formatPitchName(rootPitch)}`,
        subtitle,
        bpm: state.bpm,
        tuning: tuningDef.notes,
        instrumentFamily: tuningDef.instrument.startsWith('bass') ? 'bass' : 'guitar',
        root: rootPitch,
        scale: scaleDef,
        system,
        position: selected[0]!,
        ...(isMulti ? { join, positions: selected } : {}),
        maxFret: state.neckFrets,
        stringIndex: state.stringIndex,
        sweepStrings,
        pattern: state.pattern,
        rhythm: state.rhythm,
        articulation: state.articulation,
        drumStyle: state.drumStyle,
        backing: state.backing,
        modalDrone: state.backing !== 'none',
        fromRoot: state.fromRoot,
        repeatTurn: state.repeatTurn,
        origin: { kind: 'studio', sourceName: 'Gimnasio de Escalas' },
      }),
    [subtitle, tuningDef, rootPitch, scaleDef, system, selected, isMulti, join, sweepStrings, state]
  );
  const length = useMemo(() => exerciseLength(exercise), [exercise]);

  const buildCurrentDoc = () => ({
    ...exercise,
    id: `gym-${scaleDef.id}-${formatPitchName(rootPitch)}-${state.system}-${Date.now().toString(36)}`,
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
    canJoin,
    scope,
    selected,
    joins,
    join,
    relatives,
    usesRelatives,
    relativeChords,
    usesPattern,
    diagonalNotes,
    selectionSummary,
    exercise,
    length,
    maxFret,
    chordPcs,
    progressionChords,
    buildCurrentDoc,
  };
}
