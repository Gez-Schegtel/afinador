// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import { ReferenceToneEngine, loadConfiguredA4Hz } from '../../../audio/reference-tone';
import { chordNameEs } from '../../../core/music/chords';
import {
  chordStrumMidis,
  compatibleChords,
  harmonizeScale,
  relativeScales,
  type HarmonicFunction,
} from '../../../core/music/harmony';
import { findScale, type ScaleCategory, type ScaleDefinition } from '../../../core/music/scales';
import { formatPitchName, spokenPitchName, type PitchName } from '../../../core/music/spelling';
import { ChordNameTooltip } from '../../ChordNameTooltip';
import { routeToHash, type ChordDictionaryParams } from '../../../navigation/routes';

interface SelectedHarmonyChord {
  readonly key: string;
  readonly symbol: string;
  readonly nameEs: string;
  readonly spokenNameEs: string;
  readonly notes: readonly PitchName[];
  /** Notas para mostrar (con la enarmonía del cifrado si difiere, Spec 033 §2.3). */
  readonly noteLabels: readonly string[];
  readonly midis: readonly number[];
  readonly dictionaryParams: ChordDictionaryParams | null;
}

const HARMONIC_FUNCTION_NAMES: Readonly<Record<HarmonicFunction, string>> = {
  T: 'Tónica',
  S: 'Subdominante',
  D: 'Dominante',
};

interface ScaleHarmonyPanelProps {
  readonly rootPitch: PitchName;
  readonly scaleDef: ScaleDefinition;
  readonly spelledNotes: readonly PitchName[];
  readonly tuningId: string;
  readonly harmonyMode: 'triads' | 'sevenths';
  readonly onChangeHarmonyMode: (mode: 'triads' | 'sevenths') => void;
  readonly onSelectRelativeScale: (
    scaleId: string,
    category: ScaleCategory | undefined,
    rootPc: number
  ) => void;
  readonly onOpenInDictionary?: (params: ChordDictionaryParams) => void;
}

/** Panel de armonía de la escala (acordes por grado o compatibles, relativas y rasgueo). */
export function ScaleHarmonyPanel({
  rootPitch,
  scaleDef,
  spelledNotes,
  tuningId,
  harmonyMode,
  onChangeHarmonyMode,
  onSelectRelativeScale,
  onOpenInDictionary,
}: ScaleHarmonyPanelProps) {
  const [selectedChordKey, setSelectedChordKey] = useState<string | null>(null);
  const [relativesOpen, setRelativesOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 900
  );
  const toneEngineRef = useRef<ReferenceToneEngine | null>(null);

  useEffect(() => {
    toneEngineRef.current = new ReferenceToneEngine(undefined, { voice: 'guitar' });
    return () => {
      toneEngineRef.current?.dispose();
      toneEngineRef.current = null;
    };
  }, []);

  const harmonyEnabled = !scaleDef.isArpeggio && scaleDef.id !== 'chromatic';
  const isHeptatonic = harmonyEnabled && scaleDef.intervals.length === 7;

  const harmonizedChords = useMemo(
    () =>
      isHeptatonic ? harmonizeScale(rootPitch, scaleDef, harmonyMode === 'triads' ? 3 : 4) : [],
    [isHeptatonic, rootPitch, scaleDef, harmonyMode]
  );

  const compatibleRows = useMemo(
    () =>
      harmonyEnabled && !isHeptatonic
        ? scaleDef.intervals.map((_, degIdx) => ({
            degreeIndex: degIdx,
            degreeLabel: scaleDef.displayDegreeLabels[degIdx]!,
            root: spelledNotes[degIdx]!,
            chords: compatibleChords(rootPitch, scaleDef, degIdx, 3),
          }))
        : [],
    [harmonyEnabled, isHeptatonic, scaleDef, spelledNotes, rootPitch]
  );

  const relativesInfo = useMemo(
    () => relativeScales(rootPitch, scaleDef),
    [rootPitch, scaleDef]
  );

  const selectedChord = useMemo<SelectedHarmonyChord | null>(() => {
    if (!selectedChordKey || !harmonyEnabled) return null;
    if (isHeptatonic && selectedChordKey.startsWith('deg-')) {
      const idx = Number(selectedChordKey.slice(4));
      const ch = harmonizedChords[idx];
      if (!ch) return null;
      return {
        key: selectedChordKey,
        symbol: ch.symbol,
        nameEs: ch.quality
          ? chordNameEs(ch.root, ch.quality)
          : `${formatPitchName(ch.root)} (${ch.roman})`,
        spokenNameEs: ch.quality
          ? chordNameEs(ch.root, ch.quality, spokenPitchName)
          : `${spokenPitchName(ch.root)} (${ch.roman})`,
        notes: ch.notes,
        noteLabels: ch.noteLabels,
        midis: chordStrumMidis(ch.root, ch.quality?.intervals ?? [], ch.notes),
        dictionaryParams: ch.quality
          ? {
              root: formatPitchName(ch.dictionaryRoot),
              qualityId: ch.quality.id,
              tuningId,
            }
          : null,
      };
    }
    if (!isHeptatonic && selectedChordKey.startsWith('compat-')) {
      const parts = selectedChordKey.split('-');
      const rowIdx = Number(parts[1]);
      const chordIdx = Number(parts[2]);
      const ch = compatibleRows[rowIdx]?.chords[chordIdx];
      if (!ch) return null;
      return {
        key: selectedChordKey,
        symbol: ch.symbol,
        nameEs: chordNameEs(ch.root, ch.quality),
        spokenNameEs: chordNameEs(ch.root, ch.quality, spokenPitchName),
        notes: ch.notes,
        noteLabels: ch.notes.map(formatPitchName),
        midis: chordStrumMidis(ch.root, ch.quality.intervals, ch.notes),
        dictionaryParams: {
          root: formatPitchName(ch.dictionaryRoot),
          qualityId: ch.quality.id,
          tuningId,
        },
      };
    }
    return null;
  }, [selectedChordKey, harmonyEnabled, isHeptatonic, harmonizedChords, compatibleRows, tuningId]);

  const strumChord = (midis: readonly number[]) => {
    void toneEngineRef.current?.playChord(midis, loadConfiguredA4Hz(), { strumMs: 30 });
  };

  if (!harmonyEnabled && !relativesInfo) return null;

  return (
    <div className="harmony-panel">
      {harmonyEnabled && (
        <>
          <div className="harmony-header">
            <span className="calibration-label">
              {isHeptatonic ? 'ACORDES DE LA ESCALA' : 'ACORDES COMPATIBLES'}
            </span>
            {isHeptatonic && (
              <div
                className="harmony-size-switch"
                role="group"
                aria-label="Tipo de acordes de la escala"
              >
                <button
                  type="button"
                  className={harmonyMode === 'triads' ? 'chip-btn is-active' : 'chip-btn'}
                  aria-pressed={harmonyMode === 'triads'}
                  onClick={() => onChangeHarmonyMode('triads')}
                >
                  Tríadas
                </button>
                <button
                  type="button"
                  className={harmonyMode === 'sevenths' ? 'chip-btn is-active' : 'chip-btn'}
                  aria-pressed={harmonyMode === 'sevenths'}
                  onClick={() => onChangeHarmonyMode('sevenths')}
                >
                  Cuatríadas
                </button>
              </div>
            )}
          </div>

          {isHeptatonic ? (
            // Grupo y no lista: un `listitem` no admite `aria-pressed` (axe `aria-allowed-attr`, Spec 024).
            <div className="harmony-grid" role="group" aria-label="Acordes de cada grado">
              {harmonizedChords.map((ch) => {
                const key = `deg-${ch.degreeIndex}`;
                const isSel = selectedChord?.key === key;
                return (
                  <button
                    key={ch.degreeIndex}
                    type="button"
                    data-harmony-chord={ch.degreeIndex}
                    className={isSel ? 'harmony-chord-btn is-active' : 'harmony-chord-btn'}
                    aria-pressed={isSel}
                    onClick={() => {
                      setSelectedChordKey(key);
                      strumChord(chordStrumMidis(ch.root, ch.quality?.intervals ?? [], ch.notes));
                    }}
                  >
                    <span className="harmony-deg">{ch.degreeLabel}</span>
                    <span className="harmony-roman">{ch.roman}</span>
                    <strong className="harmony-sym">{ch.symbol}</strong>
                    {ch.harmonicFunction && (
                      <span
                        className={`harmony-fn is-${ch.harmonicFunction.toLowerCase()}`}
                        title={HARMONIC_FUNCTION_NAMES[ch.harmonicFunction]}
                      >
                        {ch.harmonicFunction}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="harmony-compat-list" aria-label="Acordes compatibles por grado">
              {compatibleRows.map((row) => (
                <div key={row.degreeIndex} className="harmony-compat-row">
                  <span className="harmony-compat-deg">
                    {row.degreeLabel} · {formatPitchName(row.root)}
                  </span>
                  <div className="harmony-compat-chips">
                    {row.chords.length === 0 ? (
                      <span className="chord-alt">—</span>
                    ) : (
                      row.chords.map((ch, ci) => {
                        const key = `compat-${row.degreeIndex}-${ci}`;
                        const isSel = selectedChord?.key === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            data-harmony-chord={`${row.degreeIndex}-${ci}`}
                            className={isSel ? 'chip-btn is-active' : 'chip-btn'}
                            aria-pressed={isSel}
                            onClick={() => {
                              setSelectedChordKey(key);
                              strumChord(chordStrumMidis(ch.root, ch.quality.intervals, ch.notes));
                            }}
                          >
                            {ch.symbol}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedChord && (
            <div className="harmony-action-bar" role="region" aria-label="Detalle del acorde">
              <div className="harmony-action-info">
                <ChordNameTooltip
                  symbol={selectedChord.symbol}
                  fullName={selectedChord.nameEs}
                  spokenName={selectedChord.spokenNameEs}
                  symbolClassName="chord-tip-strong"
                />{' '}
                <span className="chord-alt">{selectedChord.noteLabels.join(' ')}</span>
              </div>
              <div className="harmony-action-btns">
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => strumChord(selectedChord.midis)}
                >
                  Escuchar
                </button>
                {selectedChord.dictionaryParams && (
                  <a
                    href={routeToHash({
                      section: 'chords',
                      tab: 'dictionary',
                      params: selectedChord.dictionaryParams,
                    })}
                    data-open-dictionary="true"
                    className="chip-btn is-active"
                    onClick={(e) => {
                      if (onOpenInDictionary) {
                        e.preventDefault();
                        onOpenInDictionary(selectedChord.dictionaryParams!);
                      }
                    }}
                  >
                    Ver en el diccionario
                  </a>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {relativesInfo && (
        <details
          className="harmony-relatives"
          open={relativesOpen}
          onToggle={(e) => setRelativesOpen(e.currentTarget.open)}
        >
          <summary className="harmony-relatives-summary">
            <span className="chord-alt">Mismas notas que…</span>{' '}
            <strong>{relativesInfo.summary}</strong>
          </summary>
          <div className="harmony-relatives-chips">
            {relativesInfo.entries.map((entry, idx) => (
              <button
                key={`${entry.scaleId}-${entry.rootPc}-${idx}`}
                type="button"
                data-relative-scale={entry.scaleId}
                className={entry.isCurrent ? 'chip-btn is-active' : 'chip-btn'}
                aria-pressed={entry.isCurrent}
                onClick={() => {
                  const targetScale = findScale(entry.scaleId);
                  setSelectedChordKey(null);
                  onSelectRelativeScale(entry.scaleId, targetScale?.category, entry.rootPc);
                }}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
