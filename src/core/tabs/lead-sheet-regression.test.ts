// SPDX-License-Identifier: GPL-3.0-or-later
import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { documentToAlphaTabScore, parseScoreBytes } from './alphatab-bridge';
import { withPreviewChordBacking, voiceChordSymbolToMidis } from './chord-backing';
import {
  createInsertTupletGroupCommand,
  createSetStaffNoteCommand,
  createUpdateBeatPropsCommand,
  createUpdateMasterBarCommand,
} from './commands';
import { exportGpBytes, exportMusicXmlString } from './exporters';
import { buildHarmonyXml } from './exporters/musicxml-parts';
import { getFactoryExamples } from './factory-examples';
import { createEmptyScoreDocument, validateScoreDocument, type ScoreBeat, type ScoreDocument } from './model';

function buildWhatWasExcerpt(): ScoreDocument {
  // Referencia de la partitura del usuario: 3/4, Sol sin armadura, 72 BPM, -CHICK COREA,
  // los 16 cifrados jazz del tema, cambio mid-bar Emaj7 + Dmaj7, tresillo 3:2, cuatrillo 4:3,
  // dosillo 2:3, doble barra y calderón final.
  const chords = [
    'Amaj7(#11)',
    'G#-',
    'Bmaj7',
    'Eb7',
    'Emaj7',
    'Bb7/F',
    'Bb7b9',
    'Eb7b9',
    'Abmaj7',
    'G7#5',
    'F#-',
    'Dmaj7',
    'Dbmaj7',
    'C7#9',
    'Fmaj7',
    'Bb7',
  ];

  let doc = createEmptyScoreDocument({
    id: 'what-was-regression',
    title: 'What Was',
    artist: 'Chick Corea',
    bpm: 72,
    timeSignature: { numerator: 3, denominator: 4 },
    keySignature: { fifths: 0, mode: 'major' },
    barCount: 8,
    family: 'other',
    clef: 'treble',
    tuning: [],
  });

  // 2 cifrados por compás o mid-bar para cubrir los 16 en 8 compases:
  // Compases 0..6: 3 negras por compás (en compases pares ponemos 2 acordes: pulso 0 y pulso 2; en impares 1 acorde)
  const makeQuarterBar = (barIndex: number, c0?: string, c2?: string): ScoreBeat[] =>
    [0, 1, 2].map((i) => ({
      id: `ww-b${barIndex}-bt${i}`,
      duration: 4 as const,
      dots: 0 as const,
      isRest: false,
      ...(i === 0 && c0 ? { chordSymbol: c0 } : {}),
      ...(i === 2 && c2 ? { chordSymbol: c2 } : {}),
      notes: [
        {
          id: `ww-b${barIndex}-bt${i}-n1`,
          stringIndex: 0,
          fret: 0,
          midi: 69 + ((barIndex + i) % 5),
          spelledAccidental: 0 as const,
          tieDestination: i === 0 && barIndex === 2,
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
        },
      ],
    }));

  const customBars = doc.tracks[0]!.bars.map((b, bi) => {
    const cStart = chords[bi * 2];
    const cMid = chords[bi * 2 + 1];
    return {
      id: b.id,
      voices: [{ id: b.voices[0]!.id, beats: makeQuarterBar(bi, cStart, cMid) }],
    };
  });
  doc = { ...doc, tracks: [{ ...doc.tracks[0]!, bars: customBars }] };

  // Compás 3: Cuatrillo 4:3 de negras en 3/4 (4 * 720 = 2880 ticks exactos) sobre Bmaj7/Eb7
  doc = createInsertTupletGroupCommand(
    { trackIndex: 0, barIndex: 3, voiceIndex: 0, beatIndex: 0, stringIndex: 0 },
    4,
    { enter: 4, in: 3 }
  ).execute({
    ...doc,
    tracks: [
      {
        ...doc.tracks[0]!,
        bars: doc.tracks[0]!.bars.map((bar, i) =>
          i === 3
            ? {
                ...bar,
                voices: [
                  {
                    id: bar.voices[0]!.id,
                    beats: [{ ...bar.voices[0]!.beats[0]!, isRest: true, notes: [], chordSymbol: 'Bmaj7' }],
                  },
                ],
              }
            : bar
        ),
      },
    ],
  });
  // Poner notas en los 4 pulsos del cuatrillo del compás 3
  for (let i = 0; i < 4; i++) {
    doc = createSetStaffNoteCommand(
      { trackIndex: 0, barIndex: 3, voiceIndex: 0, beatIndex: i, stringIndex: 0 },
      { midi: 66 + i, mode: 'replace' }
    ).execute(doc);
  }
  doc = createUpdateBeatPropsCommand(
    { trackIndex: 0, barIndex: 3, voiceIndex: 0, beatIndex: 0, stringIndex: 0 },
    { chordSymbol: 'Bmaj7' }
  ).execute(doc);

  // Compás 5: Dosillo 2:3 de blancas? (en 3/4: 2 * 1920 * 3 / 2? No, 2 blancas en el tiempo de 3 negras = 2 * (1920 * 3/2?))
  // Nota: un dosillo 2:3 reduce/amplía respecto de 3 figuras: 2 blancas * (3/2)? No: 2 * 1920 * 3/2 = 5760; 2 negras * 3/2 = 2880 exacto!
  doc = createInsertTupletGroupCommand(
    { trackIndex: 0, barIndex: 5, voiceIndex: 0, beatIndex: 0, stringIndex: 0 },
    4,
    { enter: 2, in: 3 }
  ).execute({
    ...doc,
    tracks: [
      {
        ...doc.tracks[0]!,
        bars: doc.tracks[0]!.bars.map((bar, i) =>
          i === 5
            ? {
                ...bar,
                voices: [
                  {
                    id: bar.voices[0]!.id,
                    beats: [{ ...bar.voices[0]!.beats[0]!, isRest: true, notes: [] }],
                  },
                ],
              }
            : bar
        ),
      },
    ],
  });
  for (let i = 0; i < 2; i++) {
    doc = createSetStaffNoteCommand(
      { trackIndex: 0, barIndex: 5, voiceIndex: 0, beatIndex: i, stringIndex: 0 },
      { midi: 70 + i, mode: 'replace' }
    ).execute(doc);
  }
  doc = createUpdateBeatPropsCommand(
    { trackIndex: 0, barIndex: 5, voiceIndex: 0, beatIndex: 0, stringIndex: 0 },
    { chordSymbol: 'Abmaj7' }
  ).execute(doc);

  // Doble barra en compás 4 y calderón final en compás 7
  doc = createUpdateMasterBarCommand(4, { isDoubleBar: true }).execute(doc);
  doc = createUpdateMasterBarCommand(7, { isDoubleBar: true, fermata: true }).execute(doc);
  return doc;
}

describe('Lead Sheet & No-Regresión Integral (Spec 047)', () => {
  it('soporta íntegramente un lead sheet real estilo Real Book (What Was): 16 cifrados jazz, 4:3, 2:3, doble barra, calderón y acompañamiento', () => {
    const doc = buildWhatWasExcerpt();
    const validation = validateScoreDocument(doc);
    expect(validation.valid).toBe(true);

    // 1. Puente alphaTab y ocultar diagramas vacíos en pista sin cuerdas
    const ab = documentToAlphaTabScore(doc);
    expect(ab.artist).toBe('Chick Corea');
    expect(ab.masterBars[4]!.isDoubleBar).toBe(true);
    expect(ab.masterBars[7]!.fermata?.size).toBe(1);
    const bar0ChordId = ab.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[0]!.chordId;
    expect(bar0ChordId).toBe('Amaj7(#11)');
    expect(ab.tracks[0]!.staves[0]!.chords?.get('Amaj7(#11)')?.showDiagram).toBe(false);
    expect(ab.tracks[0]!.staves[0]!.chords?.get('Amaj7(#11)')?.showName).toBe(true);

    // 2. Round-trip .gp preserva autor, doble barra, calderón, cuatrillo 4:3 y cifrados
    const gpBytes = exportGpBytes(doc);
    const reGp = parseScoreBytes(gpBytes, 'what-was.gp');
    expect(reGp.artist).toBe('Chick Corea');
    expect(reGp.masterBars[4]!.isDoubleBar).toBe(true);
    expect(reGp.masterBars[7]!.fermata).toBe(true);
    expect(reGp.tracks[0]!.bars[3]!.voices[0]!.beats[0]!.tuplet).toEqual({ enter: 4, in: 3 });

    // 3. Exportación MusicXML con <degree>, <bass>, <fermata/>, doble barra y <actual-notes>4</actual-notes>
    const xml = exportMusicXmlString(doc);
    expect(xml).toContain('<creator type="composer">Chick Corea</creator>');
    expect(xml).toContain('<bar-style>light-light</bar-style>');
    expect(xml).toContain('<fermata type="upright"/>');
    expect(xml).toContain('<actual-notes>4</actual-notes><normal-notes>3</normal-notes>');
    expect(xml).toContain('<actual-notes>2</actual-notes><normal-notes>3</normal-notes>');
    expect(xml).toContain('<kind text="maj7">major-seventh</kind>');
    expect(xml).toContain('<degree-value>11</degree-value>');
    expect(xml).toContain('<bass-step>F</bass-step>');

    // Re-importación en alphaTab no duplica alteraciones ni pierde el calderón
    const reXml = alphaTab.importer.ScoreLoader.loadScoreFromBytes(
      new TextEncoder().encode(xml),
      new alphaTab.Settings()
    );
    expect(reXml.masterBars[7]!.fermata?.size).toBe(1);
    const beat0XmlChord = reXml.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[0]!.chord?.name;
    expect(beat0XmlChord).toBe('Amaj7♯11');

    // 4. Acompañamiento efímero sobre toda la obra sin mutar doc
    const snapshot = structuredClone(doc);
    const withBacking = withPreviewChordBacking(doc, 0);
    expect(doc).toEqual(snapshot);
    expect(validateScoreDocument(withBacking).valid).toBe(true);
    const abBacking = documentToAlphaTabScore(withBacking);
    expect(abBacking.tracks).toHaveLength(2);
  });

  it('guardia de no-regresión: <harmony> conserva idénticos los cifrados simples sin añadir <degree> espurios', () => {
    for (const simple of ['C', 'Am', 'G7', 'Dm7', 'Fmaj7', 'Bm7b5', 'C/G', 'Em', 'Asus4']) {
      const xml = buildHarmonyXml(simple);
      expect(xml, simple).not.toBeNull();
      expect(xml!, simple).not.toContain('<degree>');
    }
    const altered = buildHarmonyXml('Eb7b9')!;
    expect(altered).toContain('<kind text="7">dominant</kind>');
    expect(altered).toContain('<degree-value>9</degree-value>');
    expect(altered).toContain('<degree-alter>-1</degree-alter>');

    // MusicXML 4.0 mide la 7.ª agregada contra la menor: la de C7sus4 no lleva alteración (auditoría X7).
    for (const [symbol, alter] of [['C7sus4', 0], ['C9sus4', 0], ['C7sus2', 0]] as const) {
      expect(buildHarmonyXml(symbol)!.replace(/\s+/g, ''), symbol).toContain(
        `<degree-value>7</degree-value><degree-alter>${alter}</degree-alter><degree-type>add</degree-type>`
      );
    }
    expect(buildHarmonyXml('CM7')).toContain('>major-seventh</kind>');

    // Barrido explícito sobre los 16 cifrados completos de What Was en voicing y MusicXML round-trip
    const all16Chords = [
      'Amaj7(#11)',
      'G#-',
      'Bmaj7',
      'Eb7',
      'Emaj7',
      'Bb7/F',
      'Bb7b9',
      'Eb7b9',
      'Abmaj7',
      'G7#5',
      'F#-',
      'Dmaj7',
      'Dbmaj7',
      'C7#9',
      'Fmaj7',
      'Bb7',
    ];
    for (const sym of all16Chords) {
      expect(voiceChordSymbolToMidis(sym), sym).not.toBeNull();
      const harmXml = buildHarmonyXml(sym);
      expect(harmXml, sym).not.toBeNull();
      const singleXml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Lead</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>960</divisions><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
    ${harmXml!}
    <note><pitch><step>C</step><octave>5</octave></pitch><duration>2880</duration><voice>1</voice><type>half</type><dot/></note>
  </measure></part>
</score-partwise>`;
      const parsedBack = alphaTab.importer.ScoreLoader.loadScoreFromBytes(
        new TextEncoder().encode(singleXml),
        new alphaTab.Settings()
      );
      const importedName = parsedBack.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[0]!.chord?.name;
      expect(importedName, sym).toBeTruthy();
      expect(importedName!, sym).not.toMatch(/♯11♯11|♭9♭9|♯5♯5|♯9♯9/);
    }
  });

  it('guardia de no-regresión: los 26 ejemplos de fábrica siguen siendo válidos y exportables', () => {
    const examples = getFactoryExamples();
    expect(examples.length).toBe(26);
    for (const ex of examples) {
      expect(validateScoreDocument(ex).valid, ex.id).toBe(true);
      const ab = documentToAlphaTabScore(ex);
      expect(ab.tracks.length, ex.id).toBeGreaterThanOrEqual(1);
      const xml = exportMusicXmlString(ex);
      expect(xml, ex.id).toContain('</score-partwise>');
      const gp = exportGpBytes(ex);
      expect(gp.length, ex.id).toBeGreaterThan(100);
    }
  });
});
