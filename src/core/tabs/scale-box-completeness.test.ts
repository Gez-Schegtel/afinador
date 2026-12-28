// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale, SCALES_CATALOG, type ScaleDefinition } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf, spelledToMidi, type SpelledNote } from '../music/spelling';
import { defaultFretCount, findTuning, TUNINGS } from '../music/tunings';
import { listScalePositions, type ScalePosition } from './scale-fingering';
import { sha256Hex } from './sha256';

const TONICS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map(parsePitchName);

function boxes(tuning: readonly SpelledNote[], root: (typeof TONICS)[number], scale: ScaleDefinition, maxFret: number) {
  return listScalePositions({ tuning, root, scale, system: 'caged', maxFret });
}

/** Notas de la escala que quedan sin tocar entre la más grave y la más aguda de la caja. */
function skippedNotes(pos: ScalePosition, scalePcs: ReadonlySet<number>): number {
  let skipped = 0;
  for (let i = 1; i < pos.notes.length; i++) {
    for (let midi = pos.notes[i - 1]!.midi + 1; midi < pos.notes[i]!.midi; midi++) {
      if (scalePcs.has(mod12(midi))) skipped++;
    }
  }
  return skipped;
}

/** Trastes de una cuerda, de la caja `position` (1-based). `string` es el número de cuerda (6 = grave). */
function fretsOf(pos: ScalePosition, stringCount: number, string: number): number[] {
  return pos.notes.filter((n) => stringCount - n.stringIndex === string).map((n) => n.fret);
}

/** Con todas las cuerdas vecinas a 5 semitonos o menos, una ventana de 5 trastes no deja huecos. */
function isStandardSpacing(tuning: readonly SpelledNote[]): boolean {
  const midis = tuning.map(spelledToMidi);
  return midis.every((m, i) => i === 0 || m - midis[i - 1]! <= 5);
}

/** Generador repetible para las afinaciones al azar. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x80000000;
  };
}

/** Revisa todas las escalas en las 12 tónicas: cajas miradas y, si las hay, las que fallan. */
function sweep(tuning: readonly SpelledNote[], maxFret: number, scales: readonly ScaleDefinition[]) {
  const errors: string[] = [];
  let checked = 0;
  for (const scale of scales) {
    for (const root of TONICS) {
      const pcs = new Set(scale.intervals.map((i) => mod12(pitchClassOf(root) + i)));
      for (const pos of boxes(tuning, root, scale, maxFret)) {
        checked++;
        const tag = `${scale.id} ${root.letter}${root.accidental} ${pos.label}`;
        if (skippedNotes(pos, pcs) > 0) errors.push(`${tag}: saltea notas`);
        if (pos.notes.some((n, i) => i > 0 && n.midi <= pos.notes[i - 1]!.midi)) errors.push(`${tag}: no asciende`);
        if (pos.notes.some((n, i) => i > 0 && n.stringIndex < pos.notes[i - 1]!.stringIndex)) errors.push(`${tag}: vuelve de cuerda`);
        if (pos.minFret < 0 || pos.maxFret > maxFret) errors.push(`${tag}: fuera del mástil`);
      }
    }
  }
  return { checked, errors };
}

describe('Cajas sin notas salteadas (Spec 051)', () => {
  const dropD = findTuning('guitar6-drop-d')!.notes;

  it('C mayor en Drop D, posición 1, incluye el G que se salteaba', () => {
    const [first] = boxes(dropD, parsePitchName('C'), findScale('ionian')!, 22);
    expect(first!.notes.slice(0, 7).map((n) => n.pitch.letter).join(' ')).toBe('D E F G A B C');
    expect(first!.label).toContain('trastes 0–5');
  });

  it.each([
    ['D', 'pentatonic-minor', [
      [[0, 3, 5], [0, 3]],
      [[3, 5, 7], [3, 5]],
      [[5, 7], [3, 5, 8]],
      [[7, 10, 12], [8, 10]],
      [[10, 12], [8, 10, 12]],
    ]],
    ['C', 'ionian', [
      [[0, 2, 3, 5], [0, 2, 3]],
      [[2, 3, 5, 7], [2, 3, 5]],
      [[5, 7, 9, 10], [5, 7, 8]],
      [[7, 9, 10, 12], [7, 8, 10]],
      [[9, 10, 12, 14], [8, 10, 12]],
    ]],
  ] as const)('las cinco cajas de %s %s en Drop D son las de la tabla del spec', (root, scaleId, table) => {
    const positions = boxes(dropD, parsePitchName(root), findScale(scaleId)!, 22);
    expect(positions.slice(0, 5).map((p) => [fretsOf(p, 6, 6), fretsOf(p, 6, 5)])).toEqual(table);
  });

  it('ninguna caja saltea notas en las 34 afinaciones, con todas las escalas y las 12 tónicas', () => {
    expect(TUNINGS).toHaveLength(34);
    let checked = 0;
    for (const t of TUNINGS) {
      const result = sweep(t.notes, defaultFretCount(t.instrument), SCALES_CATALOG);
      expect(result.errors.slice(0, 5), t.id).toEqual([]);
      checked += result.checked;
    }
    expect(checked).toBeGreaterThan(130_000);
  }, 60_000);

  it('tampoco en afinaciones propias al azar de 4 a 8 cuerdas', () => {
    const random = seeded(51);
    const scales = ['ionian', 'pentatonic-minor', 'blues-minor', 'arp-maj7', 'chromatic'].map((id) => findScale(id)!);
    for (let k = 0; k < 60; k++) {
      let midi = 24 + Math.floor(random() * 17);
      const tuning: SpelledNote[] = [];
      for (let s = 0; s < 4 + (k % 5); s++) {
        const pitch = TONICS[mod12(midi)]!;
        tuning.push({ ...pitch, octave: Math.floor(midi / 12) - 1 });
        midi += 1 + Math.floor(random() * 9);
      }
      const { errors, checked } = sweep(tuning, 22, scales);
      expect(errors.slice(0, 5), tuning.map(spelledToMidi).join(' ')).toEqual([]);
      expect(checked).toBeGreaterThan(0);
    }
  }, 60_000);

  it('las 17 afinaciones con cuerdas a 5 semitonos o menos dan exactamente las cajas de antes', () => {
    const standard = TUNINGS.filter((t) => isStandardSpacing(t.notes));
    expect(standard).toHaveLength(17);
    const lines: string[] = [];
    for (const t of standard) {
      for (const scale of SCALES_CATALOG) {
        for (const root of TONICS) {
          for (const p of boxes(t.notes, root, scale, defaultFretCount(t.instrument))) {
            lines.push(`${t.id} ${scale.id} ${p.label} ${p.notes.map((n) => `${n.stringIndex}:${n.fret}`).join(' ')}`);
          }
        }
      }
    }
    // Huella tomada con el código anterior a la Spec 051.
    expect(lines.length).toBe(68_969);
    expect(sha256Hex(new TextEncoder().encode(lines.join('\n')))).toBe('4bb0785ef638d0a984aa460ae738ff86a4212cd6b8c8fe0d04a93562ca68fbe9');
  }, 60_000);
});
