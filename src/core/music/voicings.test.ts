// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  CHORD_QUALITIES,
  DICTIONARY_ROOTS,
  canOmitFifth,
  chordPitchClasses,
  findQuality,
  perfectFifthPitchClass,
  requiredPitchClasses,
} from './chords';
import { mod12, parsePitchName, pitchClassOf } from './spelling';
import { findTuning, standardTuningFor, tuningMidis } from './tunings';
import {
  MAX_FINGERS,
  fingering,
  generateAllVoicings,
  generateVoicings,
  matchesVoicingZone,
  movableShapeName,
  orderVoicingsForPaging,
  selectVoicingsAcrossNeck,
  voicingTab,
  type Voicing,
} from './voicings';

const STANDARD = tuningMidis(standardTuningFor('guitar6'));

/** Formas de referencia del Spec 003 §2.3 (guitarra estándar, primera posición). */
const REFERENCE_SHAPES: ReadonlyArray<[string, string, string]> = [
  ['C', 'maj', 'x32010'],
  ['A', 'maj', 'x02220'],
  ['G', 'maj', '320003'],
  ['E', 'maj', '022100'],
  ['D', 'maj', 'xx0232'],
  ['A', 'min', 'x02210'],
  ['E', 'min', '022000'],
  ['D', 'min', 'xx0231'],
  ['F', 'maj', '133211'],
  ['B', 'min', 'x24432'],
  ['C', '7', 'x32310'],
  ['G', '7', '320001'],
  ['A', '7', 'x02020'],
  ['D', '7', 'xx0212'],
  ['E', '7', '020100'],
  ['A', 'm7', 'x02010'],
  ['E', 'm7', '020000'],
  ['D', 'm7', 'xx0211'],
  ['C', 'maj7', 'x32000'],
  ['D', 'sus4', 'xx0233'],
  ['D', 'sus2', 'xx0230'],
  ['A', 'sus4', 'x02230'],
  ['A', 'sus2', 'x02200'],
];

function checkRules(
  v: Voicing,
  tuning: readonly number[],
  rootPc: number,
  chordPcs: Set<number>,
  required: number[],
  fifthPc: number | null,
  omittable: readonly number[]
) {
  const soundingIdx = v.frets.map((f, i) => (f === null ? -1 : i)).filter((i) => i >= 0);
  const pcs = soundingIdx.map((i) => mod12(tuning[i]! + v.frets[i]!));
  // 1. Toda nota pertenece al acorde.
  for (const pc of pcs) expect(chordPcs.has(pc)).toBe(true);
  // 2. Están las notas imprescindibles (solo las permitidas en `omittable` pueden faltar).
  for (const pc of required) expect(pcs).toContain(pc);
  for (const deg of v.omittedDegrees) expect(omittable).toContain(deg);
  expect(v.omitsFifth).toBe(v.omittedDegrees.includes(5));
  if (v.omitsFifth) expect(fifthPc).not.toBeNull();
  // 3. Posición fundamental.
  expect(pcs[0]).toBe(rootPc);
  // 4. Tocabilidad.
  const fretted = v.frets.filter((f): f is number => f !== null && f > 0);
  if (fretted.length > 0) {
    expect(Math.max(...fretted) - Math.min(...fretted)).toBeLessThanOrEqual(3);
  }
  if (v.frets.some((f) => f === 0)) {
    expect(Math.max(0, ...fretted)).toBeLessThanOrEqual(4);
  }
  expect(v.fingers).toBeLessThanOrEqual(MAX_FINGERS);
  expect(fingering(v.frets).fingers).toBe(v.fingers);
  const first = soundingIdx[0]!;
  const last = soundingIdx[soundingIdx.length - 1]!;
  const gaps = v.frets.slice(first, last + 1).filter((f) => f === null).length;
  expect(gaps).toBeLessThanOrEqual(1);
  expect(Math.max(...v.frets.map((f) => f ?? 0))).toBeLessThanOrEqual(15);
}

describe('Generador de digitaciones (Spec 003)', () => {
  it('produce todas las formas de referencia entre las digitaciones mostradas', () => {
    for (const [root, qualityId, shape] of REFERENCE_SHAPES) {
      const shown = generateVoicings(STANDARD, parsePitchName(root), findQuality(qualityId)!);
      expect(shown.map((v) => voicingTab(v.frets)), `${root}${qualityId}`).toContain(shape);
    }
  });

  it('cumple todas las reglas en 17 raíces × 45 tipos (guitarra estándar)', () => {
    let total = 0;
    let chordsWithoutVoicings = 0;
    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        const chordPcs = new Set(chordPitchClasses(root, q));
        const required = requiredPitchClasses(root, q);
        const fifthPc = canOmitFifth(q) ? perfectFifthPitchClass(root, q) : null;
        const all = generateAllVoicings(STANDARD, root, q);
        if (all.length === 0) chordsWithoutVoicings++;
        for (const v of all) {
          checkRules(v, STANDARD, pitchClassOf(root), chordPcs, required, fifthPc, q.omittable);
          // Con 4 o más cuerdas sonando (2 en el acorde de quinta).
          const sounding = v.frets.filter((f) => f !== null).length;
          expect(sounding).toBeGreaterThanOrEqual(q.intervals.length <= 2 ? 2 : 4);
          total++;
        }
      }
    }
    expect(total).toBeGreaterThan(1000);
    expect(chordsWithoutVoicings).toBe(0);
    // Tope propio: el barrido tarda ~4,7 s solo y bastante más con la cobertura en paralelo (Q9).
  }, 90_000);

  it('conserva fundamental, 3ª/sus, 7ª y extensión característica en los 25 tipos nuevos (Spec 016)', () => {
    const newIds = [
      '6/9', 'm6/9', 'maj7#5', '7sus2', 'madd9', 'mMaj9', '9sus4', 'm7b9',
      'add11', 'madd11', 'm11', 'maj7#11', '13', 'maj13', 'm13', '13sus4',
      '7b5', '7#5', '7b9', '7#9', '7#11', '9#11', '13b9', '7#5#9', '7#5b9',
    ];
    for (const id of newIds) {
      const q = findQuality(id)!;
      const root = parsePitchName('C');
      const rootPc = pitchClassOf(root);
      const mustInclude = q.intervals
        .filter((iv) => !q.omittable.includes(iv.degree))
        .map((iv) => mod12(rootPc + iv.semitones));
      const voicings = generateAllVoicings(STANDARD, root, q);
      expect(voicings.length, id).toBeGreaterThan(0);
      for (const v of voicings) {
        const pcs = new Set(v.midis.filter((m): m is number => m !== null).map(mod12));
        for (const pc of mustInclude) {
          expect(pcs.has(pc), id).toBe(true);
        }
      }
    }
    // En m11 y 13 también pueden omitir la 9ª además de la 5ª.
    const c13 = generateAllVoicings(STANDARD, parsePitchName('C'), findQuality('13')!);
    expect(c13.some((v) => v.omittedDegrees.includes(9))).toBe(true);
    const cm11 = generateAllVoicings(STANDARD, parsePitchName('C'), findQuality('m11')!);
    expect(cm11.some((v) => v.omittedDegrees.includes(9))).toBe(true);
  });

  it('ordena por posición y recorta a 2 por posición y 12 en total', () => {
    const shown = generateVoicings(STANDARD, parsePitchName('C'), findQuality('maj')!);
    expect(shown.length).toBeLessThanOrEqual(12);
    for (let i = 1; i < shown.length; i++) {
      expect(shown[i]!.position).toBeGreaterThanOrEqual(shown[i - 1]!.position);
    }
    const perPosition = new Map<number, number>();
    for (const v of shown) perPosition.set(v.position, (perPosition.get(v.position) ?? 0) + 1);
    for (const count of perPosition.values()) expect(count).toBeLessThanOrEqual(2);
    expect(shown[0]!.position).toBe(0);
    expect(voicingTab(shown[0]!.frets)).toBe('x32010');
  });

  it('detecta la cejilla y escribe el cifrado con trastes de dos cifras', () => {
    expect(fingering([1, 3, 3, 2, 1, 1])).toEqual({
      fingers: 4,
      barre: { fret: 1, fromString: 0, toString: 5 },
    });
    // Una cuerda al aire bajo la cejilla la invalida.
    expect(fingering([null, 2, 0, 4, 3, 2]).barre).toBeNull();
    expect(voicingTab([null, 10, 12, 12, 11, 10])).toBe('x-10-12-12-11-10');
    expect(voicingTab([null, 3, 2, 0, 1, 0])).toBe('x32010');
  });

  it('funciona en guitarra de 7 cuerdas (B estándar)', () => {
    const seven = tuningMidis(findTuning('guitar7-standard')!);
    const shown = generateVoicings(seven, parsePitchName('B'), findQuality('5')!);
    expect(shown.length).toBeGreaterThan(0);
    // B5 al aire sobre la 7ª cuerda: B1 + F♯2 (traste 2 de la 6ª).
    const all = generateAllVoicings(seven, parsePitchName('B'), findQuality('5')!);
    expect(all.map((v) => voicingTab(v.frets))).toContain('02xxxxx');
  });

  it('muestra como primera digitación la forma habitual en guitarra estándar (Spec 018 §2.4)', () => {
    const expectedFirst: ReadonlyArray<[string, string, string]> = [
      ['C', 'maj', 'x32010'],
      ['G', 'maj', '320003'],
      ['D', 'maj', 'xx0232'],
      ['A', 'maj', 'x02220'],
      ['E', 'maj', '022100'],
      ['A', 'min', 'x02210'],
      ['E', 'min', '022000'],
      ['D', 'min', 'xx0231'],
      ['F', 'maj', '133211'],
      ['B', 'min', 'x24432'],
      ['F#', 'min', '244222'],
      ['Bb', 'maj', 'x13331'],
      ['B', '7', 'x21202'],
      ['C', '7', 'x32310'],
      ['G', '7', '320001'],
    ];

    for (const [root, qualityId, expectedTab] of expectedFirst) {
      const shown = generateVoicings(STANDARD, parsePitchName(root), findQuality(qualityId)!);
      expect(shown.length, `${root}${qualityId}`).toBeGreaterThan(0);
      expect(voicingTab(shown[0]!.frets), `${root}${qualityId}`).toBe(expectedTab);
    }
  });

  it('genera inversiones y acordes con bajo ajeno poniendo esa nota como la más grave (Spec 018 §2.5)', () => {
    const cRoot = parsePitchName('C');
    const maj = findQuality('maj')!;
    const eBass = parsePitchName('E');
    const ceAll = generateAllVoicings(STANDARD, cRoot, maj, { bass: eBass });
    expect(ceAll.length).toBeGreaterThan(0);
    for (const v of ceAll) {
      const midis = v.midis.filter((m): m is number => m !== null);
      expect(mod12(midis[0]!)).toBe(4);
      const pcs = new Set(midis.map(mod12));
      for (const pc of [0, 4, 7]) expect(pcs.has(pc)).toBe(true);
    }
    expect(
      generateVoicings(STANDARD, cRoot, maj, { bass: eBass }).map((v) => voicingTab(v.frets))
    ).toContain('032010');

    const gbTabs = generateVoicings(STANDARD, parsePitchName('G'), maj, {
      bass: parsePitchName('B'),
    }).map((v) => voicingTab(v.frets));
    expect(gbTabs.some((t) => t === 'x2003x' || t === 'x20033')).toBe(true);

    const dFsTabs = generateVoicings(STANDARD, parsePitchName('D'), maj, {
      bass: parsePitchName('F#'),
    }).map((v) => voicingTab(v.frets));
    expect(dFsTabs).toContain('2x0232');

    // Bajo ajeno: C/D
    const cdShown = generateVoicings(STANDARD, cRoot, maj, { bass: parsePitchName('D') });
    expect(cdShown.map((v) => voicingTab(v.frets))).toContain('xx0010');
    for (const v of cdShown) {
      const midis = v.midis.filter((m): m is number => m !== null);
      expect(mod12(midis[0]!)).toBe(2);
      const pcs = new Set(midis.map(mod12));
      for (const pc of [0, 4, 7]) expect(pcs.has(pc)).toBe(true);
    }
  });

  it('nombra las formas movibles CAGED solo sin cuerdas al aire en guitarra 6 estándar (Spec 018 §2.6)', () => {
    const fRoot = parsePitchName('F');
    const bbRoot = parsePitchName('Bb');
    const maj = findQuality('maj')!;
    const fShown = generateVoicings(STANDARD, fRoot, maj);
    const fAll = generateAllVoicings(STANDARD, fRoot, maj);
    const bbShown = generateVoicings(STANDARD, bbRoot, maj);
    const bbAll = generateAllVoicings(STANDARD, bbRoot, maj);

    const fE = fShown.find((v) => voicingTab(v.frets) === '133211')!;
    const fD = fShown.find((v) => voicingTab(v.frets) === 'xx3565')!;
    const fC = fAll.find((v) => voicingTab(v.frets) === 'x87565')!;
    const bbA = bbShown.find((v) => voicingTab(v.frets) === 'x13331')!;
    const bbG = bbAll.find((v) => voicingTab(v.frets) === '653336')!;

    expect(movableShapeName(fE, STANDARD, fRoot)).toBe('forma de E');
    expect(movableShapeName(bbA, STANDARD, bbRoot)).toBe('forma de A');
    expect(movableShapeName(fC, STANDARD, fRoot)).toBe('forma de C');
    expect(movableShapeName(bbG, STANDARD, bbRoot)).toBe('forma de G');
    expect(movableShapeName(fD, STANDARD, fRoot)).toBe('forma de D');

    const cOpen = generateVoicings(STANDARD, parsePitchName('C'), maj)[0]!;
    expect(movableShapeName(cOpen, STANDARD, parsePitchName('C'))).toBeNull();

    const dropD = tuningMidis(findTuning('guitar6-drop-d')!);
    const guitar7 = tuningMidis(findTuning('guitar7-standard')!);
    expect(movableShapeName(fE, dropD, fRoot)).toBeNull();
    expect(movableShapeName(fE, guitar7, fRoot)).toBeNull();
  });

  it('filtra digitaciones por zona del mástil (Spec 018 §2.6)', () => {
    const cRoot = parsePitchName('C');
    const fRoot = parsePitchName('F');
    const maj = findQuality('maj')!;

    const cOpen = generateVoicings(STANDARD, cRoot, maj, { zone: 'open' });
    expect(cOpen.length).toBeGreaterThan(0);
    expect(cOpen.every((v) => v.position === 0)).toBe(true);
    expect(generateVoicings(STANDARD, fRoot, maj, { zone: 'open' })).toEqual([]);

    for (const zone of ['1-5', '5-9', '9-12', '12+'] as const) {
      const list = generateVoicings(STANDARD, cRoot, maj, { zone });
      expect(list.length, zone).toBeGreaterThan(0);
      expect(list.every((v) => matchesVoicingZone(v, zone)), zone).toBe(true);
    }
  });
});

describe('Reparto por todo el mástil y paginación (Spec 032)', () => {
  it('con zona «Todas», C mayor y D mayor incluyen cejillas básicas en la zona media y mantienen abiertas primero', () => {
    const maj = findQuality('maj')!;
    const cShown = generateVoicings(STANDARD, parsePitchName('C'), maj);
    const cTabs = cShown.map((v) => voicingTab(v.frets));
    expect(cTabs[0]).toBe('x32010');
    expect(cTabs).toContain('x35553');
    expect(cTabs).toContain('8-10-10-9-8-8');

    const dShown = generateVoicings(STANDARD, parsePitchName('D'), maj);
    const dTabs = dShown.map((v) => voicingTab(v.frets));
    expect(dTabs[0]).toBe('xx0232');
    expect(dTabs).toContain('x57775');
    expect(dTabs).toContain('10-12-12-11-10-10');
  });

  // Un test por instrumento: el barrido completo en uno solo tardaba ~4,5 s y, con la cobertura
  // corriendo en paralelo, llegó a pasar el tope global de 30 s (auditoría Q9). La guitarra de 7
  // cuerdas sola tarda ~3,5 s y también pasó los 30 s con la cobertura (12/12/2026): mismo tope
  // propio de 90 s que el barrido de 17 × 45.
  const ZONE_SWEEP_INSTRUMENTS = [
    { name: 'guitar6', midis: () => STANDARD },
    { name: 'guitar7', midis: () => tuningMidis(findTuning('guitar7-standard')!) },
    { name: 'bass4', midis: () => tuningMidis(standardTuningFor('bass4')) },
  ] as const;

  it.each(ZONE_SWEEP_INSTRUMENTS)('cubre todas las zonas con digitaciones en 45 tipos × 17 raíces ($name)', (instrument) => {
    const zones = ['open', '1-5', '5-9', '9-12', '12+'] as const;
    const inst = { name: instrument.name, midis: instrument.midis() };

    for (const root of DICTIONARY_ROOTS) {
      for (const q of CHORD_QUALITIES) {
        const all = generateAllVoicings(inst.midis, root, q);
        const shown = generateVoicings(inst.midis, root, q);
        const label = `${inst.name} ${root.letter}${root.accidental} ${q.id}`;

        expect(shown.length, label).toBeLessThanOrEqual(12);
        const tabs = shown.map((v) => voicingTab(v.frets));
        expect(new Set(tabs).size, label).toBe(shown.length);

        for (let i = 1; i < shown.length; i++) {
          expect(shown[i]!.position, label).toBeGreaterThanOrEqual(shown[i - 1]!.position);
        }

        const populatedZones = zones.filter((z) => all.some((v) => matchesVoicingZone(v, z)));
        if (populatedZones.length <= 12) {
          for (const z of populatedZones) {
            expect(
              shown.some((v) => matchesVoicingZone(v, z)),
              `${label} zona ${z}`
            ).toBe(true);
          }
        }
      }
    }
  }, 90_000);

  it('selectVoicingsAcrossNeck y orderVoicingsForPaging manejan límites y devuelven páginas sin duplicados', () => {
    expect(selectVoicingsAcrossNeck([], { maxResults: 12 })).toEqual([]);
    const cRoot = parsePitchName('C');
    const maj = findQuality('maj')!;
    const allC = generateAllVoicings(STANDARD, cRoot, maj);
    expect(selectVoicingsAcrossNeck(allC, { maxResults: 0 })).toEqual([]);
    expect(
      selectVoicingsAcrossNeck(allC, { maxResults: 2, tuningMidis: STANDARD, root: cRoot }).length
    ).toBe(2);

    const pagedAll = orderVoicingsForPaging(allC, {
      zone: 'all',
      pageSize: 12,
      tuningMidis: STANDARD,
      root: cRoot,
    });
    const shownAll = generateVoicings(STANDARD, cRoot, maj);
    expect(pagedAll.slice(0, 12).map((v) => voicingTab(v.frets))).toEqual(
      shownAll.map((v) => voicingTab(v.frets))
    );
    expect(pagedAll.length).toBe(allC.length);
    expect(new Set(pagedAll.map((v) => voicingTab(v.frets))).size).toBe(allC.length);

    const allZone15 = generateAllVoicings(STANDARD, cRoot, maj, { zone: '1-5' });
    const shownZone15 = generateVoicings(STANDARD, cRoot, maj, { zone: '1-5' });
    const pagedZone15 = orderVoicingsForPaging(allC, {
      zone: '1-5',
      pageSize: 12,
      tuningMidis: STANDARD,
      root: cRoot,
    });
    expect(pagedZone15.length).toBe(allZone15.length);
    expect(pagedZone15.slice(0, shownZone15.length).map((v) => voicingTab(v.frets))).toEqual(
      shownZone15.map((v) => voicingTab(v.frets))
    );
    expect(new Set(pagedZone15.map((v) => voicingTab(v.frets))).size).toBe(allZone15.length);
  });
});
