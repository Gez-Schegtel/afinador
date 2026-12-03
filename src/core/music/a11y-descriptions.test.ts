// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  INITIAL_TUNER_ANNOUNCEMENT,
  describeFretboardState,
  describeScalePosition,
  describeVoicing,
  formatPracticeAnnouncement,
  formatTunerAnnouncement,
  stepTunerAnnouncement,
} from './a11y-descriptions';
import { findQuality } from './chords';
import { resolveChromaticNote, type ChromaticMatch } from './notes';
import { findScale } from './scales';
import { parsePitchName } from './spelling';
import { findTuning } from './tunings';
import { generateVoicings } from './voicings';
import { listScalePositions } from '../tabs/scale-fingering';
import { tuningMidis } from './tunings';

function makeMatch(freqHz: number, forcedMidi: number | null = null): ChromaticMatch {
  return resolveChromaticNote(
    freqHz,
    440,
    { previousMidi: null, previousDirection: null },
    forcedMidi,
    null
  );
}

describe('Descripciones accesibles puras (Spec 024)', () => {
  it('describeVoicing genera el texto exacto de §2.3 para Do mayor abierto', () => {
    const tuning = findTuning('guitar6-standard')!;
    const cRoot = parsePitchName('C');
    const maj = findQuality('maj')!;
    const voicings = generateVoicings(tuningMidis(tuning), cRoot, maj);
    const openC = voicings.find((v) => v.frets.join(',') === ',3,2,0,1,0')!;
    expect(openC).toBeDefined();

    const text = describeVoicing(openC, tuning, { root: cRoot, quality: maj });
    expect(text).toBe(
      'Do mayor, posición abierta: 6.ª cuerda muda, 5.ª traste 3 (Do, fundamental), 4.ª traste 2 (Mi, 3.ª), 3.ª al aire (Sol, 5.ª), 2.ª traste 1 (Do), 1.ª al aire (Mi)'
    );
  });

  it('describeVoicing incluye traste de posición y bajo en inversiones', () => {
    const tuning = findTuning('guitar6-standard')!;
    const fRoot = parsePitchName('F');
    const maj = findQuality('maj')!;
    const barreF = generateVoicings(tuningMidis(tuning), fRoot, maj)[0]!;

    expect(describeVoicing(barreF, tuning, { root: fRoot, quality: maj })).toContain(
      'Fa mayor, posición en traste 1: 6.ª cuerda traste 1 (Fa, fundamental)'
    );

    const cRoot = parsePitchName('C');
    const ce = generateVoicings(tuningMidis(tuning), cRoot, maj, {
      bass: parsePitchName('E'),
    })[0]!;
    expect(
      describeVoicing(ce, tuning, {
        root: cRoot,
        quality: maj,
        bass: parsePitchName('E'),
      })
    ).toContain('Do mayor, con bajo en Mi (1ª inversión)');
  });

  it('describeScalePosition describe La menor pentatónica caja 1 por cuerda (Spec 024 §2.3)', () => {
    const tuning = findTuning('guitar6-standard')!;
    const penta = findScale('pentatonic-minor')!;
    const aRoot = parsePitchName('A');
    const positions = listScalePositions({
      tuning: tuning.notes,
      root: aRoot,
      scale: penta,
      system: 'caged',
      maxFret: 22,
    });
    // La caja 1 (trastes 5–8) corresponde a la posición 3 en el recorrido por el mástil
    const box1 = positions.find((p) => p.minFret === 5 && p.maxFret === 8)!;
    expect(box1).toBeDefined();

    const desc = describeScalePosition(box1.notes, tuning.notes, 'La menor pentatónica, caja 1');
    expect(desc).toContain('6.ª cuerda: trastes 5 (La, tónica) y 8 (Do, ♭3)');
    expect(desc).toContain('5.ª cuerda: trastes 5 (Re, 4) y 7 (Mi, 5)');
    expect(desc).toContain('1.ª cuerda: trastes 5 (La, tónica) y 8 (Do, ♭3)');
  });

  it('describeFretboardState resume notas activas o estado vacío', () => {
    const tuning = findTuning('guitar6-standard')!.notes;
    expect(describeFretboardState(tuning, [], 'Diapasón')).toBe(
      'Diapasón: sin notas sonando'
    );
    expect(
      describeFretboardState(
        tuning,
        [
          { stringIndex: 0, fret: 0 },
          { stringIndex: 1, fret: 2 },
        ],
        'Diapasón'
      )
    ).toBe('Diapasón: 6.ª al aire (Mi), 5.ª traste 2 (Si)');
  });

  it('formatTunerAnnouncement y stepTunerAnnouncement limitan a 1/s y solo al cambiar nota o estado', () => {
    // E2 = 82.4069 Hz; -12 cents ≈ 81.8376 Hz; 0 cents = 82.4069 Hz; +5 cents ≈ 82.645 Hz
    const flatE2 = makeMatch(81.84, 40);
    const inTuneE2 = makeMatch(82.4069, 40);
    const flatAgainE2 = makeMatch(81.90, 40);
    const sharpA4 = makeMatch(441.27, 69);

    expect(formatTunerAnnouncement(flatE2)).toBe('Mi 2, 12 cents bajo');
    expect(formatTunerAnnouncement(inTuneE2)).toBe('Mi 2, afinado');
    expect(formatTunerAnnouncement(sharpA4)).toBe('La 4, 5 cents alto');

    let state = INITIAL_TUNER_ANNOUNCEMENT;
    // t = 1000 ms: primer anuncio pasa inmediatamente
    state = stepTunerAnnouncement(state, flatE2, 1000);
    expect(state.text).toBe('Mi 2, 12 cents bajo');

    // t = 1300 ms: misma nota y dirección ('flat') -> NO cambia
    const s2 = stepTunerAnnouncement(state, flatAgainE2, 1300);
    expect(s2.text).toBe('Mi 2, 12 cents bajo');

    // t = 1500 ms (< 1000 ms desde 1000): cambia a in-tune pero bloqueado por tope 1/s
    const s3 = stepTunerAnnouncement(s2, inTuneE2, 1500);
    expect(s3.text).toBe('Mi 2, 12 cents bajo');

    // t = 2050 ms (>= 1000 ms): anuncia 'Mi 2, afinado'
    const s4 = stepTunerAnnouncement(s3, inTuneE2, 2050);
    expect(s4.text).toBe('Mi 2, afinado');
  });

  it('formatPracticeAnnouncement formatea salto de compás y pausa', () => {
    expect(formatPracticeAnnouncement('paused', 2, 8, '0:15 / 0:45')).toBe(
      'En pausa, compás 3 de 8, 0:15 / 0:45'
    );
    expect(formatPracticeAnnouncement('jump', 0, 12, '0:00 / 1:02')).toBe(
      'Compás 1 de 12, 0:00 / 1:02'
    );
  });
});
