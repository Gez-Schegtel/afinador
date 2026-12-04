// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Exportador puro a MIDI Estándar SMF Tipo 1 (`.mid`) en `PPQ = 960` fiel a la partitura:
 * repeticiones y casillas (hasta 8 pasadas), fusión de ligaduras, swing (`tripletFeel`),
 * RPN 0 (±12 st), velocidades expresivas y volumen/paneo CC7/CC10 (Specs 014 y 021).
 */

import { strToU8 } from 'fflate';
import { formatEndurendTuningText } from '../bridge/midi-fretting';
import {
  scoreBeatTicks,
  type DynamicLevel,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
  type TripletFeel,
} from '../model';
import { MAX_REPEAT_PASSES, playbackOrder } from '../practice-state';
import { barCapacityTicks, PPQ, ticksToNumberFloor } from '../rhythm';

const PITCH_BEND_RANGE_ST = 12;

const DYNAMIC_VELOCITY: Readonly<Record<DynamicLevel, number>> = {
  ppp: 30,
  pp: 42,
  p: 55,
  mp: 68,
  mf: 80,
  f: 95,
  ff: 108,
  fff: 120,
};

interface MidiEvent {
  readonly tick: number;
  readonly priority: number;
  readonly bytes: readonly number[];
}

interface PendingTie {
  endTick: number;
  readonly channel: number;
  readonly pitch: number;
  hasBend: boolean;
}

function writeUint32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function writeUint16(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function writeVarLen(value: number): number[] {
  let v = Math.max(0, Math.trunc(value));
  const buf = [v & 0x7f];
  while ((v >>>= 7) > 0) {
    buf.push((v & 0x7f) | 0x80);
  }
  return buf.reverse();
}

function encodeTrackChunk(events: readonly MidiEvent[]): number[] {
  const sorted = [...events].sort((a, b) =>
    a.tick !== b.tick ? a.tick - b.tick : a.priority - b.priority
  );
  const data: number[] = [];
  let prevTick = 0;
  for (const ev of sorted) {
    const delta = Math.max(0, ev.tick - prevTick);
    data.push(...writeVarLen(delta), ...ev.bytes);
    prevTick = ev.tick;
  }
  data.push(0x00, 0xff, 0x2f, 0x00);
  return [0x4d, 0x54, 0x72, 0x6b, ...writeUint32(data.length), ...data];
}

function denominatorPower(den: number): number {
  let p = 0;
  let d = den;
  while (d > 1) {
    d >>= 1;
    p++;
  }
  return p;
}

function clampByte(v: number, min = 0, max = 127): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function swingPairDurations(
  feel: TripletFeel | undefined,
  interval: number
): { readonly first: number; readonly second: number } | null {
  switch (feel) {
    case 'triplet-8th':
      return interval === PPQ / 2 ? { first: (PPQ * 2) / 3, second: PPQ / 3 } : null; // 640 / 320
    case 'triplet-16th':
      return interval === PPQ / 4 ? { first: PPQ / 3, second: PPQ / 6 } : null; // 320 / 160
    case 'dotted-8th':
      return interval === PPQ / 2 ? { first: (PPQ * 3) / 4, second: PPQ / 4 } : null; // 720 / 240
    case 'dotted-16th':
      return interval === PPQ / 4 ? { first: (PPQ * 3) / 8, second: PPQ / 8 } : null; // 360 / 120
    case 'scottish-8th':
      return interval === PPQ / 2 ? { first: PPQ / 4, second: (PPQ * 3) / 4 } : null; // 240 / 720
    case 'scottish-16th':
      return interval === PPQ / 4 ? { first: PPQ / 8, second: (PPQ * 3) / 8 } : null; // 120 / 360
    default:
      return null;
  }
}

interface PositionedBeat {
  readonly beat: ScoreBeat;
  readonly startTick: number;
  readonly dur: number;
}

/**
 * Calcula los offsets y duraciones reales dentro del compás aplicando `tripletFeel` cuando
 * dos corcheas (o semicorcheas) rectas consecutivas caen en tiempo fuerte, igual que alphaTab.
 */
function layoutVoiceBeatsWithSwing(
  beats: readonly ScoreBeat[],
  feel: TripletFeel | undefined
): PositionedBeat[] {
  const nominal: { beat: ScoreBeat; start: number; dur: number }[] = [];
  let cursor = 0;
  for (const beat of beats) {
    const dur = Math.max(1, ticksToNumberFloor(scoreBeatTicks(beat)));
    nominal.push({ beat, start: cursor, dur });
    cursor += dur;
  }

  const interval =
    feel === 'triplet-16th' || feel === 'dotted-16th' || feel === 'scottish-16th'
      ? PPQ / 4
      : feel && feel !== 'none'
        ? PPQ / 2
        : 0;
  const pairDurs = interval > 0 ? swingPairDurations(feel, interval) : null;
  if (!pairDurs) {
    return nominal.map((b) => ({ beat: b.beat, startTick: b.start, dur: b.dur }));
  }

  const pairSlot = interval * 2;
  const result: PositionedBeat[] = [];
  for (let i = 0; i < nominal.length; i++) {
    const cur = nominal[i]!;
    const next = nominal[i + 1];
    if (
      next &&
      !cur.beat.tuplet &&
      !next.beat.tuplet &&
      cur.dur === interval &&
      next.dur === interval &&
      cur.start % pairSlot === 0 &&
      next.start === cur.start + interval
    ) {
      result.push({ beat: cur.beat, startTick: cur.start, dur: pairDurs.first });
      result.push({
        beat: next.beat,
        startTick: cur.start + pairDurs.first,
        dur: pairDurs.second,
      });
      i++;
      continue;
    }
    result.push({ beat: cur.beat, startTick: cur.start, dur: cur.dur });
  }
  return result;
}

function encodePitchBend12St(valueQuarterTones: number): number[] {
  const semiOffset = valueQuarterTones / 2;
  const raw = Math.round(8192 + (semiOffset / PITCH_BEND_RANGE_ST) * 8192);
  const clamped = Math.max(0, Math.min(16383, raw));
  return [clamped & 0x7f, (clamped >>> 7) & 0x7f];
}

function computeNoteVelocity(baseDynamic: DynamicLevel, note: ScoreNote): number {
  if (note.deadNote) return 25;
  let vel = DYNAMIC_VELOCITY[baseDynamic];
  if (note.accent === 'normal' || note.accent === 'heavy') vel += 15;
  if (note.ghostNote) vel -= 40;
  return clampByte(vel, 1, 127);
}

export function exportMidiBytes(doc: ScoreDocument): Uint8Array {
  const order = playbackOrder(doc.masterBars, MAX_REPEAT_PASSES);
  const trackChunks: number[][] = [];

  // Precomputa tempo vigente al inicio de cada compás lineal para reponerlo al volver en repeticiones.
  const linearStartBpm: number[] = [];
  let runningBpm = 120;
  for (const mb of doc.masterBars) {
    const atZero = mb.tempoChanges.find((tc) => tc.tickOffset === 0);
    if (atZero) runningBpm = atZero.bpm;
    linearStartBpm.push(runningBpm);
    const lastTc = mb.tempoChanges[mb.tempoChanges.length - 1];
    if (lastTc) runningBpm = lastTc.bpm;
  }

  // Pista 0: Meta Eventos de Tempo y Cifra de Compás en orden de ejecución
  const metaEvents: MidiEvent[] = [];
  let metaBarStart = 0;
  let prevNum = -1;
  let prevDen = -1;
  let lastEmittedBpm = -1;

  for (const barIdx of order) {
    const mb = doc.masterBars[barIdx];
    if (!mb) continue;
    const { numerator, denominator } = mb.timeSignature;
    if (numerator !== prevNum || denominator !== prevDen) {
      metaEvents.push({
        tick: metaBarStart,
        priority: 0,
        bytes: [0xff, 0x58, 0x04, numerator & 0xff, denominatorPower(denominator) & 0xff, 24, 8],
      });
      prevNum = numerator;
      prevDen = denominator;
    }

    const barStartBpm = linearStartBpm[barIdx] ?? 120;
    const hasExplicitAtZero = mb.tempoChanges.some((tc) => tc.tickOffset === 0);
    if (!hasExplicitAtZero && barStartBpm !== lastEmittedBpm) {
      const mpq = Math.max(100000, Math.round(60_000_000 / Math.max(20, barStartBpm)));
      metaEvents.push({
        tick: metaBarStart,
        priority: 1,
        bytes: [0xff, 0x51, 0x03, (mpq >>> 16) & 0xff, (mpq >>> 8) & 0xff, mpq & 0xff],
      });
      lastEmittedBpm = barStartBpm;
    }

    for (const tc of mb.tempoChanges) {
      const mpq = Math.max(100000, Math.round(60_000_000 / Math.max(20, tc.bpm)));
      metaEvents.push({
        tick: metaBarStart + Math.max(0, Math.round(tc.tickOffset)),
        priority: 1,
        bytes: [0xff, 0x51, 0x03, (mpq >>> 16) & 0xff, (mpq >>> 8) & 0xff, mpq & 0xff],
      });
      lastEmittedBpm = tc.bpm;
    }

    metaBarStart += ticksToNumberFloor(barCapacityTicks(numerator, denominator));
  }
  trackChunks.push(encodeTrackChunk(metaEvents));

  // Pistas musicales y de percusión
  let nextPitchedCh = 0;
  doc.tracks.forEach((track) => {
    let ch = 9;
    if (!track.isPercussion) {
      if (nextPitchedCh === 9) nextPitchedCh++;
      ch = nextPitchedCh % 16;
      nextPitchedCh++;
    }

    const events: MidiEvent[] = [];
    const hasBends =
      !track.isPercussion &&
      track.bars.some((b) =>
        b.voices.some((v) => v.beats.some((bt) => bt.notes.some((n) => n.bendPoints.length > 0)))
      );

    // Nombre de pista (FF 03) y afinación embebida (FF 01, Spec 031) al inicio de la pista
    const trimmedName = track.name.trim();
    if (trimmedName.length > 0) {
      const nameBytes = Array.from(strToU8(trimmedName));
      events.push({
        tick: 0,
        priority: -2,
        bytes: [0xff, 0x03, ...writeVarLen(nameBytes.length), ...nameBytes],
      });
    }
    if (
      (track.family === 'guitar' || track.family === 'bass') &&
      !track.isPercussion &&
      track.tuning.length > 0
    ) {
      const tuningBytes = Array.from(strToU8(formatEndurendTuningText(track.tuning)));
      events.push({
        tick: 0,
        priority: -1,
        bytes: [0xff, 0x01, ...writeVarLen(tuningBytes.length), ...tuningBytes],
      });
    }

    // Volumen (CC7) y Paneo (CC10) + Program Change + RPN 0 (±12 st si hay bends) al inicio de la pista
    const cc7 = track.mix.mute ? 0 : clampByte(track.mix.volume * 127);
    const cc10 = clampByte(((Math.max(-1, Math.min(1, track.mix.pan)) + 1) / 2) * 127);
    events.push({ tick: 0, priority: 0, bytes: [0xb0 | ch, 7, cc7] });
    events.push({ tick: 0, priority: 1, bytes: [0xb0 | ch, 10, cc10] });

    if (!track.isPercussion) {
      events.push({ tick: 0, priority: 2, bytes: [0xc0 | ch, clampByte(track.midiProgram)] });
      if (hasBends) {
        events.push({ tick: 0, priority: 3, bytes: [0xb0 | ch, 101, 0] });
        events.push({ tick: 0, priority: 4, bytes: [0xb0 | ch, 100, 0] });
        events.push({ tick: 0, priority: 5, bytes: [0xb0 | ch, 6, PITCH_BEND_RANGE_ST] });
        events.push({ tick: 0, priority: 6, bytes: [0xb0 | ch, 38, 0] });
        events.push({ tick: 0, priority: 7, bytes: [0xb0 | ch, 101, 127] });
        events.push({ tick: 0, priority: 8, bytes: [0xb0 | ch, 100, 127] });
      }
    }

    const pendingTies = new Map<string, PendingTie>();
    const flushPendingKey = (key: string) => {
      const open = pendingTies.get(key);
      if (!open) return;
      pendingTies.delete(key);
      events.push({
        tick: open.endTick,
        priority: 10,
        bytes: [0x80 | open.channel, open.pitch, 0],
      });
      if (open.hasBend) {
        events.push({
          tick: open.endTick,
          priority: 12,
          bytes: [0xe0 | open.channel, 0x00, 0x40],
        });
      }
    };

    const emitBendsForWindow = (note: ScoreNote, startTick: number, dur: number) => {
      if (track.isPercussion || note.bendPoints.length === 0) return false;
      for (const bp of note.bendPoints) {
        const encoded = encodePitchBend12St(bp.value);
        const offsetTicks = Math.round((bp.offset / 100) * dur);
        events.push({
          tick: startTick + offsetTicks,
          priority: bp.offset === 0 ? 15 : 30,
          bytes: [0xe0 | ch, encoded[0]!, encoded[1]!],
        });
      }
      return true;
    };

    let cursorBar = 0;
    let currentDynamic: DynamicLevel = 'f';

    for (const bi of order) {
      const mb = doc.masterBars[bi];
      if (!mb) continue;
      const barCap = ticksToNumberFloor(
        barCapacityTicks(mb.timeSignature.numerator, mb.timeSignature.denominator)
      );
      const bar = track.bars[bi];
      if (bar) {
        bar.voices.forEach((voice, vi) => {
          let voiceDynamic = currentDynamic;
          const laidOut = layoutVoiceBeatsWithSwing(voice.beats, mb.tripletFeel);
          laidOut.forEach(({ beat, startTick, dur }) => {
            if (beat.dynamic) {
              voiceDynamic = beat.dynamic;
              if (vi === 0) currentDynamic = beat.dynamic;
            }
            if (beat.isRest) return;
            const beatTick = cursorBar + startTick;

            beat.notes.forEach((note) => {
              const pitch = clampByte(note.midi);
              const noteDur = note.deadNote ? Math.min(dur, PPQ / 8) : dur;
              const tieKey = `${vi}:${note.stringIndex}:${pitch}`;
              const open = pendingTies.get(tieKey);

              if (note.tieDestination && open && open.endTick === beatTick) {
                open.endTick = beatTick + noteDur;
                if (emitBendsForWindow(note, beatTick, noteDur)) {
                  open.hasBend = true;
                }
                return;
              }

              if (open) {
                flushPendingKey(tieKey);
              }

              const vel = computeNoteVelocity(voiceDynamic, note);
              const bentHere = emitBendsForWindow(note, beatTick, noteDur);
              events.push({
                tick: beatTick,
                priority: 20,
                bytes: [0x90 | ch, pitch, vel],
              });
              pendingTies.set(tieKey, {
                endTick: beatTick + noteDur,
                channel: ch,
                pitch,
                hasBend: bentHere,
              });
            });
          });
        });
      }
      cursorBar += barCap;
    }

    for (const key of Array.from(pendingTies.keys())) {
      flushPendingKey(key);
    }

    trackChunks.push(encodeTrackChunk(events));
  });

  const numTracks = trackChunks.length;
  const header = [
    0x4d,
    0x54,
    0x68,
    0x64,
    0x00,
    0x00,
    0x00,
    0x06,
    ...writeUint16(1),
    ...writeUint16(numTracks),
    ...writeUint16(PPQ),
  ];

  const totalBytes = header.length + trackChunks.reduce((acc, ch) => acc + ch.length, 0);
  const out = new Uint8Array(totalBytes);
  out.set(header, 0);
  let pos = header.length;
  for (const chunk of trackChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}
