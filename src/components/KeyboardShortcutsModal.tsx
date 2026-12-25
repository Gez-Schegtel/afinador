// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Diálogo modal accesible de Atajos de Teclado (Spec 024 §2.3 y §2.6).
 * Agrupa los atajos reales de cada sección y destaca el bloque de la ruta activa.
 */

import { useRef } from 'react';
import type { AppRoute } from '../navigation/routes';
import { useDialogFocusTrap } from '../shell/useDialogFocusTrap';

interface ShortcutEntry {
  readonly keys: string;
  readonly description: string;
}

interface ShortcutGroup {
  readonly id: string;
  readonly title: string;
  readonly items: readonly ShortcutEntry[];
  readonly matchesRoute: (route: AppRoute) => boolean;
}

const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    id: 'global',
    title: 'Global y Navegación',
    matchesRoute: () => false,
    items: [
      {
        keys: 'Espacio',
        description:
          'Afinador: activar o detener entrada · Metrónomo: iniciar o parar · Práctica: reproducir o pausar · Oído: escuchar o repetir · Progresiones: reproducir o detener',
      },
      { keys: 'Tab / Shift + Tab', description: 'Mover el foco entre controles y botones' },
      { keys: 'Esc', description: 'Cerrar diálogos modales y devolver el foco al disparador' },
    ],
  },
  {
    id: 'metronome',
    title: 'Metrónomo',
    matchesRoute: (r) => r.section === 'metronome',
    items: [
      { keys: 'Espacio', description: 'Iniciar o detener el metrónomo' },
      { keys: 'T', description: 'Marcar tempo al vuelo (Tap Tempo)' },
    ],
  },
  {
    id: 'ear',
    title: 'Entrenamiento Auditivo (Acordes → Oído)',
    matchesRoute: (r) => r.section === 'chords' && r.tab === 'ear',
    items: [
      { keys: 'Espacio', description: 'Escuchar la pregunta o repetirla' },
      { keys: '1–9', description: 'Elegir la opción N' },
      { keys: 'Enter', description: 'Pasar a la siguiente pregunta' },
    ],
  },
  {
    id: 'scales',
    title: 'Gimnasio de Escalas',
    matchesRoute: (r) => r.section === 'tabs' && r.subRoute === 'scales',
    items: [
      { keys: '← / →', description: 'Cambiar de posición en el mapa del diapasón' },
      { keys: 'Enter / Espacio', description: 'Elegir la franja de posición o la tónica enfocada' },
      { keys: '→ / R', description: 'Con «Que me escuche» abierto: saltar la nota / empezar de nuevo' },
    ],
  },
  {
    id: 'practice',
    title: 'Práctica de Tablaturas',
    matchesRoute: (r) => r.section === 'tabs' && r.subRoute === 'practice',
    items: [
      { keys: 'Espacio', description: 'Reproducir o pausar la partitura' },
      { keys: '← / → / Home', description: 'Ir al compás anterior, siguiente o al primero' },
      { keys: 'F', description: 'Mostrar u ocultar el diapasón o teclado en vivo' },
      { keys: 'L', description: 'Activar o desactivar el bucle A–B' },
      { keys: 'M', description: 'Activar o desactivar el metrónomo de la partitura' },
      { keys: 'Shift + M', description: 'Silenciar pista activa' },
      { keys: 'S', description: 'Activar o desactivar Solo en pista activa' },
      { keys: 'C', description: 'Alternar cuenta previa (0 / 1 / 2 compases)' },
      { keys: '[ / ]', description: 'Bajar o subir la velocidad en pasos de 5 %' },
      { keys: 'T', description: 'Abrir Afinador Guiado con la afinación de la pista' },
      { keys: 'E', description: 'Abrir partitura en Estudio (Editor)' },
      { keys: 'Esc', description: 'Cerrar panel o cajón desplegable abierto' },
    ],
  },
  {
    id: 'editor',
    title: 'Estudio (Editor de Tablaturas)',
    matchesRoute: (r) => r.section === 'tabs' && r.subRoute === 'editor',
    items: [
      { keys: 'Flechas', description: 'Mover el cursor por tiempos y cuerdas (Shift selecciona rango)' },
      { keys: '0–9', description: 'Escribir traste (admite dos dígitos rápidos, p. ej. 1 y 2 → 12)' },
      { keys: 'Insert / Supr', description: 'Insertar pulso nuevo / borrar nota o pulso' },
      { keys: '+ / - / .', description: 'Cambiar duración / alternar puntillo y doble puntillo' },
      { keys: 'R / L', description: 'Alternar silencio / alternar ligadura' },
      { keys: 'H / S / V / P / X / G / N', description: 'Hammer-on, slide, vibrato, palm mute, nota muerta, fantasma, armónico' },
      { keys: 'Alt + ↑ / ↓', description: 'Subir o bajar una cuerda manteniendo la altura' },
      { keys: 'Ctrl + Z / Ctrl + Y', description: 'Deshacer / rehacer acción (Ctrl+C/V/X/D copiar, pegar, cortar, duplicar)' },
    ],
  },
];

interface KeyboardShortcutsModalProps {
  readonly route: AppRoute;
  readonly onClose: () => void;
}

export function KeyboardShortcutsModal({ route, onClose }: KeyboardShortcutsModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, onClose);

  return (
    <div
      ref={dialogRef}
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Atajos de teclado"
    >
      <section className="panel-card shortcuts-modal-card">
        <div className="tabs-toolbar">
          <strong>Atajos de teclado</strong>
          <button
            type="button"
            className="chip-btn shortcuts-close-btn"
            aria-label="Cerrar atajos de teclado"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <p className="tuning-changes">
          Los atajos de una letra no se disparan mientras escribís en campos de texto ni con un
          diálogo modal abierto.
        </p>

        {SHORTCUT_GROUPS.map((group) => {
          const active = group.matchesRoute(route);
          return (
            <div key={group.id} className="shortcuts-group">
              <div className="tabs-toolbar">
                <strong>{group.title}</strong>
                {active && <span className="origin-badge">Sección actual</span>}
              </div>
              <ul className="shortcuts-list">
                {group.items.map((item) => (
                  <li key={`${group.id}-${item.keys}`} className="shortcuts-list-item">
                    <span>{item.description}</span>
                    <kbd className="shortcuts-kbd">{item.keys}</kbd>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        <div className="tabs-toolbar-actions">
          <button type="button" className="chip-btn is-active" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </section>
    </div>
  );
}
