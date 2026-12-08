// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface ChordNameTooltipProps {
  /** Cifrado visible (`Am7/C`). */
  readonly symbol: string;
  /** Inversión o bajo ajeno, visible junto al cifrado (`1ª inversión`). */
  readonly inversion?: string | null;
  /** Nombre completo con símbolos para la leyenda (`A menor séptima, con bajo en C …`). */
  readonly fullName: string;
  /** Nombre completo en forma hablada para `aria-describedby` (`C sostenido mayor`). */
  readonly spokenName: string;
  /** Clase del texto del cifrado (p. ej. `chord-symbol`). */
  readonly symbolClassName?: string;
  readonly className?: string;
  readonly children?: ReactNode;
}

/**
 * Cifrado del acorde con su nombre completo en una leyenda (Spec 039 §2.1.1): se abre al posar el
 * puntero, al enfocar con el teclado o al tocar; se cierra con `Esc`, al salir o al tocar fuera.
 * No usa `title`, que no aparece con teclado ni en pantallas táctiles.
 */
export function ChordNameTooltip({
  symbol,
  inversion,
  fullName,
  spokenName,
  symbolClassName,
  className,
  children,
}: ChordNameTooltipProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const lastPointerRef = useRef<string>('');
  /** Quién abrió la leyenda: el desenfoque solo cierra la que abrió el teclado. */
  const openedByKeyboardRef = useRef(false);
  const descId = useId();
  const tipId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className={`chord-tip${className ? ` ${className}` : ''}`}
      onPointerEnter={(e) => {
        lastPointerRef.current = e.pointerType;
        if (e.pointerType === 'mouse') setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setOpen(false);
      }}
    >
      <button
        type="button"
        className="chord-tip-trigger"
        aria-describedby={descId}
        data-chord-tip={symbol}
        onPointerDown={(e) => {
          lastPointerRef.current = e.pointerType;
        }}
        onFocus={() => {
          // Solo el foco del teclado abre: al tocar, el foco llega antes del clic que alterna.
          if (!lastPointerRef.current) {
            openedByKeyboardRef.current = true;
            setOpen(true);
          }
        }}
        onBlur={(e) => {
          if (!openedByKeyboardRef.current) return;
          if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
        }}
        onClick={() => {
          // Con mouse la abre el puntero; al tocar (o con Enter) el clic la alterna.
          if (lastPointerRef.current !== 'mouse') {
            openedByKeyboardRef.current = !lastPointerRef.current;
            setOpen((o) => !o);
          }
          lastPointerRef.current = '';
        }}
      >
        <span className={symbolClassName}>{symbol}</span>
        {inversion && <span className="chord-tip-inv"> ({inversion})</span>}
        {children}
      </button>
      <span id={descId} className="visually-hidden">
        {spokenName}
      </span>
      {open && (
        <span id={tipId} role="tooltip" className="chord-tip-bubble" aria-hidden="true">
          {fullName}
        </span>
      )}
    </span>
  );
}
