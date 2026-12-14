// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findScale } from '../../../core/music/scales';
import { parsePitchName } from '../../../core/music/spelling';
import { findTuning } from '../../../core/music/tunings';
import type { CursorPosition, ScoreCommand } from '../../../core/tabs/commands';
import { resetFretBuffer, type FretBufferState } from '../../../core/tabs/fret-input-buffer';
import type { ScoreBeat, ScoreDocument } from '../../../core/tabs/model';
import { generateScaleExercise } from '../../../core/tabs/scale-generator';
import { useEditorShortcuts } from './useEditorShortcuts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = '';
});

function exerciseDoc(): ScoreDocument {
  return generateScaleExercise({
    id: 'atajos',
    title: 'Atajos',
    bpm: 100,
    tuning: findTuning('guitar6-standard')!.notes,
    root: parsePitchName('A'),
    scale: findScale('pentatonic-minor')!,
    system: 'caged',
    position: 3,
    pattern: 'asc',
    rhythm: 'eighth',
    backing: 'none',
    articulation: 'alternate',
  });
}

const firstBeat = (doc: ScoreDocument) => doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!;

/** Monta el hook con un documento real: cada comando se ejecuta como lo haría el editor. */
function mountEditor(overrides: { clipboard?: readonly ScoreBeat[]; copied?: ScoreBeat[] } = {}) {
  let doc = exerciseDoc();
  const beat = firstBeat(doc);
  const note = beat.notes[0]!;
  const cursor: CursorPosition = {
    trackIndex: 0,
    voiceIndex: 0,
    barIndex: 0,
    beatIndex: 0,
    stringIndex: note.stringIndex,
  };
  const fretBufferRef = { current: resetFretBuffer() as FretBufferState };
  const commands: ScoreCommand[] = [];
  const spies = {
    setCursor: vi.fn(),
    setStickyDuration: vi.fn(),
    setStickyDots: vi.fn(),
    setStickyTuplet: vi.fn(),
    setStatusMsg: vi.fn(),
    copySelectedRange: vi.fn(() => overrides.copied ?? [beat]),
    moveCaret: vi.fn(),
    writeFretAtCursor: vi.fn(),
    handleUndo: vi.fn(),
    handleRedo: vi.fn(),
    dispatchCommand: vi.fn((cmd: ScoreCommand) => {
      commands.push(cmd);
      doc = cmd.execute(doc);
      return doc;
    }),
  };

  function Harness() {
    useEditorShortcuts({
      cursor,
      selectionRange: null,
      clipboard: overrides.clipboard ?? [],
      activeBeat: beat,
      activeNote: note,
      stickyDuration: 8,
      stickyDots: 0,
      stickyTuplet: undefined,
      maxFret: 24,
      fretBufferRef,
      ...spies,
    });
    return <input aria-label="Campo de texto" />;
  }
  act(() => root.render(<Harness />));
  return { ...spies, commands, note, getDoc: () => doc, cursor };
}

function press(
  key: string,
  mods: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'code'>> = {}
) {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods });
  act(() => {
    window.dispatchEvent(ev);
  });
  return ev;
}

describe('useEditorShortcuts (Spec 013): atajos del editor sobre un documento real', () => {
  it('Ctrl+Z deshace; Ctrl+Y y Ctrl+Shift+Z rehacen, sin dejar que el navegador actúe', () => {
    const ed = mountEditor();
    expect(press('z', { ctrlKey: true }).defaultPrevented).toBe(true);
    press('y', { ctrlKey: true });
    press('Z', { ctrlKey: true, shiftKey: true });
    expect(ed.handleUndo).toHaveBeenCalledTimes(1);
    expect(ed.handleRedo).toHaveBeenCalledTimes(2);
  });

  it('copiar avisa; pegar y duplicar insertan pulsos; cortar vacía el pulso actual', () => {
    const ed = mountEditor({ clipboard: [] });
    press('c', { ctrlKey: true });
    expect(ed.setStatusMsg).toHaveBeenCalledWith('Pulsos copiados al portapapeles.');

    press('v', { ctrlKey: true });
    expect(ed.dispatchCommand).not.toHaveBeenCalled(); // portapapeles vacío: nada que pegar

    const beatsBefore = ed.getDoc().tracks[0]!.bars.flatMap((b) => b.voices[0]!.beats).length;
    press('d', { metaKey: true });
    expect(ed.getDoc().tracks[0]!.bars.flatMap((b) => b.voices[0]!.beats).length).toBeGreaterThan(beatsBefore);

    press('x', { ctrlKey: true });
    expect(ed.commands.at(-1)!.label).toBe('Cortar pulsos');
  });

  it('con portapapeles, Ctrl+V pega; sin nada copiado, Ctrl+D no hace nada', () => {
    const withClip = mountEditor({ clipboard: [firstBeat(exerciseDoc())], copied: [] });
    press('v', { ctrlKey: true });
    expect(withClip.dispatchCommand).toHaveBeenCalledTimes(1);
    press('d', { ctrlKey: true });
    expect(withClip.dispatchCommand).toHaveBeenCalledTimes(1);
  });

  it('Ctrl+2 elige la voz 2 y vuelve al primer pulso', () => {
    const ed = mountEditor();
    press('2', { ctrlKey: true });
    const update = ed.setCursor.mock.calls[0]![0] as (c: CursorPosition) => CursorPosition;
    expect(update({ ...ed.cursor, beatIndex: 3 })).toMatchObject({ voiceIndex: 1, beatIndex: 0 });
  });

  it('las flechas mueven el cursor (Shift+→ extiende la selección) y Alt+↑ pasa la nota a otra cuerda', () => {
    const ed = mountEditor();
    press('ArrowRight', { shiftKey: true });
    press('ArrowLeft');
    press('ArrowUp');
    press('ArrowDown');
    expect(ed.moveCaret.mock.calls).toEqual([
      [0, 1, 0, true],
      [0, -1, 0, false],
      [0, 0, 1, false],
      [0, 0, -1, false],
    ]);

    press('ArrowUp', { altKey: true });
    const moved = firstBeat(ed.getDoc()).notes[0]!;
    expect(moved.stringIndex).not.toBe(ed.note.stringIndex);
    expect(moved.midi).toBe(ed.note.midi);
  });

  it('dos dígitos seguidos escriben un traste de dos cifras', () => {
    const ed = mountEditor();
    press('1');
    press('2');
    expect(ed.writeFretAtCursor).toHaveBeenLastCalledWith(12);
  });

  it('Insert agrega un pulso, Supr lo borra, + / - cambian la duración y . los puntillos', () => {
    const ed = mountEditor();
    const count = () => ed.getDoc().tracks[0]!.bars[0]!.voices[0]!.beats.length;
    const before = count();
    press('Insert');
    expect(count()).toBe(before + 1);
    press('Delete');
    expect(ed.commands).toHaveLength(2);

    press('+');
    expect(ed.setStickyDuration).toHaveBeenLastCalledWith(4);
    expect(firstBeat(ed.getDoc()).duration).toBe(4);
    press('-');
    expect(ed.setStickyDuration).toHaveBeenLastCalledWith(16);

    press('.');
    expect(ed.setStickyDots).toHaveBeenLastCalledWith(1);
    expect(firstBeat(ed.getDoc()).dots).toBe(1);
  });

  it('R alterna silencio, L la ligadura y Shift+3 aplica tresillo', () => {
    const ed = mountEditor();
    press('r');
    expect(firstBeat(ed.getDoc()).isRest).toBe(true);

    const ed2 = mountEditor();
    press('l');
    expect(firstBeat(ed2.getDoc()).notes[0]!.tieDestination).toBe(!ed2.note.tieDestination);
    press('3', { shiftKey: true });
    expect(ed2.setStickyTuplet).toHaveBeenLastCalledWith({ enter: 3, in: 2 });
    expect(firstBeat(ed2.getDoc()).tuplet).toEqual({ enter: 3, in: 2 });
  });

  it('H, S, V, P, X, G y N alternan las técnicas de la nota', () => {
    const ed = mountEditor();
    for (const key of ['h', 's', 'v', 'p', 'x', 'g', 'n']) press(key);
    const n = firstBeat(ed.getDoc()).notes[0]!;
    expect(n.hammerOrPull).toBe(true);
    expect(n.slideOut).toBe('legato');
    expect(n.vibrato).toBe('slight');
    expect(n.palmMute).toBe(true);
    expect(n.deadNote).toBe(true);
    expect(n.ghostNote).toBe(true);
    expect(n.harmonic).toBe('natural');
  });

  it('no se dispara mientras se escribe en un campo ni con un diálogo modal abierto', () => {
    const ed = mountEditor();
    const input = container.querySelector('input')!;
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    });
    expect(ed.dispatchCommand).not.toHaveBeenCalled();

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(dialog);
    press('z', { ctrlKey: true });
    expect(ed.handleUndo).not.toHaveBeenCalled();
    dialog.remove();

    press('q');
    expect(ed.dispatchCommand).not.toHaveBeenCalled();
  });

  it('al desmontar el editor deja de escuchar el teclado', () => {
    const ed = mountEditor();
    act(() => root.unmount());
    root = createRoot(container);
    press('z', { ctrlKey: true });
    expect(ed.handleUndo).not.toHaveBeenCalled();
  });

  it('en teclado español acepta tresillo por e.code/Alt+3 y en Modo Partitura dispara sus atajos (Spec 046)', () => {
    const edEs = mountEditor();
    press('·', { code: 'Digit3', shiftKey: true });
    expect(firstBeat(edEs.getDoc()).tuplet).toEqual({ enter: 3, in: 2 });

    let doc = exerciseDoc();
    const beat = firstBeat(doc);
    const note = beat.notes[0]!;
    const fretBufferRef = { current: resetFretBuffer() as FretBufferState };
    const callbacks = {
      onStaffLetter: vi.fn(),
      onStaffMovePitch: vi.fn(),
      onStaffAlterSemitone: vi.fn(),
      onStaffOctave: vi.fn(),
      onToggleEnharmonic: vi.fn(),
      onDeleteStaffNote: vi.fn(),
    };
    function StaffHarness() {
      useEditorShortcuts({
        editorMode: 'staff',
        cursor: { trackIndex: 0, voiceIndex: 0, barIndex: 0, beatIndex: 0, stringIndex: note.stringIndex },
        setCursor: vi.fn(),
        selectionRange: null,
        clipboard: [],
        activeBeat: beat,
        activeNote: note,
        stickyDuration: 8,
        stickyDots: 0,
        stickyTuplet: undefined,
        maxFret: 24,
        fretBufferRef,
        setStickyDuration: vi.fn(),
        setStickyDots: vi.fn(),
        setStickyTuplet: vi.fn(),
        setStatusMsg: vi.fn(),
        copySelectedRange: vi.fn(() => []),
        moveCaret: vi.fn(),
        writeFretAtCursor: vi.fn(),
        dispatchCommand: vi.fn((cmd: ScoreCommand) => {
          doc = cmd.execute(doc);
          return doc;
        }),
        handleUndo: vi.fn(),
        handleRedo: vi.fn(),
        ...callbacks,
      });
      return null;
    }
    act(() => root.render(<StaffHarness />));
    press('f');
    press('A', { shiftKey: true });
    press('3');
    press('ArrowUp');
    press('ArrowDown', { shiftKey: true });
    press('ArrowUp', { altKey: true });
    press('j');
    press('Delete');

    expect(callbacks.onStaffLetter).toHaveBeenNthCalledWith(1, 'F', false);
    expect(callbacks.onStaffLetter).toHaveBeenNthCalledWith(2, 'A', true);
    expect(firstBeat(doc).duration).toBe(4);
    expect(callbacks.onStaffMovePitch).toHaveBeenCalledWith(1);
    expect(callbacks.onStaffAlterSemitone).toHaveBeenCalledWith(-1);
    expect(callbacks.onStaffOctave).toHaveBeenCalledWith(1);
    expect(callbacks.onToggleEnharmonic).toHaveBeenCalledTimes(1);
    expect(callbacks.onDeleteStaffNote).toHaveBeenCalledTimes(1);
  });
});
