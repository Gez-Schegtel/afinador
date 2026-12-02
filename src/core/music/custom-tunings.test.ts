// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  TabsLibraryService,
  createMemoryTabsBackend,
} from '../../storage/tabs-db';
import { validateScoreDocument } from '../tabs/model';
import { listScalePositions } from '../tabs/scale-fingering';
import { generateScaleExercise } from '../tabs/scale-generator';
import { identifyChord } from './chord-identify';
import { findQuality } from './chords';
import {
  CUSTOM_TUNING_NAME_MAX_LENGTH,
  MAX_RECENT_TUNINGS,
  TUNING_EDITOR_PITCHES,
  createCustomTuningId,
  findEquivalentTuning,
  formatNoteFrequencyEs,
  mergeCustomTunings,
  parseCustomTunings,
  parseRecentTunings,
  recordRecentTuning,
  removeTuningFromRecents,
  resolveRecentTunings,
  serializeCustomTunings,
  shiftSpelledNote,
  validateCustomTuning,
} from './custom-tunings';
import { describeMidiNote, resolveChromaticNote } from './notes';
import { findScale } from './scales';
import { formatSpelledNote, parsePitchName, parseSpelledNote, spelledToMidi } from './spelling';
import {
  TUNINGS,
  findTuning,
  resolveTuningSelection,
  spellingForMidi,
  tuningMidis,
  tuningsForInstrument,
  type TuningDefinition,
} from './tunings';
import { generateVoicings, voicingTab } from './voicings';

function makeOpenC6(): TuningDefinition {
  return {
    id: 'custom-open-c6',
    instrument: 'guitar6',
    name: 'Open C6 (Led Zeppelin)',
    description: '',
    group: 'custom',
    notes: ['C2', 'A2', 'C3', 'G3', 'C4', 'E4'].map(parseSpelledNote),
    requiresDedicatedStrings: false,
  };
}

describe('Afinaciones personalizadas y recientes (Spec 019 — núcleo puro)', () => {
  it('ofrece las 17 grafías del diccionario y desplaza ±1 st con sostenidos/bemoles', () => {
    expect(TUNING_EDITOR_PITCHES).toHaveLength(17);
    expect(formatSpelledNote(shiftSpelledNote(parseSpelledNote('F2'), 1))).toBe('F♯2');
    expect(formatSpelledNote(shiftSpelledNote(parseSpelledNote('B2'), 1))).toBe('C3');
    expect(formatSpelledNote(shiftSpelledNote(parseSpelledNote('E2'), -1))).toBe('E♭2');
    expect(formatSpelledNote(shiftSpelledNote(parseSpelledNote('C3'), -1))).toBe('B2');
    expect(formatNoteFrequencyEs(parseSpelledNote('E2'), 440)).toBe('Mi2 · 82,41 Hz');
  });

  it('valida rangos por instrumento (B0–E5 guitarra, B0–C4 bajo, con margen de 4.ª justa abajo)', () => {
    // Guitarra: mínimo F♯0 (MIDI 18), máximo E5 (MIDI 76)
    const minValidGuitar = validateCustomTuning({
      instrument: 'guitar6',
      name: 'Muy grave válida',
      notes: ['F#0', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote),
    });
    expect(minValidGuitar.valid).toBe(true);

    const tooLooseGuitar = validateCustomTuning({
      instrument: 'guitar6',
      name: 'Demasiado floja',
      notes: ['F0', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote),
    });
    expect(tooLooseGuitar.valid).toBe(false);
    expect(tooLooseGuitar.stringErrors[0]).toMatch(/muy floja/i);

    const maxValidGuitar = validateCustomTuning({
      instrument: 'guitar6',
      name: 'Aguda válida',
      notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E5'].map(parseSpelledNote),
    });
    expect(maxValidGuitar.valid).toBe(true);

    const tooTightGuitar = validateCustomTuning({
      instrument: 'guitar6',
      name: 'Demasiado tensa',
      notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'F5'].map(parseSpelledNote),
    });
    expect(tooTightGuitar.valid).toBe(false);
    expect(tooTightGuitar.stringErrors[5]).toMatch(/muy tensa/i);

    // Bajo: mínimo F♯0 (MIDI 18), máximo C4 (MIDI 60)
    const bassAdgc = validateCustomTuning({
      instrument: 'bass4',
      name: 'ADGC alto',
      notes: ['A1', 'D2', 'G2', 'C3'].map(parseSpelledNote),
    });
    expect(bassAdgc.valid).toBe(true);

    const bassMinOk = validateCustomTuning({
      instrument: 'bass4',
      name: 'Bajo subgrave',
      notes: ['F#0', 'A1', 'D2', 'G2'].map(parseSpelledNote),
    });
    expect(bassMinOk.valid).toBe(true);

    const bassTooLoose = validateCustomTuning({
      instrument: 'bass4',
      name: 'Bajo fuera por abajo',
      notes: ['F0', 'A1', 'D2', 'G2'].map(parseSpelledNote),
    });
    expect(bassTooLoose.valid).toBe(false);
    expect(bassTooLoose.stringErrors[0]).toMatch(/muy floja/i);

    const bassMaxOk = validateCustomTuning({
      instrument: 'bass4',
      name: 'Bajo hasta C4',
      notes: ['E1', 'A1', 'D2', 'C4'].map(parseSpelledNote),
    });
    expect(bassMaxOk.valid).toBe(true);

    const bassTooTight = validateCustomTuning({
      instrument: 'bass4',
      name: 'Bajo pasado de agudo',
      notes: ['E1', 'A1', 'D2', 'C#4'].map(parseSpelledNote),
    });
    expect(bassTooTight.valid).toBe(false);
    expect(bassTooTight.stringErrors[3]).toMatch(/muy tensa/i);
  });

  it('exige nombre obligatorio de hasta 40 caracteres y cantidad exacta de cuerdas', () => {
    const emptyName = validateCustomTuning({
      instrument: 'guitar6',
      name: '   ',
      notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote),
    });
    expect(emptyName.valid).toBe(false);

    const longName = validateCustomTuning({
      instrument: 'guitar6',
      name: 'A'.repeat(CUSTOM_TUNING_NAME_MAX_LENGTH + 1),
      notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote),
    });
    expect(longName.valid).toBe(false);

    const wrongStrings = validateCustomTuning({
      instrument: 'guitar7',
      name: 'Falta cuerda',
      notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseSpelledNote),
    });
    expect(wrongStrings.valid).toBe(false);
  });

  it('avisa sin bloquear cuando las cuerdas no están ordenadas de grave a aguda (Nashville / reentrante)', () => {
    // En 6 cuerdas: índices [0..5] corresponden a 6ª, 5ª, 4ª, 3ª, 2ª, 1ª.
    // Con G4 (MIDI 67) en la 3ª cuerda y B3 (MIDI 59) en la 2ª:
    const nashville = validateCustomTuning({
      instrument: 'guitar6',
      name: 'Nashville',
      notes: ['E3', 'A3', 'D4', 'G4', 'B3', 'E4'].map(parseSpelledNote),
    });
    expect(nashville.valid).toBe(true);
    expect(nashville.hasNonAscendingStrings).toBe(true);
    expect(
      nashville.warnings.some((w) =>
        w.includes('La 3.ª cuerda es más aguda que la 2.ª: los ejercicios de escalas pueden quedar raros')
      )
    ).toBe(true);
  });

  it('detecta equivalencia exacta y enarmónica con el catálogo', () => {
    const openG = ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'].map(parseSpelledNote);
    const eq = findEquivalentTuning('guitar6', openG, TUNINGS);
    expect(eq?.id).toBe('guitar6-open-g');

    const validation = validateCustomTuning({
      instrument: 'guitar6',
      name: 'Mi Open G',
      notes: openG,
    });
    expect(validation.valid).toBe(true);
    expect(validation.equivalentTuning?.id).toBe('guitar6-open-g');
    expect(validation.warnings.some((w) => w.includes('Esta afinación ya existe: Open G'))).toBe(true);

    // Equivalencia enarmónica con E♭ estándar
    const dSharpStd = ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4'].map(parseSpelledNote);
    expect(findEquivalentTuning('guitar6', dSharpStd, TUNINGS)?.id).toBe('guitar6-half-down');
  });

  it('ignora entradas corruptas al parsear sin romper las válidas y conserva la ortografía', () => {
    const payload = [
      {
        id: 'custom-open-c6',
        instrument: 'guitar6',
        name: 'Open C6',
        notes: ['C2', 'A2', 'C3', 'G3', 'C4', 'E4'],
      },
      {
        id: 'custom-drop-asharp-7',
        instrument: 'guitar7',
        name: 'Drop A♯',
        notes: ['A♯1', 'F2', 'A♯2', 'D♯3', 'G♯3', 'C4', 'F4'],
      },
      {
        id: 'custom-nota-roto',
        instrument: 'guitar6',
        name: 'Nota inválida',
        notes: ['H2', 'A2', 'D3', 'G3', 'B3', 'E4'],
      },
      {
        id: 'custom-rango-roto',
        instrument: 'bass4',
        name: 'Fuera de rango',
        notes: ['C0', 'A1', 'D2', 'G2'],
      },
      {
        id: 'sin-prefijo',
        instrument: 'guitar6',
        name: 'ID sin prefijo custom',
        notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
      },
      null,
    ];

    const parsed = parseCustomTunings(payload);
    expect(parsed.ignoredCount).toBe(4);
    expect(parsed.tunings).toHaveLength(2);
    expect(parsed.tunings[0]!.group).toBe('custom');
    expect(parsed.tunings[1]!.notes.map(formatSpelledNote)).toEqual([
      'A♯1',
      'F2',
      'A♯2',
      'D♯3',
      'G♯3',
      'C4',
      'F4',
    ]);

    expect(parseCustomTunings('{json roto')).toEqual({ tunings: [], ignoredCount: 1 });
    expect(parseCustomTunings(null)).toEqual({ tunings: [], ignoredCount: 0 });
  });

  it('inyecta las afinaciones propias en tunings.ts manteniendo puro el núcleo y genera IDs únicos', () => {
    const openC6 = makeOpenC6();
    expect(findTuning(openC6.id)).toBeUndefined();
    expect(findTuning(openC6.id, [openC6])?.name).toBe('Open C6 (Led Zeppelin)');
    expect(tuningsForInstrument('guitar6', [openC6]).some((t) => t.id === openC6.id)).toBe(true);

    expect(resolveTuningSelection('guitar6', openC6.id, [openC6]).tuning.id).toBe(openC6.id);
    expect(resolveTuningSelection('guitar6', openC6.id, []).tuning.id).toBe('guitar6-standard');

    const ids = new Set<string>(['custom-open-c6']);
    const nextId = createCustomTuningId('Open C6', ids);
    expect(nextId).toBe('custom-open-c6-2');
  });

  it('mantiene hasta 3 recientes por instrumento, deduplica y filtra afinaciones borradas', () => {
    const custom = makeOpenC6();
    let recents = parseRecentTunings(null);
    recents = recordRecentTuning(recents, 'guitar6', 'guitar6-standard');
    recents = recordRecentTuning(recents, 'guitar6', 'guitar6-drop-d');
    recents = recordRecentTuning(recents, 'guitar6', 'guitar6-open-g');
    recents = recordRecentTuning(recents, 'guitar6', custom.id);
    recents = recordRecentTuning(recents, 'guitar6', 'guitar6-drop-d');
    recents = recordRecentTuning(recents, 'bass4', 'bass4-drop-d');

    expect(recents.guitar6).toHaveLength(MAX_RECENT_TUNINGS);
    expect(recents.guitar6).toEqual(['guitar6-drop-d', custom.id, 'guitar6-open-g']);
    expect(recents.bass4).toEqual(['bass4-drop-d']);

    expect(resolveRecentTunings(recents, 'guitar6', [custom]).map((t) => t.id)).toEqual([
      'guitar6-drop-d',
      custom.id,
      'guitar6-open-g',
    ]);
    // Si se elimina la afinación propia de la lista o del estado de recientes, no aparece:
    expect(resolveRecentTunings(recents, 'guitar6', []).map((t) => t.id)).toEqual([
      'guitar6-drop-d',
      'guitar6-open-g',
    ]);
    const cleaned = removeTuningFromRecents(recents, custom.id);
    expect(cleaned.guitar6).toEqual(['guitar6-drop-d', 'guitar6-open-g']);
  });

  it('Open C6 (C2 A2 C3 G3 C4 E4) funciona en afinador, diccionario, identificador y gimnasio', () => {
    const openC6 = makeOpenC6();
    const midis = tuningMidis(openC6);
    expect(midis).toEqual([36, 45, 48, 55, 60, 64]);

    // 1. Afinador: notas objetivo y frecuencias con A4 vigente
    openC6.notes.forEach((n, idx) => {
      const m = spelledToMidi(n);
      const sp = spellingForMidi(openC6, m);
      expect(sp).toEqual({ letter: n.letter, accidental: n.accidental });
      const desc = describeMidiNote(m, 440, sp);
      expect(desc.fullName).toBe(formatSpelledNote(n));
      const match = resolveChromaticNote(desc.frequency, 440, undefined, m, sp);
      expect(match.cents, `cuerda ${idx + 1}`).toBeCloseTo(0, 6);
      expect(match.direction).toBe('in-tune');
    });

    // 2. Diccionario: C6 al aire = 000000
    const voicingsC6 = generateVoicings(midis, parsePitchName('C'), findQuality('6')!);
    expect(voicingsC6.length).toBeGreaterThan(0);
    expect(voicingTab(voicingsC6[0]!.frets)).toBe('000000');
    expect(voicingsC6[0]!.position).toBe(0);

    // 3. Identificador: tocar las 6 cuerdas al aire devuelve C6
    const identified = identifyChord(midis);
    expect(identified.kind).toBe('chord');
    if (identified.kind === 'chord') {
      expect(identified.readings[0]!.symbol).toBe('C6');
    }

    // 4. Gimnasio: posiciones y generación de ejercicio exacto
    const scale = findScale('pentatonic-minor')!;
    const root = parsePitchName('A');
    const positions = listScalePositions({
      tuning: openC6.notes,
      root,
      scale,
      system: 'caged',
      maxFret: 22,
    });
    expect(positions.length).toBeGreaterThan(0);
    const doc = generateScaleExercise({
      tuning: openC6.notes,
      instrumentFamily: 'guitar',
      root,
      scale,
      system: 'caged',
      position: 1,
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      bpm: 100,
    });
    expect(validateScoreDocument(doc).valid).toBe(true);
    expect(doc.tracks[0]!.tuning).toEqual(openC6.notes);
  });

  it('borrar una afinación propia no altera ninguna partitura guardada que la usaba', async () => {
    const openC6 = makeOpenC6();
    const db = new TabsLibraryService(createMemoryTabsBackend());
    const doc = generateScaleExercise({
      id: 'song-open-c6',
      title: 'Estudio en Open C6',
      tuning: openC6.notes,
      instrumentFamily: 'guitar',
      root: parsePitchName('C'),
      scale: findScale('ionian')!,
      system: 'caged',
      position: 1,
      pattern: 'asc-desc',
      rhythm: 'eighth',
      articulation: 'alternate',
      bpm: 100,
    });
    await db.saveDocument(doc);

    // Simulamos borrar la afinación propia de la lista del usuario:
    const customAfterDelete = serializeCustomTunings([]);
    expect(findTuning(openC6.id, parseCustomTunings(customAfterDelete).tunings)).toBeUndefined();

    const loaded = await db.getDocument(doc.id);
    expect(loaded).not.toBeNull();
    expect(loaded!.document.tracks[0]!.tuning).toEqual(openC6.notes);
    expect(validateScoreDocument(loaded!.document).valid).toBe(true);
  });

  it('mergeCustomTunings evita duplicados por instrumento + nombre + notas', () => {
    const openC6 = makeOpenC6();
    const duplicateWithDifferentId: TuningDefinition = {
      ...openC6,
      id: 'custom-open-c6-copia',
      name: '  open c6 (led zeppelin) ',
    };
    const mergedSame = mergeCustomTunings([openC6], [duplicateWithDifferentId]);
    expect(mergedSame.addedCount).toBe(0);
    expect(mergedSame.skippedDuplicates).toBe(1);
    expect(mergedSame.tunings).toHaveLength(1);

    const openGm: TuningDefinition = {
      id: 'custom-open-c6', // colisión deliberada de ID con contenido distinto
      instrument: 'guitar6',
      name: 'Open Gm',
      description: '',
      group: 'custom',
      notes: ['D2', 'G2', 'D3', 'G3', 'B♭3', 'D4'].map(parseSpelledNote),
      requiresDedicatedStrings: false,
    };
    const mergedNew = mergeCustomTunings([openC6], [openGm]);
    expect(mergedNew.addedCount).toBe(1);
    expect(mergedNew.tunings).toHaveLength(2);
    expect(mergedNew.tunings[1]!.id).not.toBe(openC6.id);
  });
});
