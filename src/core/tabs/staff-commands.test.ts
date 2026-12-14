// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  checkMidiTrackRange,
  createDeleteStaffNoteCommand,
  createInsertTupletGroupCommand,
  createSetNoteAccidentalCommand,
  createSetStaffNoteCommand,
  createToggleEnharmonicCommand,
  createTransposeStaffNoteCommand,
  createUpdateMasterBarRangeCommand,
} from './commands';
import { CommandHistory } from './history';
import { createEmptyScoreDocument, validateScoreDocument } from './model';
import { parsePitchName, spellMidi } from '../music/spelling';
import { buildAutoAdvancePlan } from '../../components/tabs/editor/useEditorCaret';

describe('Comandos de pentagrama, acordes sin cuerdas, armadura y tresillos (Spec 046)', () => {
  it('permite acordes multi-nota en pista sin cuerdas (Clave de Fa, tuning: []) sin sobrescribir (regresión §1)', () => {
    const initial = createEmptyScoreDocument({
      id: 'bass-clef',
      title: 'Chelo / Bajo real',
      clef: 'bass',
      family: 'other',
      tuning: [],
      barCount: 2,
      keySignature: { fifths: -2, mode: 'minor' },
    });
    const history = new CommandHistory();
    const pos = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };

    // Escribir C3 (48) y luego agregar G3 (55) como acorde en el mismo pulso
    let doc = history.dispatch(
      initial,
      createSetStaffNoteCommand(pos, { midi: 48, mode: 'replace' })
    );
    doc = history.dispatch(
      doc,
      createSetStaffNoteCommand(pos, { midi: 55, mode: 'toggle-chord' })
    );

    const beat0 = doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!;
    expect(beat0.notes.map((n) => n.midi)).toEqual([48, 55]);

    // Toggle quita la nota repetida pero conserva la otra; borrar por ID deja la restante
    const targetId = beat0.notes[0]!.id;
    doc = history.dispatch(doc, createDeleteStaffNoteCommand(pos, targetId));
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi)).toEqual([55]);

    // Undo revierte limpiamente
    doc = history.undo(doc).doc;
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi)).toEqual([48, 55]);
  });

  it('asigna cuerdas sin colisión en guitarra al editar desde Modo Partitura y avisa fuera de rango', () => {
    const gtr = createEmptyScoreDocument({ barCount: 1 });
    const pos = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };

    let doc = createSetStaffNoteCommand(pos, { midi: 55, mode: 'replace' }).execute(gtr); // G3
    doc = createSetStaffNoteCommand(pos, { midi: 59, mode: 'toggle-chord' }).execute(doc); // B3
    doc = createSetStaffNoteCommand(pos, { midi: 64, mode: 'toggle-chord' }).execute(doc); // E4

    const notes = doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes;
    expect(notes).toHaveLength(3);
    const stringsUsed = new Set(notes.map((n) => n.stringIndex));
    expect(stringsUsed.size).toBe(3);

    expect(checkMidiTrackRange(64, gtr.tracks[0]!, 24).inRange).toBe(true);
    expect(checkMidiTrackRange(28, gtr.tracks[0]!, 24).inRange).toBe(false);
  });

  it('transpone diatónicamente según armadura, por semitonos, octavas, alteración y enarmonía', () => {
    const base = createEmptyScoreDocument({
      clef: 'bass',
      family: 'other',
      tuning: [],
      keySignature: { fifths: 1, mode: 'major' }, // G mayor (F♯)
    });
    const pos = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };

    // E3 (52) → +1 diatónico en Sol mayor = F♯3 (54)
    let doc = createSetStaffNoteCommand(pos, { midi: 52, mode: 'replace' }).execute(base);
    doc = createTransposeStaffNoteCommand(pos, { diatonicSteps: 1 }).execute(doc);
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!.midi).toBe(54);

    // Becuadro forzado sobre F♯3 → pasa a F♮3 (53) con spelledAccidental = 0
    doc = createSetNoteAccidentalCommand(pos, 0).execute(doc);
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!).toMatchObject({
      midi: 53,
      spelledAccidental: 0,
    });

    // Subir semitono (+1) → 54, y alternar enarmonía (F♯ ↔ G♭ manteniendo MIDI 54)
    doc = createTransposeStaffNoteCommand(pos, { semitones: 1 }).execute(doc);
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!.midi).toBe(54);
    doc = createToggleEnharmonicCommand(pos).execute(doc);
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!).toMatchObject({
      midi: 54,
      spelledAccidental: -1,
    });

    // +1 octava → MIDI 66
    doc = createTransposeStaffNoteCommand(pos, { octaves: 1 }).execute(doc);
    expect(doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!.midi).toBe(66);
  });

  it('propaga armadura/compás desde el compás actual sin pisar modulaciones posteriores (regresión §1)', () => {
    const history = new CommandHistory();
    let doc = createEmptyScoreDocument({ barCount: 4 });

    // Compás 3 modula explícitamente a Re mayor (+2)
    doc = history.dispatch(
      doc,
      createUpdateMasterBarRangeCommand(
        2,
        { keySignature: { fifths: 2, mode: 'major' } },
        'from-here'
      )
    );
    expect(doc.masterBars.map((m) => m.keySignature.fifths)).toEqual([0, 0, 2, 2]);

    // Cambiar compás 1 a Sol mayor (+1) «desde aquí» actualiza 1 y 2, respetando la modulación en 3–4
    doc = history.dispatch(
      doc,
      createUpdateMasterBarRangeCommand(
        0,
        { keySignature: { fifths: 1, mode: 'major' } },
        'from-here'
      )
    );
    expect(doc.masterBars.map((m) => m.keySignature.fifths)).toEqual([1, 1, 2, 2]);

    // «all» aplica a toda la partitura y un solo undo() revierte todo
    doc = history.dispatch(
      doc,
      createUpdateMasterBarRangeCommand(
        0,
        { keySignature: { fifths: -1, mode: 'major' } },
        'all'
      )
    );
    expect(doc.masterBars.map((m) => m.keySignature.fifths)).toEqual([-1, -1, -1, -1]);

    doc = history.undo(doc).doc;
    expect(doc.masterBars.map((m) => m.keySignature.fifths)).toEqual([1, 1, 2, 2]);
  });

  it('inserta un tresillo completo y planifica avance automático exacto en PPQ = 960', () => {
    let doc = createEmptyScoreDocument({
      clef: 'treble',
      family: 'other',
      tuning: [],
      barCount: 1,
      timeSignature: { numerator: 4, denominator: 4 },
    });
    const pos = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };

    // Poner una blanca (1/2) y luego "+ Tresillo" de negras? Mejor: silencio inicial 4/4, escribir negra y + Tresillo de blancas -> completa 4/4?
    // Probemos: compás 1 en 4/4: blanca en pulso 0 + "+ Tresillo" en negras (3 negras en 2 negras = 1 blanca) -> compás exacto!
    doc = createSetStaffNoteCommand(pos, { midi: 60, mode: 'replace' }).execute(doc);
    // Ajustar pulso 0 a blanca y usar buildAutoAdvancePlan
    const step1Doc = {
      ...doc,
      tracks: [
        {
          ...doc.tracks[0]!,
          bars: [
            {
              ...doc.tracks[0]!.bars[0]!,
              voices: [
                {
                  ...doc.tracks[0]!.bars[0]!.voices[0]!,
                  beats: [
                    {
                      ...doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!,
                      duration: 2 as const,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const plan = buildAutoAdvancePlan(step1Doc, pos, 4, 0);
    expect(plan.extraCommands).toHaveLength(1);
    expect(plan.nextCursor.beatIndex).toBe(1);
    const afterAdvance = plan.extraCommands[0]!.execute(step1Doc);

    // En pulso 1 insertar "+ Tresillo" de negras: reemplaza el silencio actual y suma 2 más -> métrica exacta 4/4
    const withTriplet = createInsertTupletGroupCommand(plan.nextCursor, 4, {
      enter: 3,
      in: 2,
    }).execute(afterAdvance);
    const beats = withTriplet.tracks[0]!.bars[0]!.voices[0]!.beats;
    expect(beats).toHaveLength(4);
    expect(beats.slice(1).every((b) => b.tuplet?.enter === 3 && b.tuplet?.in === 2)).toBe(true);
    expect(validateScoreDocument(withTriplet).valid).toBe(true);
    void spellMidi;
    void parsePitchName;
  });
});
