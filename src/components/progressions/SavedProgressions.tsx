// SPDX-License-Identifier: GPL-3.0-or-later
import { useId, useState } from 'react';
import { MAX_SAVED_PROGRESSIONS, type SavedProgression } from '../../storage/progression-storage';
import { ConfirmDialog } from '../ConfirmDialog';

interface SavedProgressionsProps {
  readonly saved: readonly SavedProgression[];
  readonly canSave: boolean;
  readonly onSave: (name: string) => boolean;
  readonly onLoad: (id: string) => void;
  readonly onDelete: (id: string) => void;
}

/** «Guardar progresión» y la lista de guardadas (Spec 036 §2.6, hasta 50). */
export function SavedProgressions({ saved, canSave, onSave, onLoad, onDelete }: SavedProgressionsProps) {
  const id = useId();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedProgression | null>(null);

  return (
    <details className="prog-saved">
      <summary>Progresiones guardadas ({saved.length})</summary>
      <form
        className="prog-row"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim();
          if (!trimmed) {
            setMessage('Escribí un nombre para guardarla.');
            return;
          }
          if (!onSave(trimmed)) {
            setMessage(`Ya hay ${MAX_SAVED_PROGRESSIONS} progresiones guardadas: borrá alguna para guardar otra.`);
            return;
          }
          setName('');
          setMessage(`Guardé «${trimmed}».`);
        }}
      >
        <label className="prog-field prog-field-grow" htmlFor={`${id}-name`}>
          <span>Nombre</span>
          <input
            id={`${id}-name`}
            type="text"
            value={name}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className="chip-btn prog-inline-btn" disabled={!canSave}>
          Guardar progresión
        </button>
      </form>
      <p className="prog-note" role="status">
        {message ?? ''}
      </p>
      {saved.length > 0 && (
        <ul className="prog-saved-list">
          {saved.map((p) => (
            <li key={p.id}>
              <span className="prog-saved-name">
                {p.name}
                <span className="prog-saved-chords"> · {p.chips.map((c) => c.symbol).join(' ')}</span>
              </span>
              <button
                type="button"
                className="chip-btn"
                aria-label={`Cargar ${p.name}`}
                onClick={() => {
                  onLoad(p.id);
                  setMessage(`Cargué «${p.name}».`);
                }}
              >
                Cargar
              </button>
              <button
                type="button"
                className="chip-btn"
                aria-label={`Borrar ${p.name}`}
                onClick={() => setDeleting(p)}
              >
                Borrar
              </button>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmDialog
          title={`¿Borrar la progresión «${deleting.name}»?`}
          confirmLabel="Borrar progresión"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            onDelete(deleting.id);
            setMessage(`Borré «${deleting.name}».`);
            setDeleting(null);
          }}
        >
          No se puede deshacer.
        </ConfirmDialog>
      )}
    </details>
  );
}
