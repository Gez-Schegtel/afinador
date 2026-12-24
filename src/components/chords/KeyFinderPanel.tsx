// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { parseChordSymbol, type ParsedChordSymbol } from '../../core/music/capo';
import type { HarmonicFunction } from '../../core/music/harmony';
import {
  KEY_FINDER_MAX_CHORDS,
  KEY_FINDER_MIN_CHORDS,
  findKeys,
  keyEnharmonicNote,
  parseChordList,
  type ChordInKey,
  type KeyCandidate,
} from '../../core/music/key-finder';
import { formatPitchName } from '../../core/music/spelling';
import type { ScaleGymParams } from '../../navigation/routes';
import { useMediaQuery } from '../../shell/useMediaQuery';
import { InfoTip } from '../InfoTip';
import { ChordPickerBuilder } from './ChordPickerBuilder';
import { ImprovScalesList } from './ImprovScalesList';
import { loadKeyFinderChords, saveKeyFinderChords } from './key-finder-storage';

const FUNCTION_LABELS: Readonly<Record<HarmonicFunction, string>> = {
  T: 'tónica',
  S: 'subdominante',
  D: 'dominante',
};

const VISIBLE_MOBILE = 3;
const VISIBLE_DESKTOP = 5;

interface KeyFinderPanelProps {
  onOpenInGym: (params: ScaleGymParams) => void;
}

function countText(c: KeyCandidate, total: number): string {
  return c.containedCount === total
    ? `contiene los ${total} acordes`
    : `contiene ${c.containedCount} de ${total} acordes`;
}

function candidateId(c: KeyCandidate): string {
  return `${c.tonic.letter}${c.tonic.accidental}-${c.mode}`;
}

function ChordRoleItem({ chord }: { chord: ChordInKey }) {
  if (chord.status === 'outside') {
    return (
      <li className="key-role is-outside">
        <strong>{chord.symbol}</strong> = <span aria-hidden="true">✕ </span>fuera de la tonalidad
      </li>
    );
  }
  const role = chord.roman ?? `diatónico (grado ${chord.degreeLabel ?? '?'})`;
  return (
    <li className="key-role">
      <strong>{chord.symbol}</strong> = {role}
      {chord.status === 'harmonic' && (
        <span className="key-role-note">
          {chord.sameNotesAs
            ? ` (menor armónica: mismas notas que ${chord.sameNotesAs})`
            : ' (menor armónica)'}
        </span>
      )}
      {chord.harmonicFunction && (
        <span className="key-role-fn"> · {FUNCTION_LABELS[chord.harmonicFunction]}</span>
      )}
    </li>
  );
}

/** Pestaña «Tonalidad» de Acordes: tonalidades y funciones a partir de una lista (Spec 035). */
export function KeyFinderPanel({ onOpenInGym }: KeyFinderPanelProps) {
  const inputId = useId();
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const [chords, setChords] = useState<string[]>(() => loadKeyFinderChords());
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  // Tonalidad cuyas escalas para improvisar se muestran (Spec 040 §2.1); por defecto, la mejor.
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const improvHeadingRef = useRef<HTMLHeadingElement>(null);
  // Tras mover una ficha, el foco sigue al acorde movido para seguir reordenando con el teclado.
  const pendingFocusRef = useRef<{ index: number; dir: 'left' | 'right' } | null>(null);
  const chipListRef = useRef<HTMLOListElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveKeyFinderChords(chords);
    const pendingFocus = pendingFocusRef.current;
    if (!pendingFocus) return;
    pendingFocusRef.current = null;
    const items = chipListRef.current?.querySelectorAll<HTMLLIElement>('li');
    const li = items?.[pendingFocus.index];
    const wanted = li?.querySelector<HTMLButtonElement>(`[data-move="${pendingFocus.dir}"]`);
    const other = li?.querySelector<HTMLButtonElement>(
      `[data-move="${pendingFocus.dir === 'left' ? 'right' : 'left'}"]`
    );
    (wanted && !wanted.disabled ? wanted : other)?.focus();
  }, [chords]);

  const parsed = useMemo(
    () =>
      chords
        .map((c) => parseChordSymbol(c))
        .filter((c): c is ParsedChordSymbol => Boolean(c?.quality)),
    [chords]
  );
  const keys = useMemo(() => findKeys(parsed), [parsed]);
  const visibleCount = isDesktop ? VISIBLE_DESKTOP : VISIBLE_MOBILE;
  const visibleKeys = showAll ? keys : keys.slice(0, visibleCount);
  const best = keys[0];
  const selectedKey = keys.find((k) => candidateId(k) === selectedKeyId) ?? best;
  const announcement = best ? `Mejor tonalidad: ${best.name}, ${countText(best, parsed.length)}` : '';

  const addFromText = (event: FormEvent) => {
    event.preventDefault();
    const { valid, invalid } = parseChordList(text);
    const room = KEY_FINDER_MAX_CHORDS - chords.length;
    const accepted = valid.slice(0, Math.max(0, room)).map((c) => c.raw);
    const nextErrors = invalid.map((t) => `No reconozco “${t}”`);
    if (valid.length > accepted.length) {
      nextErrors.push(`La lista admite hasta ${KEY_FINDER_MAX_CHORDS} acordes.`);
    }
    setErrors(nextErrors);
    if (accepted.length > 0) setChords((prev) => [...prev, ...accepted]);
    setText(invalid.join(' '));
  };

  const addSingleChord = (symbol: string) => {
    if (chords.length >= KEY_FINDER_MAX_CHORDS) {
      setErrors([`La lista admite hasta ${KEY_FINDER_MAX_CHORDS} acordes.`]);
      return;
    }
    setErrors([]);
    setChords((prev) => [...prev, symbol]);
  };

  const move = (index: number, dir: 'left' | 'right') => {
    const target = dir === 'left' ? index - 1 : index + 1;
    if (target < 0 || target >= chords.length) return;
    setChords((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
    pendingFocusRef.current = { index: target, dir };
  };

  const showRelative = (c: KeyCandidate) => {
    const relId = `${c.relative.tonic.letter}${c.relative.tonic.accidental}-${c.relative.mode}`;
    const relIndex = keys.findIndex((k) => candidateId(k) === relId);
    if (relIndex < 0) return;
    if (relIndex >= visibleCount) setShowAll(true);
    requestAnimationFrame(() => {
      const el = cardsRef.current?.querySelector<HTMLElement>(`[data-key-id="${relId}"]`);
      el?.focus();
      el?.scrollIntoView({ block: 'nearest' });
    });
  };

  return (
    <div className="key-finder">
      <section className="key-finder-input target-card" aria-label="Lista de acordes">
        <form className="key-finder-form" onSubmit={addFromText}>
          <label htmlFor={inputId} className="calibration-label">
            Escribí los acordes
          </label>
          <div className="key-finder-form-row">
            <input
              id={inputId}
              type="text"
              className="key-finder-text"
              value={text}
              placeholder="Am F C G · Amaj7(#11) G#-"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="chip-btn key-finder-add" disabled={!text.trim()}>
              Agregar<span className="visually-hidden"> acordes</span>
            </button>
          </div>
        </form>
        {errors.length > 0 && (
          <div className="key-finder-errors" role="alert">
            {errors.map((e) => (
              <p key={e}>
                <span aria-hidden="true">⚠ </span>
                {e}
              </p>
            ))}
          </div>
        )}
        <ChordPickerBuilder
          isFull={chords.length >= KEY_FINDER_MAX_CHORDS}
          onAddChord={addSingleChord}
        />
        {chords.length > 0 && (
          <>
            <span className="key-chips-count">
              Acordes ({chords.length} de {KEY_FINDER_MAX_CHORDS})
            </span>
            <ol ref={chipListRef} className="key-chips" aria-label="Acordes de la lista">
              {chords.map((c, i) => (
                <li key={`${i}-${c}`} className="key-chip">
                  <span className="key-chip-symbol">{c}</span>
                  <button
                    type="button"
                    className="key-chip-btn"
                    data-move="left"
                    aria-label={`Mover ${c} a la izquierda`}
                    disabled={i === 0}
                    onClick={() => move(i, 'left')}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="key-chip-btn"
                    data-move="right"
                    aria-label={`Mover ${c} a la derecha`}
                    disabled={i === chords.length - 1}
                    onClick={() => move(i, 'right')}
                  >
                    →
                  </button>
                  <button
                    type="button"
                    className="key-chip-btn key-chip-remove"
                    aria-label={`Quitar ${c}`}
                    onClick={() => setChords((prev) => prev.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="step-btn key-finder-clear"
              onClick={() => {
                setChords([]);
                setErrors([]);
                setShowAll(false);
              }}
            >
              Vaciar lista
            </button>
          </>
        )}
        <p className="tuning-changes">
          También podés sumar acordes desde «Identificar» con «Agregar a la lista».
        </p>
      </section>

      <section className="key-finder-result identify-result" aria-label="Tonalidades candidatas">
        <span className="calibration-label">TONALIDADES CANDIDATAS</span>
        <p className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>
        {parsed.length < KEY_FINDER_MIN_CHORDS ? (
          <p className="idle-hint">
            Agregá al menos {KEY_FINDER_MIN_CHORDS} acordes para ver en qué tonalidad están.
          </p>
        ) : (
          <div className="key-cards" ref={cardsRef}>
            {visibleKeys.map((k, i) => {
              const headingId = `${inputId}-${candidateId(k)}`;
              return (
                <article
                  key={candidateId(k)}
                  className={`key-card ${i === 0 ? 'is-best' : ''}`}
                  aria-labelledby={headingId}
                  data-key-id={candidateId(k)}
                  tabIndex={-1}
                >
                  <div className="key-card-head">
                    <h3 id={headingId} className="key-card-title">
                      {k.name}
                      {k.mode === 'minor' && (
                        <span className="key-card-rel"> (relativa de {k.relative.name})</span>
                      )}
                    </h3>
                    {k.enharmonic && (
                      <InfoTip
                        label={`Por qué ${k.name} y no ${k.enharmonic.alternativeName}`}
                        text={keyEnharmonicNote(k)!}
                      />
                    )}
                  </div>
                  <p className="key-card-count">{countText(k, parsed.length)}</p>
                  <ul className="key-roles">
                    {k.chords.map((c, j) => (
                      <ChordRoleItem key={`${j}-${c.symbol}`} chord={c} />
                    ))}
                  </ul>
                  <div className="key-card-actions">
                    <button
                      type="button"
                      className="chip-btn"
                      aria-label={`Abrir ${k.name} en el Gimnasio`}
                      onClick={() =>
                        onOpenInGym({ root: formatPitchName(k.tonic), scaleId: k.scaleId })
                      }
                    >
                      Abrir en el Gimnasio
                    </button>
                    <button type="button" className="chip-btn" onClick={() => showRelative(k)}>
                      Ver relativa: {k.relative.name}
                    </button>
                    <button
                      type="button"
                      className="chip-btn"
                      aria-pressed={selectedKey === k}
                      aria-label={`Escalas para improvisar en ${k.name}`}
                      onClick={() => {
                        setSelectedKeyId(candidateId(k));
                        requestAnimationFrame(() => {
                          improvHeadingRef.current?.focus();
                          improvHeadingRef.current?.scrollIntoView({ block: 'nearest' });
                        });
                      }}
                    >
                      Escalas para improvisar
                    </button>
                  </div>
                </article>
              );
            })}
            {keys.length > visibleCount && (
              <button
                type="button"
                className="step-btn key-finder-more"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? 'Ver menos tonalidades' : 'Ver más tonalidades'}
              </button>
            )}
          </div>
        )}
      </section>

      {selectedKey && parsed.length >= KEY_FINDER_MIN_CHORDS && (
        <ImprovScalesList
          ref={improvHeadingRef}
          keyCandidate={selectedKey}
          chords={parsed}
          onOpenInGym={onOpenInGym}
        />
      )}
    </div>
  );
}

export default KeyFinderPanel;
