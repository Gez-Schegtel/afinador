// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScoreDocument } from '../../core/tabs/model';
import { ScaleGym } from './ScaleGym';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  localStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderGym(
  saved: Record<string, unknown> = {},
  onOpenInDictionary = vi.fn<(params: { root?: string; qualityId?: string; tuningId?: string }) => void>()
) {
  localStorage.setItem('endurend_scale_gym', JSON.stringify(saved));
  const onPractice = vi.fn<(doc: ScoreDocument) => void>();
  act(() => {
    root.render(
      <ScaleGym
        onPracticeDocument={onPractice}
        onSaveDocument={async () => {}}
        onOpenInDictionary={onOpenInDictionary}
      />
    );
  });
  return onPractice;
}

/** El `<select>` del campo cuya etiqueta empieza con `label`. */
function field(label: string): HTMLSelectElement {
  const span = [...container.querySelectorAll('.gym-field > span')].find((s) =>
    s.textContent?.startsWith(label)
  );
  const select = span?.parentElement?.querySelector('select');
  if (!select) throw new Error(`No hay campo «${label}»`);
  return select;
}

const optionTexts = (select: HTMLSelectElement) => [...select.options].map((o) => o.text);

function choose(select: HTMLSelectElement, value: string) {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Gimnasio de Escalas (Specs 010 y 015)', () => {
  it('ofrece las posiciones reales por todo el mástil con rango y nombre CAGED cuando aplica', () => {
    renderGym({ scaleId: 'dorian', rootPc: 2, system: '3nps', neckFrets: 22 });
    const opts3nps = optionTexts(field('Posición'));
    expect(opts3nps).toHaveLength(11);
    expect(opts3nps[0]).toBe('Posición 1 · trastes 0–5 · desde 4.ª cuerda al aire');
    expect(opts3nps[0]).not.toContain('forma de');

    choose(field('Digitación'), 'caged');
    const optsCaged = optionTexts(field('Posición'));
    expect(optsCaged).toHaveLength(9);
    // El selector no incluye «forma de …» ni en escritorio: no entraba en la columna de 380 px
    // (auditoría U3, decisión del 07/12/2026); la forma sigue en la leyenda del diapasón.
    expect(optsCaged[0]).toBe('Posición 1 · trastes 0–3 · desde 4.ª cuerda al aire');
    expect(optsCaged.some((o) => o.includes('forma de'))).toBe(false);
  });

  it('con la cromática no ofrece 3NPS y usa cajas aunque estuviera guardado', () => {
    renderGym({ scaleId: 'chromatic', system: '3nps', neckFrets: 22 });
    const systems = field('Digitación');
    expect([...systems.options].map((o) => o.value)).not.toContain('3nps');
    expect(systems.value).toBe('caged');
  });

  it('en sweep muestra las inversiones con su traste, la cantidad de cuerdas y desactiva «desde la tónica»', () => {
    renderGym({ scaleId: 'arp-min', rootPc: 9, system: 'sweep', position: 3, neckFrets: 22 });
    expect(optionTexts(field('Posición'))).toEqual([
      'Posición 1 · traste 3 (desde ♭3)',
      'Posición 2 · traste 7 (desde 5)',
      'Posición 3 · traste 12 (desde 1)',
      'Posición 4 · traste 15 (desde ♭3)',
    ]);
    expect(optionTexts(field('Cuerdas del sweep'))).toEqual(['3 cuerdas', '4 cuerdas', '5 cuerdas']);
    const fromRoot = [...container.querySelectorAll('label.toggle-row')]
      .find((l) => l.textContent?.includes('Empezar y terminar'))!
      .querySelector('input')!;
    expect(fromRoot.disabled).toBe(true);
  });

  it('«Practicar ahora» genera la partitura con la posición y la armadura elegidas', () => {
    const onPractice = renderGym({ scaleId: 'ionian', rootPc: 10, system: 'caged', position: 2, neckFrets: 22 });
    const button = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Practicar ahora'
    )!;
    act(() => button.click());
    expect(onPractice).toHaveBeenCalledTimes(1);
    const doc = onPractice.mock.calls[0]![0];
    expect(doc.subtitle).toContain('Pos. 2');
    // «A♯ / B♭» mayor se escribe como Si♭ mayor (2 bemoles), no como La♯ mayor.
    expect(doc.title).toBe('Jónico (Mayor) en B♭');
    expect(doc.masterBars[0]!.keySignature.fifths).toBe(-2);
  });

  it('el selector Trastes respeta el valor por defecto de cada instrumento y amplía las posiciones (Spec 015 §2.1)', () => {
    renderGym({ scaleId: 'pentatonic-minor', rootPc: 4, system: 'caged' });
    const fretsSel = field('Trastes');
    expect([...fretsSel.options].map((o) => o.value)).toEqual(['20', '21', '22', '24']);
    expect(fretsSel.value).toBe('22');
    const count22 = optionTexts(field('Posición')).length;

    choose(fretsSel, '24');
    expect(optionTexts(field('Posición')).length).toBeGreaterThan(count22);

    choose(fretsSel, '20');
    expect(optionTexts(field('Posición')).length).toBeLessThan(count22);

    const instSel = container.querySelector('select[aria-label="Instrumento"]') as HTMLSelectElement;
    choose(instSel, 'bass4');
    expect(field('Trastes').value).toBe('20');

    choose(instSel, 'bass5');
    expect(field('Trastes').value).toBe('24');

    choose(instSel, 'bass6');
    expect(field('Trastes').value).toBe('24');

    choose(instSel, 'guitar7');
    expect(field('Trastes').value).toBe('22');
  });

  it('migra una posición guardada vieja sin neckFrets a la posición que contiene su traste inicial (Spec 015 §2.6)', () => {
    renderGym({ scaleId: 'pentatonic-minor', rootPc: 9, system: 'caged', position: 1 });
    const posSelect = field('Posición');
    expect(posSelect.value).toBe('3');
    expect(posSelect.selectedOptions[0]?.text).toBe(
      'Posición 3 · trastes 5–8 · desde 6.ª cuerda, traste 5'
    );
  });

  it('permite elegir posición tocando franjas, botones ◀ ▶ y flechas del teclado, y persiste etiquetas, vertical y zurdo (Spec 015 §2.4)', () => {
    localStorage.setItem(
      'endurend_practice_prefs',
      JSON.stringify({ zoomPct: 125, leftHanded: false })
    );
    renderGym({ scaleId: 'pentatonic-minor', rootPc: 9, system: 'caged', position: 1, neckFrets: 22 });

    // Clic en franja 4 actualiza el selector Posición
    const band4 = container.querySelector('[data-position-band="4"]');
    expect(band4).not.toBeNull();
    act(() => {
      band4!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(field('Posición').value).toBe('4');

    // Botones anterior / siguiente y flechas de teclado
    const prevBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Posición anterior')
    )!;
    act(() => prevBtn.click());
    expect(field('Posición').value).toBe('3');

    const viewport = container.querySelector('.neck-viewport') as HTMLDivElement;
    act(() => {
      viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(field('Posición').value).toBe('4');

    // Cambio de etiquetas a Intervalo y toggles de Mástil vertical y Zurdo
    const intervalBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Intervalo'
    )!;
    const vertBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Mástil vertical'
    )!;
    const leftBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Zurdo'
    )!;
    act(() => {
      intervalBtn.click();
      vertBtn.click();
      leftBtn.click();
    });

    const noteTexts = [...container.querySelectorAll('[data-note-label]')].map((el) => el.textContent);
    expect(noteTexts).toContain('T');
    expect(noteTexts).toContain('3m');

    const savedGym = JSON.parse(localStorage.getItem('endurend_scale_gym') ?? '{}') as Record<string, unknown>;
    expect(savedGym.labelMode).toBe('interval');
    expect(savedGym.verticalNeck).toBe(true);

    const savedPractice = JSON.parse(localStorage.getItem('endurend_practice_prefs') ?? '{}') as Record<
      string,
      unknown
    >;
    expect(savedPractice.leftHanded).toBe(true);
    expect(savedPractice.zoomPct).toBe(125);
  });

  it('ofrece «Recorrido por el mástil» y «Escala diagonal (3NPS)» cuando la escala admite 3NPS (Spec 015 §2.5)', () => {
    const onPractice = renderGym({
      scaleId: 'ionian',
      rootPc: 7, // Sol
      system: 'caged',
      neckFrets: 22,
    });
    const patternSelect = field('Patrón melódico');
    expect([...patternSelect.options].map((o) => o.value)).toContain('neck-tour');
    choose(patternSelect, 'neck-tour');

    const diagLabel = [...container.querySelectorAll('label.toggle-row')].find((l) =>
      l.textContent?.includes('Escala diagonal (3NPS)')
    );
    expect(diagLabel).toBeDefined();
    const diagCheckbox = diagLabel!.querySelector('input')!;
    expect(diagCheckbox.checked).toBe(false);

    act(() => diagCheckbox.click());
    expect(diagCheckbox.checked).toBe(true);
    const savedGym = JSON.parse(localStorage.getItem('endurend_scale_gym') ?? '{}') as Record<string, unknown>;
    expect(savedGym.diagonal3nps).toBe(true);
    expect(container.querySelector('.neck-nav-summary')?.textContent).toContain('Escala diagonal (3NPS)');

    const practiceBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Practicar ahora'
    )!;
    act(() => practiceBtn.click());
    const doc = onPractice.mock.calls[0]![0];
    expect(doc.subtitle).toContain('Escala diagonal (3NPS)');
    const firstNote = doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!;
    const lastBar = doc.tracks[0]!.bars[doc.tracks[0]!.bars.length - 1]!;
    const lastNotes = lastBar.voices[0]!.beats.filter((b) => !b.isRest).flatMap((b) => b.notes);
    expect(firstNote.midi % 12).toBe(7);
    expect(lastNotes[lastNotes.length - 1]!.midi % 12).toBe(7);

    // En la cromática no se ofrece Escala diagonal (3NPS)
    choose(field('Categoría'), 'pentatonic-exotic');
    choose(field('Escala / Arpegio'), 'chromatic');
    const hiddenDiag = [...container.querySelectorAll('label.toggle-row')].find((l) =>
      l.textContent?.includes('Escala diagonal (3NPS)')
    );
    expect(hiddenDiag).toBeUndefined();
  });

  it('nombra posiciones CAGED y notas del diapasón con letras inglesas (Spec 039 §5)', () => {
    renderGym({ scaleId: 'aeolian', rootPc: 9, system: 'caged', neckFrets: 22, labelMode: 'note' });
    const bandLabels = [...container.querySelectorAll('[data-position-band]')].map(
      (el) => el.getAttribute('aria-label') ?? ''
    );
    expect(bandLabels.some((l) => l.endsWith('forma de Am'))).toBe(true);
    expect(bandLabels.some((l) => l.endsWith('forma de Em'))).toBe(true);
    const bandTexts = [...container.querySelectorAll('[data-position-band]')].map((el) => el.textContent ?? '');
    expect(bandTexts.some((t) => /· (Am|Em|Gm|Dm|Cm)$/.test(t))).toBe(true);

    const latin = /^(Do|Re|Mi|Fa|Sol|La|Si)(♯|♭)?$/;
    const noteTexts = [...container.querySelectorAll('[data-note-label]')].map((el) => el.textContent ?? '');
    expect(noteTexts).toContain('C');
    expect(noteTexts).toContain('A');
    expect(noteTexts.filter((t) => latin.test(t))).toEqual([]);
    for (const l of bandLabels) expect(l).not.toMatch(/forma de (Mi|La|Sol|Re|Do)m?$/);
  });

  it('la alterada de Do escribe siete letras pero el diapasón conserva sus grados visibles (Spec 033 §2.2)', () => {
    renderGym({ scaleId: 'altered', rootPc: 0, system: 'caged', neckFrets: 22, labelMode: 'degree' });
    const labels = new Set([...container.querySelectorAll('[data-note-label]')].map((el) => el.textContent));
    for (const deg of ['1', '♭2', '♯2', '3', '♭5', '♯5', '♭7']) expect(labels).toContain(deg);
    for (const spelling of ['♭3', '♭4', '♭6']) expect(labels).not.toContain(spelling);

    expect(container.textContent).toContain('C  D♭  E♭  F♭  G♭  A♭  B♭');
    expect(container.querySelector('[data-dominant-spelling]')?.textContent).toBe(
      'Sobre el dominante: ♭2 = D♭, ♯2 = E♭ (suena como D♯), 3 = F♭ (suena como E), ♭5 = G♭, ♯5 = A♭ (suena como G♯), ♭7 = B♭'
    );

    const chordBtns = [...container.querySelectorAll('[data-harmony-chord]')];
    expect(chordBtns[0]!.textContent).toContain('iø7');
    expect(chordBtns[0]!.textContent).toContain('Cm7♭5');
    expect(chordBtns[3]!.textContent).toContain('♭IV+maj7');
  });

  it('explica con un «i» las dobles alteraciones de la escala elegida (Spec 043)', () => {
    renderGym({ scaleId: 'altered', rootPc: 5, system: 'caged', neckFrets: 22 });
    expect(container.textContent).toContain('F  G♭  A♭  B𝄫  C♭  D♭  E♭');
    // Los acordes de cada grado son botones de un grupo, sin `role="listitem"` (axe `aria-allowed-attr`).
    const grid = container.querySelector('.harmony-grid')!;
    expect(grid.getAttribute('role')).toBe('group');
    expect(grid.querySelectorAll('[role="listitem"]')).toHaveLength(0);
    const tip = [...container.querySelectorAll<HTMLButtonElement>('.info-tip-btn')].find((b) =>
      b.getAttribute('aria-label')?.startsWith('Cómo se escribe la ')
    );
    expect(tip).toBeTruthy();
    act(() => tip!.click());
    expect(document.getElementById(tip!.getAttribute('aria-controls')!)!.textContent).toContain(
      'Esta escala lleva B𝄫, que suena como A.'
    );
    act(() => root.unmount());
    root = createRoot(container);
    // Tónica D♯ / E♭: el Gimnasio escribe la blues menor en D♯ (sin dobles), así que no hay «i».
    renderGym({ scaleId: 'blues-minor', rootPc: 3, system: 'caged', neckFrets: 22 });
    expect(container.textContent).toContain('D♯  F♯  G♯  A  A♯  C♯');
    expect(container.querySelectorAll('.info-tip')).toHaveLength(0);
  });

  it('muestra la enarmonía del cifrado en las notas del acorde elegido (Em6 con D♭, Spec 033 §2.3)', () => {
    renderGym({ scaleId: 'double-harmonic', rootPc: 0, system: 'caged', neckFrets: 22 });
    const iii = container.querySelector('[data-harmony-chord="2"]') as HTMLElement;
    act(() => iii.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(container.querySelector('.harmony-action-info')?.textContent).toContain('E G B D♭ (= C♯)');
  });

  it('muestra la tabla «Acordes de la escala», relativas, «Ver en el diccionario» y acompañamiento de progresión (Spec 016 §2.3–2.6)', () => {
    const onOpenDict = vi.fn<(params: { root?: string; qualityId?: string; tuningId?: string }) => void>();
    const onPractice = renderGym(
      { scaleId: 'ionian', rootPc: 0, system: 'caged', neckFrets: 22, modalDrone: false },
      onOpenDict
    );

    // Migración de modalDrone: false → backing: 'none'
    const backingSel = field('Acompañamiento');
    expect(backingSel.value).toBe('none');
    choose(backingSel, 'progression');
    expect(container.textContent).toContain('C – F – G – C');

    // Tabla de 7 grados en C jónico (cuatríadas por defecto)
    const chordBtns = [...container.querySelectorAll('[data-harmony-chord]')];
    expect(chordBtns).toHaveLength(7);
    expect(chordBtns[0]!.textContent).toContain('Cmaj7');
    expect(chordBtns[6]!.textContent).toContain('Bm7♭5');

    // Conmutar a tríadas y comprobar persistencia
    const triadsBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Tríadas')!;
    act(() => triadsBtn.click());
    expect([...container.querySelectorAll('[data-harmony-chord]')][1]!.textContent).toContain('Dm');

    // Seleccionar grado 2 (Dm) y tocar «Ver en el diccionario»
    act(() => chordBtns[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const dictAction = container.querySelector('[data-open-dictionary]') as HTMLElement;
    expect(dictAction).not.toBeNull();
    act(() => dictAction.click());
    expect(onOpenDict).toHaveBeenCalledWith({
      root: 'D',
      qualityId: 'min',
      tuningId: 'guitar6-standard',
    });

    // Escalas relativas: tocar D dórico cambia escala y tonalidad del gimnasio
    expect(container.textContent).toContain('C jónico = 1.er modo de C mayor');
    const dorianChip = [...container.querySelectorAll('[data-relative-scale]')].find((b) =>
      b.textContent?.includes('D dórico')
    ) as HTMLElement;
    expect(dorianChip).toBeDefined();
    act(() => dorianChip.click());
    expect(field('Escala / Arpegio').value).toBe('dorian');
    expect(field('Tonalidad').value).toBe('2');

    // Practicar con backing 'progression' genera pista de progresión (Dm7 - G7 - Dm7...)
    const practiceBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Practicar ahora'
    )!;
    act(() => practiceBtn.click());
    const doc = onPractice.mock.calls[0]![0];
    expect(doc.tracks.some((t) => t.id === 'track-drone')).toBe(true);
  });

  it('ofrece «Repetir la nota del giro» por defecto activada en terceras/grupos y la aplica al desmarcarla (Spec 020 §2.1)', () => {
    const onPractice = renderGym({
      scaleId: 'dorian',
      rootPc: 2,
      system: 'caged',
      position: 1,
      pattern: 'thirds',
    });

    const repeatLabel = [...container.querySelectorAll('label.toggle-row')].find((l) =>
      l.textContent?.includes('Repetir la nota del giro')
    );
    expect(repeatLabel).toBeDefined();
    const repeatCheckbox = repeatLabel!.querySelector('input')!;
    expect(repeatCheckbox.checked).toBe(true);

    const practiceBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Practicar ahora'
    )!;
    act(() => practiceBtn.click());
    const docWithRepeat = onPractice.mock.calls[0]![0];

    act(() => repeatCheckbox.click());
    expect(repeatCheckbox.checked).toBe(false);
    const savedGym = JSON.parse(localStorage.getItem('endurend_scale_gym') ?? '{}') as Record<string, unknown>;
    expect(savedGym.repeatTurn).toBe(false);

    act(() => practiceBtn.click());
    const docNoRepeat = onPractice.mock.calls[1]![0];
    const peakCount = (doc: typeof docWithRepeat) => {
      const midis = doc.tracks[0]!.bars.flatMap((b) =>
        b.voices[0]!.beats.filter((bt) => !bt.isRest).flatMap((bt) => bt.notes.map((n) => n.midi))
      );
      const maxMidi = Math.max(...midis);
      return midis.filter((m) => m === maxMidi).length;
    };
    expect(peakCount(docWithRepeat)).toBeGreaterThan(peakCount(docNoRepeat));
    expect(peakCount(docNoRepeat)).toBe(1);

    // No se muestra en patrones que no tienen giro con nota duplicada (p. ej. asc-desc).
    choose(field('Patrón melódico'), 'asc-desc');
    const hiddenRepeat = [...container.querySelectorAll('label.toggle-row')].find((l) =>
      l.textContent?.includes('Repetir la nota del giro')
    );
    expect(hiddenRepeat).toBeUndefined();
  });
});

describe('Gimnasio de Escalas: empezar desde una tónica (Spec 029)', () => {
  const practice = (onPractice: ReturnType<typeof renderGym>) => {
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Practicar ahora')!;
    act(() => button.click());
    return onPractice.mock.calls[onPractice.mock.calls.length - 1]![0];
  };

  it('el título del ejercicio generado suma la tónica de partida (§2.3)', () => {
    const onPractice = renderGym({ scaleId: 'blues-minor', rootPc: 4, system: 'caged', position: 4, neckFrets: 22 });
    const doc = practice(onPractice);
    expect(doc.subtitle).toBe('Caja / Posición fija (CAGED) · Pos. 4 (desde 5.ª cuerda, traste 7) · Estándar');
    const firstNote = doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!;
    expect({ stringIndex: firstNote.stringIndex, fret: firstNote.fret }).toEqual({ stringIndex: 1, fret: 7 });
  });

  it('sin «Empezar y terminar en la tónica» el título no promete una tónica de partida', () => {
    const onPractice = renderGym({
      scaleId: 'blues-minor',
      rootPc: 4,
      system: 'caged',
      position: 4,
      neckFrets: 22,
      fromRoot: false,
    });
    expect(practice(onPractice).subtitle).toBe('Caja / Posición fija (CAGED) · Pos. 4 · Estándar');
  });

  it('tocar una tónica del mástil elige su posición; si ninguna empieza ahí, avisa cuál eligió (§2.2)', () => {
    renderGym({ scaleId: 'blues-minor', rootPc: 4, system: 'caged', position: 1, neckFrets: 22 });
    expect(container.textContent).toContain('También podés tocar una tónica del mástil para empezar desde ahí');

    act(() => {
      container.querySelector('[data-root-target="1:7"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(field('Posición').value).toBe('4');
    expect(container.textContent).not.toContain('Ninguna posición empieza en esta nota');

    act(() => {
      container.querySelector('[data-root-target="5:12"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const chosen = field('Posición').value;
    expect(container.querySelector('[role="status"].neck-root-notice')?.textContent).toBe(
      `Ninguna posición empieza en esta nota; se eligió la Posición ${chosen}, que la incluye.`
    );

    // Elegir otra posición por otro medio borra el aviso.
    choose(field('Posición'), '2');
    expect(container.textContent).not.toContain('Ninguna posición empieza en esta nota');
  });
});
