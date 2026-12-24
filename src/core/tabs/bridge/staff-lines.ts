// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Reparte en voces los pentagramas de una pista de alphaTab.
 *
 * El modelo de la app guarda un solo pentagrama lógico por pista, también para el piano. Si las dos
 * manos llevan el mismo ritmo (así las exporta la app) se juntan en una voz; si no, cada mano queda
 * en la suya: juntarlas por posición corría o perdía notas (auditoría X8).
 */
import type * as alphaTab from '@coderline/alphatab';

type Beat = alphaTab.model.Beat;
type Staff = alphaTab.model.Staff;
type Voice = alphaTab.model.Voice;

/** Un pulso de la voz resultante: la figura, y los pulsos del archivo que suenan en él. */
export interface LineBeat {
  readonly rhythm: Beat;
  readonly sources: readonly { readonly beat: Beat; readonly staff: Staff }[];
}
export type RhythmLine = readonly LineBeat[];

const MAX_VOICES_PER_STAFF = 2;
/** Tope de voces de Guitar Pro por pentagrama. */
const MAX_LINES = 4;

function hasNotes(voice: Voice | undefined): voice is Voice {
  return Boolean(voice?.beats.some((b) => b.notes.length > 0));
}

function sameRhythm(a: Voice, b: Voice): boolean {
  return (
    a.beats.length === b.beats.length &&
    a.beats.every((x, i) => {
      const y = b.beats[i]!;
      return (
        x.duration === y.duration &&
        x.dots === y.dots &&
        x.tupletNumerator === y.tupletNumerator &&
        x.tupletDenominator === y.tupletDenominator &&
        x.graceType === y.graceType
      );
    })
  );
}

function lineOf(voice: Voice, staff: Staff): RhythmLine {
  return voice.beats.map((beat) => ({ rhythm: beat, sources: [{ beat, staff }] }));
}

/** Voces de un compás de un solo pentagrama: la primera siempre, y otra más si tiene algo escrito. */
function singleStaffLines(staff: Staff, barIndex: number): RhythmLine[] {
  return staff.bars[barIndex]!.voices.filter((v, i) => i === 0 || !v.isEmpty)
    .slice(0, MAX_VOICES_PER_STAFF)
    .map((voice) => lineOf(voice, staff));
}

/** Líneas de cada compás de la pista, en el orden de las voces de la app. */
export function collectRhythmLines(staves: readonly Staff[]): RhythmLine[][] {
  const primary = staves[0];
  if (!primary) return [];
  const barIndices = primary.bars.map((_, i) => i);
  if (staves.length === 1) return barIndices.map((i) => singleStaffLines(primary, i));

  const voiceAt = (staff: Staff, bar: number, v: number) => staff.bars[bar]?.voices[v];
  const slots = staves
    .flatMap((staff, s) => {
      const count = Math.max(0, ...staff.bars.map((b) => b.voices.length));
      return Array.from({ length: count }, (_, v) => ({ staff, s, v }))
        .filter(({ v }) => barIndices.some((bar) => hasNotes(voiceAt(staff, bar, v))))
        .slice(0, MAX_VOICES_PER_STAFF);
    })
    .sort((a, b) => a.v - b.v || a.s - b.s);
  if (slots.length === 0) return barIndices.map((i) => singleStaffLines(primary, i));

  // La decisión vale para toda la pista: así una nota ligada sigue en la misma voz al otro compás.
  const voiceNumbers = [...new Set(slots.map((slot) => slot.v))];
  const togetherAt = (bar: number, v: number) => {
    const sounding = slots
      .filter((slot) => slot.v === v)
      .map(({ staff }) => ({ staff, voice: voiceAt(staff, bar, v) }))
      .filter((x): x is { staff: Staff; voice: Voice } => hasNotes(x.voice));
    return { sounding, same: sounding.every((x) => sameRhythm(x.voice, sounding[0]!.voice)) };
  };
  const together = barIndices.every((bar) => voiceNumbers.every((v) => togetherAt(bar, v).same));
  const groups = (together ? voiceNumbers.map((v) => slots.filter((slot) => slot.v === v)) : slots.map((slot) => [slot]))
    .slice(0, MAX_LINES);

  return barIndices.map((bar) => {
    const lines = groups.map((group): RhythmLine | null => {
      const sounding = group
        .map(({ staff, v }) => ({ staff, voice: voiceAt(staff, bar, v) }))
        .filter((x): x is { staff: Staff; voice: Voice } => hasNotes(x.voice));
      const lead = sounding[0];
      if (!lead) return null;
      // El primer pentagrama lleva la letra y los cifrados, aunque en este compás solo tenga silencios.
      const written = voiceAt(primary, bar, group[0]!.v);
      const extra =
        written && !hasNotes(written) && sameRhythm(written, lead.voice)
          ? [{ staff: primary, voice: written }]
          : [];
      const all = [...extra, ...sounding];
      return lead.voice.beats.map((rhythm, i) => ({
        rhythm,
        sources: all.map(({ staff, voice }) => ({ beat: voice.beats[i]!, staff })),
      }));
    });
    while (lines.length > 1 && lines.at(-1) === null) lines.pop();
    const reference = lines.find((line) => line !== null);
    if (!reference) return singleStaffLines(primary, bar);
    // Una voz en silencio delante de otra que suena se completa con silencios del mismo largo.
    return lines.map((line) => line ?? reference.map(({ rhythm }) => ({ rhythm, sources: [] })));
  });
}
