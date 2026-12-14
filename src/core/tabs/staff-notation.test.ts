// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { ScoreBeat } from './model';
import {
  KEY_SIGNATURE_OPTIONS,
  computeLedgerLines,
  computeTupletBrackets,
  defaultReferenceMidiForClef,
  diatonicStepToMidi,
  formatBeatNotesLabel,
  keySignatureGlyphSteps,
  nearestDiatonicMidiForLetter,
  resolveBarDisplayBeats,
  spellNoteForKeySignature,
  spelledFromStaffLineStep,
  spelledToDiatonicStep,
  staffLineStepForSpelled,
  subClefsForTrack,
} from './staff-notation';
import { makeDefaultScoreNote } from './staff-commands';

function beat(id: string, midis: number[], tuplet?: { enter: number; in: number }): ScoreBeat {
  return {
    id,
    duration: 4,
    dots: 0,
    ...(tuplet ? { tuplet } : {}),
    isRest: midis.length === 0,
    notes: midis.map((midi, i) => makeDefaultScoreNote(`${id}-n${i}`, 0, 0, midi)),
  };
}

describe('Motor puro de pentagrama (Spec 046)', () => {
  it('expone las 15 armaduras estándar de 7♭ a 7♯ y los sub-pentagramas por clave', () => {
    expect(KEY_SIGNATURE_OPTIONS).toHaveLength(15);
    expect(KEY_SIGNATURE_OPTIONS[0]!.fifths).toBe(-7);
    expect(KEY_SIGNATURE_OPTIONS[7]!.label).toContain('C mayor');
    expect(KEY_SIGNATURE_OPTIONS[14]!.fifths).toBe(7);

    expect(subClefsForTrack('grand')).toEqual(['treble', 'bass']);
    expect(subClefsForTrack('bass')).toEqual(['bass']);
    expect(subClefsForTrack('alto')).toEqual(['alto']);
    expect(subClefsForTrack('tenor')).toEqual(['tenor']);
    expect(defaultReferenceMidiForClef('bass')).toBe(50);
  });

  it('ubica exactamente líneas y espacios de cada clave (Sol, Sol 8vb, Fa, Fa 8vb, Alto y Tenor)', () => {
    // Sol: 1.ª línea = E4 (paso 0), C4 = -2 (1.ª adicional inferior)
    expect(staffLineStepForSpelled({ letter: 'E', octave: 4 }, 'treble')).toBe(0);
    expect(staffLineStepForSpelled({ letter: 'C', octave: 4 }, 'treble')).toBe(-2);
    // Sol 8vb (guitarra): E2 suena como E3 escrito → paso -7
    expect(staffLineStepForSpelled({ letter: 'E', octave: 2 }, 'treble-8vb')).toBe(-7);
    expect(staffLineStepForSpelled({ letter: 'E', octave: 4 }, 'treble-8vb')).toBe(7);

    // Clave de Fa real: 1.ª línea = G2 (paso 0), 4.ª línea = F3 (paso 6), C4 = +10
    expect(staffLineStepForSpelled({ letter: 'G', octave: 2 }, 'bass')).toBe(0);
    expect(staffLineStepForSpelled({ letter: 'F', octave: 3 }, 'bass')).toBe(6);
    expect(staffLineStepForSpelled({ letter: 'C', octave: 4 }, 'bass')).toBe(10);
    // Bajo eléctrico 8vb: E1 se escribe en paso -2 (1.ª adicional inferior)
    expect(staffLineStepForSpelled({ letter: 'E', octave: 1 }, 'bass-8vb')).toBe(-2);

    // Alto (Do en 3.ª = paso 4) y Tenor (Do en 4.ª = paso 6)
    expect(staffLineStepForSpelled({ letter: 'C', octave: 4 }, 'alto')).toBe(4);
    expect(staffLineStepForSpelled({ letter: 'C', octave: 4 }, 'tenor')).toBe(6);

    // Ida y vuelta paso vertical → nota deletreada según armadura (1♯ = F♯)
    expect(spelledFromStaffLineStep(6, 'bass', 1)).toEqual({
      letter: 'F',
      accidental: 1,
      octave: 3,
    });
    expect(spelledToDiatonicStep({ letter: 'C', octave: 4 })).toBe(28);
    expect(diatonicStepToMidi(28, 0)).toBe(60);
  });

  it('posiciona sostenidos y bemoles de la armadura según clave y líneas adicionales', () => {
    expect(keySignatureGlyphSteps(2, 'treble')).toEqual([
      { step: 8, symbol: '♯' },
      { step: 5, symbol: '♯' },
    ]);
    expect(keySignatureGlyphSteps(2, 'bass')).toEqual([
      { step: 6, symbol: '♯' },
      { step: 3, symbol: '♯' },
    ]);
    expect(keySignatureGlyphSteps(-2, 'bass')).toEqual([
      { step: 2, symbol: '♭' },
      { step: 5, symbol: '♭' },
    ]);
    expect(keySignatureGlyphSteps(-1, 'alto')).toEqual([{ step: 3, symbol: '♭' }]);
    expect(computeLedgerLines(-4)).toEqual([-2, -4]);
    expect(computeLedgerLines(12)).toEqual([10, 12]);
    expect(computeLedgerLines(4)).toEqual([]);
  });

  it('deletrea notas diatónicas según armadura y aplica cancelación dentro del compás', () => {
    expect(spellNoteForKeySignature(54, 1)).toEqual({ letter: 'F', accidental: 1, octave: 3 });
    expect(spellNoteForKeySignature(58, -2)).toEqual({ letter: 'B', accidental: -1, octave: 3 });
    expect(spellNoteForKeySignature(61, 0, -1)).toEqual({ letter: 'D', accidental: -1, octave: 4 });

    expect(nearestDiatonicMidiForLetter('F', 53, 1)).toEqual({
      midi: 54,
      spelled: { letter: 'F', accidental: 1, octave: 3 },
    });

    // Compás en Sol mayor (F♯): F♯3 no dibuja alteración; F♮3 dibuja ♮; segundo F♮3 no repite ♮; F♯3 final vuelve a dibujar ♯.
    const resolved = resolveBarDisplayBeats(
      [beat('b1', [54]), beat('b2', [53]), beat('b3', [53]), beat('b4', [54])],
      1,
      'bass'
    );
    expect(resolved.map((b) => b.notes[0]!.displayedAccidental)).toEqual([null, 0, null, 1]);
  });

  it('desplaza segundas en acordes, reparte gran pentagrama y agrupa corchetes de tresillo', () => {
    // Acorde C4 + D4 en clave de Sol: D4 se desplaza lateralmente; en gran pentagrama C3 va al pentagrama 1 (Fa).
    const resolvedGrand = resolveBarDisplayBeats(
      [beat('ch1', [48, 60, 62])],
      0,
      'grand'
    );
    const notes = resolvedGrand[0]!.notes;
    expect(notes.find((n) => n.midi === 48)!.subStaffIndex).toBe(1);
    const c4 = notes.find((n) => n.midi === 60)!;
    const d4 = notes.find((n) => n.midi === 62)!;
    expect(c4.subStaffIndex).toBe(0);
    expect(c4.headShiftX).toBe(0);
    expect(d4.headShiftX).toBe(1);

    const tuplet = { enter: 3, in: 2 };
    const brackets = computeTupletBrackets([
      beat('t1', [60], tuplet),
      beat('t2', [62], tuplet),
      beat('t3', [64], tuplet),
      beat('n4', [65]),
    ]);
    expect(brackets).toEqual([{ startBeatIndex: 0, endBeatIndex: 2, ratio: tuplet }]);

    expect(
      formatBeatNotesLabel(beat('lbl', [50, 54]), 1, {
        clef: 'bass',
        isPercussion: false,
        family: 'other',
        tuning: [],
      })
    ).toBe('D3 F♯3');
  });
});
