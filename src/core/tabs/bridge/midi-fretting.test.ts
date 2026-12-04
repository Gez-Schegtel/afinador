// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { parseSpelledNote, spelledToMidi } from '../../music/spelling';
import { TUNINGS, findTuning, tuningMidis } from '../../music/tunings';
import {
  formatBarList,
  formatMidiImportReport,
  inspectMidiBytes,
  parseScoreBytes,
  parseScoreBytesWithReport,
} from '../alphatab-bridge';
import { exportMidiBytes } from '../exporters/midi-exporter';
import { getFactoryExamples } from '../factory-examples';
import { createEmptyScoreDocument } from '../model';
import {
  assignFrets,
  formatEndurendTuningText,
  parseEndurendTuningText,
  suggestTuning,
} from './midi-fretting';

/** Construye un SMF Tipo 1 mínimo sin `endurend:tuning=` para simular MIDI externo. */
function buildExternalMidiBytes(options: {
  readonly tracks: readonly {
    readonly name?: string;
    readonly program?: number;
    readonly channel?: number;
    readonly events: readonly { readonly tick: number; readonly dur: number; readonly midi: number }[];
    readonly extraText?: string;
  }[];
  readonly ppq?: number;
  readonly bpm?: number;
}): Uint8Array {
  const ppq = options.ppq ?? 480;
  const bpm = options.bpm ?? 120;
  const writeU32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  const writeU16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];
  const writeVar = (v: number) => {
    let val = Math.max(0, Math.trunc(v));
    const buf = [val & 0x7f];
    while ((val >>>= 7) > 0) buf.push((val & 0x7f) | 0x80);
    return buf.reverse();
  };
  const encodeChunk = (evs: { tick: number; bytes: number[] }[]) => {
    const sorted = [...evs].sort((a, b) => a.tick - b.tick);
    const data: number[] = [];
    let prev = 0;
    for (const ev of sorted) {
      data.push(...writeVar(ev.tick - prev), ...ev.bytes);
      prev = ev.tick;
    }
    data.push(0x00, 0xff, 0x2f, 0x00);
    return [0x4d, 0x54, 0x72, 0x6b, ...writeU32(data.length), ...data];
  };

  const mpq = Math.round(60_000_000 / bpm);
  const chunks: number[][] = [
    encodeChunk([
      { tick: 0, bytes: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
      { tick: 0, bytes: [0xff, 0x51, 0x03, (mpq >>> 16) & 0xff, (mpq >>> 8) & 0xff, mpq & 0xff] },
    ]),
  ];

  for (const tr of options.tracks) {
    const ch = tr.channel ?? 0;
    const evs: { tick: number; bytes: number[] }[] = [];
    if (tr.name) {
      const nb = Array.from(new TextEncoder().encode(tr.name));
      evs.push({ tick: 0, bytes: [0xff, 0x03, ...writeVar(nb.length), ...nb] });
    }
    if (tr.extraText) {
      const tb = Array.from(new TextEncoder().encode(tr.extraText));
      evs.push({ tick: 0, bytes: [0xff, 0x01, ...writeVar(tb.length), ...tb] });
    }
    if (tr.program !== undefined && ch !== 9) {
      evs.push({ tick: 0, bytes: [0xc0 | ch, tr.program] });
    }
    for (const n of tr.events) {
      evs.push({ tick: n.tick, bytes: [0x90 | ch, n.midi, 90] });
      evs.push({ tick: n.tick + n.dur, bytes: [0x80 | ch, n.midi, 0] });
    }
    chunks.push(encodeChunk(evs));
  }

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    0, 0, 0, 6,
    ...writeU16(1),
    ...writeU16(chunks.length),
    ...writeU16(ppq),
  ];
  return new Uint8Array([...header, ...chunks.flat()]);
}

describe('Spec 031 — Regresión §1 y round-trip de fábrica', () => {
  it('elimina colisiones de cuerda y recortes de altura al reimportar el ejercicio #21', () => {
    const ex21 = getFactoryExamples().find((e) => e.id === 'factory-21-pop-strum-g')!;
    const originalMidis = ex21.tracks[0]!.bars.flatMap((bar) =>
      bar.voices[0]!.beats.flatMap((bt) => bt.notes.map((n) => n.midi))
    );

    const midiBytes = exportMidiBytes(ex21);
    const reimported = parseScoreBytes(midiBytes, 'ej21.mid');
    const gtr = reimported.tracks[0]!;

    let sameStringBeats = 0;
    let overMaxFret = 0;
    let soundingMidiMismatches = 0;
    const reimportedMidis: number[] = [];

    for (const bar of gtr.bars) {
      for (const beat of bar.voices[0]!.beats) {
        if (beat.isRest) continue;
        const usedStrings = new Set<number>();
        let hasCollision = false;
        for (const note of beat.notes) {
          if (usedStrings.has(note.stringIndex)) hasCollision = true;
          usedStrings.add(note.stringIndex);
          if (note.fret > 24 || note.fret < 0) overMaxFret++;
          const openMidi = spelledToMidi(gtr.tuning[note.stringIndex]!);
          if (openMidi + note.fret !== note.midi) soundingMidiMismatches++;
          reimportedMidis.push(note.midi);
        }
        if (hasCollision) sameStringBeats++;
      }
    }

    expect(sameStringBeats).toBe(0);
    expect(overMaxFret).toBe(0);
    expect(soundingMidiMismatches).toBe(0);
    expect(reimportedMidis).toEqual(originalMidis);
  });

  it('sobrevive ida y vuelta MIDI de los 26 ejercicios de fábrica sin colisiones ni trastes inválidos', () => {
    const examples = getFactoryExamples();
    expect(examples).toHaveLength(26);

    for (const ex of examples) {
      const midiBytes = exportMidiBytes(ex);
      const inspection = inspectMidiBytes(midiBytes, `${ex.id}.mid`);
      expect(inspection.needsTuningDialog, ex.id).toBe(false);

      const reimported = parseScoreBytes(midiBytes, `${ex.id}.mid`);
      for (const tr of reimported.tracks) {
        if (tr.family !== 'guitar' && tr.family !== 'bass') continue;
        expect(tr.tuning.length, `${ex.id} ${tr.name}`).toBeGreaterThanOrEqual(4);
        for (const bar of tr.bars) {
          for (const beat of bar.voices[0]!.beats) {
            if (beat.isRest) continue;
            const strings = beat.notes.map((n) => n.stringIndex);
            expect(new Set(strings).size, `${ex.id} ${tr.name}`).toBe(strings.length);
            for (const n of beat.notes) {
              expect(n.fret, `${ex.id} fret`).toBeGreaterThanOrEqual(0);
              expect(n.fret, `${ex.id} fret`).toBeLessThanOrEqual(24);
              expect(spelledToMidi(tr.tuning[n.stringIndex]!) + n.fret, `${ex.id} midi`).toBe(
                n.midi
              );
            }
          }
        }
      }
    }
  });
});

describe('Spec 031 §5 — suggestTuning, endurend:tuning= y assignFrets', () => {
  it('sugiere la afinación correcta según la nota más grave y la familia', () => {
    expect(suggestTuning(40, 'guitar', TUNINGS).id).toBe('guitar6-standard'); // E2
    expect(suggestTuning(45, 'guitar', TUNINGS).id).toBe('guitar6-standard'); // A2
    expect(suggestTuning(38, 'guitar', TUNINGS).id).toBe('guitar6-drop-d'); // D2
    expect(suggestTuning(35, 'guitar', TUNINGS).id).toBe('guitar7-standard'); // B1
    expect(suggestTuning(28, 'bass', TUNINGS).id).toBe('bass4-standard'); // E1
    expect(suggestTuning(23, 'bass', TUNINGS).id).toBe('bass5-standard'); // B0
  });

  it('serializa y parsea endurend:tuning=… e ignora texto mal formado', () => {
    const dropD = findTuning('guitar6-drop-d')!;
    const encoded = formatEndurendTuningText(dropD.notes);
    expect(encoded).toBe('endurend:tuning=D2 A2 D3 G3 B3 E4');
    expect(parseEndurendTuningText(encoded)?.map(spelledToMidi)).toEqual(tuningMidis(dropD));

    expect(parseEndurendTuningText('endurend:tuning=XYZ')).toBeNull();
    expect(parseEndurendTuningText('endurend:tuning=E2 A2')).toBeNull();
    expect(parseEndurendTuningText('otra cosa=E2 A2 D3 G3 B3 E4')).toBeNull();

    // Un texto mal formado en el MIDI cae al diálogo de afinación
    const badTextMidi = buildExternalMidiBytes({
      tracks: [
        {
          name: 'Guitarra',
          program: 25,
          extraText: 'endurend:tuning=NOTAS_ROTAS',
          events: [{ tick: 0, dur: 480, midi: 38 }],
        },
      ],
    });
    const insp = inspectMidiBytes(badTextMidi, 'roto.mid');
    expect(insp.needsTuningDialog).toBe(true);
    expect(insp.tracks[0]!.embeddedTuning).toBeNull();
    expect(insp.tracks[0]!.suggestedTuning?.id).toBe('guitar6-drop-d');
  });

  it('conserva Drop D y 7 cuerdas en ida y vuelta MIDI sin abrir diálogo', () => {
    const examples = getFactoryExamples();
    const dropDEx = examples.find((e) => e.id === 'factory-22-drop-d-gallop')!;
    const sevenEx = examples.find((e) => e.id === 'factory-23-seven-string-b-riff')!;

    for (const [doc, expectedTuningId] of [
      [dropDEx, 'guitar6-drop-d'],
      [sevenEx, 'guitar7-standard'],
    ] as const) {
      const bytes = exportMidiBytes(doc);
      const insp = inspectMidiBytes(bytes, `${doc.id}.mid`);
      expect(insp.needsTuningDialog).toBe(false);

      const { document: reimported } = parseScoreBytesWithReport(bytes, `${doc.id}.mid`);
      expect(reimported.tracks[0]!.tuning.map(spelledToMidi)).toEqual(
        tuningMidis(findTuning(expectedTuningId)!)
      );
      expect(reimported.tracks[0]!.name).toBe(doc.tracks[0]!.name);
    }
  });

  it('asigna acordes de 3 a 6 notas en cuerdas distintas con apertura <= 4', () => {
    const stdGtr = tuningMidis(findTuning('guitar6-standard')!);
    const chords: readonly number[][] = [
      [50, 57, 62, 66], // D abierto (4 notas)
      [48, 52, 55, 60, 64], // C abierto (5 notas)
      [43, 47, 50, 55, 59, 67], // G abierto (6 notas)
      [40, 47, 52, 55, 59, 64], // Em abierto (6 notas)
      [41, 48, 53, 57, 60, 65], // F cejilla (6 notas)
      [45, 52, 57], // A5 (3 notas)
    ];

    const res = assignFrets(
      chords.map((midis, idx) => ({
        barNumber: idx + 1,
        notes: midis.map((midi) => ({ midi })),
      })),
      stdGtr
    );

    res.beats.forEach((bt, idx) => {
      expect(bt.notes).toHaveLength(chords[idx]!.length);
      const strings = bt.notes.map((n) => n.stringIndex);
      expect(new Set(strings).size).toBe(chords[idx]!.length);
      const fretted = bt.notes.filter((n) => n.fret > 0).map((n) => n.fret);
      const span = fretted.length > 0 ? Math.max(...fretted) - Math.min(...fretted) : 0;
      expect(span).toBeLessThanOrEqual(4);
      for (const n of bt.notes) {
        expect(stdGtr[n.stringIndex]! + n.fret).toBe(n.midi);
      }
    });
  });

  it('mantiene continuidad en escala ascendente y funciona en bajo de 4 cuerdas', () => {
    const stdGtr = tuningMidis(findTuning('guitar6-standard')!);
    const scaleMidis = [48, 50, 52, 53, 55, 57, 59, 60]; // C3..C4
    const res = assignFrets(
      scaleMidis.map((midi) => ({ barNumber: 1, notes: [{ midi }] })),
      stdGtr
    );
    const frets = res.beats.map((b) => b.notes[0]!.fret);
    const strings = res.beats.map((b) => b.notes[0]!.stringIndex);
    // Todas en primera posición (trastes 0..3) y sin retroceder de cuerda
    expect(Math.max(...frets)).toBeLessThanOrEqual(3);
    for (let i = 1; i < strings.length; i++) {
      expect(strings[i]!).toBeGreaterThanOrEqual(strings[i - 1]!);
    }

    // Bajo de 4 cuerdas
    const stdBass = tuningMidis(findTuning('bass4-standard')!);
    const bassRes = assignFrets(
      [28, 31, 33, 36, 40].map((midi) => ({ barNumber: 1, notes: [{ midi }] })),
      stdBass
    );
    expect(bassRes.beats[0]!.notes[0]).toMatchObject({ stringIndex: 0, fret: 0, midi: 28 });
    expect(bassRes.beats[4]!.notes[0]!.stringIndex).toBeGreaterThanOrEqual(2);
    expect(bassRes.report.octaveShiftedCount).toBe(0);
  });

  it('mueve de octava notas fuera de registro y omite notas si hay más que cuerdas', () => {
    const stdGtr = tuningMidis(findTuning('guitar6-standard')!);
    const res = assignFrets(
      [
        { barNumber: 1, notes: [{ midi: 36 }] }, // C2 < E2 (40) -> sube a C3 (48)
        { barNumber: 2, notes: [{ midi: 90 }] }, // F#6 > E4+24 (88) -> baja a F#5 (78)
        { barNumber: 3, notes: [40, 45, 50, 55, 59, 64, 67].map((midi) => ({ midi })) }, // 7 en 6 cuerdas
      ],
      stdGtr
    );

    expect(res.beats[0]!.notes[0]!.midi).toBe(48);
    expect(res.beats[0]!.notes[0]!.octaveShifted).toBe(true);
    expect(res.beats[1]!.notes[0]!.midi).toBe(78);
    expect(res.beats[1]!.notes[0]!.octaveShifted).toBe(true);
    expect(res.beats[2]!.notes).toHaveLength(6);
    expect(res.beats[2]!.notes.some((n) => n.midi === 40)).toBe(true);
    expect(res.report.octaveShiftedCount).toBe(2);
    expect(res.report.octaveShiftedBars).toEqual([1, 2]);
    expect(res.report.droppedCount).toBe(1);
    expect(res.report.droppedBars).toEqual([3]);
  });

  it('genera todos los mensajes del informe §2.3 y «Importado sin cambios» cuando corresponde', () => {
    // Partitura limpia de guitarra exportada por Endurend -> "Importado sin cambios"
    let clean = createEmptyScoreDocument({ title: 'Limpia', barCount: 1, bpm: 120 });
    const g0 = clean.tracks[0]!;
    clean = {
      ...clean,
      tracks: [
        {
          ...g0,
          bars: [
            {
              id: 'b1',
              voices: [
                {
                  id: 'v1',
                  beats: [
                    {
                      id: 'bt1',
                      duration: 1,
                      dots: 0,
                      isRest: false,
                      notes: [
                        {
                          id: 'n1',
                          stringIndex: 0,
                          fret: 0,
                          midi: 40,
                          tieDestination: false,
                          hammerOrPull: false,
                          bendPoints: [],
                          vibrato: 'none',
                          palmMute: false,
                          letRing: false,
                          deadNote: false,
                          ghostNote: false,
                          leftHandTapped: false,
                          slap: false,
                          pop: false,
                          staccato: false,
                          accent: 'none',
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const cleanRes = parseScoreBytesWithReport(exportMidiBytes(clean), 'limpia.mid');
    expect(cleanRes.midiReport?.hasChanges).toBe(false);
    expect(formatMidiImportReport(cleanRes.midiReport!)).toEqual({
      hasChanges: false,
      headline: 'Importado sin cambios',
      tracks: [],
    });

    // MIDI externo con teclado, > 6 notas simultáneas, fuera de registro y duración no exacta
    const complexBytes = buildExternalMidiBytes({
      tracks: [
        {
          name: 'Guitarra',
          program: 25,
          events: [
            { tick: 0, dur: 480, midi: 36 }, // octava + Drop D? No, 36 < D2 -> C2->C3 o sugiere Drop C (36)
            { tick: 480, dur: 300, midi: 92 }, // > traste 24 y duración redondeada (600 ticks canon -> 480/720)
            ...[40, 45, 50, 55, 59, 64, 67].map((midi) => ({ tick: 1920, dur: 480, midi })),
          ],
        },
        {
          name: 'Piano',
          program: 0,
          events: [{ tick: 0, dur: 480, midi: 60 }],
        },
      ],
    });

    const std = findTuning('guitar6-standard')!;
    const complexRes = parseScoreBytesWithReport(complexBytes, 'complejo.mid', { kind: 'byot' }, {
      trackTunings: {
        0: { tuning: std.notes, label: 'Estándar', source: 'user' },
      },
    });
    const formatted = formatMidiImportReport(complexRes.midiReport!);
    expect(formatted.hasChanges).toBe(true);
    const allLines = formatted.tracks.flatMap((t) => t.lines);
    expect(allLines.some((l) => l.includes('Guitarra: Estándar (elegida al importar)'))).toBe(true);
    expect(allLines.some((l) => l.includes('de octava para entrar en el mástil'))).toBe(true);
    expect(allLines.some((l) => l.includes('había más notas simultáneas que cuerdas'))).toBe(true);
    expect(allLines.some((l) => l.includes('duración redondeada a la figura más cercana'))).toBe(true);
    expect(allLines.some((l) => l.includes('Piano: importada como teclado (sin tablatura)'))).toBe(true);

    // Formato de > 5 compases
    expect(formatBarList([1, 2, 4, 6, 7, 9, 12])).toBe('(compases 1, 2, 4, 6, 7 y 2 más)');
    // Respeta afinación del usuario aunque difiera de la estándar
    expect(complexRes.document.tracks[0]!.tuning.map(parseSpelledNoteToMidiHelper)).toEqual(
      tuningMidis(std)
    );
  });
});

function parseSpelledNoteToMidiHelper(n: ReturnType<typeof parseSpelledNote>) {
  return spelledToMidi(n);
}
