// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  DUR_ORDER,
  DURATION_OPTIONS,
  DYNAMICS,
  TUPLET_OPTIONS,
  isEditableTagName,
  resolveEditorShortcut,
  type EditorInputMode,
  type EditorKeyInput,
} from './editor-shortcuts';

function press(
  key: string,
  mods: Partial<Omit<EditorKeyInput, 'key'>> = {},
  mode: EditorInputMode = 'tab'
) {
  return resolveEditorShortcut(
    {
      key,
      code: mods.code,
      ctrlKey: mods.ctrlKey ?? false,
      metaKey: mods.metaKey ?? false,
      altKey: mods.altKey ?? false,
      shiftKey: mods.shiftKey ?? false,
    },
    mode
  );
}

describe('Atajos puros del Editor (Spec 013)', () => {
  it('detecta controles editables que suspenden los atajos', () => {
    expect(isEditableTagName('INPUT', false)).toBe(true);
    expect(isEditableTagName('TEXTAREA', false)).toBe(true);
    expect(isEditableTagName('SELECT', false)).toBe(true);
    expect(isEditableTagName('DIV', true)).toBe(true);
    expect(isEditableTagName('BUTTON', false)).toBe(false);
    expect(isEditableTagName(undefined, false)).toBe(false);
  });

  it('mapea historial, portapapeles y selector de voces con Ctrl/Cmd', () => {
    expect(press('z', { ctrlKey: true })).toEqual({ type: 'undo', preventDefault: true });
    expect(press('Z', { metaKey: true })).toEqual({ type: 'undo', preventDefault: true });
    expect(press('y', { ctrlKey: true })).toEqual({ type: 'redo', preventDefault: true });
    expect(press('Z', { ctrlKey: true, shiftKey: true })).toEqual({ type: 'redo', preventDefault: true });
    expect(press('c', { ctrlKey: true })).toEqual({ type: 'copy', preventDefault: true });
    expect(press('v', { metaKey: true })).toEqual({ type: 'paste', preventDefault: true });
    expect(press('x', { ctrlKey: true })).toEqual({ type: 'cut', preventDefault: true });
    expect(press('d', { ctrlKey: true })).toEqual({ type: 'duplicate', preventDefault: true });
    expect(press('1', { ctrlKey: true })).toEqual({ type: 'select-voice', voiceIndex: 0, preventDefault: true });
    expect(press('2', { metaKey: true })).toEqual({ type: 'select-voice', voiceIndex: 1, preventDefault: true });
    expect(press('k', { ctrlKey: true })).toBeNull();
  });

  it('mapea desplazamiento entre cuerdas Alt+↑/↓ y navegación del cursor', () => {
    expect(press('ArrowUp', { altKey: true })).toEqual({ type: 'shift-string', delta: 1, preventDefault: true });
    expect(press('ArrowDown', { altKey: true })).toEqual({ type: 'shift-string', delta: -1, preventDefault: true });
    expect(press('ArrowLeft', { altKey: true })).toBeNull();

    expect(press('ArrowLeft')).toEqual({
      type: 'move-caret',
      dBar: 0,
      dBeat: -1,
      dString: 0,
      keepSelection: false,
      preventDefault: true,
    });
    expect(press('ArrowRight', { shiftKey: true })).toEqual({
      type: 'move-caret',
      dBar: 0,
      dBeat: 1,
      dString: 0,
      keepSelection: true,
      preventDefault: true,
    });
    expect(press('ArrowUp')).toEqual({
      type: 'move-caret',
      dBar: 0,
      dBeat: 0,
      dString: 1,
      keepSelection: false,
      preventDefault: true,
    });
    expect(press('ArrowDown')).toEqual({
      type: 'move-caret',
      dBar: 0,
      dBeat: 0,
      dString: -1,
      keepSelection: false,
      preventDefault: true,
    });
  });

  it('mapea trastes, duraciones, irregularidades y técnicas musicales', () => {
    expect(press('0')).toEqual({ type: 'fret-digit', digit: 0, preventDefault: true });
    expect(press('7')).toEqual({ type: 'fret-digit', digit: 7, preventDefault: true });
    expect(press('Insert')).toEqual({ type: 'insert-beat', preventDefault: true });
    expect(press('Delete')).toEqual({ type: 'delete', preventDefault: true });
    expect(press('Backspace')).toEqual({ type: 'delete', preventDefault: true });
    expect(press('+')).toEqual({ type: 'duration-step', direction: -1, preventDefault: true });
    expect(press('=')).toEqual({ type: 'duration-step', direction: -1, preventDefault: true });
    expect(press('-')).toEqual({ type: 'duration-step', direction: 1, preventDefault: true });
    expect(press('.')).toEqual({ type: 'cycle-dots', preventDefault: false });
    expect(press('r')).toEqual({ type: 'toggle-rest', preventDefault: false });
    expect(press('L')).toEqual({ type: 'toggle-tie', preventDefault: false });
    expect(press('3', { shiftKey: true })).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 3, in: 2 },
      preventDefault: false,
    });
    expect(press('5', { shiftKey: true })).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 5, in: 4 },
      preventDefault: false,
    });
    expect(press('h')).toEqual({ type: 'toggle-technique', technique: 'hammerOrPull', preventDefault: false });
    expect(press('s')).toEqual({ type: 'toggle-technique', technique: 'slideOut', preventDefault: false });
    expect(press('v')).toEqual({ type: 'toggle-technique', technique: 'vibrato', preventDefault: false });
    expect(press('p')).toEqual({ type: 'toggle-technique', technique: 'palmMute', preventDefault: false });
    expect(press('X')).toEqual({ type: 'toggle-technique', technique: 'deadNote', preventDefault: false });
    expect(press('g')).toEqual({ type: 'toggle-technique', technique: 'ghostNote', preventDefault: false });
    expect(press('n')).toEqual({ type: 'toggle-technique', technique: 'harmonic', preventDefault: false });
    expect(press('q')).toBeNull();
  });

  it('soporta grupos irregulares en teclado español mediante e.code y Alt+número (regresión §1)', () => {
    expect(press('·', { code: 'Digit3', shiftKey: true })).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 3, in: 2 },
      preventDefault: false,
    });
    expect(press('3', { altKey: true })).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 3, in: 2 },
      preventDefault: false,
    });
    expect(press('6', { altKey: true }, 'staff')).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 6, in: 4 },
      preventDefault: false,
    });
    expect(press('4', { altKey: true })).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 4, in: 3 },
      preventDefault: false,
    });
    expect(press('"', { code: 'Digit2', shiftKey: true }, 'staff')).toEqual({
      type: 'set-tuplet',
      ratio: { enter: 2, in: 3 },
      preventDefault: false,
    });
    expect(TUPLET_OPTIONS).toHaveLength(7);
  });

  it('mapea el Modo Partitura completo (A-G, 1-7, flechas diatónicas/cromáticas/octava y J enarm.)', () => {
    expect(press('f', {}, 'staff')).toEqual({
      type: 'staff-letter',
      letter: 'F',
      addToChord: false,
      preventDefault: true,
    });
    expect(press('A', { shiftKey: true }, 'staff')).toEqual({
      type: 'staff-letter',
      letter: 'A',
      addToChord: true,
      preventDefault: true,
    });
    expect(press('3', {}, 'staff')).toEqual({
      type: 'set-duration',
      duration: 4,
      preventDefault: true,
    });
    expect(press('ArrowUp', {}, 'staff')).toEqual({
      type: 'staff-move-pitch',
      steps: 1,
      preventDefault: true,
    });
    expect(press('ArrowDown', { shiftKey: true }, 'staff')).toEqual({
      type: 'staff-alter-semitone',
      delta: -1,
      preventDefault: true,
    });
    expect(press('ArrowUp', { altKey: true }, 'staff')).toEqual({
      type: 'staff-octave',
      delta: 1,
      preventDefault: true,
    });
    expect(press('j', {}, 'staff')).toEqual({
      type: 'toggle-enharmonic',
      preventDefault: false,
    });
    expect(press('ArrowRight', {}, 'staff')).toEqual({
      type: 'move-caret',
      dBar: 0,
      dBeat: 1,
      dString: 0,
      keepSelection: false,
      preventDefault: true,
    });
  });

  it('expone las tablas de duraciones y dinámicas ordenadas', () => {
    expect(DUR_ORDER).toEqual([1, 2, 4, 8, 16, 32, 64]);
    expect(DURATION_OPTIONS).toHaveLength(7);
    expect(DYNAMICS).toEqual(['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff']);
  });
});
