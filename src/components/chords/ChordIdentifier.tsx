// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReferenceToneEngine, loadConfiguredA4Hz, voiceForInstrument } from '../../audio/reference-tone';
import {
  loadPracticePreferences,
  savePracticePreferences,
} from '../../audio/tab-audio-engine';
import { formatOmittedDegrees } from '../../core/music/chords';
import { identifyChord, type ChordReading } from '../../core/music/chord-identify';
import {
  defaultSharpPitchName,
  formatPitchName,
  mod12,
  spokenPitchName,
  spellMidi,
} from '../../core/music/spelling';
import {
  defaultFretCount,
  findTuning,
  resolveTuningSelection,
  tuningMidis,
  type InstrumentId,
  type TuningDefinition,
} from '../../core/music/tunings';
import { voicingTab } from '../../core/music/voicings';
import { getCurrentCustomTunings, useCustomTunings } from '../../shell/useCustomTunings';
import { TuningPicker } from '../TuningPicker';
import { ChordNameTooltip } from '../ChordNameTooltip';
import { KEY_FINDER_MAX_CHORDS } from '../../core/music/key-finder';
import { routeToHash } from '../../navigation/routes';
import { appendKeyFinderChord, loadKeyFinderChords } from './key-finder-storage';
import { FRETBOARD_FRETS, Fretboard, type FretboardNoteInfo } from './Fretboard';

const STORAGE_IDENTIFY_KEY = 'afinador_chords_identify';
const STORAGE_IDENTIFY_HINT_KEY = 'afinador_chords_identify_hint';
const MAX_ALTERNATIVES = 3;

function loadTuningId(customTunings: readonly TuningDefinition[]): string {
  try {
    const raw = localStorage.getItem(STORAGE_IDENTIFY_KEY);
    const parsed = raw ? (JSON.parse(raw) as { tuningId?: unknown }) : null;
    const id = typeof parsed?.tuningId === 'string' ? parsed.tuningId : null;
    const instrument = id
      ? findTuning(id, customTunings)?.instrument ?? id.split('-')[0]
      : null;
    return resolveTuningSelection(instrument, id, customTunings).tuning.id;
  } catch {
    return resolveTuningSelection(null, null, customTunings).tuning.id;
  }
}

function hasSeenIdentifyHint(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_IDENTIFY_HINT_KEY));
  } catch {
    return false;
  }
}

function markIdentifyHintSeen(): void {
  try {
    localStorage.setItem(STORAGE_IDENTIFY_HINT_KEY, '1');
  } catch {
    // Ignorar si el almacenamiento está restringido
  }
}

interface ChordIdentifierProps {
  onOpenInDictionary: (reading: ChordReading, tuningId: string) => void;
}

/** Identificador de acordes desde el mástil horizontal (Specs 005, 018 y 019). */
export function ChordIdentifier({ onOpenInDictionary }: ChordIdentifierProps) {
  const { customTunings } = useCustomTunings();
  const [tuningId, setTuningId] = useState(() => loadTuningId(getCurrentCustomTunings()));
  const [fullNeck, setFullNeck] = useState(false);
  const [leftHanded, setLeftHanded] = useState(() => loadPracticePreferences().leftHanded);
  const [showHint, setShowHint] = useState(() => !hasSeenIdentifyHint());
  const [keyStatus, setKeyStatus] = useState<{ symbol: string; text: string } | null>(null);

  const { instrument, tuning } = useMemo(() => {
    const known = findTuning(tuningId, customTunings);
    return resolveTuningSelection(
      known?.instrument ?? tuningId.split('-')[0],
      tuningId,
      customTunings
    );
  }, [tuningId, customTunings]);
  const midis = useMemo(() => tuningMidis(tuning), [tuning]);
  const maxFret = fullNeck ? defaultFretCount(tuning.instrument) : FRETBOARD_FRETS;
  const tuningKey = midis.join(',');
  const [selectionState, setSelectionState] = useState<{
    key: string;
    frets: (number | null)[];
  }>(() => ({ key: tuningKey, frets: midis.map(() => null) }));
  const selection = useMemo(
    () => (selectionState.key === tuningKey ? selectionState.frets : midis.map(() => null)),
    [selectionState, tuningKey, midis]
  );
  const toneEngineRef = useRef<ReferenceToneEngine | null>(null);

  useEffect(() => {
    const engine = new ReferenceToneEngine(undefined, { voice: 'guitar' });
    toneEngineRef.current = engine;
    return () => {
      engine.dispose();
      toneEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    markIdentifyHintSeen();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_IDENTIFY_KEY, JSON.stringify({ tuningId }));
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
  }, [tuningId]);

  const updateSelection = useCallback(
    (updater: (prev: (number | null)[]) => (number | null)[]) => {
      setSelectionState((prev) => {
        const base = prev.key === tuningKey ? prev.frets : midis.map(() => null);
        return { key: tuningKey, frets: updater(base) };
      });
    },
    [tuningKey, midis]
  );

  const sounding = useMemo(
    () =>
      selection.flatMap((f, i) => (f === null ? [] : [midis[i]! + f])),
    [selection, midis]
  );
  const result = useMemo(() => identifyChord(sounding), [sounding]);
  const best = result.kind === 'chord' ? result.readings[0]! : null;

  const toggle = useCallback(
    (stringIndex: number, fret: number) => {
      updateSelection((prev) =>
        prev.map((f, i) => (i === stringIndex ? (f === fret ? null : fret) : f))
      );
    },
    [updateSelection]
  );

  const cycleStringState = useCallback(
    (stringIndex: number) => {
      setShowHint(false);
      updateSelection((prev) =>
        prev.map((f, i) => {
          if (i !== stringIndex) return f;
          return f === null ? 0 : null;
        })
      );
    },
    [updateSelection]
  );

  const toggleFullNeck = useCallback(() => {
    const next = !fullNeck;
    setFullNeck(next);
    if (!next) {
      updateSelection((sel) => sel.map((f) => (f !== null && f > FRETBOARD_FRETS ? null : f)));
    }
  }, [fullNeck, updateSelection]);

  const toggleLeftHanded = useCallback(() => {
    setLeftHanded((prev) => {
      const next = !prev;
      const currentPrefs = loadPracticePreferences();
      savePracticePreferences({ ...currentPrefs, leftHanded: next });
      return next;
    });
  }, []);

  const noteInfo = useCallback(
    (stringIndex: number, fret: number): FretboardNoteInfo => {
      const midi = midis[stringIndex]! + fret;
      const pc = mod12(midi);
      const readingPitch = best?.nameByPc.get(pc);
      const fallbackPitch =
        fret === 0 ? tuning.notes[stringIndex]! : defaultSharpPitchName(midi);
      const pitch = readingPitch ?? fallbackPitch;
      const spelled = spellMidi(midi, pitch);
      const degree = best?.degreeByPc.get(pc) ?? null;
      return {
        shortName: formatPitchName(spelled),
        noteName: formatPitchName(pitch),
        spokenName: spokenPitchName(pitch),
        degree,
        isRoot: degree === '1',
      };
    },
    [midis, best, tuning]
  );

  return (
    <div className="identify-layout">
      <section className="identify-result" aria-live="polite">
        <div className="target-summary-header">
          <span className="calibration-label">RESULTADO</span>
          <span className="voicing-tab">{voicingTab(selection)}</span>
        </div>

        {result.kind === 'empty' && (
          <p className="idle-hint">
            Tocá los trastes en el mástil horizontal (una nota por cuerda). Para marcar una cuerda
            al aire o silenciarla, usá su botón ○ / × junto a la cejuela.
          </p>
        )}

        {result.kind === 'single' && (
          <p className="idle-hint">
            Una sola nota: <strong>{formatPitchName(result.note)}</strong>. Marcá al menos dos.
          </p>
        )}

        {result.kind === 'interval' && (
          <div className="chord-info-card">
            <span className="chord-name">Intervalo</span>
            <span className="chord-symbol">{result.interval.name}</span>
            <span className="chord-alt">
              {formatPitchName(result.interval.lower)} – {formatPitchName(result.interval.upper)}
            </span>
          </div>
        )}

        {result.kind === 'unknown' && (
          <div className="chord-info-card">
            <span className="chord-name">No forma un acorde del catálogo</span>
            <span className="chord-alt">
              Notas: {result.notes.map(formatPitchName).join(' ')} · Intervalos desde el bajo:{' '}
              {result.intervalsFromBass.join(', ')}
            </span>
          </div>
        )}

        {best && result.kind === 'chord' && (
          <>
            <div className="chord-info-card">
              <ChordNameTooltip
                symbol={best.symbol}
                inversion={best.inversion}
                fullName={best.nameEs}
                spokenName={best.spokenNameEs}
                symbolClassName="chord-symbol"
              />
              <dl className="chord-facts">
                <div>
                  <dt>Notas</dt>
                  <dd>{[...best.nameByPc.values()].map(formatPitchName).join(' ')}</dd>
                </div>
                <div>
                  <dt>Grados</dt>
                  <dd>{[...best.degreeByPc.values()].join(' ')}</dd>
                </div>
              </dl>
              {best.omittedDegrees.length > 0 && (
                <span className="chord-alt">
                  {formatOmittedDegrees(best.omittedDegrees, 'long')}
                </span>
              )}
              {best.enharmonicRoot && (
                <span className="chord-alt">
                  También se escribe con raíz {formatPitchName(best.enharmonicRoot)}.
                </span>
              )}
              <div className="identify-card-actions">
                <button
                  type="button"
                  className="chip-btn identify-open-btn"
                  onClick={() => onOpenInDictionary(best, tuning.id)}
                >
                  Ver {best.symbol} en el diccionario
                </button>
                <button
                  type="button"
                  className="chip-btn identify-open-btn"
                  onClick={() => {
                    const added = appendKeyFinderChord(best.symbol);
                    setKeyStatus({
                      symbol: best.symbol,
                      text: added
                        ? `${best.symbol} agregado a la lista de Tonalidad (${loadKeyFinderChords().length} de ${KEY_FINDER_MAX_CHORDS}).`
                        : `La lista de Tonalidad ya tiene ${KEY_FINDER_MAX_CHORDS} acordes.`,
                    });
                  }}
                >
                  Agregar a la lista
                </button>
              </div>
              {keyStatus?.symbol === best.symbol && (
                <span className="chord-alt identify-key-status">
                  {keyStatus.text}{' '}
                  <a href={routeToHash({ section: 'chords', tab: 'key' })}>Ver la pestaña Tonalidad</a>
                </span>
              )}
            </div>

            {result.readings.length > 1 && (
              <div className="identify-alternatives">
                <span className="calibration-label">OTRAS LECTURAS VÁLIDAS</span>
                <ul>
                  {result.readings.slice(1, 1 + MAX_ALTERNATIVES).map((r) => (
                    <li key={r.symbol}>
                      <ChordNameTooltip
                        symbol={r.symbol}
                        inversion={r.inversion}
                        fullName={r.nameEs}
                        spokenName={r.spokenNameEs}
                        symbolClassName="chord-tip-strong"
                      />
                      {r.omittedDegrees.length > 0
                        ? ` (${formatOmittedDegrees(r.omittedDegrees, 'short')})`
                        : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <div className="identify-actions">
          <button
            type="button"
            className="chip-btn identify-play-btn"
            onClick={() => {
              void toneEngineRef.current?.playChord(sounding, loadConfiguredA4Hz(), {
                strumMs: 30,
                yieldToTuner: true,
                voice: voiceForInstrument(instrument),
              });
            }}
            disabled={sounding.length === 0}
          >
            ▶ Escuchar
          </button>
          <button
            type="button"
            className="step-btn identify-clear-btn"
            onClick={() => updateSelection(() => midis.map(() => null))}
            disabled={sounding.length === 0}
          >
            Limpiar
          </button>
        </div>
      </section>

      <section className="identify-board target-card" aria-label="Mástil interactivo">
        <TuningPicker
          instrumentId={instrument as InstrumentId}
          tuningId={tuning.id}
          onChange={(_inst, id) => setTuningId(id)}
        />
        <div className="identify-neck-toolbar">
          <button
            type="button"
            className={fullNeck ? 'chip-btn is-active' : 'chip-btn'}
            aria-pressed={fullNeck}
            onClick={toggleFullNeck}
          >
            Ver mástil completo
          </button>
          <button
            type="button"
            className={leftHanded ? 'chip-btn is-active' : 'chip-btn'}
            aria-pressed={leftHanded}
            onClick={toggleLeftHanded}
          >
            Zurdo
          </button>
        </div>
        {showHint && (
          <div className={`identify-open-hint ${leftHanded ? 'is-left-handed' : ''}`}>
            <span>Tocá ○ para la cuerda al aire o × para silenciarla</span>
            <button
              type="button"
              className="identify-hint-close"
              aria-label="Cerrar ayuda"
              onClick={() => setShowHint(false)}
            >
              ×
            </button>
          </div>
        )}
        <Fretboard
          tuning={tuning}
          selection={selection}
          maxFret={maxFret}
          stringOrder="high-top"
          leftHanded={leftHanded}
          onToggle={toggle}
          onCycleStringState={cycleStringState}
          noteInfo={noteInfo}
        />
        <span className="tuning-changes desktop-shortcut-hint">
          En escritorio, movete por el mástil con ↑ ↓ ← → y marcá con Espacio o Enter.
        </span>
      </section>
    </div>
  );
}
