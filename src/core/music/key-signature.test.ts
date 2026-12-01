// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { keySignatureAccidental, keySignatureForScale, majorKeyFifths } from './key-signature';
import { findScale } from './scales';
import { parsePitchName } from './spelling';

const ks = (root: string, scaleId: string) =>
  keySignatureForScale(parsePitchName(root), findScale(scaleId)!);

describe('Armaduras para partituras generadas (Spec 010)', () => {
  it('ubica sostenidos y bemoles en el orden del círculo de quintas', () => {
    expect(keySignatureAccidental(2, 'F')).toBe(1);
    expect(keySignatureAccidental(2, 'C')).toBe(1);
    expect(keySignatureAccidental(2, 'G')).toBe(0);
    expect(keySignatureAccidental(-3, 'A')).toBe(-1);
    expect(keySignatureAccidental(-3, 'D')).toBe(0);
    expect(majorKeyFifths(parsePitchName('Bb'))).toBe(-2);
    expect(majorKeyFifths(parsePitchName('F#'))).toBe(6);
  });

  it('los modos griegos usan la armadura de su escala mayor madre', () => {
    expect(ks('C', 'ionian')).toEqual({ fifths: 0, mode: 'major' });
    expect(ks('D', 'dorian').fifths).toBe(0);
    expect(ks('E', 'phrygian').fifths).toBe(0);
    expect(ks('F', 'lydian').fifths).toBe(0);
    expect(ks('G', 'mixolydian').fifths).toBe(0);
    expect(ks('B', 'locrian').fifths).toBe(0);
    expect(ks('Bb', 'ionian').fifths).toBe(-2);
    expect(ks('F#', 'aeolian')).toEqual({ fifths: 3, mode: 'minor' });
  });

  it('las escalas menores, pentatónicas y blues usan la armadura de su tonalidad', () => {
    expect(ks('A', 'harmonic-minor')).toEqual({ fifths: 0, mode: 'minor' });
    expect(ks('A', 'pentatonic-minor')).toEqual({ fifths: 0, mode: 'minor' });
    expect(ks('E', 'blues-minor')).toEqual({ fifths: 1, mode: 'minor' });
    expect(ks('C', 'arp-maj')).toEqual({ fifths: 0, mode: 'major' });
    // Spec 020 §2.3.2: menor melódica usa la armadura de su tonalidad menor paralela.
    expect(ks('C', 'melodic-minor')).toEqual({ fifths: -3, mode: 'minor' });
    expect(ks('A', 'melodic-minor')).toEqual({ fifths: 0, mode: 'minor' });
    expect(ks('G', 'melodic-minor')).toEqual({ fifths: -2, mode: 'minor' });
    // Los modos de la menor melódica conservan la regla de menos alteraciones.
    expect(ks('A', 'lydian-dominant')).toEqual({ fifths: 2, mode: 'major' });
    // La cromática no tiene tonalidad.
    expect(ks('E', 'chromatic')).toEqual({ fifths: 0, mode: 'major' });
  });
});
