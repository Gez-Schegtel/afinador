// SPDX-License-Identifier: GPL-3.0-or-later
/** Ida y vuelta de instrumentos y pentagramas por cada formato (auditoría X8 y X9). */
import { describe, expect, it } from 'vitest';
import { exportGpBytes, exportMidiBytes, exportMusicXmlBytes, exportMusicXmlString } from '../exporters';
import { getFactoryExamples } from '../factory-examples';
import { resolveTrackClef, scoreBeatTicks, type ScoreDocument, type ScoreTrack } from '../model';
import { ticksToNumberFloor } from '../rhythm';
import { parseScoreBytes, documentToAlphaTabScore } from '../alphatab-bridge';

type Format = readonly [name: string, encode: (doc: ScoreDocument) => Uint8Array, fileName: string];

const FORMATS: readonly Format[] = [
  ['.gp', exportGpBytes, 'a.gp'],
  ['MusicXML', exportMusicXmlBytes, 'a.musicxml'],
  ['.mid', exportMidiBytes, 'a.mid'],
];

function describeTrack(track: ScoreTrack): string {
  return `${track.family} · ${resolveTrackClef(track)} · ${track.tuning.length} cuerdas`;
}

function midisByBeat(track: ScoreTrack): string[] {
  return track.bars.flatMap((bar) =>
    bar.voices[0]!.beats.map((beat) => beat.notes.map((n) => n.midi).sort((a, b) => a - b).join('+'))
  );
}

function roundTrip(doc: ScoreDocument, format: Format): ScoreDocument {
  return parseScoreBytes(format[1](doc), format[2]);
}

describe('instrumentos y pentagramas al exportar y volver a importar', () => {
  it.each(FORMATS)('%s conserva instrumento, clave y cuerdas de los 26 ejemplos', (...format) => {
    for (const doc of getFactoryExamples()) {
      expect(roundTrip(doc, format).tracks.map(describeTrack), doc.title).toEqual(doc.tracks.map(describeTrack));
    }
  });

  it.each(FORMATS.slice(0, 2))('%s conserva las dos manos del acompañamiento', (...format) => {
    let checked = 0;
    for (const doc of getFactoryExamples()) {
      const index = doc.tracks.findIndex((t) => resolveTrackClef(t) === 'grand');
      if (index < 0) continue;
      const back = roundTrip(doc, format).tracks[index]!;
      expect(midisByBeat(back), doc.title).toEqual(midisByBeat(doc.tracks[index]!));
      checked++;
    }
    expect(checked).toBe(18);
  });

  it('el bajo con cuerdas se escribe una octava arriba de como suena, igual que la guitarra', () => {
    const doc = getFactoryExamples().find((d) => d.tracks.some((t) => t.family === 'bass'))!;
    const xml = exportMusicXmlString(doc);
    expect(xml).toContain('<clef><sign>F</sign><line>4</line><clef-octave-change>-1</clef-octave-change></clef>');
    expect(xml).toMatch(/<score-instrument id="P1-I1">[\s\S]*<midi-instrument id="P1-I1">/);
  });
});

describe('armadura en todos los pentagramas (auditoría X10)', () => {
  it('cada pista con alturas lleva la armadura del compás, también en la clave de Fa del piano', () => {
    let staves = 0;
    for (const doc of getFactoryExamples()) {
      for (const track of documentToAlphaTabScore(doc).tracks) {
        for (const staff of track.staves.filter((s) => !s.isPercussion)) {
          expect(staff.bars.map((b) => Number(b.keySignature)), `${doc.title} · ${track.name}`).toEqual(
            doc.masterBars.map((mb) => mb.keySignature.fifths)
          );
          staves++;
        }
      }
    }
    expect(staves).toBeGreaterThan(60);
  });
});

/** Piano con manos de distinto ritmo: la derecha sostiene y la izquierda camina. */
const PIANO_XML = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${[1, 2]
  .map(
    (n) => `<measure number="${n}">${
      n === 1
        ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
        : ''
    }${
      n === 1
        ? '<note><pitch><step>E</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>'
        : '<note><rest/><duration>4</duration><voice>1</voice><staff>1</staff></note>'
    }<backup><duration>4</duration></backup>${['C', 'E', 'G', 'A']
      .map(
        (step) =>
          `<note><pitch><step>${step}</step><octave>3</octave></pitch><duration>1</duration><voice>5</voice><type>quarter</type><staff>2</staff></note>`
      )
      .join('')}</measure>`
  )
  .join('')}</part></score-partwise>`;

describe('piano con un ritmo distinto en cada mano (auditoría X8)', () => {
  const onsets = (doc: ScoreDocument) =>
    doc.tracks[0]!.bars.map((bar) =>
      bar.voices
        .flatMap((voice) => {
          let tick = 0;
          return voice.beats.flatMap((beat) => {
            const at = tick;
            tick += ticksToNumberFloor(scoreBeatTicks(beat));
            return beat.notes.map((n) => `${at / 960}:${n.midi}:${(tick - at) / 960}`);
          });
        })
        .sort()
    );
  const left = ['0:48:1', '1:52:1', '2:55:1', '3:57:1'];
  const expected = [[...left, '0:76:4'].sort(), left];

  it('conserva cada nota en su tiempo y con su duración, y lo mantiene al volver a exportar', () => {
    const doc = parseScoreBytes(new TextEncoder().encode(PIANO_XML), 'piano.musicxml');
    expect(describeTrack(doc.tracks[0]!)).toBe('keyboard · grand · 0 cuerdas');
    expect(onsets(doc)).toEqual(expected);
    for (const format of FORMATS.slice(0, 2)) expect(onsets(roundTrip(doc, format)), format[0]).toEqual(expected);
  });

  it('la mano que no suena queda sin silencios repetidos', () => {
    const doc = parseScoreBytes(new TextEncoder().encode(PIANO_XML), 'piano.musicxml');
    const [treble, bass] = documentToAlphaTabScore(doc).tracks[0]!.staves;
    expect(treble!.bars[0]!.voices.map((v) => v.isEmpty)).toEqual([false, true]);
    expect(bass!.bars[0]!.voices.map((v) => v.isEmpty)).toEqual([true, false]);
  });
});

describe('guitarra con partitura y tablatura en la misma pista', () => {
  it('lee la tablatura una sola vez, sin duplicar notas', () => {
    const note = (staff: number, voice: number) =>
      ['E', 'F', 'G', 'A']
        .map(
          (step, i) =>
            `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>${voice}</voice><type>quarter</type><staff>${staff}</staff>${
              staff === 2 ? `<notations><technical><string>1</string><fret>${[0, 1, 3, 5][i]}</fret></technical></notations>` : ''
            }</note>`
        )
        .join('');
    const lines = [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]]
      .map(([step, octave], i) => `<staff-tuning line="${i + 1}"><tuning-step>${step}</tuning-step><tuning-octave>${octave}</tuning-octave></staff-tuning>`)
      .join('');
    const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Guitarra</part-name><score-instrument id="P1-I1"><instrument-name>Guitarra</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-program>26</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>TAB</sign><line>5</line></clef><staff-details number="2"><staff-lines>6</staff-lines>${lines}</staff-details></attributes>${note(1, 1)}<backup><duration>4</duration></backup>${note(2, 5)}</measure></part></score-partwise>`;
    const track = parseScoreBytes(new TextEncoder().encode(xml), 'guitarra.musicxml').tracks[0]!;
    expect(track.family).toBe('guitar');
    expect(track.tuning).toHaveLength(6);
    expect(midisByBeat(track)).toEqual(['64', '65', '67', '69']);
    expect(track.bars[0]!.voices[0]!.beats.map((b) => b.notes[0]!.fret)).toEqual([0, 1, 3, 5]);
  });
});
