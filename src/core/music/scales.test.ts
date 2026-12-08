// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DICTIONARY_ROOTS, chordPitchClasses, findQuality } from './chords';
import { interval, transpose } from './intervals';
import { formatPitchName, mod12, pitchClassOf } from './spelling';
import {
  displayDegreeSpellings,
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

  it('escribe 7 letras distintas en las 17 raíces y usa la raíz enarmónica sin dobles alteraciones', () => {
    for (const root of DICTIONARY_ROOTS) {
      const notes = spellScale(root, altered);
      expect(new Set(notes.map((n) => n.letter)).size).toBe(7);
      const doubles = notes.filter((n) => Math.abs(n.accidental) >= 2);
      if (root.letter === 'F' && root.accidental === 0) {
        expect(doubles.map(formatPitchName)).toEqual(['B𝄫']);
      } else {
        expect(doubles).toEqual([]);
      }
    }
    expect(spellScale({ letter: 'C', accidental: 0 }, altered).map(formatPitchName)).toEqual([
      'C', 'D♭', 'E♭', 'F♭', 'G♭', 'A♭', 'B♭',
    ]);
    // D♭ → C♯ (C♯ D E F G A B)
    expect(spellScale({ letter: 'D', accidental: -1 }, altered).map(formatPitchName)).toEqual([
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
