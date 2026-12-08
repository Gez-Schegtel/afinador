// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Clasificación de tríadas y cuatríadas apiladas por terceras en número romano y cifrado
 * (Spec 016 §2.3), separada de `harmony.ts` por el límite de tamaño (Spec 022). Núcleo puro.
 */

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'] as const;

export interface ChordClassification {
  readonly qualityId: string | null;
  readonly roman: string;
  readonly symbol: string;
}

export function classifyTriad(
  accPrefix: string,
  degreeIndex: number,
  rootText: string,
  i3: number,
  i5: number
): ChordClassification {
  const upper = ROMAN_UPPER[degreeIndex]!;
  const lower = ROMAN_LOWER[degreeIndex]!;
  const key = `${i3},${i5}`;
  switch (key) {
    case '4,7':
      return { qualityId: 'maj', roman: `${accPrefix}${upper}`, symbol: rootText };
    case '3,7':
      return { qualityId: 'min', roman: `${accPrefix}${lower}`, symbol: `${rootText}m` };
    case '3,6':
      return { qualityId: 'dim', roman: `${accPrefix}${lower}°`, symbol: `${rootText}°` };
    case '4,8':
      return { qualityId: 'aug', roman: `${accPrefix}${upper}+`, symbol: `${rootText}+` };
    case '4,6':
      return { qualityId: null, roman: `${accPrefix}${upper}(♭5)`, symbol: `${rootText}(♭5)` };
    case '2,6':
      return { qualityId: null, roman: `${accPrefix}${lower}°(𝄫3)`, symbol: `${rootText}°(𝄫3)` };
    default:
      return { qualityId: null, roman: `${accPrefix}${upper}`, symbol: rootText };
  }
}

export function classifyTetrad(
  accPrefix: string,
  degreeIndex: number,
  rootText: string,
  i3: number,
  i5: number,
  i7: number
): ChordClassification {
  const upper = ROMAN_UPPER[degreeIndex]!;
  const lower = ROMAN_LOWER[degreeIndex]!;
  const key = `${i3},${i5},${i7}`;
  switch (key) {
    case '4,7,11':
      return { qualityId: 'maj7', roman: `${accPrefix}${upper}maj7`, symbol: `${rootText}maj7` };
    case '3,7,10':
      return { qualityId: 'm7', roman: `${accPrefix}${lower}7`, symbol: `${rootText}m7` };
    case '4,7,10':
      return { qualityId: '7', roman: `${accPrefix}${upper}7`, symbol: `${rootText}7` };
    case '3,6,10':
      return { qualityId: 'm7b5', roman: `${accPrefix}${lower}ø7`, symbol: `${rootText}m7♭5` };
    case '3,7,11':
      return {
        qualityId: 'mMaj7',
        roman: `${accPrefix}${lower}(maj7)`,
        symbol: `${rootText}m(maj7)`,
      };
    case '4,8,11':
      return {
        qualityId: 'maj7#5',
        roman: `${accPrefix}${upper}+maj7`,
        symbol: `${rootText}maj7♯5`,
      };
    case '3,6,9':
      return { qualityId: 'dim7', roman: `${accPrefix}${lower}°7`, symbol: `${rootText}°7` };
    case '3,7,9':
      return { qualityId: 'm6', roman: `${accPrefix}${lower}6`, symbol: `${rootText}m6` };
    case '4,6,10':
      return { qualityId: '7b5', roman: `${accPrefix}${upper}7♭5`, symbol: `${rootText}7♭5` };
    case '2,6,9':
      return { qualityId: null, roman: `${accPrefix}${lower}°7(𝄫3)`, symbol: `${rootText}°7(𝄫3)` };
    default:
      return { qualityId: null, roman: `${accPrefix}${upper}7`, symbol: `${rootText}7` };
  }
}
