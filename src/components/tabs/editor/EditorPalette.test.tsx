// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState, type SetStateAction } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findScale } from '../../../core/music/scales';
import { parsePitchName } from '../../../core/music/spelling';
import { findTuning } from '../../../core/music/tunings';
import type { CursorPosition, ScoreCommand } from '../../../core/tabs/commands';
import type { ScoreDocument } from '../../../core/tabs/model';
import type { BaseDuration, DotCount, TupletRatio } from '../../../core/tabs/rhythm';
import { generateScaleExercise } from '../../../core/tabs/scale-generator';
import { EditorPalette } from './EditorPalette';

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

const startDoc = (): ScoreDocument =>
  generateScaleExercise({
    id: 'paleta',
    title: 'Paleta',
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

/** Paleta conectada a un documento real, como en el editor (los comandos se ejecutan). */
function mountPalette() {
  const spies = {
    onOpenChordModal: vi.fn(),
    onOpenBendModal: vi.fn(),
    onToggleInspector: vi.fn(),
    onToggleInstrumentInput: vi.fn(),
    onToggleSplitChordPro: vi.fn(),
  };
  const state: { doc: ScoreDocument; cursor: CursorPosition; labels: string[] } = {
    doc: startDoc(),
    cursor: { trackIndex: 0, voiceIndex: 0, barIndex: 0, beatIndex: 0, stringIndex: 0 },
    labels: [],
  };
  state.cursor = { ...state.cursor, stringIndex: state.doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!.stringIndex };

  function Harness() {
    const [doc, setDoc] = useState(state.doc);
    const [cursor, setCursorState] = useState(state.cursor);
    const [dur, setDur] = useState<BaseDuration>(8);
    const [dots, setDots] = useState<DotCount>(0);
    const [tuplet, setTuplet] = useState<TupletRatio | undefined>(undefined);
    state.doc = doc;
    state.cursor = cursor;
    const beat = doc.tracks[0]!.bars[cursor.barIndex]?.voices[cursor.voiceIndex]?.beats[cursor.beatIndex];
    return (
      <EditorPalette
        cursor={cursor}
        stickyDuration={dur}
        stickyDots={dots}
        stickyTuplet={tuplet}
        activeBeat={beat}
        activeNote={beat?.notes.find((n) => n.stringIndex === cursor.stringIndex)}
        currentMasterBar={doc.masterBars[cursor.barIndex]}
        masterBarCount={doc.masterBars.length}
        trackCount={doc.tracks.length}
        maxFret={24}
        showInspector={false}
        showInstrumentInput
        showSplitChordPro={false}
        onSetStickyDuration={setDur}
        onSetStickyDots={setDots}
        onSetStickyTuplet={setTuplet}
        onDispatchCommand={(cmd: ScoreCommand) => {
          state.labels.push(cmd.label);
          setDoc((d) => cmd.execute(d));
        }}
        onSetCursor={(a: SetStateAction<CursorPosition>) => setCursorState(a)}
        {...spies}
      />
    );
  }
  act(() => root.render(<Harness />));
  return { state, ...spies };
}

const button = (text: string) => {
  const b = [...container.querySelectorAll('button')].find((x) => x.textContent?.trim() === text);
  if (!b) throw new Error(`Sin botón «${text}»`);
  return b;
};
const click = (text: string) => act(() => button(text).click());
const field = (label: string) =>
  [...container.querySelectorAll('label')]
    .find((l) => l.querySelector('span')?.textContent === label)!
    .querySelector('input, select') as HTMLInputElement | HTMLSelectElement;
const setterFor = (el: HTMLElement) =>
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!;
function type(el: HTMLInputElement | HTMLSelectElement, value: string, event = 'input') {
  act(() => {
    setterFor(el).call(el, value);
    el.dispatchEvent(new Event(event === 'input' && el.tagName === 'SELECT' ? 'change' : event, { bubbles: true }));
  });
}
const beat0 = (doc: ScoreDocument) => doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!;

describe('EditorPalette (Spec 013): la paleta edita el documento', () => {
  it('duración, puntillo, silencio y tresillo cambian el pulso y marcan el botón activo', () => {
    const { state } = mountPalette();
    expect(button('𝅘𝅥𝅮 Corchea').className).toContain('is-active');
    click('𝅘𝅥 Negra');
    expect(beat0(state.doc).duration).toBe(4);
    expect(button('𝅘𝅥 Negra').className).toContain('is-active');

    click('Puntillo (0)');
    expect(beat0(state.doc).dots).toBe(1);
    click('Puntillo (1)');
    expect(beat0(state.doc).dots).toBe(2);

    click('Silencio (R)');
    expect(beat0(state.doc).isRest).toBe(true);
    expect(button('Silencio (R)').className).toContain('is-active');

    click('Tresillo (3)');
    expect(beat0(state.doc).tuplet).toEqual({ enter: 3, in: 2 });
    click('Tresillo (3)');
    expect(beat0(state.doc).tuplet).toBeUndefined();
  });

  it('inserta «+ Tresillo», cambia armadura con propagación, compás, repeticiones y alteración', () => {
    const { state } = mountPalette();
    const startBeats = state.doc.tracks[0]!.bars[0]!.voices[0]!.beats.length;
    click('+ Tresillo');
    expect(state.doc.tracks[0]!.bars[0]!.voices[0]!.beats.length).toBe(startBeats + 3);
    expect(state.doc.tracks[0]!.bars[0]!.voices[0]!.beats[1]!.tuplet).toEqual({ enter: 3, in: 2 });

    type(field('Armadura'), '2');
    type(field('Modo tonal'), 'minor');
    expect(state.doc.masterBars.every((m) => m.keySignature.fifths === 2 && m.keySignature.mode === 'minor')).toBe(true);

    click('Inicio |:');
    expect(state.doc.masterBars[0]!.repeatStart).toBe(true);
    type(field('Fin :|'), '2');
    expect(state.doc.masterBars[0]!.repeatEndCount).toBe(2);
    type(field('Casilla'), '1');
    expect(state.doc.masterBars[0]!.alternateEndings).toEqual([1]);

    const sharpBtn = container.querySelector('button[aria-label="Alteración Sostenido"]') as HTMLButtonElement;
    act(() => sharpBtn.click());
    expect(beat0(state.doc).notes[0]!.spelledAccidental).toBe(1);
    click('Enarm.');
    expect(beat0(state.doc).notes[0]!.spelledAccidental).not.toBe(1);
  });

  it('agrega y borra pulsos y compases; «- Compás» se desactiva con un solo compás', () => {
    const { state } = mountPalette();
    const bars = () => state.doc.masterBars.length;
    const beats = () => state.doc.tracks[0]!.bars[0]!.voices[0]!.beats.length;
    const startBeats = beats();
    click('+ Pulso (Ins)');
    expect(beats()).toBe(startBeats + 1);
    click('Borrar pulso');
    expect(beats()).toBe(startBeats);

    const startBars = bars();
    click('+ Compás');
    expect(bars()).toBe(startBars + 1);
    click('- Compás');
    expect(bars()).toBe(startBars);
    while (bars() > 1) click('- Compás');
    expect(button('- Compás').disabled).toBe(true);
  });

  it('las técnicas se aplican a la nota del cursor y se marcan como activas', () => {
    const { state } = mountPalette();
    for (const t of ['H/P', 'Slide', 'Vibrato', 'PM', 'Let Ring', 'Dead (X)', 'Ghost', 'Armónico', 'Ligadura (L)']) {
      click(t);
      expect(button(t).className, t).toContain('is-active');
    }
    const n = beat0(state.doc).notes[0]!;
    expect(n).toMatchObject({
      hammerOrPull: true,
      slideOut: 'legato',
      palmMute: true,
      letRing: true,
      deadNote: true,
      ghostNote: true,
      harmonic: 'natural',
      tieDestination: true,
    });
    expect(n.vibrato).not.toBe('none');
  });

  it('Alt+↑ / Alt+↓ Cuerda mueven la nota a otra cuerda sin cambiar su altura', () => {
    const { state } = mountPalette();
    const before = beat0(state.doc).notes[0]!;
    click('Alt+↑ Cuerda');
    const after = beat0(state.doc).notes[0]!;
    expect(after.stringIndex).not.toBe(before.stringIndex);
    expect(after.midi).toBe(before.midi);
  });

  it('dinámica, acorde, sección y letra se guardan en el pulso o el compás', () => {
    const { state } = mountPalette();
    type(field('Dinámica'), 'ff');
    expect(beat0(state.doc).dynamic).toBe('ff');
    type(field('Acorde pulso') as HTMLInputElement, 'Am7');
    expect(beat0(state.doc).chordSymbol).toBe('Am7');
    type(field('Sección') as HTMLInputElement, 'Riff');
    expect(state.doc.masterBars[0]!.section?.text).toBe('Riff');
    type(field('Sección') as HTMLInputElement, '');
    expect(state.doc.masterBars[0]!.section).toBeUndefined();
    type(field('Letra bajo pulso') as HTMLInputElement, 'la');
    expect(beat0(state.doc).lyrics).toBe('la');
  });

  it('escribir un tempo nuevo en «BPM compás» sobre el campo vacío deja ese tempo (regresión Q8)', () => {
    const { state } = mountPalette();
    const bpm = field('BPM compás') as HTMLInputElement;
    // Teclear «120» tras borrar el campo: antes cada tecla se acotaba a 25–350 y quedaba en 350.
    type(bpm, '');
    for (const key of '120') type(bpm, bpm.value + key);
    expect(bpm.value).toBe('120');
    expect(state.doc.masterBars[0]!.tempoChanges[0]!.bpm).toBe(120);

    // Fuera de rango se acota al salir del campo; vacío vuelve al tempo vigente.
    type(bpm, '900');
    act(() => bpm.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(state.doc.masterBars[0]!.tempoChanges[0]!.bpm).toBe(350);
    expect(bpm.value).toBe('350');
    type(bpm, '');
    act(() => bpm.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    expect(bpm.value).toBe('350');
  });

  it('Voz 1 / Voz 2 mueven el cursor y los botones de paneles avisan al editor', () => {
    const p = mountPalette();
    click('Voz 2');
    expect(p.state.cursor.voiceIndex).toBe(1);
    expect(button('Voz 2').className).toContain('is-active');
    click('Voz 1');
    expect(p.state.cursor.voiceIndex).toBe(0);

    click('Curva Bend / Whammy');
    click('Pistas (1)');
    click('Diapasón / Teclado');
    click('Editor ChordPro');
    expect(p.onOpenBendModal).toHaveBeenCalledTimes(1);
    expect(p.onToggleInspector).toHaveBeenCalledTimes(1);
    expect(p.onToggleInstrumentInput).toHaveBeenCalledTimes(1);
    expect(p.onToggleSplitChordPro).toHaveBeenCalledTimes(1);
    expect(button('Diapasón / Teclado').className).toContain('is-active');
  });

  it('soporta cuatrillo (4:3), doble barra ||, calderón 𝄐 y abrir el selector modal de acorde (Spec 047)', () => {
    const p = mountPalette();
    type(field('Grupo irregular'), '4:3');
    click('+ Grupo (4:3)');
    expect(p.state.doc.tracks[0]!.bars[0]!.voices[0]!.beats[1]!.tuplet).toEqual({ enter: 4, in: 3 });

    click('Doble barra ||');
    expect(p.state.doc.masterBars[0]!.isDoubleBar).toBe(true);
    expect(button('Doble barra ||').className).toContain('is-active');

    click('Calderón 𝄐');
    expect(p.state.doc.masterBars[0]!.fermata).toBe(true);
    expect(button('Calderón 𝄐').className).toContain('is-active');

    const chooseChordBtn = container.querySelector(
      'button[aria-label="Elegir acorde para el pulso"]'
    ) as HTMLButtonElement;
    act(() => chooseChordBtn.click());
    expect(p.onOpenChordModal).toHaveBeenCalledTimes(1);
  });
});
