// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DICTIONARY_ROOTS, chordPitchClasses, findQuality } from './chords';
import { interval, transpose } from './intervals';
import { formatPitchName, mod12, pitchClassOf, type PitchName } from './spelling';
import {
  displayDegreeSpellings,
  doubleAccidentalNote,
  SCALES_CATALOG,
  SCALE_CATEGORY_LABELS,
  findScale,
  spellScale,
} from './scales';

describe('Catálogo de escalas, modos y arpegios (Spec 010)', () => {
  it('contiene todos los modos griegos, menor armónica, menor melódica, exóticas y arpegios con fórmulas consistentes', () => {
    const ids = new Set(SCALES_CATALOG.map((s) => s.id));
    expect(ids.size).toBe(SCALES_CATALOG.length);

    expect(findScale('dorian')?.intervals).toEqual([0, 2, 3, 5, 7, 9, 10]);
    expect(findScale('dorian')?.characteristicDegrees).toEqual(['6']);
    expect(findScale('lydian')?.characteristicDegrees).toEqual(['♯4']);
    expect(findScale('phrygian-dominant')?.intervals).toEqual([0, 1, 4, 5, 7, 8, 10]);
    expect(findScale('altered')?.intervals).toEqual([0, 1, 3, 4, 6, 8, 10]);
    expect(findScale('arp-dim7')?.intervals).toEqual([0, 3, 6, 9]);

    for (const def of SCALES_CATALOG) {
      expect(def.degreeLabels).toHaveLength(def.intervals.length);
      expect(def.displayDegreeLabels).toHaveLength(def.intervals.length);
      // Los grados característicos son etiquetas visibles (Spec 033: en la alterada, ♯5 no es ortografía).
      for (const charDeg of def.characteristicDegrees) {
        expect(def.displayDegreeLabels).toContain(charDeg);
      }
    }
  });

  it('calcula ortografías exactas y nunca falla ni produce triples alteraciones en las 17 raíces × catálogo', () => {
    const cMinHarm = spellScale({ letter: 'C', accidental: 0 }, findScale('harmonic-minor')!);
    expect(cMinHarm.map(formatPitchName)).toEqual(['C', 'D', 'E♭', 'F', 'G', 'A♭', 'B']);

    const ePhrygDom = spellScale({ letter: 'E', accidental: 0 }, findScale('phrygian-dominant')!);
    expect(ePhrygDom.map(formatPitchName)).toEqual(['E', 'F', 'G♯', 'A', 'B', 'C', 'D']);

    for (const root of DICTIONARY_ROOTS) {
      const rootPc = pitchClassOf(root);
      for (const def of SCALES_CATALOG) {
        const spelled = spellScale(root, def);
        expect(spelled).toHaveLength(def.intervals.length);
        spelled.forEach((note, idx) => {
          expect(pitchClassOf(note)).toBe(mod12(rootPc + def.intervals[idx]!));
          expect(Math.abs(note.accidental)).toBeLessThanOrEqual(2);
        });
      }
    }
  });

  it('toda nota del acompañamiento (drone y tensiones) pertenece a la escala en 42 escalas × 17 raíces (Spec 016 §2.2)', () => {
    for (const root of DICTIONARY_ROOTS) {
      const rootPc = pitchClassOf(root);
      for (const def of SCALES_CATALOG) {
        const scalePcs = new Set(def.intervals.map((st) => mod12(rootPc + st)));
        const q = findQuality(def.droneQualityId);
        expect(q, `${def.id} droneQualityId=${def.droneQualityId}`).toBeDefined();
        for (const pc of chordPitchClasses(root, q!)) {
          expect(scalePcs.has(pc), `${def.id} (${formatPitchName(root)}) acorde ${q!.id}`).toBe(true);
        }
        for (const tok of def.droneTensions) {
          const tensionPc = pitchClassOf(transpose(root, interval(tok)));
          expect(scalePcs.has(tensionPc), `${def.id} tensión ${tok}`).toBe(true);
        }
      }
    }

    expect(findScale('lydian-augmented')?.droneQualityId).toBe('maj7#5');
    expect(findScale('lydian-augmented')?.droneTensions).toEqual(['#11']);
    expect(findScale('altered')?.droneQualityId).toBe('7#5#9');
    expect(findScale('arp-maj7sharp5')?.droneQualityId).toBe('maj7#5');
    expect(findScale('lydian-dominant')?.droneQualityId).toBe('7#11');
    expect(findScale('lydian-sharp2')?.droneQualityId).toBe('maj7#11');
    expect(findScale('phrygian')?.droneQualityId).toBe('m7');
    expect(findScale('phrygian')?.droneTensions).toEqual([]);

    const arp9 = findScale('arp-9')!;
    expect(arp9.degreeLabels).toEqual(['1', '3', '5', '♭7', '9']);
    expect(arp9.characteristicDegrees).toContain('9');
    expect(arp9.characteristicDegrees).not.toContain('2');
    expect(SCALE_CATEGORY_LABELS['arpeggio-tetrad']).toBe('Arpegios de Cuatríadas y novenas');
  });
});

describe('Escala alterada con siete letras (Spec 033 §2.2)', () => {
  const altered = findScale('altered')!;

  it('escribe 7 letras distintas en las 17 raíces, siempre sobre la raíz recibida (Spec 043 §2.1)', () => {
    for (const root of DICTIONARY_ROOTS) {
      const notes = spellScale(root, altered);
      expect(new Set(notes.map((n) => n.letter)).size).toBe(7);
      expect(formatPitchName(notes[0]!)).toBe(formatPitchName(root));
    }
    expect(spellScale({ letter: 'C', accidental: 0 }, altered).map(formatPitchName)).toEqual([
      'C', 'D♭', 'E♭', 'F♭', 'G♭', 'A♭', 'B♭',
    ]);
    // Antes (Spec 033 §2.2) B♭ pasaba a A♯; ahora se respeta la raíz escrita (Spec 043).
    expect(spellScale({ letter: 'B', accidental: -1 }, altered).map(formatPitchName)).toEqual([
      'B♭', 'C♭', 'D♭', 'E𝄫', 'F♭', 'G♭', 'A♭',
    ]);
    expect(spellScale({ letter: 'D', accidental: -1 }, altered).map(formatPitchName)).toEqual([
      'D♭', 'E𝄫', 'F♭', 'G𝄫', 'A𝄫', 'B𝄫', 'C♭',
    ]);
    expect(spellScale({ letter: 'C', accidental: 1 }, altered).map(formatPitchName)).toEqual([
      'C♯', 'D', 'E', 'F', 'G', 'A', 'B',
    ]);
  });

  it('separa ortografía de etiquetas visibles: el diapasón sigue mostrando 1 ♭2 ♯2 3 ♭5 ♯5 ♭7', () => {
    expect(altered.degreeLabels).toEqual(['1', '♭2', '♭3', '♭4', '♭5', '♭6', '♭7']);
    expect(altered.displayDegreeLabels).toEqual(['1', '♭2', '♯2', '3', '♭5', '♯5', '♭7']);
    expect(altered.characteristicDegrees).toEqual(['♭2', '♭5', '♯5']);
  });

  it('relaciona cada grado visible con la nota escrita («Sobre el dominante»)', () => {
    const rows = displayDegreeSpellings({ letter: 'C', accidental: 0 }, altered).map(
      (r) => `${r.label}=${formatPitchName(r.written)}${r.soundsAs ? `~${formatPitchName(r.soundsAs)}` : ''}`
    );
    expect(rows).toEqual(['♭2=D♭', '♯2=E♭~D♯', '3=F♭~E', '♭5=G♭', '♯5=A♭~G♯', '♭7=B♭']);
  });

  it('no cambia notas ni etiquetas del resto del catálogo', () => {
    for (const def of SCALES_CATALOG) {
      if (def.id === 'altered') continue;
      expect(def.displayDegreeLabels).toEqual(def.degreeLabels);
      expect(displayDegreeSpellings({ letter: 'C', accidental: 0 }, def)).toEqual([]);
    }
  });
});

describe('Aviso de dobles alteraciones (Spec 043 §2.2)', () => {
  const pn = (t: string): PitchName => {
    const rest = t.slice(1);
    const accidental = rest === '𝄫' ? -2 : rest === '𝄪' ? 2 : rest === '♭' ? -1 : rest === '♯' ? 1 : 0;
    return { letter: t[0], accidental } as PitchName;
  };

  it('sin dobles alteraciones no hay aviso', () => {
    expect(doubleAccidentalNote(['C', 'D', 'E', 'F', 'G', 'A', 'B'].map(pn))).toBeNull();
    expect(doubleAccidentalNote(spellScale(pn('E♭'), findScale('ionian')!))).toBeNull();
  });

  it('una nota: blues menor de E♭ (B𝄫 suena como A)', () => {
    const notes = spellScale(pn('E♭'), findScale('blues-minor')!);
    expect(notes.map(formatPitchName)).toEqual(['E♭', 'G♭', 'A♭', 'B𝄫', 'B♭', 'D♭']);
    expect(doubleAccidentalNote(notes)).toBe(
      'Esta escala lleva B𝄫, que suena como A. Se escribe así para que cada nota de la escala use su propia letra; en el instrumento se toca igual que A.'
    );
  });

  it('varias notas, en el orden de la escala: blues menor de G♭', () => {
    expect(doubleAccidentalNote(spellScale(pn('G♭'), findScale('blues-minor')!))).toBe(
      'Esta escala lleva B𝄫 (suena como A) y D𝄫 (suena como C). Se escriben así para que cada nota de la escala use su propia letra; en el instrumento se tocan igual.'
    );
    expect(doubleAccidentalNote(['B♭', 'C♭', 'D♭', 'E𝄫', 'F𝄪', 'G𝄫'].map(pn))).toBe(
      'Esta escala lleva E𝄫 (suena como D), F𝄪 (suena como G) y G𝄫 (suena como F). Se escriben así para que cada nota de la escala use su propia letra; en el instrumento se tocan igual.'
    );
  });

  it('tecla negra: C𝄫 suena como B♭ y E𝄪 como F♯', () => {
    expect(doubleAccidentalNote([pn('C𝄫')])).toContain('C𝄫, que suena como B♭');
    expect(doubleAccidentalNote([pn('E𝄪')])).toContain('E𝄪, que suena como F♯');
    expect(doubleAccidentalNote([pn('F𝄪')])).toContain('F𝄪, que suena como G');
  });

  it('barrido: hay aviso si y solo si la escala escrita lleva 𝄫 o 𝄪, y nunca hay triples', () => {
    for (const def of SCALES_CATALOG) {
      for (const root of DICTIONARY_ROOTS) {
        const notes = spellScale(root, def);
        const hasDouble = notes.some((n) => Math.abs(n.accidental) === 2);
        expect(notes.every((n) => Math.abs(n.accidental) <= 2)).toBe(true);
        expect(doubleAccidentalNote(notes) !== null).toBe(hasDouble);
      }
    }
  });
});
