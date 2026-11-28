// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { findScale, SCALES_CATALOG } from '../music/scales';
import { mod12, parsePitchName, pitchClassOf } from '../music/spelling';
import { findTuning } from '../music/tunings';
import { documentToAlphaTabScore } from './alphatab-bridge';
import { computeScaleFingering, isFingeringSystemAvailable } from './scale-fingering';
import type { ScoreDocument, ScoreNote } from './model';
import { getFactoryExamples } from './factory-examples';
import { validateScoreDocument } from './model';
import {
  applyMelodicPattern,
  buildDroneTrackForBars,
  economyPickStrokes,
  generateScaleExercise,
  type MelodicPatternId,
  type ScaleArticulation,
  type ScaleRhythmFigure,
} from './scale-generator';

describe('Generador procedimental de escalas y 16 ejemplos de fábrica (Spec 010)', () => {
  it('genera los 16 ejemplos curados de fábrica con compases 100% válidos en PPQ = 960', () => {
    const examples = getFactoryExamples();
    expect(examples).toHaveLength(16);

    const bassExamples = examples.filter((ex) => ex.tracks[0]?.family === 'bass');
    expect(bassExamples.length).toBeGreaterThanOrEqual(1);

    for (const ex of examples) {
      const report = validateScoreDocument(ex);
      expect(report.valid, `${ex.id}: ${JSON.stringify(report.issues)}`).toBe(true);
      expect(report.barCountMatches).toBe(true);
      expect(ex.scaleContext).toBeDefined();
      expect(ex.origin.kind).toBe('factory');

      // Debe convertirse limpiamente a alphaTab Score para Práctica
      const ab = documentToAlphaTabScore(ex);
      expect(ab.tracks.length).toBe(ex.tracks.length);
      expect(ab.masterBars.length).toBe(ex.masterBars.length);
    }
  });

  it('cierra exactamente todos los patrones melódicos, figuras rítmicas y articulaciones en PPQ = 960', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    const dorian = findScale('dorian')!;
    const root = parsePitchName('D');

    const patterns: MelodicPatternId[] = [
      'asc-desc',
      'asc',
      'desc',
      'thirds',
      'groups-3',
      'groups-4',
      'pedal-tone',
      'string-skipping',
      'sweep',
    ];
    const figures: ScaleRhythmFigure[] = [
      'quarter',
      'eighth',
      'triplet-eighth',
      'sixteenth',
    ];
    const articulations: ScaleArticulation[] = ['alternate', 'legato', 'palm-mute'];

    for (const pattern of patterns) {
      for (const rhythm of figures) {
        const doc = generateScaleExercise({
          tuning,
          root,
          scale: dorian,
          system: pattern === 'sweep' ? 'sweep' : 'caged',
          position: 1,
          pattern,
          rhythm,
          articulation: articulations[0]!,
          drumStyle: rhythm === 'triplet-eighth' ? 'shuffle' : 'rock',
          modalDrone: true,
        });
        const check = validateScoreDocument(doc);
        expect(check.valid, `${pattern} + ${rhythm}`).toBe(true);
      }
    }

    const legatoDoc = generateScaleExercise({
      tuning,
      root,
      scale: dorian,
      system: '3nps',
      pattern: 'asc',
      rhythm: 'eighth',
      articulation: 'legato',
    });
    expect(validateScoreDocument(legatoDoc).valid).toBe(true);
    const hasHp = legatoDoc.tracks[0]!.bars.some((b) =>
      b.voices[0]!.beats.some((bt) => bt.notes.some((n) => n.hammerOrPull))
    );
    expect(hasHp).toBe(true);
  });

  const leadNotes = (doc: ScoreDocument): ScoreNote[] =>
    doc.tracks[0]!.bars.flatMap((b) => b.voices[0]!.beats.flatMap((bt) => bt.notes));

  it('empieza y termina en la tónica aunque la posición tenga notas más graves (Sol mayor, caja 2–6)', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    const base = {
      tuning,
      root: parsePitchName('G'),
      scale: findScale('ionian')!,
      system: 'caged' as const,
      position: 2,
      rhythm: 'eighth' as const,
      articulation: 'alternate' as const,
    };
    const G = 7;
    for (const pattern of ['asc-desc', 'asc', 'desc', 'thirds', 'groups-3', 'groups-4'] as const) {
      const notes = leadNotes(generateScaleExercise({ ...base, pattern }));
      expect(notes[0]!.midi % 12, pattern).toBe(G);
      expect(notes[notes.length - 1]!.midi % 12, pattern).toBe(G);
    }
    // Ascendente y descendente recorre igual la caja completa (incluido el Fa♯ más grave).
    const full = leadNotes(generateScaleExercise({ ...base, pattern: 'asc-desc' }));
    expect(full.some((n) => n.stringIndex === 0 && n.fret === 2)).toBe(true);
    // Sin la opción, arranca en la nota más grave de la caja (Fa♯).
    const raw = leadNotes(generateScaleExercise({ ...base, pattern: 'asc', fromRoot: false }));
    expect(raw[0]!.midi % 12).toBe(6);
  });

  it('alarga la tónica final en vez de repetirla y nunca cierra con un salto de octavas', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    for (const ex of getFactoryExamples()) {
      const notes = leadNotes(ex);
      const last = notes[notes.length - 1]!;
      const prev = notes[notes.length - 2]!;
      expect(last.midi === prev.midi && last.fret === prev.fret, ex.id).toBe(false);
      expect(Math.abs(last.midi - prev.midi), ex.id).toBeLessThanOrEqual(12);
    }
    const doc = generateScaleExercise({
      tuning,
      root: parsePitchName('G'),
      scale: findScale('mixolydian')!,
      system: '3nps',
      pattern: 'groups-4',
      rhythm: 'sixteenth',
      articulation: 'alternate',
    });
    const notes = leadNotes(doc);
    expect(notes[notes.length - 1]!.midi).toBe(notes[0]!.midi);
  });

  it('el pedal tone usa la tónica de la octava en curso (sin saltos de más de 3 cuerdas)', () => {
    const doc = generateScaleExercise({
      tuning: findTuning('guitar6-standard')!.notes,
      root: parsePitchName('A'),
      scale: findScale('harmonic-minor')!,
      system: '3nps',
      pattern: 'pedal-tone',
      rhythm: 'sixteenth',
      articulation: 'alternate',
    });
    const notes = leadNotes(doc);
    for (let i = 1; i < notes.length; i++) {
      expect(Math.abs(notes[i]!.stringIndex - notes[i - 1]!.stringIndex)).toBeLessThanOrEqual(3);
    }
  });

  it('los ejercicios de fábrica arrancan en la tónica y el 1-2-3-4 es un dedo por traste', () => {
    const examples = getFactoryExamples();
    for (const ex of examples) {
      if (ex.id === 'factory-01-chromatic' || ex.id === 'factory-15-ii-v-i') continue;
      const first = leadNotes(ex)[0]!;
      expect((first.midi - ex.scaleContext!.rootMidi) % 12, ex.id).toBe(0);
    }

    const chrom = leadNotes(examples.find((e) => e.id === 'factory-01-chromatic')!);
    expect(chrom).toHaveLength(48);
    expect(chrom.slice(0, 8).map((n) => `${n.stringIndex}:${n.fret}`)).toEqual([
      '0:1', '0:2', '0:3', '0:4', '1:1', '1:2', '1:3', '1:4',
    ]);

    // II–V–I: cada compás arranca en la fundamental de su acorde (Re, Sol, Do) y resuelve en Do.
    const iiVI = examples.find((e) => e.id === 'factory-15-ii-v-i')!;
    const barRoots = iiVI.tracks[0]!.bars.map((b) => b.voices[0]!.beats[0]!.notes[0]!.midi % 12);
    expect(barRoots).toEqual([2, 7, 0, 0]);
    expect(iiVI.masterBars.map((mb) => mb.section?.text)).toEqual(['Dm7', 'G7', 'Cmaj7', 'Cmaj7']);
  });

  const gtr = () => findTuning('guitar6-standard')!.notes;

  it('escribe la armadura de la escala y la ortografía de cada nota (Do menor melódica → Mi♭)', () => {
    const doc = getFactoryExamples().find((e) => e.id === 'factory-13-melodic-minor-c')!;
    expect(doc.masterBars[0]!.keySignature.fifths).toBe(0);
    const eFlats = leadNotes(doc).filter((n) => n.midi % 12 === 3);
    expect(eFlats.length).toBeGreaterThan(0);
    expect(eFlats.every((n) => n.spelledAccidental === -1)).toBe(true);
    // El puente se lo pasa a alphaTab como ortografía forzada (bemol).
    const ab = documentToAlphaTabScore(doc);
    const abNotes = ab.tracks[0]!.staves[0]!.bars.flatMap((b) =>
      b.voices[0]!.beats.flatMap((bt) => bt.notes)
    );
    expect(abNotes.filter((n) => n.realValue % 12 === 3).every((n) => Number(n.accidentalMode) === 5)).toBe(true);

    const bb = generateScaleExercise({
      tuning: gtr(),
      root: parsePitchName('Bb'),
      scale: findScale('ionian')!,
      system: 'caged',
      pattern: 'asc',
      rhythm: 'eighth',
      articulation: 'alternate',
    });
    expect(bb.masterBars.every((mb) => mb.keySignature.fifths === -2)).toBe(true);
  });

  it('con batería shuffle y figuras rectas, el compás lleva swing y la batería se escribe recta', () => {
    for (const id of ['factory-13-melodic-minor-c', 'factory-15-ii-v-i']) {
      const doc = getFactoryExamples().find((e) => e.id === id)!;
      expect(doc.masterBars.every((mb) => mb.tripletFeel === 'triplet-8th'), id).toBe(true);
      const drums = doc.tracks.find((t) => t.isPercussion)!;
      const drumBeats = drums.bars.flatMap((b) => b.voices[0]!.beats);
      expect(drumBeats.some((bt) => bt.tuplet), id).toBe(false);
      const ab = documentToAlphaTabScore(doc);
      expect(Number(ab.masterBars[0]!.tripletFeel), id).toBe(2);
    }
    // Con tresillos reales no hace falta swing: la batería va en tresillos.
    const triplets = generateScaleExercise({
      tuning: gtr(),
      root: parsePitchName('E'),
      scale: findScale('blues-minor')!,
      system: 'caged',
      pattern: 'asc-desc',
      rhythm: 'triplet-eighth',
      articulation: 'alternate',
      drumStyle: 'shuffle',
    });
    expect(triplets.masterBars[0]!.tripletFeel).toBeUndefined();
    expect(triplets.tracks[1]!.bars[0]!.voices[0]!.beats.every((bt) => bt.tuplet)).toBe(true);
    // Semicorcheas con shuffle: swing de semicorcheas.
    const sixteenths = generateScaleExercise({
      tuning: gtr(),
      root: parsePitchName('E'),
      scale: findScale('blues-minor')!,
      system: 'caged',
      pattern: 'asc-desc',
      rhythm: 'sixteenth',
      articulation: 'alternate',
      drumStyle: 'shuffle',
    });
    expect(sixteenths.masterBars[0]!.tripletFeel).toBe('triplet-16th');
    expect(validateScoreDocument(sixteenths).valid).toBe(true);
  });

  it('pedal tone y string skipping no saltan más de una octava y van de tónica a tónica', () => {
    for (const scale of SCALES_CATALOG) {
      if (scale.id === 'chromatic') continue;
      for (const system of ['caged', '3nps', 'two-octaves'] as const) {
        if (!isFingeringSystemAvailable(system, scale)) continue;
        for (const pattern of ['pedal-tone', 'string-skipping'] as const) {
          const notes = leadNotes(
            generateScaleExercise({
              tuning: gtr(),
              root: parsePitchName('C'),
              scale,
              system,
              position: 1,
              pattern,
              rhythm: 'sixteenth',
              articulation: 'alternate',
            })
          );
          const tag = `${scale.id} ${system} ${pattern}`;
          expect(notes[0]!.midi % 12, tag).toBe(0);
          expect(notes[notes.length - 1]!.midi % 12, tag).toBe(0);
          if (pattern === 'pedal-tone') {
            for (let i = 1; i < notes.length; i++) {
              expect(Math.abs(notes[i]!.midi - notes[i - 1]!.midi), tag).toBeLessThanOrEqual(12);
            }
          }
        }
      }
    }
    // String skipping: 6.ª, 4.ª, 5.ª, 3.ª… (saltando una cuerda) y de vuelta (caja 5–8 = pos 3).
    const box = computeScaleFingering({
      tuning: gtr(),
      root: parsePitchName('A'),
      scale: findScale('pentatonic-minor')!,
      system: 'caged',
      position: 3,
    });
    const strings = applyMelodicPattern(box, 'string-skipping', true).map((n) => n.stringIndex);
    const order = strings.filter((s, i) => i === 0 || s !== strings[i - 1]);
    expect(order.slice(0, 8)).toEqual([0, 2, 1, 3, 2, 4, 3, 5]);
  });

  it('en sweep la púa barre (abajo al subir de cuerda, arriba al bajar) y el legato liga entre compases', () => {
    const form = computeScaleFingering({
      tuning: gtr(),
      root: parsePitchName('A'),
      scale: findScale('arp-min')!,
      system: 'sweep',
      position: 3,
    });
    const cycle = applyMelodicPattern(form, 'sweep');
    // 5.ª: 12 15 · 4.ª 14 · 3.ª 14 · 2.ª 13 · 1.ª 12 17 · y de vuelta.
    expect(economyPickStrokes(cycle)).toEqual([
      'down', 'up', 'down', 'down', 'down', 'down', 'up', 'down', 'up', 'up', 'up', 'up',
    ]);

    const legato = generateScaleExercise({
      tuning: gtr(),
      root: parsePitchName('A'),
      scale: findScale('aeolian')!,
      system: '3nps',
      pattern: 'asc',
      rhythm: 'quarter',
      articulation: 'legato',
    });
    // Negras: el compás 1 termina en la 2.ª nota de la 2.ª cuerda y sigue en la misma cuerda.
    const lastOfBar1 = legato.tracks[0]!.bars[0]!.voices[0]!.beats.at(-1)!.notes[0]!;
    const firstOfBar2 = legato.tracks[0]!.bars[1]!.voices[0]!.beats[0]!.notes[0]!;
    expect(lastOfBar1.stringIndex).toBe(firstOfBar2.stringIndex);
    expect(lastOfBar1.hammerOrPull).toBe(true);
  });

  it('el acompañamiento incluye todas las notas del acorde con extensiones arriba y siempre pertenece a la escala (Spec 016 §2.2)', () => {
    const c = parsePitchName('C');
    const alteredDrone = buildDroneTrackForBars([{ root: c, scale: findScale('altered')! }]);
    const alteredMidis = alteredDrone.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi);
    // C2 (bajo) + C3 E3 G♯3 B♭3 + D♯4 (♯9 una octava arriba)
    expect(alteredMidis).toEqual([36, 48, 52, 56, 58, 63]);

    const lydAugDrone = buildDroneTrackForBars([{ root: c, scale: findScale('lydian-augmented')! }]);
    const lydAugMidis = lydAugDrone.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi);
    expect(lydAugMidis).toEqual([36, 48, 52, 56, 59, 66]);

    const arp9Drone = buildDroneTrackForBars([{ root: c, scale: findScale('arp-9')! }]);
    const arp9Midis = arp9Drone.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi);
    expect(arp9Midis).toEqual([36, 48, 52, 55, 58, 62]);

    const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    for (const r of roots) {
      const root = parsePitchName(r);
      const rootPc = pitchClassOf(root);
      for (const scale of SCALES_CATALOG) {
        const scalePcs = new Set(scale.intervals.map((st) => mod12(rootPc + st)));
        const track = buildDroneTrackForBars([{ root, scale }]);
        for (const n of track.bars[0]!.voices[0]!.beats[0]!.notes) {
          expect(scalePcs.has(mod12(n.midi)), `${scale.id} ${r} midi=${n.midi}`).toBe(true);
        }
      }
    }
  });
});
