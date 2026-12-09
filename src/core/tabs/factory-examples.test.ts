// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findQuality, spellChord } from '../music/chords';
import { harmonizeScale } from '../music/harmony';
import { findScale } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf } from '../music/spelling';
import { findTuning } from '../music/tunings';
import { documentToAlphaTabScore } from './alphatab-bridge';
import { validateScoreDocument, type ScoreDocument } from './model';
import { getFactoryExamples } from './factory-examples';

/**
 * Instantánea exacta de las notas de los 16 ejercicios de fábrica antes de ampliar las
 * posiciones a todo el mástil (Spec 015 §3 / §5): deben seguir 100% idénticas.
 */
const EXPECTED_FACTORY_NOTES: Readonly<Record<string, string>> = {
  'factory-01-chromatic':
    '0:1:41 0:2:42 0:3:43 0:4:44 1:1:46 1:2:47 1:3:48 1:4:49 2:1:51 2:2:52 2:3:53 2:4:54 3:1:56 3:2:57 3:3:58 3:4:59 4:1:60 4:2:61 4:3:62 4:4:63 5:1:65 5:2:66 5:3:67 5:4:68 5:4:68 5:3:67 5:2:66 5:1:65 4:4:63 4:3:62 4:2:61 4:1:60 3:4:59 3:3:58 3:2:57 3:1:56 2:4:54 2:3:53 2:2:52 2:1:51 1:4:49 1:3:48 1:2:47 1:1:46 0:4:44 0:3:43 0:2:42 0:1:41',
  'factory-02-penta-am':
    '0:5:45 0:8:48 1:5:50 1:7:52 2:5:55 2:7:57 3:5:60 3:7:62 4:5:64 4:8:67 5:5:69 4:8:67 4:5:64 3:7:62 3:5:60 2:7:57 2:5:55 1:7:52 1:5:50 0:8:48 0:5:45',
  'factory-03-blues-em':
    '0:0:40 0:3:43 1:0:45 1:1:46 1:2:47 2:0:50 2:2:52 3:0:55 3:2:57 3:3:58 4:0:59 4:3:62 5:0:64 4:3:62 4:0:59 3:3:58 3:2:57 3:0:55 2:2:52 2:0:50 1:2:47 1:1:46 1:0:45 0:3:43 0:0:40',
  'factory-04-ionian-c':
    '0:8:48 0:10:50 0:12:52 1:8:53 1:10:55 1:12:57 2:9:59 2:10:60 2:12:62 3:9:64 3:10:65 3:12:67 4:10:69 4:12:71 4:13:72 4:12:71 4:10:69 3:12:67 3:10:65 3:9:64 2:12:62 2:10:60 2:9:59 1:12:57 1:10:55 1:8:53 0:12:52 0:10:50 0:8:48',
  'factory-05-dorian-d':
    '0:10:50 0:12:52 0:13:53 0:12:52 0:13:53 1:10:55 0:13:53 1:10:55 1:12:57 1:10:55 1:12:57 2:9:59 1:12:57 2:9:59 2:10:60 2:9:59 2:10:60 2:12:62 2:10:60 2:12:62 3:9:64 2:12:62 3:9:64 3:10:65 3:9:64 3:10:65 3:12:67 3:10:65 3:12:67 4:10:69 3:12:67 4:10:69 4:12:71 4:10:69 4:12:71 4:13:72 4:12:71 4:13:72 5:10:74 5:10:74 4:13:72 4:12:71 4:13:72 4:12:71 4:10:69 4:12:71 4:10:69 3:12:67 4:10:69 3:12:67 3:10:65 3:12:67 3:10:65 3:9:64 3:10:65 3:9:64 2:12:62 3:9:64 2:12:62 2:10:60 2:12:62 2:10:60 2:9:59 2:10:60 2:9:59 1:12:57 2:9:59 1:12:57 1:10:55 1:12:57 1:10:55 0:13:53 1:10:55 0:13:53 0:12:52 0:13:53 0:12:52 0:10:50',
  'factory-06-phrygian-e':
    '0:0:40 0:3:43 0:1:41 1:0:45 0:3:43 1:2:47 1:0:45 1:3:48 1:2:47 2:0:50 1:3:48 2:2:52 2:0:50 2:3:53 2:2:52 3:0:55 2:3:53 3:2:57 3:0:55 4:0:59 3:2:57 4:1:60 4:0:59 4:3:62 4:1:60 5:0:64 5:0:64 4:1:60 4:3:62 4:0:59 4:1:60 3:2:57 4:0:59 3:0:55 3:2:57 2:3:53 3:0:55 2:2:52 2:3:53 2:0:50 2:2:52 1:3:48 2:0:50 1:2:47 1:3:48 1:0:45 1:2:47 0:3:43 1:0:45 0:1:41 0:3:43 0:0:40',
  'factory-07-lydian-f':
    '0:1:41 0:3:43 1:0:45 1:2:47 1:3:48 2:0:50 2:2:52 2:3:53 3:0:55 3:2:57 4:0:59 4:1:60 4:3:62 5:0:64 5:1:65 5:0:64 4:3:62 4:1:60 4:0:59 3:2:57 3:0:55 2:3:53 2:2:52 2:0:50 1:3:48 1:2:47 1:0:45 0:3:43 0:1:41',
  'factory-08-mixolydian-g':
    '0:3:43 0:5:45 0:7:47 1:3:48 0:5:45 0:7:47 1:3:48 1:5:50 0:7:47 1:3:48 1:5:50 1:7:52 1:3:48 1:5:50 1:7:52 2:3:53 1:5:50 1:7:52 2:3:53 2:5:55 1:7:52 2:3:53 2:5:55 2:7:57 2:3:53 2:5:55 2:7:57 3:4:59 2:5:55 2:7:57 3:4:59 3:5:60 2:7:57 3:4:59 3:5:60 3:7:62 3:4:59 3:5:60 3:7:62 4:5:64 3:5:60 3:7:62 4:5:64 4:6:65 3:7:62 4:5:64 4:6:65 4:8:67 4:8:67 4:6:65 4:5:64 3:7:62 4:6:65 4:5:64 3:7:62 3:5:60 4:5:64 3:7:62 3:5:60 3:4:59 3:7:62 3:5:60 3:4:59 2:7:57 3:5:60 3:4:59 2:7:57 2:5:55 3:4:59 2:7:57 2:5:55 2:3:53 2:7:57 2:5:55 2:3:53 1:7:52 2:5:55 2:3:53 1:7:52 1:5:50 2:3:53 1:7:52 1:5:50 1:3:48 1:7:52 1:5:50 1:3:48 0:7:47 1:5:50 1:3:48 0:7:47 0:5:45 1:3:48 0:7:47 0:5:45 0:3:43',
  'factory-09-aeolian-am':
    '0:5:45 0:7:47 0:8:48 1:5:50 1:7:52 1:8:53 2:5:55 2:7:57 2:9:59 3:5:60 3:7:62 3:9:64 4:6:65 4:8:67 4:10:69 4:8:67 4:6:65 3:9:64 3:7:62 3:5:60 2:9:59 2:7:57 2:5:55 1:8:53 1:7:52 1:5:50 0:8:48 0:7:47 0:5:45',
  'factory-10-locrian-b':
    '0:7:47 0:8:48 0:10:50 1:7:52 1:8:53 1:10:55 2:7:57 2:9:59 2:10:60 3:7:62 3:9:64 3:10:65 4:8:67 4:10:69 5:7:71 4:10:69 4:8:67 3:10:65 3:9:64 3:7:62 2:10:60 2:9:59 2:7:57 1:10:55 1:8:53 1:7:52 0:10:50 0:8:48 0:7:47',
  'factory-11-harmonic-minor-am':
    '0:5:45 0:7:47 0:5:45 0:8:48 0:5:45 1:5:50 0:5:45 1:7:52 0:5:45 1:8:53 0:5:45 2:6:56 2:7:57 2:9:59 2:7:57 3:5:60 2:7:57 3:7:62 2:7:57 3:9:64 2:7:57 4:6:65 2:7:57 4:9:68 4:10:69 4:9:68 4:10:69 4:6:65 4:10:69 3:9:64 4:10:69 3:7:62 4:10:69 3:5:60 4:10:69 2:9:59 2:7:57 2:6:56 2:7:57 1:8:53 2:7:57 1:7:52 2:7:57 1:5:50 2:7:57 0:8:48 2:7:57 0:7:47 0:5:45',
  'factory-12-phrygian-dominant-e':
    '0:0:40 0:1:41 0:4:44 1:0:45 1:2:47 1:3:48 2:0:50 2:2:52 2:3:53 3:1:56 3:2:57 4:0:59 4:1:60 4:3:62 5:0:64 4:3:62 4:1:60 4:0:59 3:2:57 3:1:56 2:3:53 2:2:52 2:0:50 1:3:48 1:2:47 1:0:45 0:4:44 0:1:41 0:0:40',
  'factory-13-melodic-minor-c':
    '1:3:48 2:1:51 2:0:50 2:3:53 2:1:51 3:0:55 2:3:53 3:2:57 3:0:55 4:0:59 3:2:57 4:1:60 4:0:59 4:3:62 4:1:60 4:4:63 4:3:62 5:1:65 4:4:63 5:3:67 5:1:65 5:5:69 5:3:67 5:7:71 5:5:69 5:8:72 5:8:72 5:5:69 5:7:71 5:3:67 5:5:69 5:1:65 5:3:67 4:4:63 5:1:65 4:3:62 4:4:63 4:1:60 4:3:62 4:0:59 4:1:60 3:2:57 4:0:59 3:0:55 3:2:57 2:3:53 3:0:55 2:1:51 2:3:53 2:0:50 2:1:51 1:3:48',
  'factory-14-sweep-triads':
    '1:12:57 1:15:60 2:14:64 3:14:69 4:13:72 5:12:76 5:17:81 5:12:76 4:13:72 3:14:69 2:14:64 1:15:60 1:12:57 1:16:61 2:14:64 3:14:69 4:14:73 5:12:76 5:17:81 5:12:76 4:14:73 3:14:69 2:14:64 1:16:61 3:14:69 4:13:72 5:12:76 5:17:81 5:12:76 4:13:72 3:14:69 4:13:72 5:12:76 5:17:81 5:12:76 4:13:72 3:14:69 4:14:73 5:12:76 5:17:81 5:12:76 4:14:73 3:14:69 4:14:73 5:12:76 5:17:81 5:12:76 4:14:73 3:14:69',
  'factory-15-ii-v-i':
    '1:5:50 2:3:53 3:2:57 3:5:60 4:3:62 3:5:60 3:2:57 2:3:53 2:5:55 3:4:59 4:3:62 4:6:65 5:3:67 4:6:65 4:3:62 3:4:59 3:5:60 4:5:64 4:8:67 5:7:71 5:8:72 5:7:71 4:8:67 4:5:64 3:5:60',
  'factory-16-bass-dorian':
    '0:0:28 0:2:30 0:3:31 1:0:33 1:2:35 1:4:37 2:0:38 2:2:40 2:4:42 3:0:43 3:2:45 3:4:47 3:6:49 3:7:50 3:9:52 3:7:50 3:6:49 3:4:47 3:2:45 3:0:43 2:4:42 2:2:40 2:0:38 1:4:37 1:2:35 1:0:33 0:3:31 0:2:30 0:0:28',
};

describe('Ejercicios curados de fábrica (invariancia de notas y 26 ejercicios de Spec 020)', () => {
  it('conserva exactamente las mismas notas en los primeros 16 ejercicios de fábrica', () => {
    const examples = getFactoryExamples();
    expect(examples).toHaveLength(26);
    expect(examples.slice(0, 16).map((e) => e.id)).toEqual(Object.keys(EXPECTED_FACTORY_NOTES));

    for (const ex of examples.slice(0, 16)) {
      const notes = ex.tracks[0]!.bars
        .flatMap((b) => b.voices[0]!.beats.flatMap((bt) => bt.notes))
        .map((n) => `${n.stringIndex}:${n.fret}:${n.midi}`)
        .join(' ');
      expect(notes, ex.id).toBe(EXPECTED_FACTORY_NOTES[ex.id]);
    }
  });

  it('los títulos usan cifrado inglés, sin Do–Re–Mi (Spec 039, decisión del 09/12/2026)', () => {
    const latin = /\b(Do|Re|Mi|Fa|Sol|La|Si)\b(?=$|[\s)(])/;
    for (const ex of getFactoryExamples()) expect(ex.title, ex.id).not.toMatch(latin);
    expect(getFactoryExamples().map((ex) => ex.title)).toContain('Escala de Blues de E Menor');
  });

  it('aplica las correcciones de Spec 020 etapa 1 (títulos 12/13, II–V–I sin cuerdas al aire y cromática direccional)', () => {
    const examples = getFactoryExamples();
    const byId = new Map(examples.map((ex) => [ex.id, ex]));

    expect(byId.get('factory-12-phrygian-dominant-e')?.title).toBe(
      'Frigio Dominante en E (Posición Abierta)'
    );
    expect(byId.get('factory-13-melodic-minor-c')?.title).toBe(
      'Menor Melódica en C por Terceras (Swing)'
    );

    const iiVI = byId.get('factory-15-ii-v-i')!;
    const leadBars = iiVI.tracks[0]!.bars;
    const allNotes = leadBars.flatMap((b) => b.voices[0]!.beats.flatMap((bt) => bt.notes));
    expect(allNotes.every((n) => n.fret >= 2 && n.fret <= 8)).toBe(true);
    for (let i = 1; i < leadBars.length; i++) {
      const prevBarNotes = leadBars[i - 1]!.voices[0]!.beats.flatMap((bt) => bt.notes);
      const currBarNotes = leadBars[i]!.voices[0]!.beats.flatMap((bt) => bt.notes);
      const lastPrev = prevBarNotes[prevBarNotes.length - 1]!;
      const firstCurr = currBarNotes[0]!;
      expect(Math.abs(firstCurr.midi - lastPrev.midi)).toBeLessThanOrEqual(9);
    }

    const chrom = byId.get('factory-01-chromatic')!;
    const chromNotes = chrom.tracks[0]!.bars.flatMap((b) => b.voices[0]!.beats.flatMap((bt) => bt.notes));
    expect(chromNotes).toHaveLength(48);
    // Primera mitad ascendente: sostenidos (1) o naturales (0); sin bemoles.
    const up = chromNotes.slice(0, 24);
    expect(up.every((n) => n.spelledAccidental === 0 || n.spelledAccidental === 1)).toBe(true);
    expect(up.some((n) => n.spelledAccidental === 1)).toBe(true);
    // Segunda mitad descendente: bemoles (-1) o naturales (0); sin sostenidos.
    const down = chromNotes.slice(24);
    expect(down.every((n) => n.spelledAccidental === 0 || n.spelledAccidental === -1)).toBe(true);
    expect(down.some((n) => n.spelledAccidental === -1)).toBe(true);
  });

  it('cumple todas las reglas musicales de Spec 020 §2.2 en los 26 ejercicios y detalla los ejercicios 17–26', () => {
    const examples = getFactoryExamples();
    expect(examples).toHaveLength(26);
    const byId = new Map(examples.map((ex) => [ex.id, ex]));

    const expectedNewIds = [
      'factory-17-blues-12-bars-a',
      'factory-18-bass-blues-shuffle-a',
      'factory-19-bass-pop-1585',
      'factory-20-bass-walking-ii-v-i',
      'factory-21-pop-strum-g',
      'factory-22-drop-d-gallop',
      'factory-23-seven-string-b-riff',
      'factory-24-caged-arpeggio-c',
      'factory-25-penta-am-neck-tour',
      'factory-26-andalusian-phrygian',
    ];
    expect(examples.slice(16).map((e) => e.id)).toEqual(expectedNewIds);

    // Todos válidos en PPQ=960 y convertibles a alphaTab
    for (const ex of examples) {
      expect(validateScoreDocument(ex).valid, ex.id).toBe(true);
      const ab = documentToAlphaTabScore(ex);
      expect(ab.tracks.length, ex.id).toBe(ex.tracks.length);
    }

    // Reglas auxiliares por ejercicio para comprobar notas dentro del acorde o escala del compás
    const pcSet = (rootStr: string, qualityId: string) => {
      const root = parsePitchName(rootStr);
      const q = findQuality(qualityId)!;
      return new Set(spellChord(root, q).map(pitchClassOf));
    };
    const scalePcSet = (rootStr: string, scaleId: string) => {
      const rootPc = pitchClassOf(parsePitchName(rootStr));
      return new Set(findScale(scaleId)!.intervals.map((st) => mod12(rootPc + st)));
    };
    const bluesBarRoots = ['A', 'A', 'A', 'A', 'D', 'D', 'A', 'A', 'E', 'D', 'A', 'E', 'A'];
    const bluesBarPcs = bluesBarRoots.map((r) => scalePcSet(r, 'mixolydian'));

    const allowedBarPcs = (ex: ScoreDocument, barIdx: number): Set<number> => {
      if (ex.id === 'factory-14-sweep-triads') {
        return [
          pcSet('A', 'min'),
          pcSet('A', 'maj'),
          pcSet('A', 'min'),
          pcSet('A', 'maj'),
          pcSet('A', 'maj'),
        ][barIdx]!;
      }
      if (ex.id === 'factory-17-blues-12-bars-a' || ex.id === 'factory-18-bass-blues-shuffle-a') {
        return bluesBarPcs[barIdx]!;
      }
      if (ex.id === 'factory-19-bass-pop-1585') {
        return [
          pcSet('C', 'maj'),
          pcSet('G', 'maj'),
          pcSet('A', 'min'),
          pcSet('F', 'maj'),
          pcSet('C', 'maj'),
        ][barIdx]!;
      }
      if (ex.id === 'factory-20-bass-walking-ii-v-i') {
        return [
          pcSet('D', 'm7'),
          pcSet('G', '7'),
          pcSet('C', 'maj7'),
          pcSet('C', 'maj7'),
        ][barIdx]!;
      }
      if (ex.id === 'factory-21-pop-strum-g') {
        return [
          pcSet('G', 'maj'),
          pcSet('D', 'maj'),
          pcSet('E', 'min'),
          pcSet('C', 'maj'),
          pcSet('G', 'maj'),
        ][barIdx]!;
      }
      if (ex.id === 'factory-26-andalusian-phrygian') {
        return [
          pcSet('A', 'min'),
          pcSet('G', 'maj'),
          pcSet('F', 'maj'),
          scalePcSet('E', 'phrygian-dominant'),
          pcSet('E', 'maj'),
        ][barIdx]!;
      }
      const ctx = ex.scaleContext!;
      return new Set(ctx.intervals.map((st) => mod12(ctx.rootMidi + st)));
    };

    // Ejercicios que no cambian de posición dentro del compás (13, 16 y 25 recorren 2 octavas o cajas por el mástil)
    const positionChangeIds = new Set([
      'factory-13-melodic-minor-c',
      'factory-16-bass-dorian',
      'factory-25-penta-am-neck-tour',
    ]);
    // Progresiones cadenciales cuya primera nota arranca en grado distinto de I (ii o iv)
    const cadentialIds = new Set(['factory-15-ii-v-i', 'factory-20-bass-walking-ii-v-i', 'factory-26-andalusian-phrygian']);

    for (const ex of examples) {
      const lead = ex.tracks[0]!;
      const rootPc = mod12(ex.scaleContext!.rootMidi);
      const leadNotesPerBar = lead.bars.map((b) =>
        b.voices[0]!.beats.filter((bt) => !bt.isRest).flatMap((bt) => bt.notes)
      );

      // Regla 1: cada nota pertenece al acorde, a la escala del compás o es aproximación cromática (solo en 20)
      leadNotesPerBar.forEach((notes, barIdx) => {
        const allowed = allowedBarPcs(ex, barIdx);
        for (const n of notes) {
          if (n.chromaticApproach) {
            expect(ex.id, `${ex.id} bar ${barIdx + 1}`).toBe('factory-20-bass-walking-ii-v-i');
          } else {
            expect(allowed.has(mod12(n.midi)), `${ex.id} bar ${barIdx + 1} midi=${n.midi}`).toBe(true);
          }
        }
      });

      // Regla 2: apertura <= 5 trastes por compás en los ejercicios sin cambio de posición en el compás
      if (!positionChangeIds.has(ex.id)) {
        leadNotesPerBar.forEach((notes, barIdx) => {
          const frets = notes.map((n) => n.fret);
          const span = Math.max(...frets) - Math.min(...frets);
          expect(span, `${ex.id} bar ${barIdx + 1} frets=${frets.join(',')}`).toBeLessThanOrEqual(5);
        });
      }

      // Regla 3: empiezan y terminan en la tónica (o resuelven en ella en cadencias ii-V-I / andaluza)
      const allNotes = leadNotesPerBar.flat();
      const firstBeatNotes = lead.bars[0]!.voices[0]!.beats[0]!.notes;
      const lastBeatNotes = lead.bars.at(-1)!.voices[0]!.beats.filter((bt) => !bt.isRest).at(-1)!.notes;
      if (ex.id !== 'factory-01-chromatic') {
        expect(mod12(lastBeatNotes[0]!.midi), `${ex.id} end root`).toBe(rootPc);
      }
      if (ex.id !== 'factory-01-chromatic' && !cadentialIds.has(ex.id)) {
        expect(mod12(firstBeatNotes[0]!.midi), `${ex.id} start root`).toBe(rootPc);
      }
      expect(allNotes.length).toBeGreaterThan(0);

      // Regla 4: el acompañamiento coincide con el acorde / escala de cada compás
      const pad = ex.tracks.find((t) => t.id === 'track-drone');
      if (pad) {
        expect(pad.bars.length, `${ex.id} pad bars`).toBe(lead.bars.length);
        const expectedPadRoots =
          ex.id === 'factory-15-ii-v-i'
            ? [2, 7, 0, 0]
            : ex.id === 'factory-17-blues-12-bars-a' || ex.id === 'factory-18-bass-blues-shuffle-a'
              ? bluesBarRoots.map((r) => pitchClassOf(parsePitchName(r)))
              : ex.id === 'factory-19-bass-pop-1585'
                ? [0, 7, 9, 5, 0]
                : ex.id === 'factory-20-bass-walking-ii-v-i'
                  ? [2, 7, 0, 0]
                  : ex.id === 'factory-21-pop-strum-g'
                    ? [7, 2, 4, 0, 7]
                    : ex.id === 'factory-26-andalusian-phrygian'
                      ? [9, 7, 5, 4, 4]
                      : null;

        pad.bars.forEach((pBar, barIdx) => {
          const pNotes = pBar.voices[0]!.beats[0]!.notes;
          expect(pNotes.length, `${ex.id} pad b${barIdx + 1}`).toBeGreaterThanOrEqual(3);
          if (expectedPadRoots) {
            expect(mod12(pNotes[0]!.midi), `${ex.id} pad root b${barIdx + 1}`).toBe(
              expectedPadRoots[barIdx]
            );
          }
          const allowed = allowedBarPcs(ex, barIdx);
          for (const pn of pNotes) {
            expect(allowed.has(mod12(pn.midi)), `${ex.id} pad note b${barIdx + 1} midi=${pn.midi}`).toBe(
              true
            );
          }
        });
      }
    }

    // Verificaciones puntuales por ejercicio nuevo
    // #17 Blues shuffle boogie en La: power chords de 2 notas y swing
    const ex17 = byId.get('factory-17-blues-12-bars-a')!;
    expect(ex17.masterBars.every((mb) => mb.tripletFeel === 'triplet-8th')).toBe(true);
    expect(ex17.tracks[0]!.bars[0]!.voices[0]!.beats.every((b) => b.notes.length === 2)).toBe(true);

    // #18 Bajo blues shuffle: 13 compases (12 + resolución), afinación bajo 4 estándar
    const ex18 = byId.get('factory-18-bass-blues-shuffle-a')!;
    expect(ex18.tracks[0]!.family).toBe('bass');
    expect(ex18.tracks[0]!.tuning).toEqual(findTuning('bass4-standard')!.notes);

    // #20 Walking Bass: D F A A♭ · G B D D♭ · C E G B · C, exactamente 1 aproximación cromática por compás walking
    const ex20 = byId.get('factory-20-bass-walking-ii-v-i')!;
    expect(ex20.masterBars.every((mb) => mb.tripletFeel === 'triplet-8th')).toBe(true);
    for (let bi = 0; bi < 3; bi++) {
      const barNotes = ex20.tracks[0]!.bars[bi]!.voices[0]!.beats.flatMap((bt) => bt.notes);
      const approaches = barNotes.filter((n) => n.chromaticApproach);
      expect(approaches, `bar ${bi + 1}`).toHaveLength(1);
      expect(barNotes[3]!.chromaticApproach).toBe(true);
      const nextFirstMidi = ex20.tracks[0]!.bars[bi + 1]!.voices[0]!.beats[0]!.notes[0]!.midi;
      expect(Math.abs(approaches[0]!.midi - nextFirstMidi)).toBe(1);
    }
    expect(ex20.tracks[0]!.bars[0]!.voices[0]!.beats.map((b) => mod12(b.notes[0]!.midi))).toEqual([
      2, 5, 9, 8,
    ]);
    expect(ex20.tracks[0]!.bars[1]!.voices[0]!.beats.map((b) => mod12(b.notes[0]!.midi))).toEqual([
      7, 11, 2, 1,
    ]);
    expect(ex20.tracks[0]!.bars[2]!.voices[0]!.beats.map((b) => mod12(b.notes[0]!.midi))).toEqual([
      0, 4, 7, 11,
    ]);

    // #21 Rasgueo Pop: patrón 1, 2, 2y, 3y, 4, 4y (↓ · ↓↑ · ↑↓↑) con digitaciones abiertas de Spec 016/voicings
    const ex21 = byId.get('factory-21-pop-strum-g')!;
    expect(ex21.tracks[0]!.bars[0]!.voices[0]!.beats.map((b) => b.duration)).toEqual([4, 8, 4, 8, 8, 8]);
    expect(ex21.tracks[0]!.bars[0]!.voices[0]!.beats.map((b) => b.pickStroke)).toEqual([
      'down',
      'down',
      'up',
      'up',
      'down',
      'up',
    ]);
    expect(ex21.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes.length).toBeGreaterThanOrEqual(5);

    // #22 Galope Drop D
    const ex22 = byId.get('factory-22-drop-d-gallop')!;
    expect(ex22.tracks[0]!.tuning).toEqual(findTuning('guitar6-drop-d')!.notes);
    expect(ex22.tracks[0]!.bars[0]!.voices[0]!.beats.slice(0, 3).map((b) => b.duration)).toEqual([
      8, 16, 16,
    ]);
    expect(ex22.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.palmMute).toBe(true);
    expect(ex22.tracks[0]!.bars[0]!.voices[0]!.beats.at(-1)!.notes[0]!.accent).toBe('heavy');

    // #23 Riff 7 cuerdas
    const ex23 = byId.get('factory-23-seven-string-b-riff')!;
    expect(ex23.tracks[0]!.tuning).toEqual(findTuning('guitar7-standard')!.notes);
    expect(ex23.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!.fret).toBe(0);
    expect(ex23.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.palmMute).toBe(true);

    // #24 5 formas CAGED en orden Do -> La -> Sol -> Mi -> Re + cierre en Do
    const ex24 = byId.get('factory-24-caged-arpeggio-c')!;
    expect(ex24.masterBars.map((mb) => mb.section?.text)).toEqual([
      'Forma de C',
      'Forma de A',
      'Forma de G',
      'Forma de E',
      'Forma de D',
      'C',
    ]);

    // #25 Recorrido por el mástil La menor pentatónica (Spec 015 §2.5)
    const ex25 = byId.get('factory-25-penta-am-neck-tour')!;
    const frets25 = ex25.tracks[0]!.bars.flatMap((b) =>
      b.voices[0]!.beats.filter((bt) => !bt.isRest).flatMap((bt) => bt.notes.map((n) => n.fret))
    );
    expect(Math.max(...frets25)).toBeGreaterThanOrEqual(12);
    expect(Math.min(...frets25)).toBe(0);

    // #26 Cadencia Andaluza con Frigio Dominante: Am - G - F - E(frigio) - E
    const ex26 = byId.get('factory-26-andalusian-phrygian')!;
    expect(harmonizeScale(parsePitchName('A'), findScale('aeolian')!, 3)[0]!.symbol).toBe('Am');
    expect(ex26.masterBars.map((mb) => mb.section?.text)).toEqual(['Am', 'G', 'F', 'E', 'E']);
    const phrygianNotes = ex26.tracks[0]!.bars[3]!.voices[0]!.beats.map((b) => b.notes[0]!);
    expect(phrygianNotes).toHaveLength(16);
    expect(phrygianNotes.some((n) => mod12(n.midi) === 8 && n.spelledAccidental === 1)).toBe(true);
  });
});
