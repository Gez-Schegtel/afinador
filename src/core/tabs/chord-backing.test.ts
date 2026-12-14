// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { createUpdateBeatPropsCommand } from './commands';
import {
  PREVIEW_CHORD_BACKING_TRACK_ID,
  buildChordBackingTrack,
  voiceChordSymbolToMidis,
  withPreviewChordBacking,
} from './chord-backing';
import { createEmptyScoreDocument, validateScoreDocument, type ScoreBeat } from './model';

function setQuarterBeatsBar(
  doc: ReturnType<typeof createEmptyScoreDocument>,
  barIndex: number,
  chords: readonly (string | undefined)[]
) {
  const bar = doc.tracks[0]!.bars[barIndex]!;
  const mb = doc.masterBars[barIndex]!;
  const beatCount = mb.timeSignature.numerator;
  const beats: ScoreBeat[] = Array.from({ length: beatCount }, (_, idx) => ({
    id: `b${barIndex}-bt${idx}`,
    duration: mb.timeSignature.denominator === 8 ? 8 : 4,
    dots: 0,
    isRest: false,
    chordSymbol: chords[idx],
    notes: [
      {
        id: `b${barIndex}-bt${idx}-n1`,
        stringIndex: 0,
        fret: 0,
        midi: 69,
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
  }));
  const bars = doc.tracks[0]!.bars.map((b, i) =>
    i === barIndex ? { ...b, voices: [{ id: bar.voices[0]!.id, beats }] } : b
  );
  return {
    ...doc,
    tracks: [{ ...doc.tracks[0]!, bars }],
  };
}

describe('chord-backing (Spec 047): acompañamiento efímero desde cifrados', () => {
  it('voicing soporta acordes jazz alterados y bajos invertidos en rango grave', () => {
    const slash = voiceChordSymbolToMidis('Bb7/F');
    expect(slash).not.toBeNull();
    // Bajo en F2 = 41
    expect(slash![0]!.midi).toBe(41);

    for (const sym of ['Amaj7(#11)', 'G#-', 'Eb7b9', 'G7#5', 'C7#9', 'C7(b9,b13)']) {
      const voiced = voiceChordSymbolToMidis(sym);
      expect(voiced, sym).not.toBeNull();
      expect(voiced!.length).toBeGreaterThanOrEqual(4);
      expect(voiced![0]!.midi).toBeLessThanOrEqual(47);
      expect(voiced![voiced!.length - 1]!.midi).toBeLessThanOrEqual(76);
    }
    expect(voiceChordSymbolToMidis('no-es-acorde')).toBeNull();
  });

  it('devuelve null sin cifrados y mantiene invariante al documento cuando no aplica', () => {
    const empty = createEmptyScoreDocument({ title: 'Sin cifrados', tuning: [], clef: 'treble', family: 'other' });
    expect(buildChordBackingTrack(empty, 0)).toBeNull();
    expect(withPreviewChordBacking(empty, 0)).toBe(empty);
  });

  it('cubre compases en 3/4 con silencios iniciales, cambios mid-bar, arrastre entre compases y tresillos exactos en PPQ=960', () => {
    let doc = createEmptyScoreDocument({
      title: 'Lead 3/4',
      barCount: 4,
      timeSignature: { numerator: 3, denominator: 4 },
      tuning: [],
      clef: 'treble',
      family: 'other',
    });
    // Compás 0: sin acorde todavía -> debe rellenar silencios exactos en compás 0
    doc = setQuarterBeatsBar(doc, 0, [undefined, undefined, undefined]);
    // Compás 1: Amaj7(#11) en pulso 0 (arrastra al compás 2 completo)
    doc = setQuarterBeatsBar(doc, 1, ['Amaj7(#11)', undefined, undefined]);
    doc = setQuarterBeatsBar(doc, 2, [undefined, undefined, undefined]);
    // Compás 3: cambio mid-bar Emaj7 (pulso 0..1 = blanca) + Dmaj7 (pulso 2 = negra)
    doc = setQuarterBeatsBar(doc, 3, ['Emaj7', undefined, 'Dmaj7']);

    const snapshot = structuredClone(doc);
    const preview = withPreviewChordBacking(doc, 0);

    // Nunca muta el documento original
    expect(doc).toEqual(snapshot);
    expect(doc.tracks).toHaveLength(1);
    expect(preview.tracks).toHaveLength(2);
    expect(preview.tracks[1]!.id).toBe(PREVIEW_CHORD_BACKING_TRACK_ID);

    // Métrica exacta en PPQ = 960
    const validation = validateScoreDocument(preview);
    expect(validation.valid).toBe(true);

    const backingBars = preview.tracks[1]!.bars;
    expect(backingBars[0]!.voices[0]!.beats.every((b) => b.isRest)).toBe(true);
    expect(backingBars[1]!.voices[0]!.beats.some((b) => !b.isRest)).toBe(true);
    // Compás 2 hereda Amaj7(#11) desde tick 0 sin tener cifrado propio
    expect(backingBars[2]!.voices[0]!.beats[0]!.isRest).toBe(false);
    // Compás 3 tiene 2 acordes: Emaj7 (duración 2) y Dmaj7 (duración 4)
    const bar3Beats = backingBars[3]!.voices[0]!.beats;
    expect(bar3Beats.filter((b) => !b.isRest)).toHaveLength(2);
    expect(bar3Beats[0]!.notes[0]!.midi).not.toBe(bar3Beats[1]!.notes[0]!.midi);

    // Prueba de compás con cambio de cifrado en medio de un tresillo de corcheas
    let tupDoc = createEmptyScoreDocument({ barCount: 1, tuning: [], clef: 'treble', family: 'other' });
    tupDoc = createUpdateBeatPropsCommand(
      { trackIndex: 0, barIndex: 0, voiceIndex: 0, beatIndex: 0, stringIndex: 0 },
      { chordSymbol: 'C' }
    ).execute(tupDoc);
    const withTuplet = {
      ...tupDoc,
      tracks: [
        {
          ...tupDoc.tracks[0]!,
          bars: [
            {
              id: 'b0',
              voices: [
                {
                  id: 'v0',
                  beats: [
                    { ...tupDoc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!, duration: 8 as const, dots: 0 as const, tuplet: { enter: 3, in: 2 }, chordSymbol: 'C' },
                    { ...tupDoc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!, id: 't2', duration: 8 as const, dots: 0 as const, tuplet: { enter: 3, in: 2 }, chordSymbol: 'G7' },
                    { ...tupDoc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!, id: 't3', duration: 8 as const, dots: 0 as const, tuplet: { enter: 3, in: 2 } },
                    { ...tupDoc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!, id: 'q2', duration: 4 as const, dots: 0 as const, isRest: true, notes: [] },
                    { ...tupDoc.tracks[0]!.bars[0]!.voices[0]!.beats[0]!, id: 'q3', duration: 2 as const, dots: 0 as const, isRest: true, notes: [] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const previewTup = withPreviewChordBacking(withTuplet, 0);
    expect(validateScoreDocument(previewTup).valid).toBe(true);
  });
});
