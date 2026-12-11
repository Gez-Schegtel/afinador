// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Panel de ajustes del afinador que sube desde el borde inferior en el celular (Spec 042 §2.2).
 * Diálogo modal: trampa de foco, `Esc`, «✕ Cerrar» o un toque fuera lo cierran y el foco vuelve
 * al botón que lo abrió (Spec 024).
 */

import { useId, useRef, type ReactNode } from 'react';
import { useDialogFocusTrap } from '../../shell/useDialogFocusTrap';

interface TunerSettingsSheetProps {
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function TunerSettingsSheet({ onClose, children }: TunerSettingsSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  // Se cierra con el «click» (no con el toque inicial) para que el foco que devuelve la trampa no lo
  // pise después el propio toque; y solo si el toque empezó fuera del panel (arrastrar desde adentro
  // y soltar afuera no lo cierra).
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  useDialogFocusTrap(sheetRef, onClose);

  return (
    <div
      className="bottom-sheet-backdrop"
      onPointerDown={(e) => {
        pressedOutsideRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedOutsideRef.current && e.target === e.currentTarget) onClose();
        pressedOutsideRef.current = false;
      }}
    >
      <div
        ref={sheetRef}
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="bottom-sheet-head">
          <h2 id={titleId} className="bottom-sheet-title">
            Ajustes del afinador
          </h2>
          <button type="button" className="chip-btn bottom-sheet-close" onClick={onClose}>
            ✕ Cerrar
          </button>
        </div>
        <div className="bottom-sheet-body">{children}</div>
      </div>
    </div>
  );
}
