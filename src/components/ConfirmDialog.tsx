// SPDX-License-Identifier: GPL-3.0-or-later
import { useId, useRef, type ReactNode } from 'react';
import { useDialogFocusTrap } from '../shell/useDialogFocusTrap';

interface ConfirmDialogProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  /** Marca en rojo el botón que confirma (borrados). */
  readonly danger?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * Pregunta antes de una acción que no se puede deshacer. El foco arranca en «Cancelar», así un toque
 * o un `Enter` de más no borra nada; `Esc` también cancela.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocusTrap(ref, onCancel);
  return (
    <div ref={ref} className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <section className="panel-card practice-confirm-card">
        <h3 id={titleId}>{title}</h3>
        <p>{children}</p>
        <div className="practice-confirm-actions">
          <button type="button" className="chip-btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`chip-btn ${danger ? 'practice-danger-btn' : 'is-active'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
