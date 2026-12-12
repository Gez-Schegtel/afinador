// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTIONARY_ROOTS } from '../core/music/chords';
import { findScale } from '../core/music/scales';
import { parsePitchName, samePitchName } from '../core/music/spelling';
import { findTuning, type InstrumentId } from '../core/music/tunings';
import { validateScoreDocument, type ScoreDocument } from '../core/tabs/model';
import { TargetNoteControl } from './TargetNoteControl';
import { TuningPicker } from './TuningPicker';
import { ChordDictionary, DEFAULT_DICTIONARY_STATE, resolveDictionaryState } from './chords/ChordDictionary';
import { ChordIdentifier } from './chords/ChordIdentifier';
import { ScaleGym } from './tabs/ScaleGym';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function chooseSelect(select: HTMLSelectElement, value: string): void {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function setInputValue(input: HTMLInputElement, value: string): void {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function PickerHarness({
  initialInstrument = 'guitar6',
  initialTuningId = 'guitar6-standard',
}: {
  initialInstrument?: InstrumentId;
  initialTuningId?: string;
}) {
  const [inst, setInst] = useState<InstrumentId>(initialInstrument);
  const [tid, setTid] = useState<string>(initialTuningId);
  return (
    <div>
      <div data-testid="picker-a">
        <TuningPicker
          instrumentId={inst}
          tuningId={tid}
          a4Hz={440}
          onChange={(nextInst, nextTid) => {
            setInst(nextInst);
            setTid(nextTid);
          }}
        />
      </div>
      <div data-testid="picker-b">
        <TuningPicker
          instrumentId={inst}
          tuningId={tid}
          a4Hz={440}
          onChange={(nextInst, nextTid) => {
            setInst(nextInst);
            setTid(nextTid);
          }}
        />
      </div>
    </div>
  );
}

describe('TuningPicker y TuningEditor (Spec 019)', () => {
  it('abre el editor, muestra 17 grafías, octavas 0–5, ±1 st y frecuencia con A4, y guarda Open C6 sincronizado y en Recientes', () => {
    act(() => {
      root.render(<PickerHarness />);
    });

    const pickerASelect = container.querySelector(
      '[data-testid="picker-a"] select[aria-label="Afinación"]'
    ) as HTMLSelectElement;
    expect(pickerASelect).not.toBeNull();
    expect(pickerASelect.options[pickerASelect.options.length - 1]?.textContent).toContain(
      '+ Crear afinación…'
    );

    chooseSelect(pickerASelect, '__create_custom_tuning__');

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).not.toBeNull();
    expect(dialog!.textContent).toContain('E2 · 82,41 Hz');

    const note6Select = dialog!.querySelector('select[aria-label="Nota cuerda 6ª"]') as HTMLSelectElement;
    expect(note6Select.options).toHaveLength(17);
    const oct6Select = dialog!.querySelector('select[aria-label="Octava cuerda 6ª"]') as HTMLSelectElement;
    expect([...oct6Select.options].map((o) => o.value)).toEqual(['0', '1', '2', '3', '4', '5']);

    // Probar botón −1 st / +1 st en cuerda 6ª (E2 → E♭2 → E2)
    const down6 = dialog!.querySelector('button[aria-label="Bajar un semitono cuerda 6ª"]') as HTMLButtonElement;
    const up6 = dialog!.querySelector('button[aria-label="Subir un semitono cuerda 6ª"]') as HTMLButtonElement;
    act(() => down6.click());
    expect(note6Select.value).toBe('E♭');
    expect(dialog!.textContent).toContain('E♭2 · 77,78 Hz');
    act(() => up6.click());
    expect(note6Select.value).toBe('E');

    // Usar «Partir de…» con Open C y luego bajar la 5ª a A2 (Open C6 = C2 A2 C3 G3 C4 E4)
    const baseSelect = dialog!.querySelector('select[aria-label="Partir de una afinación existente"]') as HTMLSelectElement;
    chooseSelect(baseSelect, 'guitar6-open-c');

    const note5Select = dialog!.querySelector('select[aria-label="Nota cuerda 5ª"]') as HTMLSelectElement;
    const oct5Select = dialog!.querySelector('select[aria-label="Octava cuerda 5ª"]') as HTMLSelectElement;
    chooseSelect(note5Select, 'A');
    chooseSelect(oct5Select, '2');

    const nameInput = dialog!.querySelector('input[aria-label="Nombre de la afinación"]') as HTMLInputElement;
    setInputValue(nameInput, 'Open C6');

    const saveBtn = [...dialog!.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Guardar'
    ) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);
    act(() => saveBtn.click());

    // Dialog cerrado, guardado en localStorage, y sincronizado en picker A y picker B
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    const stored = JSON.parse(localStorage.getItem('afinador_custom_tunings') ?? '[]') as Array<{
      id: string;
      name: string;
      notes: string[];
    }>;
    expect(stored).toHaveLength(1);
    expect(stored[0]!.name).toBe('Open C6');
    expect(stored[0]!.notes).toEqual(['C2', 'A2', 'C3', 'G3', 'C4', 'E4']);

    const pickerBSelect = container.querySelector(
      '[data-testid="picker-b"] select[aria-label="Afinación"]'
    ) as HTMLSelectElement;
    expect(pickerBSelect.querySelector('optgroup[label="Mis afinaciones"]')).not.toBeNull();
    expect(pickerBSelect.querySelector('optgroup[label="Recientes"]')).not.toBeNull();
    expect(pickerBSelect.value).toBe(stored[0]!.id);
  });

  it('impide guardar fuera de rango y pide confirmación antes de borrar', () => {
    act(() => {
      root.render(<PickerHarness />);
    });

    const pickerSelect = container.querySelector(
      '[data-testid="picker-a"] select[aria-label="Afinación"]'
    ) as HTMLSelectElement;
    chooseSelect(pickerSelect, '__create_custom_tuning__');

    let dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    const nameInput = dialog.querySelector('input[aria-label="Nombre de la afinación"]') as HTMLInputElement;
    setInputValue(nameInput, 'Prueba rango');

    // Cuerda 6ª en F0 → demasiado floja
    chooseSelect(dialog.querySelector('select[aria-label="Nota cuerda 6ª"]') as HTMLSelectElement, 'F');
    chooseSelect(dialog.querySelector('select[aria-label="Octava cuerda 6ª"]') as HTMLSelectElement, '0');

    let saveBtn = [...dialog.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Guardar'
    ) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    expect(dialog.textContent).toMatch(/muy floja/i);

    // Corregimos a C2 y guardamos para luego probar Editar y Borrar con confirmación
    chooseSelect(dialog.querySelector('select[aria-label="Nota cuerda 6ª"]') as HTMLSelectElement, 'C');
    chooseSelect(dialog.querySelector('select[aria-label="Octava cuerda 6ª"]') as HTMLSelectElement, '2');
    saveBtn = [...dialog.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Guardar'
    ) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);
    act(() => saveBtn.click());

    const editBtn = container.querySelector(
      '[data-testid="picker-a"] button[aria-label="Editar afinación propia"]'
    ) as HTMLButtonElement;
    expect(editBtn).not.toBeNull();
    act(() => editBtn.click());

    dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    const deleteBtn = [...dialog.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Borrar'
    ) as HTMLButtonElement;
    act(() => deleteBtn.click());

    // Todavía sigue en localStorage hasta confirmar
    expect(JSON.parse(localStorage.getItem('afinador_custom_tunings') ?? '[]')).toHaveLength(1);
    const confirmDelete = [...dialog.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Confirmar borrado'
    ) as HTMLButtonElement;
    expect(confirmDelete).toBeDefined();
    act(() => confirmDelete.click());

    expect(JSON.parse(localStorage.getItem('afinador_custom_tunings') ?? '[]')).toHaveLength(0);
    expect(pickerSelect.value).toBe('guitar6-standard');
  });

  it('avisa una sola vez si encuentra entradas corruptas en localStorage', () => {
    localStorage.setItem(
      'afinador_custom_tunings',
      JSON.stringify([
        {
          id: 'custom-open-c6',
          instrument: 'guitar6',
          name: 'Open C6',
          notes: ['C2', 'A2', 'C3', 'G3', 'C4', 'E4'],
        },
        { id: 'custom-bad', instrument: 'guitar6', name: 'Mala', notes: ['Z9'] },
      ])
    );

    act(() => {
      root.render(<PickerHarness />);
    });

    const notice = container.querySelector('.tuning-corrupt-notice');
    expect(notice).not.toBeNull();
    const dismiss = notice!.querySelector('button') as HTMLButtonElement;
    act(() => dismiss.click());

    expect(container.querySelector('.tuning-corrupt-notice')).toBeNull();
    const cleaned = JSON.parse(localStorage.getItem('afinador_custom_tunings') ?? '[]');
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].name).toBe('Open C6');
  });

  it('usa Open C6 en Diccionario (C6 = 000000), Identificador (C6 al aire) y Gimnasio', () => {
    const customId = 'custom-open-c6';
    localStorage.setItem(
      'afinador_custom_tunings',
      JSON.stringify([
        {
          id: customId,
          instrument: 'guitar6',
          name: 'Open C6',
          notes: ['C2', 'A2', 'C3', 'G3', 'C4', 'E4'],
        },
      ])
    );

    // 0. Afinador (TargetNoteControl): muestra las 6 notas de Open C6 como botones de cuerda
    const openC6Tuning = findTuning(customId, [
      {
        id: customId,
        instrument: 'guitar6',
        name: 'Open C6',
        description: '',
        group: 'custom',
        notes: ['C2', 'A2', 'C3', 'G3', 'C4', 'E4'].map((s) => ({
          letter: s[0] as 'C' | 'A' | 'G' | 'E',
          accidental: 0,
          octave: Number(s[1]),
        })),
        requiresDedicatedStrings: false,
      },
    ])!;
    act(() => {
      root.render(
        <TargetNoteControl
          mode="manual"
          targetMidi={36}
          a4Hz={440}
          instrumentId="guitar6"
          tuning={openC6Tuning}
          targetSpelling={{ letter: 'C', accidental: 0 }}
          onSelectMode={vi.fn()}
          onSelectTargetMidi={vi.fn()}
          onSelectTuning={vi.fn()}
        />
      );
    });
    expect([...container.querySelectorAll('.string-btn-note')].map((el) => el.textContent)).toEqual([
      'C2',
      'A2',
      'C3',
      'G3',
      'C4',
      'E4',
    ]);

    // 1. Diccionario
    const cIndex = DICTIONARY_ROOTS.findIndex((r) => samePitchName(r, parsePitchName('C')));
    function DictHarness() {
      const [state, setState] = useState(() =>
        resolveDictionaryState(
          { ...DEFAULT_DICTIONARY_STATE, tuningId: customId, rootIndex: cIndex, qualityId: '6' },
          [openC6Tuning]
        )
      );
      return (
        <ChordDictionary
          state={state}
          onChange={(patch) => setState((prev) => ({ ...prev, ...patch }))}
        />
      );
    }

    act(() => {
      root.render(<DictHarness />);
    });
    expect(container.querySelector('.voicing-card .voicing-tab')?.textContent).toBe('000000');

    // 2. Identificador
    localStorage.setItem('afinador_chords_identify', JSON.stringify({ tuningId: customId }));
    act(() => {
      root.render(<ChordIdentifier onOpenInDictionary={vi.fn()} />);
    });
    const openBtns = [...container.querySelectorAll('button.fb-state-btn')] as HTMLButtonElement[];
    expect(openBtns).toHaveLength(6);
    for (const btn of openBtns) {
      act(() => btn.click());
    }
    expect(container.querySelector('.chord-symbol')?.textContent).toBe('C6');
    expect(container.querySelector('.voicing-tab')?.textContent).toBe('000000');

    // 3. Gimnasio
    localStorage.setItem(
      'endurend_scale_gym',
      JSON.stringify({ instrument: 'guitar6', tuningId: customId, scaleId: 'pentatonic-minor', rootPc: 9 })
    );
    const onPractice = vi.fn<(doc: ScoreDocument) => void>();
    act(() => {
      root.render(<ScaleGym onPracticeDocument={onPractice} onSaveDocument={async () => {}} />);
    });
    const practiceBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Practicar ahora')
    ) as HTMLButtonElement;
    act(() => practiceBtn.click());
    expect(onPractice).toHaveBeenCalledTimes(1);
    const doc = onPractice.mock.calls[0]![0];
    expect(validateScoreDocument(doc).valid).toBe(true);
    expect(doc.tracks[0]!.tuning.map((n) => `${n.letter}${n.octave}`)).toEqual([
      'C2',
      'A2',
      'C3',
      'G3',
      'C4',
      'E4',
    ]);
    expect(findScale('pentatonic-minor')).toBeDefined();
  });
});
