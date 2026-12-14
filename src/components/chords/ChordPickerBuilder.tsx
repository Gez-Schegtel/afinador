// SPDX-License-Identifier: GPL-3.0-or-later
import { useMemo, useState } from 'react';
import {
  BUILDER_ALTERATIONS,
  buildChordFromPicker,
  isAlterationInQuality,
  toggleBuilderAlteration,
  type BuilderAlteration,
} from '../../core/music/chord-parser';
import {
  CHORD_GROUP_LABELS,
  CHORD_GROUP_ORDER,
  CHORD_QUALITIES,
  DICTIONARY_ROOTS,
  chordSymbol,
  findQuality,
} from '../../core/music/chords';
import { formatPitchName, pitchClassOf } from '../../core/music/spelling';

interface ChordPickerBuilderProps {
  readonly isFull: boolean;
  readonly onAddChord: (symbol: string) => void;
  readonly legend?: string;
  readonly actionLabel?: string;
}

/**
 * Constructor integrado de acordes (Spec 045 §2.1): permite elegir cualquier acorde del
 * catálogo por raíz y tipo, sumar alteraciones/tensiones combinables y bajo opcional.
 */
export function ChordPickerBuilder({
  isFull,
  onAddChord,
  legend = 'Armar un acorde',
  actionLabel = 'Agregar acorde',
}: ChordPickerBuilderProps) {
  const [rootIndex, setRootIndex] = useState(0);
  const [qualityId, setQualityId] = useState('maj');
  const [alterations, setAlterations] = useState<BuilderAlteration[]>([]);
  const [bassIndex, setBassIndex] = useState<number | null>(null);

  const root = DICTIONARY_ROOTS[rootIndex] ?? DICTIONARY_ROOTS[0]!;
  const baseQuality = findQuality(qualityId) ?? CHORD_QUALITIES[0]!;
  const bass = bassIndex !== null ? (DICTIONARY_ROOTS[bassIndex] ?? null) : null;

  const built = useMemo(
    () => buildChordFromPicker(root, baseQuality, alterations, bass),
    [root, baseQuality, alterations, bass]
  );

  const hasExtras = alterations.length > 0 || bass !== null;

  const handleQualityChange = (nextId: string) => {
    setQualityId(nextId);
    const nextQuality = findQuality(nextId);
    if (nextQuality) {
      setAlterations((prev) => prev.filter((a) => !isAlterationInQuality(nextQuality, a)));
    }
  };

  return (
    <fieldset className="key-builder">
      <legend>{legend}</legend>

      <div className="key-builder-row">
        <label className="key-builder-field key-builder-root">
          <span>Raíz</span>
          <select value={rootIndex} onChange={(e) => setRootIndex(Number(e.target.value))}>
            {DICTIONARY_ROOTS.map((r, index) => (
              <option key={formatPitchName(r)} value={index}>
                {formatPitchName(r)}
              </option>
            ))}
          </select>
        </label>

        <label className="key-builder-field key-builder-quality">
          <span>Tipo</span>
          <select value={baseQuality.id} onChange={(e) => handleQualityChange(e.target.value)}>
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
        </label>
      </div>

      <div className="key-builder-alts-block">
        <span className="key-builder-label">Alteraciones y tensiones (opcionales)</span>
        <div className="key-builder-alts" role="group" aria-label="Alteraciones y tensiones">
          {BUILDER_ALTERATIONS.map((alt) => {
            const inBase = isAlterationInQuality(baseQuality, alt.id);
            const active = !inBase && alterations.includes(alt.id);
            return (
              <button
                key={alt.id}
                type="button"
                className={`chip-btn key-alt-btn ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                aria-label={`${alt.label} (${alt.nameEs})`}
                disabled={inBase}
                title={inBase ? `${alt.label} ya está en ${baseQuality.nameEs}` : alt.nameEs}
                onClick={() => setAlterations((prev) => toggleBuilderAlteration(prev, alt.id))}
              >
                {alt.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="key-builder-field key-builder-bass">
        <span>Bajo (opcional)</span>
        <select
          value={bassIndex === null ? '' : String(bassIndex)}
          onChange={(e) => setBassIndex(e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">Sin bajo</option>
          {DICTIONARY_ROOTS.map((r, index) => (
            <option key={formatPitchName(r)} value={index}>
              /{formatPitchName(r)}
            </option>
          ))}
        </select>
      </label>

      <div className="key-builder-preview">
        <div className="key-builder-preview-info">
          <strong className="key-builder-symbol">{built.symbol}</strong>
          <span className="key-builder-notes">
            Notas: {built.notes.map(formatPitchName).join(' ')}
            {bass && pitchClassOf(bass) !== pitchClassOf(root)
              ? ` · bajo ${formatPitchName(bass)}`
              : ''}
          </span>
        </div>
        <div className="key-builder-actions">
          <button
            type="button"
            className="chip-btn is-active key-builder-add"
            disabled={isFull}
            onClick={() => onAddChord(built.symbol)}
          >
            {actionLabel}
          </button>
          {hasExtras && (
            <button
              type="button"
              className="chip-btn key-builder-reset"
              onClick={() => {
                setAlterations([]);
                setBassIndex(null);
              }}
            >
              Limpiar alteraciones
            </button>
          )}
        </div>
      </div>
    </fieldset>
  );
}
