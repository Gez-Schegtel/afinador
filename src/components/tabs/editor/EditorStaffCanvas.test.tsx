// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInsertTupletGroupCommand,
  createSetBeatDurationCommand,
  createSetStaffNoteCommand,
  createUpdateBeatPropsCommand,
  createUpdateMasterBarCommand,
} from '../../../core/tabs/commands';
import { createEmptyScoreDocument } from '../../../core/tabs/model';
import { EditorStaffCanvas } from './EditorStaffCanvas';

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
});

describe('EditorStaffCanvas (Spec 046)', () => {
  it('dibuja Clave de Fa con armadura 2♭, acorde, becuadro y corchete de tresillo, y dispara clic en pentagrama', () => {
    let doc = createEmptyScoreDocument({
      id: 'staff-test',
      title: 'Test Fa',
      clef: 'bass',
      family: 'other',
      tuning: [],
      barCount: 1,
      keySignature: { fifths: -2, mode: 'major' },
    });
    const pos = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };
    doc = createSetStaffNoteCommand(pos, { midi: 48, mode: 'replace' }).execute(doc); // C3
    doc = createSetStaffNoteCommand(pos, { midi: 51, mode: 'toggle-chord' }).execute(doc); // E♭3
    doc = createSetStaffNoteCommand(pos, {
      midi: 52,
      mode: 'toggle-chord',
      spelledAccidental: 0, // E♮3 forzado
    }).execute(doc);
    doc = createSetBeatDurationCommand(pos, { duration: 4 }).execute(doc);
    doc = createInsertTupletGroupCommand(pos, 8, { enter: 3, in: 2 }).execute(doc);

    const onWriteStaffPitch = vi.fn();
    const onSetCursor = vi.fn();
    const onSelectNoteId = vi.fn();
    const onDispatchCommand = vi.fn();

    act(() => {
      root.render(
        <EditorStaffCanvas
          doc={doc}
          cursor={pos}
          activeTrack={doc.tracks[0]}
          activeBar={doc.tracks[0]!.bars[0]}
          currentMasterBar={doc.masterBars[0]}
          activeNoteId={undefined}
          chordMode={false}
          onSetCursor={onSetCursor}
          onSelectNoteId={onSelectNoteId}
          onDispatchCommand={onDispatchCommand}
          onWriteStaffPitch={onWriteStaffPitch}
        />
      );
    });

    const svg = container.querySelector('.editor-staff-svg') as SVGSVGElement;
    expect(svg).not.toBeNull();
    // Clave de Fa + 2 bemoles de armadura + becuadro accidental + número 3 de tresillo
    expect(svg.textContent).toContain('𝄢');
    const accidentals = [...svg.querySelectorAll('.staff-accidental-glyph')].map(
      (n) => n.textContent
    );
    expect(accidentals.filter((s) => s === '♭')).toHaveLength(2);
    expect(accidentals).toContain('♮');
    expect(svg.querySelector('.staff-tuplet-bracket text')?.textContent).toBe('3');

    // Etiquetas accesibles en cifrado inglés
    const firstBeatBtn = container.querySelector('.editor-staff-beats-bar button') as HTMLButtonElement;
    expect(firstBeatBtn.getAttribute('aria-label')).toContain('C3 E♭3 E3');

    // Clic sobre el SVG en pulso 0, línea 1 (G2 = MIDI 43 en Clave de Fa real)
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: Number(svg.getAttribute('width')),
        height: Number(svg.getAttribute('height')),
        right: Number(svg.getAttribute('width')),
        bottom: Number(svg.getAttribute('height')),
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    act(() => {
      svg.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          clientX: 90,
          clientY: 104, // baseY = 104 -> paso 0 -> G2 (MIDI 43)
        })
      );
    });

    expect(onWriteStaffPitch).toHaveBeenCalledWith(43, {
      barIndex: 0,
      beatIndex: 0,
      addToChord: false,
    });
  });

  it('muestra cifrados de acordes, calderón 𝄐 y doble barra || sobre el pentagrama interactivo (Spec 047)', () => {
    let doc = createEmptyScoreDocument({
      id: 'lead-sheet-canvas',
      title: 'Lead Sheet',
      artist: 'Chick Corea',
      timeSignature: { numerator: 3, denominator: 4 },
      clef: 'treble',
      family: 'other',
      tuning: [],
      barCount: 1,
    });
    const pos = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };
    doc = createSetStaffNoteCommand(pos, { midi: 69, mode: 'replace' }).execute(doc);
    doc = createUpdateBeatPropsCommand(pos, { chordSymbol: 'Amaj7(♯11)' }).execute(doc);
    doc = createUpdateMasterBarCommand(0, { isDoubleBar: true, fermata: true }).execute(doc);

    act(() => {
      root.render(
        <EditorStaffCanvas
          doc={doc}
          cursor={pos}
          activeTrack={doc.tracks[0]}
          activeBar={doc.tracks[0]!.bars[0]}
          currentMasterBar={doc.masterBars[0]}
          activeNoteId={undefined}
          chordMode={false}
          onSetCursor={vi.fn()}
          onSelectNoteId={vi.fn()}
          onDispatchCommand={vi.fn()}
          onWriteStaffPitch={vi.fn()}
        />
      );
    });

    const svg = container.querySelector('.editor-staff-svg') as SVGSVGElement;
    expect(svg.querySelector('.staff-chord-symbol')?.textContent).toBe('Amaj7(♯11)');
    expect(svg.querySelector('.staff-fermata-glyph')?.textContent).toBe('𝄐');
    expect(svg.querySelectorAll('.staff-double-barline')).toHaveLength(1);
    const beatBtn = container.querySelector('.editor-staff-beats-bar button') as HTMLButtonElement;
    expect(beatBtn.getAttribute('aria-label')).toContain('acorde Amaj7(♯11)');
  });
});
