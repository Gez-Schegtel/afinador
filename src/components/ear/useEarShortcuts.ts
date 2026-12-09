// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef } from 'react';

interface EarShortcutHandlers {
  /** `1`–`9`: elige la opción N (índice desde 0). */
  readonly onChoose: (index: number) => void;
  /** `Enter`: «Siguiente», si está habilitado. */
  readonly onNext: () => void;
}

const TEXT_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);
const ACTIVATABLE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY']);

/**
 * Atajos de la pestaña «Oído» (Spec 034 §2.5): `1`–`9` eligen una opción y `Enter` pasa a la
 * siguiente pregunta. No actúan con el foco en un campo de texto ni con un diálogo abierto, y
 * `Enter` sobre un botón o enlace conserva su activación normal. `Espacio` lo registra la pestaña
 * con `useSpaceShortcut`.
 */
export function useEarShortcuts(handlers: EarShortcutHandlers): void {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (target && (TEXT_TAGS.has(target.tagName) || target.isContentEditable)) return;
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        ref.current.onChoose(Number(e.key) - 1);
      } else if (e.key === 'Enter' && !(target && ACTIVATABLE_TAGS.has(target.tagName))) {
        e.preventDefault();
        ref.current.onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
