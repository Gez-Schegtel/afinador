// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Síntesis efímera de pista de acompañamiento desde cifrados de acordes (`ScoreBeat.chordSymbol`)
 * exclusivamente para preescucha del Editor (Spec 047). Núcleo 100 % puro, nunca muta `ScoreDocument`.
 */

import { parseChordSymbol } from '../music/capo';
import { safeSpellChord } from '../music/chord-parser';
import { mod12, pitchClassOf, type Accidental } from '../music/spelling';
import {
  scoreBeatTicks,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
  type ScoreTrack,
} from './model';
import { computeCompletionRests } from './rest-completion';
import {
  ZERO_TICKS,
  addTicks,
  barCapacityTicks,
  rational,
  ticksToNumberFloor,
} from './rhythm';

export const PREVIEW_CHORD_BACKING_TRACK_ID = '__preview-chord-backing__';

export interface VoicedChordNote {
  readonly midi: number;
  readonly accidental: Accidental;
}

/**
 * Convierte un cifrado textual (incluidos acordes jazz alterados y bajos invertidos) en un voicing
 * cómodo de teclado para acompañamiento (`C2–E5`). Devuelve `null` si el cifrado no es interpretable.
 */
export function voiceChordSymbolToMidis(symbol: string): VoicedChordNote[] | null {
  const parsed = parseChordSymbol(symbol);
  if (!parsed?.quality) return null;

  const bassPitch = parsed.bass ?? parsed.root;
  const bassMidi = 36 + pitchClassOf(bassPitch); // C2..B2
  const rootPc = pitchClassOf(parsed.root);
  const spelled = safeSpellChord(parsed.root, parsed.quality);

  const byMidi = new Map<number, Accidental>();
  byMidi.set(bassMidi, bassPitch.accidental);

  parsed.quality.intervals.forEach((iv, idx) => {
    const pitch = spelled[idx];
    const acc: Accidental = pitch?.accidental ?? 0;
    const rawOffset = pitch
      ? mod12(pitchClassOf(pitch) - rootPc) + (iv.semitones >= 12 ? 12 : 0)
      : iv.semitones;
    let midi = 48 + rootPc + rawOffset;
    while (midi > 76) midi -= 12;
    while (midi <= bassMidi) midi += 12;
    if (!byMidi.has(midi)) {
      byMidi.set(midi, acc);
    }
  });

  return [...byMidi.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([midi, accidental]) => ({ midi, accidental }));
}

function makeChordNotes(
  beatId: string,
  voiced: readonly VoicedChordNote[],
  tieDestination: boolean
): ScoreNote[] {
  return voiced.map((vn, ni) => ({
    id: `${beatId}-n${ni + 1}`,
    stringIndex: 0,
    fret: 0,
    midi: vn.midi,
    spelledAccidental: vn.accidental,
    tieDestination,
    hammerOrPull: false,
    bendPoints: [],
    vibrato: 'none',
    palmMute: false,
    letRing: true,
    deadNote: false,
    ghostNote: false,
    leftHandTapped: false,
    slap: false,
    pop: false,
    staccato: false,
    accent: 'none',
  }));
}

function buildRestSegmentBeats(ticks: number, idPrefix: string): ScoreBeat[] {
  if (ticks <= 0) return [];
  return computeCompletionRests(rational(ticks, 1), idPrefix);
}

function buildChordSegmentBeats(
  ticks: number,
  voiced: readonly VoicedChordNote[],
  idPrefix: string
): ScoreBeat[] {
  if (ticks <= 0) return [];
  const templates = computeCompletionRests(rational(ticks, 1), idPrefix);
  return templates.map((tpl, idx) => {
    const beatId = `${idPrefix}-c${idx + 1}`;
    return {
      id: beatId,
      duration: tpl.duration,
      dots: tpl.dots,
      isRest: false,
      dynamic: 'mp',
      letRing: true,
      notes: makeChordNotes(beatId, voiced, idx > 0),
    };
  });
}

function snapTickOffset(rawTick: number, barCap: number): number {
  const maxStart = Math.max(0, barCap - 60);
  const snapped = Math.round(rawTick / 60) * 60;
  return Math.max(0, Math.min(maxStart, snapped));
}

/**
 * Construye una pista de piano efímera alineada compás por compás a `PPQ = 960` a partir de
 * los `beat.chordSymbol` de `sourceTrackIndex`. Devuelve `null` si no hay cifrados válidos.
 */
export function buildChordBackingTrack(
  doc: ScoreDocument,
  sourceTrackIndex: number
): ScoreTrack | null {
  const sourceTrack = doc.tracks[sourceTrackIndex] ?? doc.tracks[0];
  if (!sourceTrack || doc.masterBars.length === 0) return null;

  const hasValidChord = sourceTrack.bars.some((bar) =>
    (bar.voices[0]?.beats ?? []).some(
      (beat) => Boolean(beat.chordSymbol?.trim()) && voiceChordSymbolToMidis(beat.chordSymbol!) !== null
    )
  );
  if (!hasValidChord) return null;

  let carriedVoiced: VoicedChordNote[] | null = null;

  const bars: ScoreBar[] = doc.masterBars.map((mb, bi) => {
    const barId = `backing-b-${bi + 1}`;
    const barCap = ticksToNumberFloor(
      barCapacityTicks(mb.timeSignature.numerator, mb.timeSignature.denominator)
    );
    const srcBeats = sourceTrack.bars[bi]?.voices[0]?.beats ?? [];
    const barInitialVoiced = carriedVoiced;

    interface ChordEvent {
      readonly startTick: number;
      readonly voiced: VoicedChordNote[];
    }

    const events: ChordEvent[] = [];
    let cursorTicks = ZERO_TICKS;

    for (const beat of srcBeats) {
      const sym = beat.chordSymbol?.trim();
      if (sym) {
        const voiced = voiceChordSymbolToMidis(sym);
        if (voiced) {
          const snapped = snapTickOffset(ticksToNumberFloor(cursorTicks), barCap);
          const prevEvent = events[events.length - 1];
          if (prevEvent && snapped <= prevEvent.startTick) {
            if (ticksToNumberFloor(cursorTicks) === 0 || snapped === 0) {
              events[events.length - 1] = { startTick: prevEvent.startTick, voiced };
            } else if (prevEvent.startTick + 60 <= barCap - 60) {
              events.push({ startTick: prevEvent.startTick + 60, voiced });
            }
          } else {
            events.push({ startTick: snapped, voiced });
          }
          carriedVoiced = voiced;
        }
      }
      cursorTicks = addTicks(cursorTicks, scoreBeatTicks(beat));
    }

    if ((events.length === 0 || events[0]!.startTick > 0) && barInitialVoiced) {
      events.unshift({ startTick: 0, voiced: barInitialVoiced });
    }

    const outBeats: ScoreBeat[] = [];
    if (events.length === 0) {
      outBeats.push(...buildRestSegmentBeats(barCap, `${barId}-r0`));
    } else {
      if (events[0]!.startTick > 0) {
        outBeats.push(...buildRestSegmentBeats(events[0]!.startTick, `${barId}-r0`));
      }
      events.forEach((ev, ei) => {
        const segEnd = ei + 1 < events.length ? events[ei + 1]!.startTick : barCap;
        const segLen = Math.max(0, segEnd - ev.startTick);
        outBeats.push(...buildChordSegmentBeats(segLen, ev.voiced, `${barId}-seg${ei + 1}`));
      });
    }

    return {
      id: barId,
      voices: [{ id: `${barId}-v1`, beats: outBeats }],
    };
  });

  return {
    id: PREVIEW_CHORD_BACKING_TRACK_ID,
    name: 'Acompañamiento de acordes',
    shortName: 'Acord',
    family: 'keyboard',
    clef: 'grand',
    midiProgram: 0,
    isPercussion: false,
    tuning: [],
    capo: 0,
    mix: { volume: 0.55, pan: 0, mute: false, solo: false },
    bars,
  };
}

/**
 * Devuelve un `ScoreDocument` efímero con pista de acompañamiento añadida al final solo cuando
 * `sourceTrackIndex` tiene al menos un cifrado válido; nunca muta el documento original.
 */
export function withPreviewChordBacking(
  doc: ScoreDocument,
  sourceTrackIndex: number
): ScoreDocument {
  const backing = buildChordBackingTrack(doc, sourceTrackIndex);
  if (!backing) return doc;
  return {
    ...doc,
    tracks: [...doc.tracks, backing],
  };
}
