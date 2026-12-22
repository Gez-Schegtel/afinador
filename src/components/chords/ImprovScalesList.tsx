// SPDX-License-Identifier: GPL-3.0-or-later
import { forwardRef, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ReferenceToneEngine, loadConfiguredA4Hz } from '../../audio/reference-tone';
import type { ParsedChordSymbol } from '../../core/music/capo';
import {
  improvReasonText,
  scaleMidisUpDown,
  scalesForChords,
  scalesForProgression,
  type AvoidNote,
  type ChordImprovRow,
  type ImprovSuggestion,
} from '../../core/music/improv-scales';
import { keyEnharmonicNote, type KeyCandidate } from '../../core/music/key-finder';
import {
  DIMINISHED_SCALE_IDS,
  DIMINISHED_SPELLING_NOTE,
  doubleAccidentalNote,
} from '../../core/music/scales';
import { formatPitchName, pitchClassOf, type PitchName } from '../../core/music/spelling';
import type { ScaleGymParams } from '../../navigation/routes';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import { useMediaQuery } from '../../shell/useMediaQuery';
import { InfoTip } from '../InfoTip';
import { loadKeyFinderView, saveKeyFinderView, type ImprovView } from './key-finder-storage';

/** En celular se ven las 4 primeras escalas de «Toda la progresión» (Spec 040 §2.4). */
const VISIBLE_MOBILE = 4;

const STATUS_LABELS: Readonly<Record<ChordImprovRow['status'], string>> = {
  diatonic: '',
  harmonic: 'menor armónica',
  outside: 'fuera de la tonalidad',
};

interface ImprovScalesListProps {
  keyCandidate: KeyCandidate;
  chords: readonly ParsedChordSymbol[];
  onOpenInGym: (params: ScaleGymParams) => void;
}

interface ScaleActionsProps {
  scale: ImprovSuggestion;
  onOpenInGym: (params: ScaleGymParams) => void;
  onListen: (scale: ImprovSuggestion) => void;
}

function ScaleActions({ scale, onOpenInGym, onListen }: ScaleActionsProps) {
  return (
    <div className="improv-actions">
      <button
        type="button"
        className="chip-btn"
        aria-label={`Abrir ${scale.name} en el Gimnasio`}
        onClick={() => onOpenInGym({ root: formatPitchName(scale.root), scaleId: scale.scaleId })}
      >
        Abrir en el Gimnasio
      </button>
      <button
        type="button"
        className="chip-btn"
        aria-label={`Escuchar ${scale.name}`}
        onClick={() => onListen(scale)}
      >
        <span aria-hidden="true">▶ </span>Escuchar la escala
      </button>
    </div>
  );
}

/** Notas de la escala; con un acorde, resalta las suyas y subraya las que chocan. */
function ScaleNotes({
  notes,
  chordTones = [],
  avoid = [],
}: {
  notes: readonly PitchName[];
  chordTones?: readonly PitchName[];
  avoid?: readonly AvoidNote[];
}) {
  const tonePcs = new Set(chordTones.map(pitchClassOf));
  const avoidPcs = new Set(avoid.map((a) => pitchClassOf(a.note)));
  return (
    <p className="improv-notes">
      <span className="visually-hidden">Notas: </span>
      {notes.map((note, i) => {
        const pc = pitchClassOf(note);
        const isTone = tonePcs.has(pc);
        const isAvoid = avoidPcs.has(pc);
        const cls = `improv-note${isTone ? ' is-chord-tone' : ''}${isAvoid ? ' is-avoid' : ''}`;
        return (
          <span key={`${i}-${formatPitchName(note)}`} className={cls}>
            {formatPitchName(note)}
            {isTone && <span className="visually-hidden"> (del acorde)</span>}
            {isAvoid && <span className="visually-hidden"> (a evitar)</span>}
          </span>
        );
      })}
    </p>
  );
}

/**
 * Popup que explica la escritura de la escala: por qué una disminuida repite una letra (Spec 041
 * §2.2.1) o con qué nota suena cada doble alteración (Spec 043 §2.2).
 */
function SpellingTip({ scale }: { scale: ImprovSuggestion }) {
  const text = DIMINISHED_SCALE_IDS.has(scale.scaleId)
    ? DIMINISHED_SPELLING_NOTE
    : doubleAccidentalNote(scale.notes);
  if (!text) return null;
  return <InfoTip label={`Cómo se escribe ${scale.name}`} text={text} />;
}

function ProgressionScale({
  scale,
  onOpenInGym,
  onListen,
}: ScaleActionsProps) {
  return (
    <li className="improv-scale">
      <h4 className="improv-scale-title">
        {scale.name}
        {scale.forChord && <span className="improv-scale-for"> (para el {scale.forChord})</span>}
        <SpellingTip scale={scale} />
      </h4>
      <ScaleNotes notes={scale.notes} />
      <p className="improv-reason">{improvReasonText(scale.reason)}</p>
      {scale.relativeSummary && <p className="improv-relative">{scale.relativeSummary}</p>}
      {scale.avoid.length > 0 && (
        <ul className="improv-avoid" aria-label={`Notas a evitar de ${scale.name}`}>
          {scale.avoid.map((a) => (
            <li key={`${a.chord}-${formatPitchName(a.note)}`}>
              {improvReasonText({ id: 'avoid', note: a.note, chord: a.chord, against: a.against })}
            </li>
          ))}
        </ul>
      )}
      <ScaleActions scale={scale} onOpenInGym={onOpenInGym} onListen={onListen} />
    </li>
  );
}

function ChordRow({
  row,
  onOpenInGym,
  onListen,
}: {
  row: ChordImprovRow;
  onOpenInGym: (params: ScaleGymParams) => void;
  onListen: (scale: ImprovSuggestion) => void;
}) {
  const statusLabel = STATUS_LABELS[row.status];
  return (
    <li className={`improv-chord ${row.status === 'outside' ? 'is-outside' : ''}`}>
      <h4 className="improv-scale-title">
        {row.symbol}
        {row.main && <> → {row.main.name}</>}
        {statusLabel && <span className="improv-scale-for"> ({statusLabel})</span>}
        {row.main && <SpellingTip scale={row.main} />}
      </h4>
      {row.main ? (
        <>
          <ScaleNotes notes={row.main.notes} chordTones={row.chordTones} avoid={row.avoid} />
          <p className="improv-reason">{improvReasonText(row.main.reason)}</p>
          {row.avoid.length > 0 && (
            <ul className="improv-avoid" aria-label={`Notas a evitar sobre ${row.symbol}`}>
              {row.avoid.map((a) => (
                <li key={formatPitchName(a.note)}>
                  {improvReasonText({ id: 'avoid', note: a.note, chord: row.symbol, against: a.against })}
                </li>
              ))}
            </ul>
          )}
          <ScaleActions scale={row.main} onOpenInGym={onOpenInGym} onListen={onListen} />
          {row.alternatives.length > 0 && (
            <div className="improv-alternatives">
              <span className="improv-alt-label">Alternativas</span>
              <ul>
                {row.alternatives.map((alt) => (
                  <li key={`${alt.scaleId}-${formatPitchName(alt.root)}`} className="improv-alt">
                    <strong>{alt.name}</strong>
                    <SpellingTip scale={alt} />
                    <span className="improv-reason"> · {improvReasonText(alt.reason)}</span>
                    <ScaleActions scale={alt} onOpenInGym={onOpenInGym} onListen={onListen} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="improv-reason">{improvReasonText({ id: 'no-scale', chord: row.symbol })}</p>
      )}
    </li>
  );
}

/**
 * «Escalas para improvisar» de la tonalidad elegida en la pestaña «Tonalidad» (Spec 040): toda la
 * progresión o acorde por acorde; las dos a la vez cuando el ancho alcanza.
 */
export const ImprovScalesList = forwardRef<HTMLHeadingElement, ImprovScalesListProps>(
  function ImprovScalesList({ keyCandidate, chords, onOpenInGym }, headingRef) {
    const headingId = useId();
    const isDesktop = useMediaQuery('(min-width: 900px)');
    const isWide = useMediaQuery('(min-width: 1100px)');
    const [view, setView] = useState<ImprovView>(() => loadKeyFinderView());
    const [showAll, setShowAll] = useState(false);
    const [audioMessage, setAudioMessage] = useState('');
    const toneEngineRef = useRef<ReferenceToneEngine | null>(null);

    useEffect(() => {
      toneEngineRef.current = new ReferenceToneEngine(undefined, { voice: 'guitar' });
      return () => {
        toneEngineRef.current?.dispose();
        toneEngineRef.current = null;
      };
    }, []);

    const progression = useMemo(() => scalesForProgression(keyCandidate, chords), [keyCandidate, chords]);
    const rows = useMemo(() => scalesForChords(keyCandidate, chords), [keyCandidate, chords]);
    const visible = isDesktop || showAll ? progression : progression.slice(0, VISIBLE_MOBILE);
    const announcement = `Escalas para improvisar en ${keyCandidate.name}: ${progression
      .slice(0, VISIBLE_MOBILE)
      .map((s) => s.name)
      .join(', ')}`;

    const chooseView = (next: ImprovView) => {
      setView(next);
      saveKeyFinderView(next);
    };

    const listen = (scale: ImprovSuggestion) => {
      if (audioArbitrator.isActive('tuner')) {
        setAudioMessage('El afinador está escuchando: pausalo para escuchar la escala.');
        return;
      }
      setAudioMessage('');
      void toneEngineRef.current?.playSequence(
        scaleMidisUpDown(scale.root, scale.scaleId),
        loadConfiguredA4Hz()
      );
    };

    const showProgression = isWide || view === 'progression';
    const showPerChord = isWide || view === 'per-chord';

    return (
      <section className="improv-section identify-result" aria-labelledby={headingId}>
        <div className="key-card-head">
          <h3 id={headingId} ref={headingRef} className="improv-heading" tabIndex={-1}>
            Escalas para improvisar en {keyCandidate.name}
          </h3>
          {keyCandidate.enharmonic && (
            <InfoTip
              label={`Por qué ${keyCandidate.name} y no ${keyCandidate.enharmonic.alternativeName}`}
              text={keyEnharmonicNote(keyCandidate)!}
            />
          )}
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>
        {!isWide && (
          <div className="improv-view-toggle" role="group" aria-label="Vista de las escalas">
            <button
              type="button"
              className="chip-btn"
              aria-pressed={view === 'progression'}
              onClick={() => chooseView('progression')}
            >
              Toda la progresión
            </button>
            <button
              type="button"
              className="chip-btn"
              aria-pressed={view === 'per-chord'}
              onClick={() => chooseView('per-chord')}
            >
              Acorde por acorde
            </button>
          </div>
        )}
        {audioMessage && (
          <p className="improv-audio-msg" role="status">
            {audioMessage}
          </p>
        )}
        <div className={`improv-columns ${isWide ? 'is-wide' : ''}`}>
          {showProgression && (
            <div className="improv-column">
              {isWide && <span className="calibration-label">TODA LA PROGRESIÓN</span>}
              <ul className="improv-list" aria-label="Escalas para toda la progresión">
                {visible.map((s) => (
                  <ProgressionScale
                    key={`${s.family}-${s.scaleId}-${formatPitchName(s.root)}`}
                    scale={s}
                    onOpenInGym={onOpenInGym}
                    onListen={listen}
                  />
                ))}
              </ul>
              {!isDesktop && progression.length > VISIBLE_MOBILE && (
                <button
                  type="button"
                  className="step-btn key-finder-more"
                  aria-expanded={showAll}
                  onClick={() => setShowAll((v) => !v)}
                >
                  {showAll ? 'Ver menos escalas' : 'Ver más escalas'}
                </button>
              )}
            </div>
          )}
          {showPerChord && (
            <div className="improv-column">
              {isWide && <span className="calibration-label">ACORDE POR ACORDE</span>}
              <ol className="improv-list" aria-label="Escalas acorde por acorde">
                {rows.map((row, i) => (
                  <ChordRow key={`${i}-${row.symbol}`} row={row} onOpenInGym={onOpenInGym} onListen={listen} />
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>
    );
  }
);

export default ImprovScalesList;
