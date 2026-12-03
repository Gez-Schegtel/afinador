// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { nextCountInBars, practiceShortcutFor } from './practice-shortcuts';

const key = (k: string, mods: Partial<{ shift: boolean; ctrl: boolean; meta: boolean; alt: boolean }> = {}) =>
  practiceShortcutFor({
    key: k,
    shiftKey: mods.shift ?? false,
    ctrlKey: mods.ctrl ?? false,
    metaKey: mods.meta ?? false,
    altKey: mods.alt ?? false,
  });

describe('Atajos del Modo Práctica (Spec 009)', () => {
  it('traduce las teclas documentadas a acciones', () => {
    expect(key('ArrowLeft')).toBe('prev-bar');
    expect(key('ArrowRight')).toBe('next-bar');
    expect(key('Home')).toBe('home');
    expect(key('l')).toBe('toggle-loop');
    expect(key('m')).toBe('toggle-metronome');
    expect(key('M', { shift: true })).toBe('toggle-mute-own-track');
    expect(key('S')).toBe('toggle-solo');
    expect(key('c')).toBe('cycle-count-in');
    expect(key('[')).toBe('slower');
    expect(key(']')).toBe('faster');
    expect(key('E')).toBe('open-editor');
    expect(key('f')).toBe('toggle-fretboard');
    expect(key('F')).toBe('toggle-fretboard');
    expect(key('t')).toBe('open-tuner');
    expect(key('Escape')).toBe('close-drawer');
    expect(key('x')).toBeNull();
  });

  it('no captura combinaciones con Ctrl, Cmd o Alt (copiar, guardar, etc.)', () => {
    expect(key('s', { ctrl: true })).toBeNull();
    expect(key('f', { ctrl: true })).toBeNull();
    expect(key('l', { meta: true })).toBeNull();
    expect(key('ArrowLeft', { alt: true })).toBeNull();
  });

  it('la cuenta previa rota 0 → 1 → 2 → 0', () => {
    expect(([0, 1, 2] as const).map(nextCountInBars)).toEqual([1, 2, 0]);
  });
});
