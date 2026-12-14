// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef } from 'react';
import { useDialogFocusTrap } from '../../../shell/useDialogFocusTrap';
import { ChordPickerBuilder } from '../../chords/ChordPickerBuilder';

interface EditorChordModalProps {
  readonly barNumber: number;
  readonly beatNumber: number;
  readonly currentChord?: string;
  readonly onApply: (symbol: string) => void;
  readonly onClear: () => void;
  readonly onClose: () => void;
}

/**
 * Selector modal de cifrados complejos y jazz para el pulso activo del Editor (Spec 047).
 */
export function EditorChordModal({
  barNumber,
  beatNumber,
  currentChord,
  onApply,
  onClear,
  onClose,
}: EditorChordModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, onClose);

  return (
    <div
      ref={dialogRef}
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Elegir cifrado de acorde"
    >
      <div className="panel-card editor-chord-modal">
        <div className="tabs-toolbar">
          <strong>
            Acorde en compás {barNumber}, pulso {beatNumber}
          </strong>
          <button type="button" className="chip-btn" onClick={onClose}>
            Cerrar
          </button>
        </div>

        {currentChord && (
          <div className="tabs-toolbar-actions">
            <span className="origin-badge">Actual: {currentChord}</span>
            <button
              type="button"
              className="chip-btn"
              onClick={() => {
                onClear();
                onClose();
              }}
            >
              Quitar acorde
            </button>
          </div>
        )}

        <ChordPickerBuilder
          isFull={false}
          legend="Armar cifrado para el pulso"
          actionLabel="Aplicar al pulso"
          onAddChord={(symbol) => {
            onApply(symbol);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
