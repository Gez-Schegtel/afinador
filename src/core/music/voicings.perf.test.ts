// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { CHORD_QUALITIES, DICTIONARY_ROOTS, chordSymbol } from './chords';
import { standardTuningFor, tuningMidis } from './tunings';
import { generateAllVoicings, generateVoicings } from './voicings';

const STANDARD = tuningMidis(standardTuningFor('guitar6'));

// Solo corre con `VITE_BENCH=1`; mide el peor tiempo por acorde frente al límite de 50 ms (Spec 016).
describe.skipIf(!import.meta.env.VITE_BENCH)('Rendimiento del generador de digitaciones (Spec 016)', () => {
  it('generateAllVoicings tarda < 50 ms por acorde en guitarra estándar', () => {
    for (let i = 0; i < 3; i++) {
      generateAllVoicings(STANDARD, DICTIONARY_ROOTS[0]!, CHORD_QUALITIES[i]!);
    }

    let maxMs = 0;
    let slowest = '';
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        const t0 = performance.now();
        generateAllVoicings(STANDARD, root, q);
        const dt = performance.now() - t0;
        if (dt > maxMs) {
          maxMs = dt;
          slowest = chordSymbol(root, q);
        }
      }
    }
    console.log(`generateAllVoicings() máx: ${maxMs.toFixed(2)} ms (${slowest})`);
    expect(maxMs).toBeLessThan(50);
  });

  it('generateVoicings con reparto por mástil tarda < 50 ms por acorde en guitarra estándar', () => {
    for (let i = 0; i < 3; i++) {
      generateVoicings(STANDARD, DICTIONARY_ROOTS[0]!, CHORD_QUALITIES[i]!);
    }

    let maxMs = 0;
    let slowest = '';
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        const t0 = performance.now();
        generateVoicings(STANDARD, root, q);
        const dt = performance.now() - t0;
        if (dt > maxMs) {
          maxMs = dt;
          slowest = chordSymbol(root, q);
        }
      }
    }
    console.log(`generateVoicings() máx: ${maxMs.toFixed(2)} ms (${slowest})`);
    expect(maxMs).toBeLessThan(50);
  });
});
