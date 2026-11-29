// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useState } from 'react';
import {
  loadPracticePreferences,
  savePracticePreferences,
} from '../../audio/tab-audio-engine';
import {
  DICTIONARY_ROOTS,
  chordPitchClasses,
  findQuality,
} from '../../core/music/chords';
import {
  SCALES_CATALOG,
  SCALE_CATEGORY_LABELS,
  SCALE_CATEGORY_ORDER,
  findScale,
  spellScale,
  type ScaleCategory,
  type ScaleDefinition,
} from '../../core/music/scales';
import {
  defaultSharpPitchName,
  formatPitchName,
  mod12,
  pitchClassOf,
  spelledToMidi,
  totalAccidentals,
  type PitchName,
} from '../../core/music/spelling';
import {
  NECK_FRET_OPTIONS,
  defaultFretCount,
  findTuning,
  isNeckFretCount,
  resolveTuningSelection,
  stringLabel,
  type InstrumentId,
  type NeckFretCount,
} from '../../core/music/tunings';
import { type ScoreDocument } from '../../core/tabs/model';
import {
  buildFretboardScaleMap,
  FINGERING_SYSTEM_LABELS,
  isFingeringSystemAvailable,
  listScalePositions,
  migrateLegacyPosition,
  type FingeringSystem,
} from '../../core/tabs/scale-fingering';
import {
  DRUM_BACKING_LABELS,
  MELODIC_PATTERN_LABELS,
  SCALE_ARTICULATION_LABELS,
  SCALE_RHYTHM_LABELS,
  buildDiagonal3npsSequence,
  buildNeckTourSequence,
  generateScaleExercise,
  type DrumBackingStyle,
  type MelodicPatternId,
  type ScaleArticulation,
  type ScaleRhythmFigure,
} from '../../core/tabs/scale-generator';
import { TuningPicker } from '../TuningPicker';
import { ScaleNeckMap, type NeckLabelMode } from './ScaleNeckMap';

const STORAGE_SCALE_GYM_KEY = 'endurend_scale_gym';

interface ScaleGymState {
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
  modalDrone: boolean;
  fromRoot: boolean;
  bpm: number;
  labelMode: 'degree' | 'note' | 'interval';
  verticalNeck: boolean;
}

const DEFAULT_GYM_STATE: ScaleGymState = {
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
  modalDrone: true,
  fromRoot: true,
  bpm: 100,
  labelMode: 'degree',
  verticalNeck: false,
};

const ROOTS_BY_PC = Array.from({ length: 12 }, (_, pc) => {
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
function preferredRootForScale(rootPc: number, scale: ScaleDefinition): PitchName {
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

function loadInitialGymState(): ScaleGymState {
  try {
    const raw = localStorage.getItem(STORAGE_SCALE_GYM_KEY);
    if (!raw) return DEFAULT_GYM_STATE;
    const parsed = JSON.parse(raw) as Partial<ScaleGymState>;
    const resolved = resolveTuningSelection(parsed.instrument, parsed.tuningId);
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

interface ScaleGymProps {
  onPracticeDocument: (doc: ScoreDocument) => void;
  onSaveDocument: (doc: ScoreDocument) => Promise<void>;
  onEditDocument?: (doc: ScoreDocument) => void;
}

export function ScaleGym({ onPracticeDocument, onSaveDocument, onEditDocument }: ScaleGymProps) {
  const [state, setState] = useState<ScaleGymState>(loadInitialGymState);
  const [leftHanded, setLeftHanded] = useState<boolean>(() => loadPracticePreferences().leftHanded);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCALE_GYM_KEY, JSON.stringify(state));
    } catch {
      // Ignorar si almacenamiento restringido
    }
  }, [state]);

  const tuningDef = findTuning(state.tuningId) ?? resolveTuningSelection(state.instrument, state.tuningId).tuning;
  const scaleDef = findScale(state.scaleId) ?? SCALES_CATALOG[0]!;
  // Entre los nombres enarmónicos de la tónica (A♯ / B♭), el que escribe la escala con menos
  // alteraciones: Si♭ mayor (2 ♭) y no La♯ mayor (con dobles sostenidos); Do♯ menor y no Re♭ menor.
  const rootPitch = useMemo(
    () => preferredRootForScale(state.rootPc, scaleDef),
    [state.rootPc, scaleDef]
  );
  const spelledNotes = useMemo(() => spellScale(rootPitch, scaleDef), [rootPitch, scaleDef]);

  // Opciones que dependen de la escala y la afinación: sistema disponible, cuerdas del sweep y
  // posiciones reales a lo largo de todo el mástil (se recorta la guardada si ya no existe).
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
    .map((i) => scaleDef.degreeLabels[i])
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

  // El diagrama muestra siempre el mástil entero desde el traste 0 hasta el último configurado.
  const maxFret = Math.max(state.neckFrets, ...activeSequence.map((n) => n.fret));

  const fullMap = useMemo(
    () => buildFretboardScaleMap(tuningDef.notes, rootPitch, scaleDef, maxFret),
    [tuningDef, rootPitch, scaleDef, maxFret]
  );

  const chordPcs = useMemo(() => {
    const q = findQuality(scaleDef.droneQualityId);
    return q ? new Set(chordPitchClasses(rootPitch, q)) : new Set<number>();
  }, [scaleDef, rootPitch]);

  const handleToggleLeftHanded = (next: boolean) => {
    setLeftHanded(next);
    const currentPrefs = loadPracticePreferences();
    savePracticePreferences({ ...currentPrefs, leftHanded: next });
  };

  const buildCurrentDoc = () =>
    generateScaleExercise({
      id: `gym-${scaleDef.id}-${formatPitchName(rootPitch)}-${state.system}-${Date.now().toString(36)}`,
      title: `${scaleDef.name} en ${formatPitchName(rootPitch)}`,
      subtitle: useDiagonal
        ? `Escala diagonal (3NPS) · ${tuningDef.name}`
        : isNeckTour
          ? `${FINGERING_SYSTEM_LABELS[system]} · Recorrido (${positions.length} pos.) · ${tuningDef.name}`
          : `${FINGERING_SYSTEM_LABELS[system]} · Pos. ${position} · ${tuningDef.name}`,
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
      modalDrone: state.modalDrone,
      fromRoot: state.fromRoot,
      origin: { kind: 'studio', sourceName: 'Gimnasio de Escalas' },
    });

  const handleSave = async () => {
    const doc = buildCurrentDoc();
    await onSaveDocument(doc);
    setStatusMsg(`«${doc.title}» guardado en Mi Biblioteca.`);
  };

  return (
    <div className="gym-layout">
      <div className="panel-card gym-controls">
        <div className="target-header">
          <span className="calibration-label">GIMNASIO DE ESCALAS Y ARPEGIOS</span>
          <span className="tuning-changes">Generador determinístico (PPQ = 960)</span>
        </div>

        <label className="gym-field">
          <span>Categoría</span>
          <select
            className="target-select"
            value={state.category}
            onChange={(e) => {
              const category = e.target.value as ScaleCategory;
              const first = SCALES_CATALOG.find((s) => s.category === category);
              setState((prev) => ({
                ...prev,
                category,
                scaleId: first ? first.id : prev.scaleId,
              }));
            }}
          >
            {SCALE_CATEGORY_ORDER.map((cat) => (
              <option key={cat} value={cat}>
                {SCALE_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </label>

        <div className="gym-row-2">
          <label className="gym-field">
            <span>Escala / Arpegio</span>
            <select
              className="target-select"
              value={state.scaleId}
              onChange={(e) => setState((prev) => ({ ...prev, scaleId: e.target.value }))}
            >
              {SCALES_CATALOG.filter((s) => s.category === state.category).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="gym-field">
            <span>Tonalidad</span>
            <select
              className="target-select"
              value={state.rootPc}
              onChange={(e) => setState((prev) => ({ ...prev, rootPc: Number(e.target.value) }))}
            >
              {ROOTS_BY_PC.map((r) => (
                <option key={r.pc} value={r.pc}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <TuningPicker
          instrumentId={state.instrument}
          tuningId={state.tuningId}
          onChange={(instrument, tuningId) =>
            setState((prev) => ({
              ...prev,
              instrument,
              tuningId,
              stringIndex: 0,
              neckFrets: instrument !== prev.instrument ? defaultFretCount(instrument) : prev.neckFrets,
            }))
          }
        />

        <div className="gym-row-2">
          <label className="gym-field">
            <span>Digitación</span>
            <select
              className="target-select"
              value={system}
              onChange={(e) =>
                setState((prev) => ({ ...prev, system: e.target.value as FingeringSystem }))
              }
            >
              {(Object.keys(FINGERING_SYSTEM_LABELS) as FingeringSystem[])
                .filter((sys) => isFingeringSystemAvailable(sys, scaleDef))
                .map((sys) => (
                  <option key={sys} value={sys}>
                    {FINGERING_SYSTEM_LABELS[sys]}
                  </option>
                ))}
            </select>
          </label>

          <label className="gym-field">
            <span>Trastes</span>
            <select
              className="target-select"
              value={state.neckFrets}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  neckFrets: Number(e.target.value) as NeckFretCount,
                }))
              }
            >
              {NECK_FRET_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} trastes
                </option>
              ))}
            </select>
          </label>
        </div>

        {system === 'single-string' ? (
          <label className="gym-field">
            <span>Cuerda</span>
            <select
              className="target-select"
              value={state.stringIndex}
              onChange={(e) =>
                setState((prev) => ({ ...prev, stringIndex: Number(e.target.value) }))
              }
            >
              {tuningDef.notes.map((_, idx) => (
                <option key={idx} value={idx}>
                  {stringLabel(tuningDef, idx)} cuerda
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="gym-field">
            <span>Posición</span>
            <select
              className="target-select"
              value={position}
              onChange={(e) =>
                setState((prev) => ({ ...prev, position: Number(e.target.value) }))
              }
            >
              {positions.map((pos) => (
                <option key={pos.index} value={pos.index}>
                  {pos.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {system === 'sweep' && (
          <div className="gym-row-2">
            <label className="gym-field">
              <span>Cuerdas del sweep</span>
              <select
                className="target-select"
                value={sweepStrings}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    sweepStrings: Number(e.target.value) as 3 | 4 | 5,
                  }))
                }
              >
                {sweepStringOptions.map((n) => (
                  <option key={n} value={n}>
                    {n} cuerdas
                  </option>
                ))}
              </select>
            </label>
            <p className="tuning-changes gym-hint">
              {scaleDef.isArpeggio
                ? 'Cada posición es una inversión del arpegio, de la más grave a la más aguda del mástil.'
                : `Se barre el arpegio de la escala (${sweepChordLabels}). Cada posición es una inversión.`}
            </p>
          </div>
        )}

        <div className="gym-row-2">
          <label className="gym-field">
            <span>Patrón melódico</span>
            <select
              className="target-select"
              value={state.pattern}
              onChange={(e) =>
                setState((prev) => ({ ...prev, pattern: e.target.value as MelodicPatternId }))
              }
            >
              {(Object.keys(MELODIC_PATTERN_LABELS) as MelodicPatternId[]).map((pat) => (
                <option key={pat} value={pat}>
                  {MELODIC_PATTERN_LABELS[pat]}
                </option>
              ))}
            </select>
          </label>

          <label className="gym-field">
            <span>Figura rítmica</span>
            <select
              className="target-select"
              value={state.rhythm}
              onChange={(e) =>
                setState((prev) => ({ ...prev, rhythm: e.target.value as ScaleRhythmFigure }))
              }
            >
              {(Object.keys(SCALE_RHYTHM_LABELS) as ScaleRhythmFigure[]).map((fig) => (
                <option key={fig} value={fig}>
                  {SCALE_RHYTHM_LABELS[fig]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {isNeckTour && canDiagonal && (
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={state.diagonal3nps}
              onChange={(e) =>
                setState((prev) => ({ ...prev, diagonal3nps: e.target.checked }))
              }
            />
            <span>Escala diagonal (3NPS) · una sola pasada cambiando en cada cuerda</span>
          </label>
        )}

        <div className="gym-row-2">
          <label className="gym-field">
            <span>Articulación</span>
            <select
              className="target-select"
              value={state.articulation}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  articulation: e.target.value as ScaleArticulation,
                }))
              }
            >
              {(Object.keys(SCALE_ARTICULATION_LABELS) as ScaleArticulation[]).map((art) => (
                <option key={art} value={art}>
                  {SCALE_ARTICULATION_LABELS[art]}
                </option>
              ))}
            </select>
          </label>

          <label className="gym-field">
            <span>Tempo ({state.bpm} BPM)</span>
            <input
              type="range"
              min={40}
              max={240}
              step={5}
              value={state.bpm}
              onChange={(e) => setState((prev) => ({ ...prev, bpm: Number(e.target.value) }))}
            />
          </label>
        </div>

        <div className="gym-row-2">
          <label className="gym-field">
            <span>Batería</span>
            <select
              className="target-select"
              value={state.drumStyle}
              onChange={(e) =>
                setState((prev) => ({ ...prev, drumStyle: e.target.value as DrumBackingStyle }))
              }
            >
              {(Object.keys(DRUM_BACKING_LABELS) as DrumBackingStyle[]).map((ds) => (
                <option key={ds} value={ds}>
                  {DRUM_BACKING_LABELS[ds]}
                </option>
              ))}
            </select>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={state.modalDrone}
              onChange={(e) => setState((prev) => ({ ...prev, modalDrone: e.target.checked }))}
            />
            <span>Acorde pedal / bajo modal</span>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={system === 'sweep' ? false : state.fromRoot}
              disabled={system === 'sweep'}
              onChange={(e) => setState((prev) => ({ ...prev, fromRoot: e.target.checked }))}
            />
            <span>
              Empezar y terminar en la tónica
              {system === 'sweep' ? ' (en sweep manda la inversión elegida)' : ''}
            </span>
          </label>
        </div>

        <div className="gym-actions">
          <button
            type="button"
            className="chip-btn is-active"
            onClick={() => onPracticeDocument(buildCurrentDoc())}
          >
            Practicar ahora
          </button>
          <button type="button" className="chip-btn" onClick={() => void handleSave()}>
            Guardar en Mi Biblioteca
          </button>
          {onEditDocument && (
            <button
              type="button"
              className="chip-btn"
              onClick={() => onEditDocument(buildCurrentDoc())}
            >
              Abrir en Editor
            </button>
          )}
        </div>

        {statusMsg && (
          <p className="info-banner tabs-subroute-note" role="status">
            {statusMsg}
          </p>
        )}
      </div>

      <div className="panel-card gym-preview">
        <div className="chord-info-card">
          <div className="gym-theory-head">
            <strong className="chord-name">
              {scaleDef.name} en {formatPitchName(rootPitch)}
            </strong>
            <span className="chord-alt">{scaleDef.description}</span>
          </div>
          <dl className="chord-facts">
            <div>
              <dt>Fórmula de grados</dt>
              <dd>{scaleDef.degreeLabels.join('  ')}</dd>
            </div>
            <div>
              <dt>Notas escritas</dt>
              <dd>{spelledNotes.map(formatPitchName).join('  ')}</dd>
            </div>
          </dl>
          {scaleDef.characteristicDegrees.length > 0 && (
            <p className="chord-alt">
              Nota(s) característica(s): <strong>{scaleDef.characteristicDegrees.join(', ')}</strong>
            </p>
          )}
        </div>

        <div className="gym-legend">
          <span className="legend-pill is-root">1 Tónica</span>
          <span className="legend-pill is-chord">Acorde base</span>
          <span className="legend-pill is-char">Característica modal</span>
          <span className="legend-pill is-scale">Posición elegida (opaco = mástil)</span>
        </div>

        <ScaleNeckMap
          tuning={tuningDef.notes}
          maxFret={maxFret}
          fullMap={fullMap}
          positions={positions}
          activePosition={position}
          chordPcs={chordPcs}
          scaleName={scaleDef.name}
          rootLabel={formatPitchName(rootPitch)}
          labelMode={state.labelMode}
          leftHanded={leftHanded}
          verticalNeck={state.verticalNeck}
          highlightNotes={useDiagonal ? diagonalSequence : undefined}
          highlightSummary={highlightSummary}
          onSelectPosition={(nextPos) => setState((prev) => ({ ...prev, position: nextPos }))}
          onChangeLabelMode={(labelMode: NeckLabelMode) =>
            setState((prev) => ({ ...prev, labelMode }))
          }
          onToggleLeftHanded={handleToggleLeftHanded}
          onToggleVerticalNeck={(verticalNeck) =>
            setState((prev) => ({ ...prev, verticalNeck }))
          }
        />

        <p className="tuning-changes">
          Notas digitadas en la secuencia: {tourNoteCount} · Afinación:{' '}
          {tuningDef.notes.map((n) => `${n.letter}${n.accidental === -1 ? '♭' : n.accidental === 1 ? '♯' : ''}${n.octave}`).join(' ')} ({spelledToMidi(tuningDef.notes[0]!)})
        </p>
      </div>
    </div>
  );
}
