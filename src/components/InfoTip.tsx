// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

interface InfoTipProps {
  /** Nombre accesible del botón (`Por qué E♭ menor y no D♯ menor`). */
  readonly label: string;
  /** Explicación que muestra el popup, en texto. */
  readonly text: string;
  readonly className?: string;
}

const VIEWPORT_MARGIN = 8;

/**
 * Botón «i» que abre una explicación corta (Spec 041 §2.2): se abre y cierra al tocar o con
 * `Enter`/`Espacio`, se cierra con `Esc` o al tocar fuera, y el lector de pantalla la lee al abrirse
 * (región `status`). El foco queda en el botón. El popup se corre para no salirse de la pantalla.
 */
export function InfoTip({ label, text, className }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const bubbleRef = useRef<HTMLSpanElement | null>(null);
  const bubbleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  useLayoutEffect(() => {
    const bubble = bubbleRef.current;
    if (!open || !bubble) return;
    bubble.style.transform = '';
    const rect = bubble.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth;
    let shift = 0;
    if (rect.right > viewport - VIEWPORT_MARGIN) shift = viewport - VIEWPORT_MARGIN - rect.right;
    if (rect.left + shift < VIEWPORT_MARGIN) shift = VIEWPORT_MARGIN - rect.left;
    if (shift !== 0) bubble.style.transform = `translateX(${Math.round(shift)}px)`;
  }, [open]);

  return (
    <span ref={wrapRef} className={`info-tip${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className="info-tip-btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls={bubbleId}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">i</span>
      </button>
      <span id={bubbleId} role="status" className="info-tip-live">
        {open && (
          <span ref={bubbleRef} className="info-tip-bubble">
            {text}
          </span>
        )}
      </span>
    </span>
  );
}
