// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Mapa puro de atajos de teclado y tablas de constantes del Editor (Specs 013 y 046).
 * Cero dependencias de React o del DOM para pruebas unitarias determinísticas.
 */

import type { Letter } from '../music/spelling';
import type { DynamicLevel } from './model';
import type { BaseDuration, TupletRatio } from './rhythm';

export type EditorInputMode = 'tab' | 'staff';

export const DURATION_OPTIONS: ReadonlyArray<{
  dur: BaseDuration;
  symbol: string;
  shortName: string;
  label: string;
}> = [
  { dur: 1, symbol: '𝅝', shortName: 'Redonda', label: '1 (Redonda)' },
  { dur: 2, symbol: '𝅗𝅥', shortName: 'Blanca', label: '2 (Blanca)' },
  { dur: 4, symbol: '𝅘𝅥', shortName: 'Negra', label: '4 (Negra)' },
  { dur: 8, symbol: '𝅘𝅥𝅮', shortName: 'Corchea', label: '8 (Corchea)' },
  { dur: 16, symbol: '𝅘𝅥𝅯', shortName: 'Semicorchea', label: '16 (Semic.)' },
  { dur: 32, symbol: '𝅘𝅥𝅰', shortName: 'Fusa', label: '32 (Fusa)' },
  { dur: 64, symbol: '𝅘𝅥𝅱', shortName: 'Semifusa', label: '64 (Semif.)' },
];

export const DUR_ORDER: readonly BaseDuration[] = [1, 2, 4, 8, 16, 32, 64];

export const TUPLET_OPTIONS: ReadonlyArray<{
  id: string;
  label: string;
  ratio: TupletRatio | null;
}> = [
  { id: 'normal', label: 'Normal', ratio: null },
  { id: '2:3', label: 'Dosillo (2:3)', ratio: { enter: 2, in: 3 } },
  { id: '3:2', label: 'Tresillo (3:2)', ratio: { enter: 3, in: 2 } },
  { id: '4:3', label: 'Cuatrillo (4:3)', ratio: { enter: 4, in: 3 } },
  { id: '5:4', label: 'Quintillo (5:4)', ratio: { enter: 5, in: 4 } },
  { id: '6:4', label: 'Seisillo (6:4)', ratio: { enter: 6, in: 4 } },
  { id: '7:4', label: 'Septillo (7:4)', ratio: { enter: 7, in: 4 } },
];

export const DYNAMICS: readonly DynamicLevel[] = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];

export interface EditorKeyInput {
  readonly key: string;
  readonly code?: string;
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
  | { readonly type: 'set-duration'; readonly duration: BaseDuration; readonly preventDefault: true }
  | { readonly type: 'staff-letter'; readonly letter: Letter; readonly addToChord: boolean; readonly preventDefault: true }
  | { readonly type: 'staff-move-pitch'; readonly steps: -1 | 1; readonly preventDefault: true }
  | { readonly type: 'staff-alter-semitone'; readonly delta: -1 | 1; readonly preventDefault: true }
  | { readonly type: 'staff-octave'; readonly delta: -1 | 1; readonly preventDefault: true }
  | { readonly type: 'toggle-enharmonic'; readonly preventDefault: false }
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

function matchTupletDigit(key: string, code?: string): 2 | 3 | 4 | 5 | 6 | 7 | null {
  if (key === '2' || code === 'Digit2') return 2;
  if (key === '3' || code === 'Digit3') return 3;
  if (key === '4' || code === 'Digit4') return 4;
  if (key === '5' || code === 'Digit5') return 5;
  if (key === '6' || code === 'Digit6') return 6;
  if (key === '7' || code === 'Digit7') return 7;
  return null;
}

function tupletRatioForDigit(digit: 2 | 3 | 4 | 5 | 6 | 7): TupletRatio {
  if (digit === 2) return { enter: 2, in: 3 };
  if (digit === 3) return { enter: 3, in: 2 };
  if (digit === 4) return { enter: 4, in: 3 };
  return { enter: digit, in: 4 };
}

/**
 * Traduce un evento de teclado del editor a una acción declarativa pura según el modo activo
 * (`'tab'` o `'staff'`), o `null` si no aplica.
 */
export function resolveEditorShortcut(
  input: EditorKeyInput,
  mode: EditorInputMode = 'tab'
): EditorShortcutAction | null {
  const { key, code, ctrlKey, metaKey, altKey, shiftKey } = input;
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
    if (key === 'ArrowUp') {
      return mode === 'staff'
        ? { type: 'staff-octave', delta: 1, preventDefault: true }
        : { type: 'shift-string', delta: 1, preventDefault: true };
    }
    if (key === 'ArrowDown') {
      return mode === 'staff'
        ? { type: 'staff-octave', delta: -1, preventDefault: true }
        : { type: 'shift-string', delta: -1, preventDefault: true };
    }
    const altTup = matchTupletDigit(key, code);
    if (altTup) {
      return {
        type: 'set-tuplet',
        ratio: tupletRatioForDigit(altTup),
        preventDefault: false,
      };
    }
    return null;
  }

  if (mode === 'staff' && shiftKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
    return {
      type: 'staff-alter-semitone',
      delta: key === 'ArrowUp' ? 1 : -1,
      preventDefault: true,
    };
  }

  if (shiftKey) {
    const shiftTup = matchTupletDigit(key, code);
    if (shiftTup) {
      return {
        type: 'set-tuplet',
        ratio: tupletRatioForDigit(shiftTup),
        preventDefault: false,
      };
    }
  }

  if (mode === 'staff' && /^[A-Ga-g]$/.test(key)) {
    return {
      type: 'staff-letter',
      letter: key.toUpperCase() as Letter,
      addToChord: shiftKey,
      preventDefault: true,
    };
  }

  switch (key) {
    case 'ArrowLeft':
      return { type: 'move-caret', dBar: 0, dBeat: -1, dString: 0, keepSelection: shiftKey, preventDefault: true };
    case 'ArrowRight':
      return { type: 'move-caret', dBar: 0, dBeat: 1, dString: 0, keepSelection: shiftKey, preventDefault: true };
    case 'ArrowUp':
      return mode === 'staff'
        ? { type: 'staff-move-pitch', steps: 1, preventDefault: true }
        : { type: 'move-caret', dBar: 0, dBeat: 0, dString: 1, keepSelection: false, preventDefault: true };
    case 'ArrowDown':
      return mode === 'staff'
        ? { type: 'staff-move-pitch', steps: -1, preventDefault: true }
        : { type: 'move-caret', dBar: 0, dBeat: 0, dString: -1, keepSelection: false, preventDefault: true };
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
    default:
      break;
  }

  if (mode === 'staff') {
    if (key === 'j' || key === 'J') {
      return { type: 'toggle-enharmonic', preventDefault: false };
    }
    if (!shiftKey && /^[1-7]$/.test(key)) {
      const duration = DUR_ORDER[Number(key) - 1];
      if (duration) return { type: 'set-duration', duration, preventDefault: true };
    }
    return null;
  }

  switch (key) {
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

  if (!shiftKey && /^[0-9]$/.test(key)) {
    return { type: 'fret-digit', digit: Number(key), preventDefault: true };
  }

  return null;
}
