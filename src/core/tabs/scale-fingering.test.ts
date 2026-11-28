// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale, SCALES_CATALOG } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf } from '../music/spelling';
import { findTuning } from '../music/tunings';
import {
  computeScaleFingering,
  fingeringPositionCount,
  isFingeringSystemAvailable,
  listSweepForms,
  type FingeringSystem,
} from './scale-fingering';

describe('Algoritmos determinísticos de digitación de escalas y arpegios (Spec 010)', () => {
  const instruments = [
    'guitar6-standard',
    'guitar6-drop-d',
    'guitar6-half-down',
    'guitar7-standard',
    'guitar8-standard',
    'bass4-standard',
    'bass5-standard',
  ];

  it('produce notas pertenecientes a la escala en orden MIDI estrictamente ascendente', () => {
    const dorian = findScale('dorian')!;
    const penta = findScale('pentatonic-minor')!;
    const rootD = parsePitchName('D');
    const rootA = parsePitchName('A');

    for (const tuningId of instruments) {
      const tuning = findTuning(tuningId)!;
      const systems: FingeringSystem[] = ['caged', '3nps', 'two-octaves', 'single-string'];

      for (const system of systems) {
        const scale = system === 'caged' ? penta : dorian;
        const root = system === 'caged' ? rootA : rootD;
        const allowedPcs = new Set(scale.intervals.map((i) => mod12(pitchClassOf(root) + i)));
        const notes = computeScaleFingering({
          tuning: tuning.notes,
          root,
          scale,
          system,
          position: 1,
          stringIndex: 0,
        });

        expect(notes.length, `${tuningId} ${system}`).toBeGreaterThanOrEqual(5);
        for (let i = 0; i < notes.length; i++) {
          const n = notes[i]!;
          expect(n.stringIndex).toBeGreaterThanOrEqual(0);
          expect(n.stringIndex).toBeLessThan(tuning.notes.length);
          expect(n.fret).toBeGreaterThanOrEqual(0);
          expect(n.fret).toBeLessThanOrEqual(24);
          expect(allowedPcs.has(mod12(n.midi))).toBe(true);
          if (i > 0) {
            expect(n.midi).toBeGreaterThan(notes[i - 1]!.midi);
          }
        }
      }
    }
  });

  it('mantiene 3 notas por cuerda ergonómicas en 3NPS y construye arpegios Sweep Picking válidos', () => {
    const ionian = findScale('ionian')!;
    const guitar = findTuning('guitar6-standard')!;
    const notes3nps = computeScaleFingering({
      tuning: guitar.notes,
      root: parsePitchName('C'),
      scale: ionian,
      system: '3nps',
      position: 1,
    });

    // 6 cuerdas * 3 notas = 18 notas
    expect(notes3nps).toHaveLength(18);
    for (let s = 0; s < 6; s++) {
      const onStr = notes3nps.filter((n) => n.stringIndex === s);
      expect(onStr).toHaveLength(3);
      expect(onStr[2]!.fret - onStr[0]!.fret).toBeLessThanOrEqual(5);
    }

    const arpMin7 = findScale('arp-m7')!;
    const forms = listSweepForms({
      tuning: guitar.notes,
      root: parsePitchName('A'),
      scale: arpMin7,
      sweepStrings: 5,
    });
    // Una forma por inversión y octava, del traste más grave al más agudo, sin cuerdas al aire.
    expect(forms.length).toBeGreaterThanOrEqual(4);
    expect(forms.some((f) => f[0]?.role === 'root')).toBe(true);
    const lowest = forms.map((f) => Math.min(...f.map((n) => n.fret)));
    expect(lowest).toEqual([...lowest].sort((a, b) => a - b));
    expect(forms.every((f) => f.every((n) => n.fret > 0))).toBe(true);
    expect(
      fingeringPositionCount('sweep', arpMin7, { tuning: guitar.notes, root: parsePitchName('A') })
    ).toBe(forms.length);
  });

  it('en posición abierta toca al aire lo que la cuerda siguiente ya da al aire (Mi frigio)', () => {
    const guitar = findTuning('guitar6-standard')!;
    const notes = computeScaleFingering({
      tuning: guitar.notes,
      root: parsePitchName('E'),
      scale: findScale('phrygian')!,
      system: 'caged',
      position: 1,
    });
    const frets = (s: number) => notes.filter((n) => n.stringIndex === s).map((n) => n.fret);
    expect(frets(3)).toEqual([0, 2]); // 3.ª cuerda: Sol, La (el Si pasa a la 2.ª al aire)
    expect(frets(4)).toEqual([0, 1, 3]); // 2.ª cuerda: Si, Do, Re
  });

  it('el sweep recorre notas consecutivas del arpegio sin saltear ninguna', () => {
    const guitar = findTuning('guitar6-standard')!;
    const aMinorForms = listSweepForms({
      tuning: guitar.notes,
      root: parsePitchName('A'),
      scale: findScale('arp-min')!,
      sweepStrings: 5,
    }).map((f) => f.map((n) => `${n.stringIndex}:${n.fret}`).join(' '));
    // Las 3 inversiones clásicas: desde Do (traste 3), desde Mi (7) y desde La (12–15 en la 5.ª,
    // 14, 14, 13 y 12–17 en la 1.ª).
    expect(aMinorForms.slice(0, 3)).toEqual([
      '1:3 1:7 2:7 3:5 4:5 5:5 5:8',
      '1:7 1:12 2:10 3:9 4:10 5:8 5:12',
      '1:12 1:15 2:14 3:14 4:13 5:12 5:17',
    ]);
    // Con una escala (no arpegio) se barre su cuatríada: Do jónico → Cmaj7.
    const cIonian = computeScaleFingering({
      tuning: guitar.notes,
      root: parsePitchName('C'),
      scale: findScale('ionian')!,
      system: 'sweep',
      position: 1,
    });
    expect(new Set(cIonian.map((n) => n.degreeLabel))).toEqual(new Set(['1', '3', '5', '7']));

    for (const [root, id] of [['G', 'arp-maj7'], ['C', 'arp-maj'], ['A', 'arp-m7']] as const) {
      const scale = findScale(id)!;
      for (const sweepStrings of [3, 4, 5] as const) {
        const notes = computeScaleFingering({
          tuning: guitar.notes,
          root: parsePitchName(root),
          scale,
          system: 'sweep',
          position: 1,
          sweepStrings,
        });
        const rootPc = pitchClassOf(parsePitchName(root));
        const tones = new Set(scale.intervals.map((i) => mod12(rootPc + i)));
        for (let i = 1; i < notes.length; i++) {
          for (let m = notes[i - 1]!.midi + 1; m < notes[i]!.midi; m++) {
            expect(tones.has(mod12(m)), `${root} ${id} ${sweepStrings}: saltea ${m}`).toBe(false);
          }
        }
      }
    }
  });

  it('«2 Octavas» entra completa, termina en la tónica y no salta a cuerdas al aire ni saltea cuerdas', () => {
    const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    for (const tuningId of ['guitar6-standard', 'guitar7-standard', 'bass4-standard', 'bass5-standard']) {
      const tuning = findTuning(tuningId)!.notes;
      for (const scale of SCALES_CATALOG) {
        if (scale.id === 'chromatic') continue;
        for (const r of roots) {
          for (let position = 1; position <= 5; position++) {
            const notes = computeScaleFingering({
              tuning,
              root: parsePitchName(r),
              scale,
              system: 'two-octaves',
              position,
            });
            const tag = `${tuningId} ${scale.id} ${r} p${position}`;
            expect(notes, tag).toHaveLength(scale.intervals.length * 2 + 1);
            expect(notes[notes.length - 1]!.midi - notes[0]!.midi, tag).toBe(24);
            for (let i = 1; i < notes.length; i++) {
              const prev = notes[i - 1]!;
              const cur = notes[i]!;
              expect(cur.stringIndex - prev.stringIndex, `${tag} saltea cuerda`).toBeLessThanOrEqual(1);
              expect(cur.fret === 0 && prev.fret >= 5, `${tag} cuerda al aire desde el traste ${prev.fret}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('3NPS usa 2 notas por cuerda en pentatónicas y ofrece una posición por grado', () => {
    const guitar = findTuning('guitar6-standard')!;
    const penta = findScale('pentatonic-minor')!;
    const box1 = computeScaleFingering({
      tuning: guitar.notes,
      root: parsePitchName('A'),
      scale: penta,
      system: '3nps',
      position: 1,
    });
    expect(box1.map((n) => n.fret)).toEqual([5, 8, 5, 7, 5, 7, 5, 7, 5, 8, 5, 8]);
    expect(fingeringPositionCount('3nps', penta)).toBe(5);
    expect(fingeringPositionCount('3nps', findScale('dorian')!)).toBe(7);
    expect(fingeringPositionCount('3nps', findScale('diminished-wh')!)).toBe(8);
    expect(fingeringPositionCount('caged', findScale('dorian')!)).toBe(5);
    // Con la cromática, 3NPS abriría 11 trastes: no se ofrece.
    expect(isFingeringSystemAvailable('3nps', findScale('chromatic')!)).toBe(false);
    expect(isFingeringSystemAvailable('caged', findScale('chromatic')!)).toBe(true);
  });
});
