// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true'
  );
}

/**
 * Accesibilidad modal (Spec 024 §2.6):
 * - Guarda el elemento enfocado al abrir y mueve el foco al primer control del diálogo.
 * - Atrapa `Tab` y `Shift+Tab` dentro del contenedor modal.
 * - Cierra con `Escape` y devuelve el foco al botón o control que abrió el diálogo.
 */
export function useDialogFocusTrap(
  dialogRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  active = true
): void {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!active) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const opener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (!dialog.contains(document.activeElement)) {
      const initialFocusables = getFocusableElements(dialog);
      const firstTarget = initialFocusables[0] ?? dialog;
      if (firstTarget === dialog && !dialog.hasAttribute('tabindex')) {
        dialog.tabIndex = -1;
      }
      firstTarget.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Con un «i» abierto, el primer Esc cierra solo esa explicación (lo atiende `InfoTip`).
        if (dialog.querySelector('.info-tip-btn[aria-expanded="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const focusables = getFocusableElements(dialog);
      if (focusables.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const current = document.activeElement;

      if (e.shiftKey) {
        if (current === first || !dialog.contains(current)) {
          e.preventDefault();
          last.focus();
        }
      } else if (current === last || !dialog.contains(current)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (opener && opener.isConnected) {
        opener.focus();
      }
    };
  }, [active, dialogRef]);
}
