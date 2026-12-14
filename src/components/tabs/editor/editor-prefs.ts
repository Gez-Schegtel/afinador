// SPDX-License-Identifier: GPL-3.0-or-later
import type { EditorInputMode } from '../../../core/tabs/editor-shortcuts';

export type EditorStaveProfileMode = 'ScoreTab' | 'Score' | 'Tab';

export interface EditorPrefs {
  readonly preferredMode: EditorInputMode;
  readonly staveProfile: EditorStaveProfileMode;
  readonly autoAdvance: boolean;
  readonly playChordBacking: boolean;
}

const STORAGE_KEY = 'endurend_editor_prefs';

const DEFAULT_PREFS: EditorPrefs = {
  preferredMode: 'tab',
  staveProfile: 'ScoreTab',
  autoAdvance: true,
  playChordBacking: false,
};

function isValidMode(val: unknown): val is EditorInputMode {
  return val === 'tab' || val === 'staff';
}

function isValidStaveProfile(val: unknown): val is EditorStaveProfileMode {
  return val === 'ScoreTab' || val === 'Score' || val === 'Tab';
}

export function loadEditorPrefs(): EditorPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<EditorPrefs> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PREFS;
    return {
      preferredMode: isValidMode(parsed.preferredMode)
        ? parsed.preferredMode
        : DEFAULT_PREFS.preferredMode,
      staveProfile: isValidStaveProfile(parsed.staveProfile)
        ? parsed.staveProfile
        : DEFAULT_PREFS.staveProfile,
      autoAdvance:
        typeof parsed.autoAdvance === 'boolean'
          ? parsed.autoAdvance
          : DEFAULT_PREFS.autoAdvance,
      playChordBacking:
        typeof parsed.playChordBacking === 'boolean'
          ? parsed.playChordBacking
          : DEFAULT_PREFS.playChordBacking,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveEditorPrefs(prefs: EditorPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Cuota llena o navegación privada: mantener estado en memoria sin bloquear la edición.
  }
}
