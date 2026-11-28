// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  degreeLabelToIntervalShort,
  interval,
  intervalShortName,
} from './intervals';
import { SCALES_CATALOG } from './scales';

describe('intervalShortName / degreeLabelToIntervalShort (Spec 015 §2.4)', () => {
  it('convierte grados habituales al formato español de intervalo corto', () => {
    const cases: Array<[string, string]> = [
      ['1', 'T'],
      ['♭2', '2m'],
      ['2', '2M'],
      ['♯2', '2A'],
      ['♭3', '3m'],
      ['3', '3M'],
      ['♭4', '4d'],
      ['4', '4J'],
      ['♯4', '4A'],
      ['♭5', '5d'],
      ['5', '5J'],
      ['♯5', '5A'],
      ['♭6', '6m'],
      ['6', '6M'],
      ['𝄫7', '7d'],
      ['♭7', '7m'],
      ['7', '7M'],
      ['9', '9M'],
    ];

    for (const [deg, expected] of cases) {
      expect(degreeLabelToIntervalShort(deg)).toBe(expected);
      expect(intervalShortName(interval(deg))).toBe(expected);
    }
  });

  it('cubre todas las etiquetas de grado de las 42 escalas y arpegios sin «?» ni errores', () => {
    for (const scale of SCALES_CATALOG) {
      for (const deg of scale.degreeLabels) {
        const shortName = degreeLabelToIntervalShort(deg);
        expect(shortName.length).toBeGreaterThan(0);
        expect(shortName).not.toContain('?');
      }
    }
  });
});
