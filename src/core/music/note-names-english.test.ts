// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { formatTunerAnnouncement, describeScalePosition, describeVoicing } from './a11y-descriptions';
import { CHORD_QUALITIES, DICTIONARY_ROOTS, chordNameEs, chordNameWithBassEs, spellChord } from './chords';
import { formatNoteFrequencyEs } from './custom-tunings';
import { relativeScales } from './harmony';
import { resolveChromaticNote } from './notes';
import { SCALES_CATALOG } from './scales';
import { midiToFrequency } from './notes';
import { spokenPitchName, type PitchName } from './spelling';
import { TUNINGS, standardTuningFor, tuningMidis } from './tunings';
import { generateVoicings, movableShapeName } from './voicings';
import { listBoxPositions } from '../tabs/fingering/caged';

/** Nombre latino de nota como palabra completa (Do, Re♯, Solm…). */
const LATIN_NOTE = /(^|[^\p{L}])(Do|Re|Mi|Fa|Sol|La|Si)(♯|♭|𝄪|𝄫|m)?(?![\p{L}])/u;

function expectNoLatin(text: string) {
  expect(text, text).not.toMatch(LATIN_NOTE);
}

describe('Nombres de notas en cifrado inglés en el núcleo (Spec 039)', () => {
  it('nombres de acordes, con y sin bajo, en las 17 raíces y los 45 tipos', () => {
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        expectNoLatin(chordNameEs(root, q));
        const notes = spellChord(root, q);
        expectNoLatin(chordNameWithBassEs(root, q, notes[1]!, q.intervals[1]!.degree));
      }
    }
    expect(chordNameWithBassEs({ letter: 'A', accidental: 0 }, CHORD_QUALITIES.find((q) => q.id === 'm7')!, { letter: 'C', accidental: 0 }, 3)).toBe(
      'A menor séptima, con bajo en C (1ª inversión)'
    );
  });

  it('relativas y modos de todas las escalas en las 17 raíces', () => {
    for (const root of DICTIONARY_ROOTS) {
      for (const scale of SCALES_CATALOG) {
        const info = relativeScales(root, scale);
        if (!info) continue;
        expectNoLatin(info.summary);
        for (const e of info.entries) expectNoLatin(e.label);
      }
    }
  });

  it('formas movibles del diccionario y posiciones CAGED del Gimnasio', () => {
    const guitar = standardTuningFor('guitar6');
    const midis = tuningMidis(guitar);
    const shapeNames = new Set<string>();
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES.slice(0, 8)) {
        for (const v of generateVoicings(midis, root, q)) {
          const name = movableShapeName(v, midis, root);
          if (name) shapeNames.add(name);
        }
      }
    }
    expect([...shapeNames].sort()).toEqual(['forma de A', 'forma de C', 'forma de D', 'forma de E', 'forma de G']);

    const aMinor = SCALES_CATALOG.find((s) => s.id === 'aeolian')!;
    const names = listBoxPositions(guitar.notes, { letter: 'A', accidental: 0 }, aMinor, 22)
      .map((p) => p.shapeName);
    expect(names).toContain('Am');
    expect(names).toContain('Em');
    for (const p of listBoxPositions(guitar.notes, { letter: 'A', accidental: 0 }, aMinor, 22)) {
      expectNoLatin(p.label);
    }
  });

  it('descripciones del catálogo de afinaciones y de afinaciones propias', () => {
    for (const t of TUNINGS) expectNoLatin(t.description);
    expect(formatNoteFrequencyEs({ letter: 'E', accidental: 0, octave: 2 })).toMatch(/^E2 · /);
  });

  it('descripciones accesibles con forma hablada (C sostenido, B bemol)', () => {
    const guitar = standardTuningFor('guitar6');
    const midis = tuningMidis(guitar);
    const cSharp = { letter: 'C', accidental: 1 } as PitchName;
    const maj = CHORD_QUALITIES.find((q) => q.id === 'maj')!;
    const text = describeVoicing(generateVoicings(midis, cSharp, maj)[0]!, guitar, { root: cSharp, quality: maj });
    expectNoLatin(text);
    expect(text).toContain('C sostenido mayor');
    expect(text).not.toContain('♯');

    const aMinor = SCALES_CATALOG.find((s) => s.id === 'aeolian')!;
    const pos = listBoxPositions(guitar.notes, { letter: 'A', accidental: 0 }, aMinor, 22)[0]!;
    expectNoLatin(describeScalePosition(pos.notes, guitar.notes));

    const eFlat2 = resolveChromaticNote(midiToFrequency(39, 440), 440, undefined, 39, { letter: 'E', accidental: -1 });
    expect(formatTunerAnnouncement(eFlat2)).toBe('E bemol 2, afinado');
  });

  it('spokenPitchName lee las alteraciones en palabras, con y sin octava', () => {
    expect(spokenPitchName({ letter: 'C', accidental: 1 })).toBe('C sostenido');
    expect(spokenPitchName({ letter: 'B', accidental: -1 })).toBe('B bemol');
    expect(spokenPitchName({ letter: 'F', accidental: 2 })).toBe('F doble sostenido');
    expect(spokenPitchName({ letter: 'B', accidental: -2 })).toBe('B doble bemol');
    expect(spokenPitchName({ letter: 'E', accidental: 0 }, 2)).toBe('E 2');
    expect(spokenPitchName({ letter: 'C', accidental: 1 }, 4)).toBe('C sostenido 4');
  });
});
