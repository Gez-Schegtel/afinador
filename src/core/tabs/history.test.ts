// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  createInsertOrAppendBarCommand,
  createSetNoteFretCommand,
} from './commands';
import { CommandHistory } from './history';
import { createEmptyScoreDocument, type ScoreDocument } from './model';

const FIRST_NOTE_POS = {
  trackIndex: 0,
  barIndex: 0,
  voiceIndex: 0,
  beatIndex: 0,
  stringIndex: 0,
} as const;

describe('CommandHistory (Spec 013 / Spec 022 §2.2)', () => {
  it('limita el historial a 150 pasos por defecto y descarta el más viejo', () => {
    const history = new CommandHistory();
    let doc = createEmptyScoreDocument({ title: 'Historial 150', barCount: 1, bpm: 120 });
    const historyDocs: ScoreDocument[] = [doc];

    for (let i = 1; i <= 151; i++) {
      const stringIndex = i % 6;
      const fret = (i % 24) + 1;
      doc = history.dispatch(
        doc,
        createSetNoteFretCommand({ ...FIRST_NOTE_POS, stringIndex }, fret)
      );
      historyDocs.push(doc);
    }

    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);

    let undoCount = 0;
    let current = doc;
    while (history.canUndo()) {
      const step = history.undo(current);
      expect(step.undone).not.toBeNull();
      current = step.doc;
      undoCount++;
    }

    // El paso 1 fue descartado: solo quedan los últimos 150 pasos (del 2 al 151).
    expect(undoCount).toBe(150);
    expect(current).toEqual(historyDocs[1]);
    expect(history.canUndo()).toBe(false);

    const extraUndo = history.undo(current);
    expect(extraUndo.undone).toBeNull();
    expect(extraUndo.doc).toBe(current);
  });

  it('limpia la pila de rehacer al despachar una acción nueva después de undo', () => {
    const history = new CommandHistory();
    const initial = createEmptyScoreDocument({ title: 'Redo Reset', barCount: 1 });

    const d1 = history.dispatch(initial, createSetNoteFretCommand(FIRST_NOTE_POS, 5));
    const d2 = history.dispatch(d1, createSetNoteFretCommand(FIRST_NOTE_POS, 7));

    const undone = history.undo(d2);
    expect(undone.doc).toEqual(d1);
    expect(history.canRedo()).toBe(true);
    expect(history.redoLabel()).toBe(undone.undone?.label ?? null);

    const d3 = history.dispatch(undone.doc, createSetNoteFretCommand(FIRST_NOTE_POS, 9));
    expect(history.canRedo()).toBe(false);
    expect(history.redoLabel()).toBeNull();

    const noRedo = history.redo(d3);
    expect(noRedo.redone).toBeNull();
    expect(noRedo.doc).toBe(d3);
  });

  it('dispatchBatch vacío no muta ni agrega pasos al historial', () => {
    const history = new CommandHistory();
    const initial = createEmptyScoreDocument({ title: 'Batch Vacío', barCount: 1 });

    const unchangedEmpty = history.dispatchBatch(initial, 'Sin cambios', []);
    expect(unchangedEmpty).toBe(initial);
    expect(history.canUndo()).toBe(false);
    expect(history.undoLabel()).toBeNull();

    const afterEdit = history.dispatch(initial, createSetNoteFretCommand(FIRST_NOTE_POS, 3));
    const labelBefore = history.undoLabel();
    const unchangedAfterEdit = history.dispatchBatch(afterEdit, 'Otro vacío', []);
    expect(unchangedAfterEdit).toBe(afterEdit);
    expect(history.undoLabel()).toBe(labelBefore);

    const undone = history.undo(afterEdit);
    expect(undone.doc).toEqual(initial);
    expect(history.canUndo()).toBe(false);
  });

  it('deshacer 150 veces y rehacer 150 veces conserva el documento idéntico en comparación profunda', () => {
    const history = new CommandHistory();
    const initial = createEmptyScoreDocument({ title: 'Ida y Vuelta 150', barCount: 1, bpm: 100 });
    const initialSnapshot = structuredClone(initial);

    let doc = initial;
    for (let i = 0; i < 150; i++) {
      if (i % 15 === 0) {
        doc = history.dispatch(doc, createInsertOrAppendBarCommand(doc.masterBars.length - 1));
      } else {
        const barIndex = i % doc.masterBars.length;
        const stringIndex = i % 6;
        const fret = (i % 20) + 1;
        doc = history.dispatch(
          doc,
          createSetNoteFretCommand({ ...FIRST_NOTE_POS, barIndex, stringIndex }, fret)
        );
      }
    }

    const finalSnapshot = structuredClone(doc);

    for (let i = 0; i < 150; i++) {
      const res = history.undo(doc);
      expect(res.undone).not.toBeNull();
      doc = res.doc;
    }
    expect(history.canUndo()).toBe(false);
    expect(doc).toEqual(initialSnapshot);

    for (let i = 0; i < 150; i++) {
      const res = history.redo(doc);
      expect(res.redone).not.toBeNull();
      doc = res.doc;
    }
    expect(history.canRedo()).toBe(false);
    expect(doc).toEqual(finalSnapshot);
  });

  it('impone piso mínimo de 10 pasos y clear() vacía ambas pilas', () => {
    const history = new CommandHistory(2);
    let doc = createEmptyScoreDocument({ barCount: 1 });
    for (let i = 1; i <= 12; i++) {
      doc = history.dispatch(doc, createSetNoteFretCommand(FIRST_NOTE_POS, i));
    }

    let steps = 0;
    while (history.canUndo()) {
      doc = history.undo(doc).doc;
      steps++;
    }
    expect(steps).toBe(10);
    expect(history.canRedo()).toBe(true);

    history.clear();
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(history.undoLabel()).toBeNull();
    expect(history.redoLabel()).toBeNull();
  });
});
