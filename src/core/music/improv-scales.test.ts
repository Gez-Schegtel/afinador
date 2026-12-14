// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { parseChordSymbol, type ParsedChordSymbol } from './capo';
import {
  avoidNotes,
  improvReasonText,
  scaleMidisUpDown,
  scalesForChords,
  scalesForProgression,
  type ImprovSuggestion,
} from './improv-scales';
import { findKeys, type KeyCandidate } from './key-finder';
import { findScale, spellScale } from './scales';
import { formatPitchName, parsePitchName } from './spelling';

function chords(text: string): ParsedChordSymbol[] {
  return text.split(' ').map((s) => {
    const p = parseChordSymbol(s);
    if (!p || !p.quality) throw new Error(`cifrado inválido en el test: ${s}`);
    return p;
  });
}

function keyNamed(list: ParsedChordSymbol[], name: string): KeyCandidate {
  const key = findKeys(list).find((k) => k.name === name);
  if (!key) throw new Error(`sin candidata ${name}`);
  return key;
}

const names = (s: readonly ImprovSuggestion[]) => s.map((x) => x.name);

describe('scalesForProgression (Spec 040 §2.2 a)', () => {
  it('Am F C G en A menor → A eólico, A menor pentatónica y A blues menor, en ese orden', () => {
    const list = chords('Am F C G');
    const out = scalesForProgression(keyNamed(list, 'A menor'), list);
    expect(names(out).slice(0, 3)).toEqual(['A eólico', 'A menor pentatónica', 'A blues menor']);
    expect(improvReasonText(out[0]!.reason)).toBe('Contiene las notas de los 4 acordes.');
    expect(out[1]!.relativeSummary).toBe('A menor pentatónica = C mayor pentatónica');
    expect(improvReasonText(out[1]!.reason)).toContain('sin la 2.ª ni la 6.ª');
    expect(improvReasonText(out[2]!.reason)).toBe(
      'Suma la ♭5 (E♭): queda fuera de la tonalidad, usala de paso.'
    );
    expect(out[2]!.notes.map(formatPitchName)).toEqual(['A', 'C', 'D', 'E♭', 'E', 'G']);
    // Ningún modo repite la escala de la tonalidad.
    expect(out.filter((s) => s.scaleId === 'aeolian' && formatPitchName(s.root) === 'A')).toHaveLength(1);
  });

  it('Am Dm E7 Am → suma A menor armónica «para el E7» después de la escala de la tonalidad', () => {
    const list = chords('Am Dm E7 Am');
    const out = scalesForProgression(keyNamed(list, 'A menor'), list);
    expect(names(out).slice(0, 2)).toEqual(['A eólico', 'A menor armónica']);
    expect(improvReasonText(out[0]!.reason)).toBe('Contiene las notas de 3 de los 4 acordes.');
    expect(out[1]!.forChord).toBe('E7');
    expect(improvReasonText(out[1]!.reason)).toBe(
      'El E7 tiene G♯, que no está en A eólico: sobre ese acorde usá la armónica.'
    );
  });

  it('Dm7 G7 Cmaj7 en C mayor → C jónico, C mayor pentatónica, C blues mayor y el modo D dórico', () => {
    const list = chords('Dm7 G7 Cmaj7');
    const out = scalesForProgression(keyNamed(list, 'C mayor'), list);
    expect(names(out)).toEqual(['C jónico', 'C mayor pentatónica', 'C blues mayor', 'D dórico']);
    expect(improvReasonText(out[1]!.reason)).toContain('sin la 4.ª ni la 7.ª');
    expect(improvReasonText(out[2]!.reason)).toContain('♭3 (E♭)');
    expect(improvReasonText(out[3]!.reason)).toBe('Modo con tónica en el primer acorde (Dm7).');
  });

  it('C Bb F C → C mixolidio entre los modos (tónica en el primer y el último acorde)', () => {
    const list = chords('C Bb F C');
    const out = scalesForProgression(keyNamed(list, 'F mayor'), list);
    const mixo = out.find((s) => s.name === 'C mixolidio');
    expect(mixo).toBeDefined();
    expect(improvReasonText(mixo!.reason)).toBe('Modo con tónica en el primer y el último acorde (C).');
  });

  it('la pentatónica y el blues de una tonalidad con bemoles se escriben con su armadura', () => {
    const list = chords('Cm Fm G7 Cm');
    const out = scalesForProgression(keyNamed(list, 'C menor'), list);
    expect(out.find((s) => s.scaleId === 'pentatonic-minor')!.notes.map(formatPitchName)).toEqual([
      'C', 'E♭', 'F', 'G', 'B♭',
    ]);
    expect(out.find((s) => s.scaleId === 'blues-minor')!.notes.map(formatPitchName)).toEqual([
      'C', 'E♭', 'F', 'G♭', 'G', 'B♭',
    ]);
  });
});

describe('scalesForChords (Spec 040 §2.2 b)', () => {
  it('Am F C G en A menor → los modos de A eólico sobre cada fundamental, con la pentatónica de alternativa', () => {
    const list = chords('Am F C G');
    const rows = scalesForChords(keyNamed(list, 'A menor'), list);
    expect(rows.map((r) => `${r.symbol} → ${r.main!.name}`)).toEqual([
      'Am → A eólico',
      'F → F lidio',
      'C → C jónico',
      'G → G mixolidio',
    ]);
    expect(rows[1]!.alternatives.map((a) => a.name)).toEqual(['A menor pentatónica']);
    expect(improvReasonText(rows[1]!.main!.reason)).toBe('Mismas notas que A eólico, con centro en F.');
    expect(improvReasonText(rows[0]!.main!.reason)).toBe('Es la escala de la tonalidad, con centro en su tónica.');
  });

  it('Am Dm E7 Am → E7 con E frigio dominante y la alterada de alternativa', () => {
    const list = chords('Am Dm E7 Am');
    const rows = scalesForChords(keyNamed(list, 'A menor'), list);
    expect(rows[2]!.main!.name).toBe('E frigio dominante');
    expect(rows[2]!.alternatives.map((a) => a.name)).toEqual(['E alterada']);
    expect(improvReasonText(rows[2]!.main!.reason)).toBe(
      'Quinto modo de A menor armónica: tiene el G♯ del E7.'
    );
    expect(rows[2]!.main!.notes.map(formatPitchName)).toEqual(['E', 'F', 'G♯', 'A', 'B', 'C', 'D']);
  });

  it('Ebm Abm Bb7 → sobre Bb7 sugiere B♭ alterada, con la raíz escrita (Spec 043 §2.1)', () => {
    const list = chords('Ebm Abm Bb7');
    const rows = scalesForChords(keyNamed(list, 'E♭ menor'), list);
    const all = [rows[2]!.main!, ...rows[2]!.alternatives];
    const altered = all.find((s) => s.scaleId === 'altered');
    expect(altered?.name).toBe('B♭ alterada');
    expect(altered?.notes.map(formatPitchName)).toEqual(['B♭', 'C♭', 'D♭', 'E𝄫', 'F♭', 'G♭', 'A♭']);
    expect(all.some((s) => s.name.startsWith('A♯'))).toBe(false);
  });

  it('Dm7 G7 Cmaj7 en C mayor → G7 con G mixolidio', () => {
    const list = chords('Dm7 G7 Cmaj7');
    const rows = scalesForChords(keyNamed(list, 'C mayor'), list);
    expect(rows.map((r) => r.main!.name)).toEqual(['D dórico', 'G mixolidio', 'C jónico']);
  });

  it('C D7 G → D7 con D mixolidio en G mayor (diatónico) y en C mayor (fuera de la tonalidad)', () => {
    const list = chords('C D7 G');
    const inG = scalesForChords(keyNamed(list, 'G mayor'), list);
    expect(inG[1]!.main!.name).toBe('D mixolidio');
    expect(inG[1]!.status).toBe('diatonic');

    const inC = scalesForChords(keyNamed(list, 'C mayor'), list);
    expect(inC[1]!.status).toBe('outside');
    expect(inC[1]!.main!.name).toBe('D mixolidio');
    expect(inC[1]!.alternatives.length).toBeGreaterThan(0);
    expect(inC[1]!.alternatives.length).toBeLessThanOrEqual(2);
    expect(improvReasonText(inC[1]!.main!.reason)).toBe(
      'Contiene las notas del D7 y comparte 6 notas con C mayor.'
    );
  });

  it('cada fila marca las notas del acorde dentro de la escala principal', () => {
    const list = chords('Am F C G');
    const rows = scalesForChords(keyNamed(list, 'A menor'), list);
    const f = rows[1]!;
    expect(f.chordTones.map(formatPitchName)).toEqual(['F', 'A', 'C']);
  });

  it('sugiere escalas coherentes para acordes alterados y compuestos (Spec 045)', () => {
    const list = chords('Amaj7(#11) G7#5 C7(b9,b13) C7(#9,b13) E7');
    const rows = scalesForChords(keyNamed(list, 'A menor'), list);
    expect(rows[0]!.main?.name).toBe('A lidio');
    expect(rows[1]!.main?.name).toMatch(/^G /);
    expect(rows[2]!.main?.name).toBe('C frigio dominante');
    // C7(#9,b13) tiene 5.ª justa omitible: el fallback encuentra C alterada.
    expect(rows[3]!.main?.name).toBe('C alterada');
  });
});

describe('avoidNotes (Spec 040 §2.2)', () => {
  const ionianC = spellScale(parsePitchName('C'), findScale('ionian')!);
  const aeolianA = spellScale(parsePitchName('A'), findScale('aeolian')!);

  it('F sobre C en C jónico (choca con la 3.ª)', () => {
    const avoid = avoidNotes(ionianC, chords('C')[0]!);
    expect(avoid.map((a) => formatPitchName(a.note))).toEqual(['F']);
    expect(improvReasonText({ id: 'avoid', note: avoid[0]!.note, chord: 'C', against: avoid[0]!.against })).toBe(
      'Evitá F: choca con la 3.ª de C.'
    );
  });

  it('F sobre Am en A eólico (choca con la 5.ª)', () => {
    const avoid = avoidNotes(aeolianA, chords('Am')[0]!);
    expect(avoid.map((a) => [formatPitchName(a.note), a.against])).toEqual([['F', '5.ª']]);
  });

  it('D dórico no tiene notas a evitar sobre Dm7; C sobre G7 en mixolidio sí', () => {
    expect(avoidNotes(spellScale(parsePitchName('D'), findScale('dorian')!), chords('Dm7')[0]!)).toEqual([]);
    const g = avoidNotes(spellScale(parsePitchName('G'), findScale('mixolydian')!), chords('G7')[0]!);
    expect(g.map((a) => formatPitchName(a.note))).toEqual(['C']);
  });

  it('sobre un dominante, la ♭9 y la ♭13 son tensiones disponibles: en E frigio dominante solo choca A', () => {
    const avoid = avoidNotes(spellScale(parsePitchName('E'), findScale('phrygian-dominant')!), chords('E7')[0]!);
    expect(avoid.map((a) => formatPitchName(a.note))).toEqual(['A']);
  });

  it('C lidio no tiene notas a evitar sobre Cmaj7 (la ♯11 no choca)', () => {
    const lydian = spellScale(parsePitchName('C'), findScale('lydian')!);
    expect(avoidNotes(lydian, chords('Cmaj7')[0]!)).toEqual([]);
  });

  it('la fila de cada acorde trae sus notas a evitar', () => {
    const list = chords('Am F C G');
    const rows = scalesForChords(keyNamed(list, 'A menor'), list);
    expect(rows[0]!.avoid.map((a) => formatPitchName(a.note))).toEqual(['F']);
    expect(rows[2]!.avoid.map((a) => formatPitchName(a.note))).toEqual(['F']);
  });
});

describe('scaleMidisUpDown', () => {
  it('sube y baja una octava desde la tónica', () => {
    const midis = scaleMidisUpDown(parsePitchName('A'), 'pentatonic-minor');
    expect(midis).toEqual([57, 60, 62, 64, 67, 69, 67, 64, 62, 60, 57]);
  });

  it('la tónica queda entre A3 y G♯4', () => {
    expect(scaleMidisUpDown(parsePitchName('C'), 'ionian')[0]).toBe(60);
    expect(scaleMidisUpDown(parsePitchName('G♯'), 'ionian')[0]).toBe(68);
  });
});
