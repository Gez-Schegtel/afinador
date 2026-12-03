// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Atajos de teclado del Modo Práctica (Spec 009). Núcleo 100% puro: traduce una tecla a una
 * acción; el componente decide qué hacer y si la tecla viene de un campo de texto.
 */

export type PracticeShortcut =
  | 'prev-bar'
  | 'next-bar'
  | 'home'
  | 'toggle-loop'
  | 'toggle-metronome'
  | 'toggle-mute-own-track'
  | 'toggle-solo'
  | 'cycle-count-in'
  | 'slower'
  | 'faster'
  | 'open-editor'
  | 'toggle-fretboard'
  | 'open-tuner'
  | 'close-drawer';

export interface ShortcutKey {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/** Acción del atajo, o `null` si la tecla no es un atajo (con Ctrl/Cmd/Alt nunca lo es). */
export function practiceShortcutFor(e: ShortcutKey): PracticeShortcut | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key) {
    case 'ArrowLeft':
      return 'prev-bar';
    case 'ArrowRight':
      return 'next-bar';
    case 'Home':
      return 'home';
    case 'l':
    case 'L':
      return 'toggle-loop';
    case 'm':
    case 'M':
      return e.shiftKey ? 'toggle-mute-own-track' : 'toggle-metronome';
    case 's':
    case 'S':
      return 'toggle-solo';
    case 'c':
    case 'C':
      return 'cycle-count-in';
    case '[':
      return 'slower';
    case ']':
      return 'faster';
    case 'e':
    case 'E':
      return 'open-editor';
    case 'f':
    case 'F':
      return 'toggle-fretboard';
    case 't':
    case 'T':
      return 'open-tuner';
    case 'Escape':
      return 'close-drawer';
    default:
      return null;
  }
}

/** Compases de cuenta previa: 0 → 1 → 2 → 0. */
export function nextCountInBars(current: 0 | 1 | 2): 0 | 1 | 2 {
  return current === 0 ? 1 : current === 1 ? 2 : 0;
}
