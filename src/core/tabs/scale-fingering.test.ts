// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale, SCALES_CATALOG } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf } from '../music/spelling';
import { defaultFretCount, findTuning } from '../music/tunings';
import {
  computeScaleFingering,
  fingeringPositionCount,
  isFingeringSystemAvailable,
  listScalePositions,
  listSweepForms,
  migrateLegacyPosition,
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
      const tuningDef = findTuning(tuningId)!;
      const tuning = tuningDef.notes;
      const maxFret = defaultFretCount(tuningDef.instrument);
      for (const scale of SCALES_CATALOG) {
        if (scale.id === 'chromatic') continue;
        for (const r of roots) {
          const root = parsePitchName(r);
          const positions = listScalePositions({
            tuning,
            root,
            scale,
            system: 'two-octaves',
            maxFret,
          });
          expect(positions.length, `${tuningId} ${scale.id} ${r}`).toBeGreaterThanOrEqual(1);
          for (const pos of positions) {
            const notes = pos.notes;
            const tag = `${tuningId} ${scale.id} ${r} p${pos.index}`;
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

  it('3NPS usa 2 notas por cuerda en pentatónicas y nunca cae en cajas en arpegios o cromática (Spec 015)', () => {
    const guitar = findTuning('guitar6-standard')!;
    const penta = findScale('pentatonic-minor')!;
    // En el orden por traste a todo el mástil, la clásica «caja 1» (trastes 5–8) es la Posición 3.
    const box58 = computeScaleFingering({
      tuning: guitar.notes,
      root: parsePitchName('A'),
      scale: penta,
      system: '3nps',
      position: 3,
    });
    expect(box58.map((n) => n.fret)).toEqual([5, 8, 5, 7, 5, 7, 5, 7, 5, 8, 5, 8]);
    expect(
      fingeringPositionCount('3nps', penta, { tuning: guitar.notes, root: parsePitchName('A'), maxFret: 22 })
    ).toBeGreaterThan(5);
    expect(
      fingeringPositionCount('3nps', findScale('dorian')!, { tuning: guitar.notes, root: parsePitchName('D'), maxFret: 22 })
    ).toBeGreaterThan(7);
    expect(
      fingeringPositionCount('caged', findScale('dorian')!, { tuning: guitar.notes, root: parsePitchName('D'), maxFret: 22 })
    ).toBeGreaterThan(5);
    // Con la cromática y los arpegios, 3NPS no se ofrece.
    expect(isFingeringSystemAvailable('3nps', findScale('chromatic')!)).toBe(false);
    expect(isFingeringSystemAvailable('3nps', findScale('arp-maj7')!)).toBe(false);
    expect(isFingeringSystemAvailable('caged', findScale('chromatic')!)).toBe(true);
  });

  it('posiciones por todo el mástil ordenadas y sin repetidas en 42 escalas × 12 tónicas × instrumentos (Spec 015 §5)', () => {
    const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const tuningIds = [
      'guitar6-standard',
      'guitar6-drop-d',
      'guitar7-standard',
      'guitar8-standard',
      'bass4-standard',
      'bass5-standard',
      'bass6-standard',
    ];

    const errors: string[] = [];
    let checked = 0;

    for (const tuningId of tuningIds) {
      const tuningDef = findTuning(tuningId)!;
      const tuning = tuningDef.notes;
      const maxFret = defaultFretCount(tuningDef.instrument);

      for (const scale of SCALES_CATALOG) {
        for (const r of roots) {
          const root = parsePitchName(r);
          const systems: FingeringSystem[] = ['caged', '3nps', 'two-octaves', 'sweep'];

          for (const system of systems) {
            if (system === '3nps' && !isFingeringSystemAvailable('3nps', scale)) continue;
            if (system === 'two-octaves' && scale.id === 'chromatic') continue;

            const positions = listScalePositions({ tuning, root, scale, system, maxFret });
            const tag = `${tuningId} ${scale.id} ${r} ${system}`;
            checked++;
            if (positions.length === 0) {
              errors.push(`${tag}: 0 posiciones`);
              continue;
            }

            const seenSigs = new Set<string>();
            let hasAtOrAbove12 = false;
            for (let i = 0; i < positions.length; i++) {
              const p = positions[i]!;
              if (p.index !== i + 1) errors.push(`${tag}: index ${p.index} != ${i + 1}`);
              if (p.minFret < 0 || p.maxFret > maxFret) {
                errors.push(`${tag} p${p.index}: rango ${p.minFret}-${p.maxFret} fuera de 0..${maxFret}`);
              }
              if (i > 0 && p.minFret < positions[i - 1]!.minFret) {
                errors.push(`${tag}: desordenada ${positions[i - 1]!.minFret} > ${p.minFret}`);
              }
              for (const n of p.notes) {
                if (n.fret < 0 || n.fret > maxFret) {
                  errors.push(`${tag} p${p.index}: nota traste ${n.fret}`);
                }
              }
              const sig = p.notes.map((n) => `${n.stringIndex}:${n.fret}`).join(',');
              if (seenSigs.has(sig)) errors.push(`${tag}: duplicada ${sig}`);
              seenSigs.add(sig);

              if (system === '3nps') {
                const perStr = scale.intervals.length >= 6 ? 3 : 2;
                const counts = Array<number>(tuning.length).fill(0);
                for (const n of p.notes) counts[n.stringIndex]!++;
                if (counts.some((c) => c !== perStr)) {
                  errors.push(`${tag} p${p.index}: cuentas por cuerda ${counts.join(',')}`);
                }
              }
              if (p.minFret >= 12) hasAtOrAbove12 = true;
            }

            if (tuningId === 'guitar6-standard' && system === 'caged' && !hasAtOrAbove12) {
              errors.push(`${tag}: sin posición >= 12`);
            }
          }
        }
      }
    }

    expect(checked).toBeGreaterThan(10000);
    expect(errors).toEqual([]);

    // Caso específico de Spec 015: Mi menor pentatónica incluye caja 12–15 y La jónico 3NPS incluye traste 10 sin caer en cajas.
    const gtr6 = findTuning('guitar6-standard')!.notes;
    const eMinPenta = listScalePositions({
      tuning: gtr6,
      root: parsePitchName('E'),
      scale: findScale('pentatonic-minor')!,
      system: 'caged',
      maxFret: 22,
    });
    expect(eMinPenta.some((p) => p.minFret === 12 && p.maxFret === 15)).toBe(true);

    const aIonian3nps = listScalePositions({
      tuning: gtr6,
      root: parsePitchName('A'),
      scale: findScale('ionian')!,
      system: '3nps',
      maxFret: 22,
    });
    expect(aIonian3nps.some((p) => p.minFret === 10)).toBe(true);
  });

  it('nombra las formas CAGED en Do mayor y La menor y omite el nombre donde no aplica (Spec 015 §2.3)', () => {
    const gtr6 = findTuning('guitar6-standard')!.notes;

    const cMajor = listScalePositions({
      tuning: gtr6,
      root: parsePitchName('C'),
      scale: findScale('ionian')!,
      system: 'caged',
      maxFret: 22,
    });
    expect(cMajor.slice(0, 6).map((p) => `${p.shapeName} ${p.minFret}-${p.maxFret}`)).toEqual([
      'Do 0-3',
      'La 3-7',
      'Sol 5-9',
      'Mi 7-10',
      'Re 10-14',
      'Do 12-16',
    ]);
    expect(cMajor[0]!.label).toBe('Posición 1 · trastes 0–3 · forma de Do');

    const aMinPenta = listScalePositions({
      tuning: gtr6,
      root: parsePitchName('A'),
      scale: findScale('pentatonic-minor')!,
      system: 'caged',
      maxFret: 22,
    });
    expect(aMinPenta.slice(0, 8).map((p) => `${p.shapeName} ${p.minFret}-${p.maxFret}`)).toEqual([
      'Lam 0-3',
      'Solm 2-5',
      'Mim 5-8',
      'Rem 7-10',
      'Dom 9-13',
      'Lam 12-15',
      'Solm 14-17',
      'Mim 17-20',
    ]);
    expect(aMinPenta[2]!.label).toBe('Posición 3 · trastes 5–8 · forma de Mim');

    const aAeolian = listScalePositions({
      tuning: gtr6,
      root: parsePitchName('A'),
      scale: findScale('aeolian')!,
      system: 'caged',
      maxFret: 22,
    });
    expect(aAeolian.slice(0, 5).map((p) => p.shapeName)).toEqual(['Lam', 'Solm', 'Mim', 'Rem', 'Dom']);

    // Estándar transportada (E♭ estándar) conserva nombres CAGED.
    const ebStd = listScalePositions({
      tuning: findTuning('guitar6-half-down')!.notes,
      root: parsePitchName('C'),
      scale: findScale('ionian')!,
      system: 'caged',
      maxFret: 22,
    });
    expect(ebStd[0]!.shapeName).toBeDefined();

    // No aplica en Drop D, 7 cuerdas, bajo, 3NPS, 2 Octavas, sweep ni escalas sin 3.ª.
    const nonApplicable = [
      listScalePositions({ tuning: findTuning('guitar6-drop-d')!.notes, root: parsePitchName('D'), scale: findScale('dorian')!, system: 'caged', maxFret: 22 }),
      listScalePositions({ tuning: findTuning('guitar7-standard')!.notes, root: parsePitchName('B'), scale: findScale('aeolian')!, system: 'caged', maxFret: 22 }),
      listScalePositions({ tuning: findTuning('bass4-standard')!.notes, root: parsePitchName('E'), scale: findScale('dorian')!, system: 'caged', maxFret: 20 }),
      listScalePositions({ tuning: gtr6, root: parsePitchName('C'), scale: findScale('ionian')!, system: '3nps', maxFret: 22 }),
      listScalePositions({ tuning: gtr6, root: parsePitchName('C'), scale: findScale('ionian')!, system: 'two-octaves', maxFret: 22 }),
      listScalePositions({ tuning: gtr6, root: parsePitchName('A'), scale: findScale('arp-min')!, system: 'sweep', maxFret: 22 }),
      listScalePositions({ tuning: gtr6, root: parsePitchName('C'), scale: findScale('arp-sus4')!, system: 'caged', maxFret: 22 }),
    ];
    for (const list of nonApplicable) {
      expect(list[0]!.shapeName).toBeUndefined();
      expect(list[0]!.label).not.toContain('forma de');
    }
  });

  it('migra una posición guardada con la numeración vieja a la que contiene su traste inicial (Spec 015 §2.6)', () => {
    const gtr6 = findTuning('guitar6-standard')!.notes;
    // La menor pentatónica: vieja pos 1 (trastes 5–8) → nueva pos 3; vieja pos 4 (0–3) → nueva pos 1.
    expect(
      migrateLegacyPosition(
        { tuning: gtr6, root: parsePitchName('A'), scale: findScale('pentatonic-minor')!, system: 'caged', maxFret: 22 },
        1
      )
    ).toBe(3);
    expect(
      migrateLegacyPosition(
        { tuning: gtr6, root: parsePitchName('A'), scale: findScale('pentatonic-minor')!, system: 'caged', maxFret: 22 },
        4
      )
    ).toBe(1);
    // Do mayor: vieja pos 1 (trastes 7–10, forma Mi) → nueva pos 4.
    expect(
      migrateLegacyPosition(
        { tuning: gtr6, root: parsePitchName('C'), scale: findScale('ionian')!, system: 'caged', maxFret: 22 },
        1
      )
    ).toBe(4);
    expect(
      migrateLegacyPosition(
        { tuning: gtr6, root: parsePitchName('C'), scale: findScale('ionian')!, system: 'caged', maxFret: 22 },
        99
      )
    ).toBe(1);
  });
});
