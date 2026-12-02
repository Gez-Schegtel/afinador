// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Mapa puro de atajos de teclado y tablas de constantes del Editor (Spec 013).
 * Cero dependencias de React o del DOM para pruebas unitarias determinísticas.
 */

import type { DynamicLevel } from './model';
import type { BaseDuration, TupletRatio } from './rhythm';

export const DURATION_OPTIONS: ReadonlyArray<{ dur: BaseDuration; label: string }> = [
  { dur: 1, label: '1 (Redonda)' },
  { dur: 2, label: '2 (Blanca)' },
  { dur: 4, label: '4 (Negra)' },
  { dur: 8, label: '8 (Corchea)' },
  { dur: 16, label: '16 (Semic.)' },
  { dur: 32, label: '32 (Fusa)' },
  { dur: 64, label: '64 (Semif.)' },
];

export const DUR_ORDER: readonly BaseDuration[] = [1, 2, 4, 8, 16, 32, 64];

export const DYNAMICS: readonly DynamicLevel[] = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];

export interface EditorKeyInput {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

export type EditorTechniqueKey =
  | 'hammerOrPull'
  | 'slideOut'
  | 'vibrato'
  | 'palmMute'
  | 'deadNote'
  | 'ghostNote'
  | 'harmonic';

export type EditorShortcutAction =
  | { readonly type: 'undo'; readonly preventDefault: true }
  | { readonly type: 'redo'; readonly preventDefault: true }
  | { readonly type: 'copy'; readonly preventDefault: true }
  | { readonly type: 'paste'; readonly preventDefault: true }
  | { readonly type: 'cut'; readonly preventDefault: true }
  | { readonly type: 'duplicate'; readonly preventDefault: true }
  | { readonly type: 'select-voice'; readonly voiceIndex: 0 | 1; readonly preventDefault: true }
  | { readonly type: 'shift-string'; readonly delta: 1 | -1; readonly preventDefault: true }
  | {
      readonly type: 'move-caret';
      readonly dBar: number;
      readonly dBeat: number;
      readonly dString: number;
      readonly keepSelection: boolean;
      readonly preventDefault: true;
    }
  | { readonly type: 'fret-digit'; readonly digit: number; readonly preventDefault: true }
  | { readonly type: 'insert-beat'; readonly preventDefault: true }
  | { readonly type: 'delete'; readonly preventDefault: true }
  | { readonly type: 'duration-step'; readonly direction: -1 | 1; readonly preventDefault: true }
  | { readonly type: 'cycle-dots'; readonly preventDefault: false }
  | { readonly type: 'toggle-rest'; readonly preventDefault: false }
  | { readonly type: 'toggle-tie'; readonly preventDefault: false }
  | { readonly type: 'set-tuplet'; readonly ratio: TupletRatio; readonly preventDefault: false }
  | {
      readonly type: 'toggle-technique';
      readonly technique: EditorTechniqueKey;
      readonly preventDefault: false;
    };

/** Determina si el foco está dentro de un control editable donde se deben ignorar los atajos. */
export function isEditableTagName(tagName: string | undefined, isContentEditable: boolean): boolean {
  if (isContentEditable) return true;
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
}

/** Traduce un evento de teclado del editor a una acción declarativa pura, o `null` si no aplica. */
export function resolveEditorShortcut(input: EditorKeyInput): EditorShortcutAction | null {
  const { key, ctrlKey, metaKey, altKey, shiftKey } = input;
  const mod = ctrlKey || metaKey;

  if (mod) {
    if ((key === 'z' || key === 'Z') && !shiftKey) return { type: 'undo', preventDefault: true };
    if (key === 'y' || key === 'Y' || ((key === 'z' || key === 'Z') && shiftKey)) {
      return { type: 'redo', preventDefault: true };
    }
    if (key === 'c' || key === 'C') return { type: 'copy', preventDefault: true };
    if (key === 'v' || key === 'V') return { type: 'paste', preventDefault: true };
    if (key === 'x' || key === 'X') return { type: 'cut', preventDefault: true };
    if (key === 'd' || key === 'D') return { type: 'duplicate', preventDefault: true };
    if (key === '1' || key === '2') {
      return { type: 'select-voice', voiceIndex: key === '1' ? 0 : 1, preventDefault: true };
    }
    return null;
  }

  if (altKey) {
    if (key === 'ArrowUp') return { type: 'shift-string', delta: 1, preventDefault: true };
    if (key === 'ArrowDown') return { type: 'shift-string', delta: -1, preventDefault: true };
    return null;
  }

  switch (key) {
    case 'ArrowLeft':
      return { type: 'move-caret', dBar: 0, dBeat: -1, dString: 0, keepSelection: shiftKey, preventDefault: true };
    case 'ArrowRight':
      return { type: 'move-caret', dBar: 0, dBeat: 1, dString: 0, keepSelection: shiftKey, preventDefault: true };
    case 'ArrowUp':
      return { type: 'move-caret', dBar: 0, dBeat: 0, dString: 1, keepSelection: false, preventDefault: true };
    case 'ArrowDown':
      return { type: 'move-caret', dBar: 0, dBeat: 0, dString: -1, keepSelection: false, preventDefault: true };
    case 'Insert':
      return { type: 'insert-beat', preventDefault: true };
    case 'Delete':
    case 'Backspace':
      return { type: 'delete', preventDefault: true };
    case '+':
    case '=':
      return { type: 'duration-step', direction: -1, preventDefault: true };
    case '-':
      return { type: 'duration-step', direction: 1, preventDefault: true };
    case '.':
      return { type: 'cycle-dots', preventDefault: false };
    case 'r':
    case 'R':
      return { type: 'toggle-rest', preventDefault: false };
    case 'l':
    case 'L':
      return { type: 'toggle-tie', preventDefault: false };
    case 'h':
    case 'H':
      return { type: 'toggle-technique', technique: 'hammerOrPull', preventDefault: false };
    case 's':
    case 'S':
      return { type: 'toggle-technique', technique: 'slideOut', preventDefault: false };
    case 'v':
    case 'V':
      return { type: 'toggle-technique', technique: 'vibrato', preventDefault: false };
    case 'p':
    case 'P':
      return { type: 'toggle-technique', technique: 'palmMute', preventDefault: false };
    case 'x':
    case 'X':
      return { type: 'toggle-technique', technique: 'deadNote', preventDefault: false };
    case 'g':
    case 'G':
      return { type: 'toggle-technique', technique: 'ghostNote', preventDefault: false };
    case 'n':
    case 'N':
      return { type: 'toggle-technique', technique: 'harmonic', preventDefault: false };
    default:
      break;
  }

  if (shiftKey && (key === '3' || key === '5' || key === '6' || key === '7')) {
    const n = Number(key);
    return { type: 'set-tuplet', ratio: { enter: n, in: n === 3 ? 2 : 4 }, preventDefault: false };
  }

  if (!shiftKey && /^[0-9]$/.test(key)) {
    return { type: 'fret-digit', digit: Number(key), preventDefault: true };
  }

  return null;
}
