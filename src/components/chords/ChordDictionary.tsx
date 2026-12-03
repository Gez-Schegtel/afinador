// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ReferenceToneEngine, loadConfiguredA4Hz } from '../../audio/reference-tone';
import { describeVoicing } from '../../core/music/a11y-descriptions';
import {
  CHORD_GROUP_LABELS,
  CHORD_GROUP_ORDER,
  CHORD_QUALITIES,
  DICTIONARY_ROOTS,
  chordNameWithBassEs,
  chordSymbol,
  findQuality,
  findRootIndex,
  formatOmittedDegrees,
  formulaLabels,
  moreCommonEnharmonic,
  simplestSpellings,
  spellChord,
  type ChordQuality,
} from '../../core/music/chords';
import { intervalLabel, transpose, type Interval } from '../../core/music/intervals';
import {
  formatPitchName,
  latinPitchName,
  mod12,
  parsePitchName,
  pitchClassOf,
  type PitchName,
} from '../../core/music/spelling';
import { type ChordDictionaryParams } from '../../navigation/routes';
import {
  findTuning,
  standardTuningFor,
  tuningMidis,
  type InstrumentFamily,
  type InstrumentId,
  type TuningDefinition,
} from '../../core/music/tunings';
import {
  VOICING_ZONE_LABELS,
  VOICING_ZONE_ORDER,
  generateVoicings,
  movableShapeName,
  voicingTab,
  type Voicing,
  type VoicingZone,
} from '../../core/music/voicings';
import { useCustomTunings } from '../../shell/useCustomTunings';
import { TuningPicker } from '../TuningPicker';
import { ChordDiagram } from './ChordDiagram';

export type LabelMode = 'degree' | 'note';
export type BassPreset = 'root' | 'third' | 'fifth' | 'seventh';
export type DictionaryBass = BassPreset | string;

export interface DictionaryState {
  readonly tuningId: string;
  readonly rootIndex: number;
  readonly qualityId: string;
  readonly bass: DictionaryBass;
  readonly zone: VoicingZone;
  readonly labelMode: LabelMode;
}

export const DEFAULT_DICTIONARY_STATE: DictionaryState = {
  tuningId: 'guitar6-standard',
  rootIndex: 0,
  qualityId: 'maj',
  bass: 'root',
  zone: 'all',
  labelMode: 'degree',
};

const GUITAR_ONLY: readonly InstrumentFamily[] = ['guitar'];

function inversionInterval(
  quality: ChordQuality,
  preset: Exclude<BassPreset, 'root'>
): Interval | undefined {
  const targetDegree = preset === 'third' ? 3 : preset === 'fifth' ? 5 : 7;
  return quality.intervals.find((iv) => iv.degree === targetDegree);
}

function resolveBassForQuality(rawBass: unknown, quality: ChordQuality): DictionaryBass {
  if (rawBass === 'root' || rawBass === undefined || rawBass === null) return 'root';
  if (rawBass === 'third' || rawBass === 'fifth' || rawBass === 'seventh') {
    return inversionInterval(quality, rawBass) ? rawBass : 'root';
  }
  if (typeof rawBass !== 'string' || rawBass.trim().length === 0) return 'root';
  try {
    const parsed = parsePitchName(rawBass.trim());
    const pc = pitchClassOf(parsed);
    const exact = findRootIndex(parsed);
    if (exact >= 0) return formatPitchName(DICTIONARY_ROOTS[exact]!);
    const matched = DICTIONARY_ROOTS.find((r) => pitchClassOf(r) === pc);
    return matched ? formatPitchName(matched) : 'root';
  } catch {
    return 'root';
  }
}

function resolveZone(rawZone: unknown): VoicingZone {
  return typeof rawZone === 'string' && (VOICING_ZONE_ORDER as readonly string[]).includes(rawZone)
    ? (rawZone as VoicingZone)
    : DEFAULT_DICTIONARY_STATE.zone;
}

/** Valida el estado persistido: solo afinaciones de guitarra, raíz, tipo, bajo y zona existentes. */
export function resolveDictionaryState(
  raw: unknown,
  customTunings: readonly TuningDefinition[] = []
): DictionaryState {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const tuning =
    typeof obj.tuningId === 'string' ? findTuning(obj.tuningId, customTunings) : undefined;
  const rootIndex =
    typeof obj.rootIndex === 'number' &&
    Number.isInteger(obj.rootIndex) &&
    obj.rootIndex >= 0 &&
    obj.rootIndex < DICTIONARY_ROOTS.length
      ? obj.rootIndex
      : DEFAULT_DICTIONARY_STATE.rootIndex;
  const quality =
    (typeof obj.qualityId === 'string' ? findQuality(obj.qualityId) : undefined) ??
    findQuality(DEFAULT_DICTIONARY_STATE.qualityId)!;
  return {
    tuningId:
      tuning && tuning.instrument.startsWith('guitar')
        ? tuning.id
        : DEFAULT_DICTIONARY_STATE.tuningId,
    rootIndex,
    qualityId: quality.id,
    bass: resolveBassForQuality(obj.bass, quality),
    zone: resolveZone(obj.zone),
    labelMode: obj.labelMode === 'note' ? 'note' : 'degree',
  };
}

/** Aplica parámetros opcionales de la URL (`?raiz=&tipo=&bajo=&afinacion=`) sobre un estado del diccionario. */
export function applyDictionaryRouteParams(
  base: DictionaryState,
  params?: ChordDictionaryParams,
  customTunings: readonly TuningDefinition[] = []
): DictionaryState {
  if (!params) return base;
  const quality = (params.qualityId ? findQuality(params.qualityId) : undefined) ??
    findQuality(base.qualityId) ??
    CHORD_QUALITIES[0]!;
  let nextRootIndex = base.rootIndex;
  if (params.root) {
    try {
      const parsed = parsePitchName(params.root);
      const exactIdx = findRootIndex(parsed);
      if (exactIdx >= 0) {
        nextRootIndex = exactIdx;
      } else {
        const pc = pitchClassOf(parsed);
        const enharmonic =
          simplestSpellings(pc, quality)[0] ??
          DICTIONARY_ROOTS.find((r) => pitchClassOf(r) === pc);
        if (enharmonic) {
          const idx = findRootIndex(enharmonic);
          if (idx >= 0) nextRootIndex = idx;
        }
      }
    } catch {
      // Parámetro de raíz inválido: se mantiene la selección anterior
    }
  }

  const nextRoot = DICTIONARY_ROOTS[nextRootIndex] ?? DICTIONARY_ROOTS[0]!;
  const rootPc = pitchClassOf(nextRoot);
  let nextBass: DictionaryBass = 'root';
  if (params.bass) {
    try {
      const parsedBass = parsePitchName(params.bass);
      const bassPc = pitchClassOf(parsedBass);
      if (bassPc === rootPc) {
        nextBass = 'root';
      } else {
        const presetMatch = (['third', 'fifth', 'seventh'] as const).find((preset) => {
          const iv = inversionInterval(quality, preset);
          return iv ? mod12(rootPc + iv.semitones) === bassPc : false;
        });
        nextBass = presetMatch ?? formatPitchName(parsedBass);
      }
    } catch {
      nextBass = 'root';
    }
  }

  const tuning = params.tuningId ? findTuning(params.tuningId, customTunings) : undefined;
  return resolveDictionaryState(
    {
      ...base,
      rootIndex: nextRootIndex,
      qualityId: quality.id,
      bass: nextBass,
      zone: 'all',
      ...(tuning && tuning.instrument.startsWith('guitar') ? { tuningId: tuning.id } : {}),
    },
    customTunings
  );
}

function defaultCustomBassValue(root: PitchName, quality: ChordQuality): string {
  const rootPc = pitchClassOf(root);
  const presetPcs = new Set<number>([rootPc]);
  for (const preset of ['third', 'fifth', 'seventh'] as const) {
    const iv = inversionInterval(quality, preset);
    if (iv) presetPcs.add(mod12(rootPc + iv.semitones));
  }
  const secondPc = mod12(rootPc + 2);
  const second = DICTIONARY_ROOTS.find(
    (r) => pitchClassOf(r) === secondPc && !presetPcs.has(secondPc)
  );
  if (second) return formatPitchName(second);
  const fallback = DICTIONARY_ROOTS.find((r) => !presetPcs.has(pitchClassOf(r)));
  return formatPitchName(fallback ?? root);
}

interface ChordDictionaryProps {
  state: DictionaryState;
  onChange: (patch: Partial<DictionaryState>) => void;
}

/** Diccionario de acordes (Specs 003, 018 y 019). */
export function ChordDictionary({ state, onChange }: ChordDictionaryProps) {
  const { customTunings } = useCustomTunings();
  const tuning = findTuning(state.tuningId, customTunings) ?? standardTuningFor('guitar6');
  const root = DICTIONARY_ROOTS[state.rootIndex] ?? DICTIONARY_ROOTS[0]!;
  const quality = findQuality(state.qualityId) ?? CHORD_QUALITIES[0]!;

  const toneEngineRef = useRef<ReferenceToneEngine | null>(null);
  useEffect(() => {
    const engine = new ReferenceToneEngine();
    toneEngineRef.current = engine;
    return () => {
      engine.dispose();
      toneEngineRef.current = null;
    };
  }, []);

  const notes = useMemo(() => spellChord(root, quality), [root, quality]);
  const thirdIv = useMemo(() => inversionInterval(quality, 'third'), [quality]);
  const fifthIv = useMemo(() => inversionInterval(quality, 'fifth'), [quality]);
  const seventhIv = useMemo(() => inversionInterval(quality, 'seventh'), [quality]);

  const bassSpec = useMemo(() => {
    const rootPc = pitchClassOf(root);
    if (state.bass === 'third' && thirdIv) {
      const pitch = transpose(root, thirdIv);
      return {
        pitch,
        degree: thirdIv.degree,
        isAlternate: pitchClassOf(pitch) !== rootPc,
        presetKey: 'third' as const,
        customNoteValue: defaultCustomBassValue(root, quality),
      };
    }
    if (state.bass === 'fifth' && fifthIv) {
      const pitch = transpose(root, fifthIv);
      return {
        pitch,
        degree: fifthIv.degree,
        isAlternate: pitchClassOf(pitch) !== rootPc,
        presetKey: 'fifth' as const,
        customNoteValue: defaultCustomBassValue(root, quality),
      };
    }
    if (state.bass === 'seventh' && seventhIv) {
      const pitch = transpose(root, seventhIv);
      return {
        pitch,
        degree: seventhIv.degree,
        isAlternate: pitchClassOf(pitch) !== rootPc,
        presetKey: 'seventh' as const,
        customNoteValue: defaultCustomBassValue(root, quality),
      };
    }
    if (
      state.bass !== 'root' &&
      state.bass !== 'third' &&
      state.bass !== 'fifth' &&
      state.bass !== 'seventh'
    ) {
      try {
        const parsed = parsePitchName(state.bass);
        const bassPc = pitchClassOf(parsed);
        const matchIdx = quality.intervals.findIndex(
          (iv) => mod12(rootPc + iv.semitones) === bassPc
        );
        const spelledBass = matchIdx >= 0 ? notes[matchIdx]! : parsed;
        const degree = matchIdx >= 0 ? quality.intervals[matchIdx]!.degree : null;
        return {
          pitch: spelledBass,
          degree,
          isAlternate: bassPc !== rootPc,
          presetKey: 'custom' as const,
          customNoteValue: formatPitchName(parsed),
        };
      } catch {
        // Fallback a fundamental
      }
    }
    return {
      pitch: root,
      degree: 1 as number | null,
      isAlternate: false,
      presetKey: 'root' as const,
      customNoteValue: defaultCustomBassValue(root, quality),
    };
  }, [root, quality, notes, state.bass, thirdIv, fifthIv, seventhIv]);

  const enharmonic = useMemo(() => moreCommonEnharmonic(root, quality), [root, quality]);
  const midis = useMemo(() => tuningMidis(tuning), [tuning]);
  const voicings = useMemo(
    () =>
      generateVoicings(midis, root, quality, {
        bass: bassSpec.isAlternate ? bassSpec.pitch : undefined,
        zone: state.zone,
      }),
    [midis, root, quality, bassSpec.isAlternate, bassSpec.pitch, state.zone]
  );

  // Grado y nota escrita de cada clase de altura del acorde (más bajo ajeno si lo hay).
  const labelByPc = useMemo(() => {
    const map = new Map<number, { degree: string; note: string; isRoot: boolean }>();
    quality.intervals.forEach((iv, i) => {
      const pc = mod12(pitchClassOf(root) + iv.semitones);
      if (!map.has(pc)) {
        map.set(pc, {
          degree: intervalLabel(iv),
          note: formatPitchName(notes[i]!),
          isRoot: i === 0,
        });
      }
    });
    if (bassSpec.isAlternate) {
      const bassPc = pitchClassOf(bassSpec.pitch);
      if (!map.has(bassPc)) {
        map.set(bassPc, {
          degree: 'B',
          note: formatPitchName(bassSpec.pitch),
          isRoot: false,
        });
      }
    }
    return map;
  }, [quality, root, notes, bassSpec.isAlternate, bassSpec.pitch]);

  const baseSymbol = chordSymbol(root, quality);
  const symbol = bassSpec.isAlternate
    ? `${baseSymbol}/${formatPitchName(bassSpec.pitch)}`
    : baseSymbol;
  const fullNameEs = chordNameWithBassEs(root, quality, bassSpec.pitch, bassSpec.degree);
  const bassPcInChord = quality.intervals.some(
    (iv) => mod12(pitchClassOf(root) + iv.semitones) === pitchClassOf(bassSpec.pitch)
  );

  const playVoicing = useCallback((v: Voicing) => {
    const sounding = v.midis.filter((m): m is number => m !== null);
    void toneEngineRef.current?.playChord(sounding, loadConfiguredA4Hz(), {
      strumMs: 30,
      yieldToTuner: true,
    });
  }, []);

  return (
    <div className="chords-layout">
      <div className="chords-sidebar">
        <section className="target-card" aria-label="Acorde">
          <div className="target-summary-header">
            <span className="calibration-label">ACORDE</span>
          </div>
          <TuningPicker
            instrumentId={tuning.instrument as InstrumentId}
            tuningId={tuning.id}
            families={GUITAR_ONLY}
            onChange={(_instrument, tuningId) => onChange({ tuningId })}
          />
          <div className="note-octave-grid">
            <select
              className="target-select"
              value={state.rootIndex}
              onChange={(e) => onChange({ rootIndex: Number.parseInt(e.target.value, 10) })}
              aria-label="Raíz"
            >
              {DICTIONARY_ROOTS.map((r, index) => (
                <option key={formatPitchName(r)} value={index}>
                  {formatPitchName(r)} · {latinPitchName(r)}
                </option>
              ))}
            </select>
            <select
              className="target-select"
              value={quality.id}
              onChange={(e) => onChange({ qualityId: e.target.value })}
              aria-label="Tipo de acorde"
            >
              {CHORD_GROUP_ORDER.map((group) => (
                <optgroup key={group} label={CHORD_GROUP_LABELS[group]}>
                  {CHORD_QUALITIES.filter((q) => q.group === group).map((q) => (
                    <option key={q.id} value={q.id}>
                      {chordSymbol(root, q)} — {q.nameEs}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="dict-bass-row">
            <select
              className="target-select"
              value={bassSpec.presetKey}
              onChange={(e) => {
                const next = e.target.value;
                if (next === 'custom') {
                  onChange({ bass: defaultCustomBassValue(root, quality) });
                } else {
                  onChange({ bass: next });
                }
              }}
              aria-label="Bajo"
            >
              <option value="root">Bajo: Fundamental ({formatPitchName(root)})</option>
              {thirdIv && (
                <option value="third">
                  3.ª — 1ª inv. ({formatPitchName(transpose(root, thirdIv))})
                </option>
              )}
              {fifthIv && (
                <option value="fifth">
                  5.ª — 2ª inv. ({formatPitchName(transpose(root, fifthIv))})
                </option>
              )}
              {seventhIv && (
                <option value="seventh">
                  7.ª — 3ª inv. ({formatPitchName(transpose(root, seventhIv))})
                </option>
              )}
              <option value="custom">Otra nota…</option>
            </select>
            {bassSpec.presetKey === 'custom' && (
              <select
                className="target-select"
                value={bassSpec.customNoteValue}
                onChange={(e) => onChange({ bass: e.target.value })}
                aria-label="Nota del bajo"
              >
                {DICTIONARY_ROOTS.map((r) => {
                  const val = formatPitchName(r);
                  return (
                    <option key={val} value={val}>
                      /{val} · {latinPitchName(r)}
                    </option>
                  );
                })}
              </select>
            )}
          </div>
        </section>

        <section className="chord-info-card" aria-live="polite">
          <span className="chord-symbol">{symbol}</span>
          <span className="chord-name">{fullNameEs}</span>
          {quality.altSymbols.length > 0 && (
            <span className="chord-alt">
              También: {quality.altSymbols.map((s) => `${formatPitchName(root)}${s}`).join(' · ')}
            </span>
          )}
          <dl className="chord-facts">
            <div>
              <dt>Fórmula</dt>
              <dd>{formulaLabels(quality).join(' ')}</dd>
            </div>
            <div>
              <dt>Notas</dt>
              <dd>
                {notes.map(formatPitchName).join(' ')}
                {bassSpec.isAlternate && !bassPcInChord
                  ? ` · bajo ${formatPitchName(bassSpec.pitch)}`
                  : ''}
              </dd>
            </div>
          </dl>
          {enharmonic && (
            <span className="chord-enharmonic">
              Con esta raíz se escribe con más alteraciones que su equivalente enarmónico.
              Con menos alteraciones:{' '}
              <button
                type="button"
                className="link-btn"
                onClick={() =>
                  onChange({
                    rootIndex: DICTIONARY_ROOTS.findIndex(
                      (r) => r.letter === enharmonic.letter && r.accidental === enharmonic.accidental
                    ),
                  })
                }
              >
                {chordSymbol(enharmonic, quality)}
              </button>
            </span>
          )}
        </section>
      </div>

      <section className="chords-main" aria-label={`Digitaciones de ${symbol}`}>
        <div className="target-summary-header">
          <span className="calibration-label">DIGITACIONES ({voicings.length})</span>
          <div className="mode-switch" role="group" aria-label="Rótulos de los puntos">
            <button
              type="button"
              className={`mode-btn ${state.labelMode === 'degree' ? 'is-active' : ''}`}
              aria-pressed={state.labelMode === 'degree'}
              onClick={() => onChange({ labelMode: 'degree' })}
            >
              GRADOS
            </button>
            <button
              type="button"
              className={`mode-btn ${state.labelMode === 'note' ? 'is-active' : ''}`}
              aria-pressed={state.labelMode === 'note'}
              onClick={() => onChange({ labelMode: 'note' })}
            >
              NOTAS
            </button>
          </div>
        </div>

        <div className="voicing-zone-bar" role="group" aria-label="Filtro de zona del mástil">
          {VOICING_ZONE_ORDER.map((zoneId) => (
            <button
              key={zoneId}
              type="button"
              className={state.zone === zoneId ? 'chip-btn is-active' : 'chip-btn'}
              aria-pressed={state.zone === zoneId}
              onClick={() => onChange({ zone: zoneId })}
            >
              {VOICING_ZONE_LABELS[zoneId]}
            </button>
          ))}
        </div>

        {voicings.length === 0 ? (
          <p className="idle-hint">
            No hay digitaciones cómodas (≤ 4 trastes y 4 dedos) en esa zona para este acorde y bajo
            en esta afinación.
          </p>
        ) : (
          <div className="voicing-grid">
            {voicings.map((v) => {
              const tab = voicingTab(v.frets);
              const info = v.midis.map((m) => (m === null ? null : labelByPc.get(mod12(m)) ?? null));
              const shape = movableShapeName(v, midis, root);
              const diagramAria = describeVoicing(v, tuning, {
                root,
                quality,
                bass: bassSpec.isAlternate ? bassSpec.pitch : undefined,
              });
              return (
                <figure key={tab} className="voicing-card">
                  <ChordDiagram
                    frets={v.frets}
                    labels={info.map((x) =>
                      x ? (state.labelMode === 'degree' ? x.degree : x.note) : null
                    )}
                    rootStrings={info.map((x) => x?.isRoot ?? false)}
                    barre={v.barre}
                    ariaLabel={diagramAria}
                  />
                  <figcaption>
                    <span className="voicing-tab">{tab}</span>
                    <span className="voicing-position">
                      {v.position === 0 ? 'Posición abierta' : `Traste ${v.position}`}
                      {v.omittedDegrees.length > 0
                        ? ` · ${formatOmittedDegrees(v.omittedDegrees, 'short')}`
                        : ''}
                    </span>
                    {shape && <span className="voicing-shape-badge">{shape}</span>}
                    <button
                      type="button"
                      className="chip-btn voicing-play-btn"
                      aria-label={`Escuchar ${symbol}, cifrado ${tab}`}
                      onClick={() => playVoicing(v)}
                    >
                      ▶ Escuchar
                    </button>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
