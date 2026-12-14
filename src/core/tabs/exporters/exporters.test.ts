// SPDX-License-Identifier: GPL-3.0-or-later
import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { parseScoreBytes } from '../alphatab-bridge';
import { createBendPresetCurve } from '../bend-curve';
import { getFactoryExamples } from '../factory-examples';
import {
  exportAlphaTexBytes,
  exportChordProString,
  exportGpBytes,
  exportMidiBytes,
  exportMusicXmlBytes,
  exportMusicXmlString,
  exportMxlBytes,
} from './index';
import {
  createCompleteBarRestsCommand,
  createInsertTupletGroupCommand,
  createSetNoteAccidentalCommand,
  createSetStaffNoteCommand,
} from '../commands';
import { createEmptyScoreDocument, computeNoteMidi, type ScoreDocument } from '../model';
import { playbackOrder } from '../practice-state';

function buildMultiTrackSample() {
  let doc = createEmptyScoreDocument({
    title: 'Muestra Multipista Complete',
    artist: 'Endurend',
    barCount: 1,
    bpm: 100,
  });

  const gtr = doc.tracks[0]!;
  doc = {
    ...doc,
    tracks: [
      {
        ...gtr,
        bars: [
          {
            id: 'g-b1',
            voices: [
              {
                id: 'g-v1',
                beats: [
                  {
                    id: 'g-b1-v1-1',
                    duration: 2,
                    dots: 0,
                    isRest: false,
                    chordSymbol: 'Em',
                    lyrics: 'Sol',
                    notes: [
                      {
                        id: 'gn1',
                        stringIndex: 2,
                        fret: 7,
                        midi: computeNoteMidi(gtr.tuning, 0, 2, 7),
                        tieDestination: false,
                        hammerOrPull: false,
                        bendPoints: createBendPresetCurve('full'),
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
                  {
                    id: 'g-b1-v1-2',
                    duration: 2,
                    dots: 0,
                    isRest: false,
                    notes: [
                      {
                        id: 'gn2',
                        stringIndex: 0,
                        fret: 0,
                        midi: computeNoteMidi(gtr.tuning, 0, 0, 0),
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
              {
                id: 'g-v2',
                beats: [
                  {
                    id: 'g-b1-v2-1',
                    duration: 1,
                    dots: 0,
                    isRest: false,
                    notes: [
                      {
                        id: 'gn3',
                        stringIndex: 5,
                        fret: 12,
                        midi: computeNoteMidi(gtr.tuning, 0, 5, 12),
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
      {
        id: 'track-bass',
        name: 'Bajo',
        shortName: 'Bass',
        family: 'bass',
        midiProgram: 33,
        isPercussion: false,
        tuning: createEmptyScoreDocument({ family: 'bass', tuning: doc.tracks[0]!.tuning.slice(0, 4) }).tracks[0]!.tuning,
        capo: 0,
        mix: { volume: 1, pan: 0, mute: false, solo: false },
        bars: [
          {
            id: 'b-b1',
            voices: [
              {
                id: 'b-v1',
                beats: [
                  {
                    id: 'b-1',
                    duration: 1,
                    dots: 0,
                    isRest: false,
                    notes: [
                      {
                        id: 'bn1',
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
      {
        id: 'track-drums',
        name: 'Batería',
        shortName: 'Drums',
        family: 'drums',
        midiProgram: 0,
        isPercussion: true,
        tuning: [],
        capo: 0,
        mix: { volume: 1, pan: 0, mute: false, solo: false },
        bars: [
          {
            id: 'd-b1',
            voices: [
              {
                id: 'd-v1',
                beats: [
                  {
                    id: 'd-1',
                    duration: 1,
                    dots: 0,
                    isRest: false,
                    notes: [
                      {
                        id: 'dn1',
                        stringIndex: 0,
                        fret: 0,
                        midi: 36,
                        percussionArticulation: 36,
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

  return doc;
}

describe('Exportadores universales round-trip (.gp, .musicxml, .mxl, .alphatex, .mid, .cho) (Spec 014)', () => {
  it('exporta y reimporta limpiamente conservando pistas, notas, bends y métricas PPQ = 960', () => {
    const sample = buildMultiTrackSample();

    const gpBytes = exportGpBytes(sample);
    const reGp = parseScoreBytes(gpBytes, 'sample.gp');
    expect(reGp.tracks.length).toBe(3);
    expect(reGp.tracks[0]!.bars[0]!.voices.length).toBe(2);
    expect(reGp.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes[0]!.bendPoints.length).toBeGreaterThan(0);

    const xmlBytes = exportMusicXmlBytes(sample);
    const reXml = parseScoreBytes(xmlBytes, 'sample.musicxml');
    expect(reXml.tracks.length).toBe(3);
    expect(reXml.masterBars.length).toBe(1);

    const mxlBytes = exportMxlBytes(sample);
    const reMxl = parseScoreBytes(mxlBytes, 'sample.mxl');
    expect(reMxl.tracks.length).toBe(3);

    const atexBytes = exportAlphaTexBytes(sample);
    const reAtex = parseScoreBytes(atexBytes, 'sample.alphatex');
    expect(reAtex.tracks.length).toBe(3);

    const midiBytes = exportMidiBytes(sample);
    const reMidi = parseScoreBytes(midiBytes, 'sample.mid');
    expect(reMidi.tracks.length).toBeGreaterThanOrEqual(2);

    const choStr = exportChordProString(sample);
    expect(choStr).toContain('[Em]');
    expect(choStr).toContain('Sol');
  });

  it('conserva clefOttava 8vb de guitarra y los 2 pentagramas del acompañamiento en MusicXML y GP (Spec 020 §2.3)', () => {
    const iiVi = getFactoryExamples().find((e) => e.id === 'factory-15-ii-v-i')!;
    const xml = exportMusicXmlString(iiVi);
    expect(xml).toContain('<clef-octave-change>-1</clef-octave-change>');
    expect(xml).toContain('<staves>2</staves>');
    expect(xml).toContain('<clef number="1"><sign>G</sign><line>2</line></clef>');
    expect(xml).toContain('<clef number="2"><sign>F</sign><line>4</line></clef>');
    expect(xml).toContain('<staff>1</staff>');
    expect(xml).toContain('<staff>2</staff>');

    const settings = new alphaTab.Settings();
    const reXmlScore = alphaTab.importer.ScoreLoader.loadScoreFromBytes(
      exportMusicXmlBytes(iiVi),
      settings
    );
    expect(reXmlScore.tracks[0]!.staves[0]!.bars[0]!.clefOttava).toBe(
      alphaTab.model.Ottavia._8vb
    );
    const xmlPad = reXmlScore.tracks.find((t) => t.staves.length === 2)!;
    expect(xmlPad).toBeDefined();
    expect(xmlPad.staves[0]!.bars[0]!.clef).toBe(alphaTab.model.Clef.G2);
    expect(xmlPad.staves[1]!.bars[0]!.clef).toBe(alphaTab.model.Clef.F4);
    expect(xmlPad.staves[0]!.bars[0]!.voices[0]!.beats[0]!.notes.every((n) => n.realValue >= 60)).toBe(
      true
    );
    expect(xmlPad.staves[1]!.bars[0]!.voices[0]!.beats[0]!.notes.every((n) => n.realValue < 60)).toBe(
      true
    );

    const reGpScore = alphaTab.importer.ScoreLoader.loadScoreFromBytes(exportGpBytes(iiVi), settings);
    expect(reGpScore.tracks[0]!.staves[0]!.bars[0]!.clefOttava).toBe(alphaTab.model.Ottavia._8vb);
    const gpPad = reGpScore.tracks.find((t) => t.staves.length === 2)!;
    expect(gpPad).toBeDefined();
    expect(gpPad.staves[0]!.bars[0]!.clef).toBe(alphaTab.model.Clef.G2);
    expect(gpPad.staves[1]!.bars[0]!.clef).toBe(alphaTab.model.Clef.F4);
    expect(gpPad.staves[0]!.bars[0]!.voices[0]!.beats[0]!.notes.every((n) => n.realValue >= 60)).toBe(
      true
    );
    expect(gpPad.staves[1]!.bars[0]!.voices[0]!.beats[0]!.notes.every((n) => n.realValue < 60)).toBe(
      true
    );
  });
});

interface ParsedMidiEvent {
  readonly trackIndex: number;
  readonly tick: number;
  readonly kind: 'noteOn' | 'noteOff' | 'cc' | 'pitchBend' | 'tempo';
  readonly channel?: number;
  readonly d1: number;
  readonly d2: number;
  readonly bendValue?: number;
  readonly tempoBpm?: number;
}

function inspectMidiBytes(bytes: Uint8Array): {
  readonly division: number;
  readonly events: readonly ParsedMidiEvent[];
} {
  const division = (bytes[12]! << 8) | bytes[13]!;
  const events: ParsedMidiEvent[] = [];
  let offset = 14;
  let trackIndex = 0;

  const readVar = (posRef: { pos: number }) => {
    let val = 0;
    for (let i = 0; i < 4 && posRef.pos < bytes.length; i++) {
      const b = bytes[posRef.pos++]!;
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return val;
  };

  while (offset + 8 <= bytes.length) {
    const tag = String.fromCharCode(...bytes.slice(offset, offset + 4));
    const len =
      ((bytes[offset + 4]! << 24) |
        (bytes[offset + 5]! << 16) |
        (bytes[offset + 6]! << 8) |
        bytes[offset + 7]!) >>>
      0;
    const start = offset + 8;
    const end = Math.min(bytes.length, start + len);
    offset = end;
    if (tag !== 'MTrk') continue;

    const cursor = { pos: start };
    let tick = 0;
    let running = 0;
    while (cursor.pos < end) {
      tick += readVar(cursor);
      if (cursor.pos >= end) break;
      let status = bytes[cursor.pos]!;
      if (status < 0x80) {
        status = running;
      } else {
        cursor.pos++;
        if (status < 0xf0) running = status;
      }
      if (status === 0xff) {
        const metaType = bytes[cursor.pos++] ?? 0;
        const mLen = readVar(cursor);
        const mEnd = Math.min(end, cursor.pos + mLen);
        if (metaType === 0x51 && mEnd - cursor.pos >= 3) {
          const mpq =
            (bytes[cursor.pos]! << 16) | (bytes[cursor.pos + 1]! << 8) | bytes[cursor.pos + 2]!;
          if (mpq > 0) {
            events.push({
              trackIndex,
              tick,
              kind: 'tempo',
              d1: mpq,
              d2: 0,
              tempoBpm: Math.round(60_000_000 / mpq),
            });
          }
        }
        cursor.pos = mEnd;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        const sLen = readVar(cursor);
        cursor.pos = Math.min(end, cursor.pos + sLen);
        continue;
      }
      const type = status & 0xf0;
      const channel = status & 0x0f;
      if (type === 0xc0 || type === 0xd0) {
        cursor.pos++;
        continue;
      }
      const d1 = bytes[cursor.pos++] ?? 0;
      const d2 = bytes[cursor.pos++] ?? 0;
      if (type === 0x90 && d2 > 0) {
        events.push({ trackIndex, tick, kind: 'noteOn', channel, d1, d2 });
      } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
        events.push({ trackIndex, tick, kind: 'noteOff', channel, d1, d2 });
      } else if (type === 0xb0) {
        events.push({ trackIndex, tick, kind: 'cc', channel, d1, d2 });
      } else if (type === 0xe0) {
        events.push({
          trackIndex,
          tick,
          kind: 'pitchBend',
          channel,
          d1,
          d2,
          bendValue: d1 | (d2 << 7),
        });
      }
    }
    trackIndex++;
  }

  return { division, events };
}

function noteTemplate(
  id: string,
  stringIndex: number,
  fret: number,
  midi: number,
  overrides: Partial<ScoreDocument['tracks'][number]['bars'][number]['voices'][number]['beats'][number]['notes'][number]> = {}
) {
  return {
    id,
    stringIndex,
    fret,
    midi,
    tieDestination: false,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none' as const,
    palmMute: false,
    letRing: false,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none' as const,
    ...overrides,
  };
}

describe('Exportador MIDI fiel (Spec 021 §2.1 y §5)', () => {
  it('funde notas ligadas en un solo note-on de duración acumulada', () => {
    let doc = createEmptyScoreDocument({ title: 'Ligadura MIDI', barCount: 1, bpm: 120 });
    const gtr = doc.tracks[0]!;
    const cMidi = computeNoteMidi(gtr.tuning, 0, 1, 3);
    doc = {
      ...doc,
      tracks: [
        {
          ...gtr,
          bars: [
            {
              id: 'b1',
              voices: [
                {
                  id: 'v1',
                  beats: [
                    { id: 'bt1', duration: 4, dots: 0, isRest: false, notes: [noteTemplate('n1', 1, 3, cMidi)] },
                    {
                      id: 'bt2',
                      duration: 4,
                      dots: 0,
                      isRest: false,
                      notes: [noteTemplate('n2', 1, 3, cMidi, { tieDestination: true })],
                    },
                    { id: 'bt3', duration: 2, dots: 0, isRest: true, notes: [] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const parsed = inspectMidiBytes(exportMidiBytes(doc));
    const ons = parsed.events.filter((e) => e.trackIndex === 1 && e.kind === 'noteOn');
    const offs = parsed.events.filter((e) => e.trackIndex === 1 && e.kind === 'noteOff');
    expect(ons).toHaveLength(1);
    expect(ons[0]!.tick).toBe(0);
    expect(offs).toHaveLength(1);
    expect(offs[0]!.tick).toBe(1920);
  });

  it('aplica swing 2:1 en los ejercicios 13 y 15 y deja intactos los tresillos reales', () => {
    const examples = getFactoryExamples();
    for (const id of ['factory-13-melodic-minor-c', 'factory-15-ii-v-i']) {
      const ex = examples.find((e) => e.id === id)!;
      const parsed = inspectMidiBytes(exportMidiBytes(ex));
      const noteOns = parsed.events
        .filter((e) => e.trackIndex === 1 && e.kind === 'noteOn')
        .sort((a, b) => a.tick - b.tick);
      expect(noteOns.length, id).toBeGreaterThanOrEqual(4);
      // En 4/4 con pares de corcheas swing 2:1, la 1ª empieza en 0, la 2ª en 640 y la 3ª en 960.
      expect(noteOns[0]!.tick, `${id} nota 1`).toBe(0);
      expect(noteOns[1]!.tick, `${id} nota 2`).toBe(640);
      expect(noteOns[2]!.tick, `${id} nota 3`).toBe(960);
    }

    // Tresillo real en compás con tripletFeel no cambia sus intervalos (320 / 320 / 320)
    let triDoc = createEmptyScoreDocument({ title: 'Tresillo con swing', barCount: 1, bpm: 100 });
    const gtr = triDoc.tracks[0]!;
    triDoc = {
      ...triDoc,
      masterBars: [{ ...triDoc.masterBars[0]!, tripletFeel: 'triplet-8th' }],
      tracks: [
        {
          ...gtr,
          bars: [
            {
              id: 'tb1',
              voices: [
                {
                  id: 'tv1',
                  beats: [
                    {
                      id: 'tbt1',
                      duration: 8,
                      dots: 0,
                      tuplet: { enter: 3, in: 2 },
                      isRest: false,
                      notes: [noteTemplate('tn1', 0, 0, 40)],
                    },
                    {
                      id: 'tbt2',
                      duration: 8,
                      dots: 0,
                      tuplet: { enter: 3, in: 2 },
                      isRest: false,
                      notes: [noteTemplate('tn2', 0, 1, 41)],
                    },
                    {
                      id: 'tbt3',
                      duration: 8,
                      dots: 0,
                      tuplet: { enter: 3, in: 2 },
                      isRest: false,
                      notes: [noteTemplate('tn3', 0, 2, 42)],
                    },
                    { id: 'tbt4', duration: 2, dots: 0, isRest: true, notes: [] },
                    { id: 'tbt5', duration: 4, dots: 0, isRest: true, notes: [] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const triOns = inspectMidiBytes(exportMidiBytes(triDoc)).events.filter(
      (e) => e.trackIndex === 1 && e.kind === 'noteOn'
    );
    expect(triOns.map((e) => e.tick)).toEqual([0, 320, 640]);
  });

  it('desarrolla repeticiones ×2, casillas 1.ª/2.ª, D.C./D.S. y aplica tope de 8 pasadas', () => {
    let doc = createEmptyScoreDocument({ title: 'Repeats + Endings', barCount: 4, bpm: 120 });
    doc = {
      ...doc,
      masterBars: [
        { ...doc.masterBars[0]!, repeatStart: true },
        { ...doc.masterBars[1]!, repeatEndCount: 2, alternateEndings: [1] },
        { ...doc.masterBars[2]!, alternateEndings: [2] },
        doc.masterBars[3]!,
      ],
      tracks: [
        {
          ...doc.tracks[0]!,
          bars: [0, 1, 2, 3].map((bi) => ({
            id: `b-${bi}`,
            voices: [
              {
                id: `v-${bi}`,
                beats: [
                  {
                    id: `bt-${bi}`,
                    duration: 1,
                    dots: 0,
                    isRest: false,
                    notes: [noteTemplate(`n-${bi}`, 0, bi, 40 + bi)],
                  },
                ],
              },
            ],
          })),
        },
      ],
    };

    expect(playbackOrder(doc.masterBars)).toEqual([0, 1, 0, 2, 3]);
    const midis = inspectMidiBytes(exportMidiBytes(doc))
      .events.filter((e) => e.trackIndex === 1 && e.kind === 'noteOn')
      .map((e) => e.d1);
    expect(midis).toEqual([40, 41, 40, 42, 43]);

    // Tope de 8 pasadas por repetición (decisión §6)
    const loopBars = [
      { ...doc.masterBars[0]!, repeatStart: true, repeatEndCount: 15, alternateEndings: [] },
    ];
    expect(playbackOrder(loopBars)).toHaveLength(8);

    // D.C. al Fine
    const dcFineBars = [
      doc.masterBars[0]!,
      { ...doc.masterBars[1]!, alternateEndings: [], repeatEndCount: 0, directions: ['fine' as const] },
      { ...doc.masterBars[2]!, alternateEndings: [], directions: ['dc' as const] },
    ];
    expect(playbackOrder(dcFineBars)).toEqual([0, 1, 2, 0, 1]);

    // D.S. al Coda
    const dsCodaBars = [
      doc.masterBars[0]!,
      { ...doc.masterBars[1]!, alternateEndings: [], repeatEndCount: 0, directions: ['segno' as const] },
      { ...doc.masterBars[2]!, alternateEndings: [], directions: ['coda' as const] },
      { ...doc.masterBars[3]!, directions: ['ds' as const] },
      { ...doc.masterBars[3]!, directions: ['coda' as const] },
    ];
    expect(playbackOrder(dsCodaBars)).toEqual([0, 1, 2, 3, 1, 2, 4]);
  });

  it('emite RPN ±12 st y bends de 1½ tono (+3 st), velocidades exactas y CC7/CC10', () => {
    let doc = createEmptyScoreDocument({ title: 'Expresión y Mezcla', barCount: 1, bpm: 120 });
    const gtr = doc.tracks[0]!;
    doc = {
      ...doc,
      tracks: [
        {
          ...gtr,
          mix: { volume: 0.5, pan: 0.5, mute: false, solo: false },
          bars: [
            {
              id: 'eb1',
              voices: [
                {
                  id: 'ev1',
                  beats: [
                    {
                      id: 'ebt1',
                      duration: 4,
                      dots: 0,
                      dynamic: 'f',
                      isRest: false,
                      notes: [
                        noteTemplate('en1', 2, 7, 57, {
                          bendPoints: [
                            { offset: 0, value: 0 },
                            { offset: 100, value: 6 }, // +3 semitonos (1½ tono)
                          ],
                        }),
                      ],
                    },
                    {
                      id: 'ebt2',
                      duration: 4,
                      dots: 0,
                      dynamic: 'f',
                      isRest: false,
                      notes: [noteTemplate('en2', 2, 5, 55, { accent: 'normal' })],
                    },
                    {
                      id: 'ebt3',
                      duration: 4,
                      dots: 0,
                      dynamic: 'f',
                      isRest: false,
                      notes: [noteTemplate('en3', 2, 3, 53, { ghostNote: true })],
                    },
                    {
                      id: 'ebt4',
                      duration: 4,
                      dots: 0,
                      dynamic: 'f',
                      isRest: false,
                      notes: [noteTemplate('en4', 2, 0, 50, { deadNote: true })],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const { events } = inspectMidiBytes(exportMidiBytes(doc));
    const ccs = events.filter((e) => e.trackIndex === 1 && e.kind === 'cc');
    // CC7 = round(0.5 * 127) = 64; CC10 = round((0.5 + 1)/2 * 127) = 95
    expect(ccs.find((c) => c.d1 === 7)?.d2).toBe(64);
    expect(ccs.find((c) => c.d1 === 10)?.d2).toBe(95);
    // RPN 0 = ±12 st (CC101=0, CC100=0, CC6=12, CC38=0)
    expect(ccs.some((c) => c.d1 === 101 && c.d2 === 0)).toBe(true);
    expect(ccs.some((c) => c.d1 === 100 && c.d2 === 0)).toBe(true);
    expect(ccs.some((c) => c.d1 === 6 && c.d2 === 12)).toBe(true);

    const bends = events.filter((e) => e.trackIndex === 1 && e.kind === 'pitchBend');
    expect(bends.some((b) => b.bendValue === Math.round(8192 + (3 / 12) * 8192))).toBe(true);

    const ons = events.filter((e) => e.trackIndex === 1 && e.kind === 'noteOn');
    const offs = events.filter((e) => e.trackIndex === 1 && e.kind === 'noteOff');
    expect(ons[0]!.d2).toBe(95); // f
    expect(ons[1]!.d2).toBe(110); // f + accent (+15)
    expect(ons[2]!.d2).toBe(55); // f - ghost (-40)
    expect(ons[3]!.d2).toBe(25); // dead note vel 25
    expect(offs[3]!.tick - ons[3]!.tick).toBe(120); // dead note duración 1/32
  });
});

describe('Exportador MusicXML 4.0 fiel y round-trip con alphaTab (Spec 021 §2.2 y §5)', () => {
  it('escribe cambios de compás/armadura en compás 5, etiquetas musicales y supera round-trip con alphaTab', () => {
    let doc = createEmptyScoreDocument({ title: 'MusicXML Completo', artist: 'Endurend', barCount: 5, bpm: 110 });
    const gtr = doc.tracks[0]!;
    const masterBars = [
      { ...doc.masterBars[0]!, repeatStart: true, tripletFeel: 'triplet-8th' as const },
      { ...doc.masterBars[1]!, repeatEndCount: 2, alternateEndings: [1] },
      { ...doc.masterBars[2]!, alternateEndings: [2] },
      doc.masterBars[3]!,
      {
        ...doc.masterBars[4]!,
        timeSignature: { numerator: 7, denominator: 8 },
        keySignature: { fifths: 2, mode: 'major' as const },
        tempoChanges: [{ tickOffset: 0, bpm: 138 }],
      },
    ];

    const c4 = computeNoteMidi(gtr.tuning, 0, 1, 3);
    const d4 = computeNoteMidi(gtr.tuning, 0, 1, 5);
    const f4 = computeNoteMidi(gtr.tuning, 0, 3, 2);

    const bars: ScoreDocument['tracks'][number]['bars'][number][] = [
      {
        id: 'xb1',
        voices: [
          {
            id: 'xv1',
            beats: [
              {
                id: 'xbt1',
                duration: 4,
                dots: 0,
                dynamic: 'mf',
                chordSymbol: 'C',
                lyrics: 'Do',
                isRest: false,
                notes: [
                  noteTemplate('xn1', 1, 3, c4, {
                    hammerOrPull: true,
                    staccato: true,
                    accent: 'normal',
                    leftHandFinger: 1,
                  }),
                ],
              },
              {
                id: 'xbt2',
                duration: 4,
                dots: 0,
                isRest: false,
                notes: [
                  noteTemplate('xn2', 1, 5, d4, {
                    palmMute: true,
                    slideOut: 'legato',
                    harmonic: 'natural',
                    bendPoints: [
                      { offset: 0, value: 0 },
                      { offset: 50, value: 4 },
                      { offset: 100, value: 0 },
                    ],
                  }),
                ],
              },
              {
                id: 'xbt3',
                duration: 8,
                dots: 0,
                tuplet: { enter: 3, in: 2 },
                isRest: false,
                notes: [noteTemplate('xn3', 3, 2, f4)],
              },
              {
                id: 'xbt4',
                duration: 8,
                dots: 0,
                tuplet: { enter: 3, in: 2 },
                isRest: false,
                notes: [noteTemplate('xn4', 3, 2, f4)],
              },
              {
                id: 'xbt5',
                duration: 8,
                dots: 0,
                tuplet: { enter: 3, in: 2 },
                isRest: false,
                notes: [noteTemplate('xn5', 3, 2, f4)],
              },
              {
                id: 'xbt6',
                duration: 4,
                dots: 0,
                isRest: false,
                notes: [noteTemplate('xn6', 1, 3, c4)],
              },
            ],
          },
        ],
      },
      {
        id: 'xb2',
        voices: [
          {
            id: 'xv2',
            beats: [
              {
                id: 'xbt21',
                duration: 1,
                dots: 0,
                isRest: false,
                notes: [noteTemplate('xn21', 1, 3, c4, { tieDestination: true })],
              },
            ],
          },
        ],
      },
      {
        id: 'xb3',
        voices: [
          {
            id: 'xv3',
            beats: [
              {
                id: 'xbt31',
                duration: 1,
                dots: 0,
                isRest: false,
                notes: [noteTemplate('xn31', 1, 5, d4)],
              },
            ],
          },
        ],
      },
      {
        id: 'xb4',
        voices: [
          {
            id: 'xv4',
            beats: [
              {
                id: 'xbt41',
                duration: 1,
                dots: 0,
                isRest: false,
                notes: [noteTemplate('xn41', 1, 3, c4)],
              },
            ],
          },
        ],
      },
      {
        id: 'xb5',
        voices: [
          {
            id: 'xv5',
            beats: [
              { id: 'xbt51', duration: 2, dots: 0, isRest: false, notes: [noteTemplate('xn51', 1, 3, c4)] },
              { id: 'xbt52', duration: 4, dots: 1, isRest: false, notes: [noteTemplate('xn52', 1, 5, d4)] },
            ],
          },
        ],
      },
    ];

    doc = {
      ...doc,
      masterBars,
      tracks: [{ ...gtr, bars }],
    };

    const xml = exportMusicXmlString(doc);
    expect(xml).toContain('<score-partwise version="4.0">');
    expect(xml).toContain('<swing>');
    expect(xml).toContain('<tie type="start"/>');
    expect(xml).toContain('<tie type="stop"/>');
    expect(xml).toContain('<tied type="start"/>');
    expect(xml).toContain('<tied type="stop"/>');
    expect(xml).toContain('<repeat direction="forward"/>');
    expect(xml).toContain('<repeat direction="backward" times="2"/>');
    expect(xml).toContain('<ending number="1" type="start"/>');
    expect(xml).toContain('<tuplet type="start"');
    expect(xml).toContain('<tuplet type="stop"/>');
    expect(xml).toContain('<hammer-on');
    expect(xml).toContain('<release/>');
    expect(xml).toContain('<palm-mute/>');
    expect(xml).toContain('<harmonic><natural/></harmonic>');
    expect(xml).toContain('<staccato/>');
    expect(xml).toContain('<accent/>');
    expect(xml).toContain('<fingering>1</fingering>');
    expect(xml).toContain('<dynamics><mf/></dynamics>');
    expect(xml).toContain('<harmony>');
    expect(xml).toContain('<lyric');

    // Compás 5 lleva explícitamente el cambio 7/8, armadura +2 y tempo 138
    const m5Start = xml.indexOf('<measure number="5">');
    const m5Xml = xml.slice(m5Start, xml.indexOf('</measure>', m5Start));
    expect(m5Xml).toContain('<beats>7</beats>');
    expect(m5Xml).toContain('<beat-type>8</beat-type>');
    expect(m5Xml).toContain('<fifths>2</fifths>');
    expect(m5Xml).toContain('tempo="138"');

    // Round-trip completo con alphaTab
    const reimported = parseScoreBytes(exportMusicXmlBytes(doc), 'completo.musicxml');
    expect(reimported.masterBars).toHaveLength(5);
    expect(reimported.masterBars[0]!.repeatStart).toBe(true);
    expect(reimported.masterBars[0]!.tripletFeel).toBe('triplet-8th');
    expect(reimported.masterBars[1]!.repeatEndCount).toBe(2);
    expect(reimported.masterBars[1]!.alternateEndings).toEqual([1]);
    expect(reimported.masterBars[2]!.alternateEndings).toEqual([2]);
    expect(reimported.masterBars[4]!.timeSignature).toEqual({ numerator: 7, denominator: 8 });
    expect(reimported.masterBars[4]!.keySignature.fifths).toBe(2);

    const b1Beats = reimported.tracks[0]!.bars[0]!.voices[0]!.beats;
    expect(b1Beats[0]!.dynamic).toBe('mf');
    expect(b1Beats[0]!.notes[0]!.midi).toBe(c4);
    expect(b1Beats[0]!.notes[0]!.hammerOrPull).toBe(true);
    expect(b1Beats[0]!.notes[0]!.staccato).toBe(true);
    expect(b1Beats[0]!.notes[0]!.accent).toBe('normal');
    expect(b1Beats[0]!.chordSymbol).toBe('C');
    expect(b1Beats[0]!.lyrics).toContain('Do');
    expect(b1Beats[1]!.notes[0]!.palmMute).toBe(true);
    expect(b1Beats[1]!.notes[0]!.harmonic).toBe('natural');
    expect(b1Beats[1]!.notes[0]!.slideOut).toBeDefined();
    expect(b1Beats[1]!.notes[0]!.bendPoints.length).toBeGreaterThanOrEqual(2);
    expect(b1Beats[2]!.tuplet).toEqual({ enter: 3, in: 2 });
    expect(reimported.tracks[0]!.bars[1]!.voices[0]!.beats[0]!.notes[0]!.tieDestination).toBe(true);
    expect(reimported.tracks[0]!.bars[4]!.voices[0]!.beats[0]!.notes[0]!.midi).toBe(c4);
  });

  it('exporta y reimporta partitura en Clave de Fa real (2♭, negras, corcheas, tresillo, acorde y alteración) en GP y MusicXML (Spec 046)', () => {
    let doc = createEmptyScoreDocument({
      id: 'fa-roundtrip',
      title: 'Estudio en Fa',
      clef: 'bass',
      family: 'other',
      tuning: [],
      barCount: 1,
      timeSignature: { numerator: 4, denominator: 4 },
      keySignature: { fifths: -2, mode: 'major' }, // B♭ mayor (B♭, E♭)
    });
    const pos0 = { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 };
    // Pulso 0: acorde C3 (48) + E♭3 (51) + E♮3 forzado (alteración accidental <accidental>natural</accidental>)
    doc = createSetStaffNoteCommand(pos0, { midi: 48, mode: 'replace' }).execute(doc);
    doc = createSetStaffNoteCommand(pos0, { midi: 51, mode: 'toggle-chord' }).execute(doc);
    doc = createSetStaffNoteCommand(pos0, { midi: 52, mode: 'toggle-chord', spelledAccidental: 0 }).execute(doc);

    // Insertar tresillo de corcheas y luego completar silencios
    doc = createInsertTupletGroupCommand(pos0, 8, { enter: 3, in: 2 }).execute(doc);
    const tripletNote = { ...pos0, beatIndex: 1 };
    doc = createSetStaffNoteCommand(tripletNote, { midi: 50, mode: 'replace' }).execute(doc);
    doc = createSetNoteAccidentalCommand({ ...pos0, beatIndex: 0 }, 0, {
      noteId: doc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes.find((n) => n.midi === 52)?.id,
    }).execute(doc);
    doc = createCompleteBarRestsCommand(0, 0, 0).execute(doc);

    const xml = exportMusicXmlString(doc);
    expect(xml).toContain('<clef><sign>F</sign><line>4</line></clef>');
    expect(xml).not.toContain('<clef-octave-change>');
    expect(xml).toContain('<fifths>-2</fifths>');
    expect(xml).toContain('<accidental>natural</accidental>');
    expect(xml).toContain('<tuplet type="start"');

    const reXml = parseScoreBytes(exportMusicXmlBytes(doc), 'fa.musicxml');
    expect(reXml.masterBars[0]!.keySignature.fifths).toBe(-2);
    expect(reXml.tracks[0]!.clef).toBe('bass');
    const reXmlMidis = reXml.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi).sort((a, b) => a - b);
    expect(reXmlMidis).toEqual([48, 51, 52]);

    const reGp = parseScoreBytes(exportGpBytes(doc), 'fa.gp');
    expect(reGp.tracks[0]!.clef).toBe('bass');
    expect(reGp.masterBars[0]!.keySignature.fifths).toBe(-2);
    const reGpMidis = reGp.tracks[0]!.bars[0]!.voices[0]!.beats[0]!.notes.map((n) => n.midi).sort((a, b) => a - b);
    expect(reGpMidis).toEqual([48, 51, 52]);
    expect(reGp.tracks[0]!.bars[0]!.voices[0]!.beats[1]!.tuplet).toEqual({ enter: 3, in: 2 });
  });
});
