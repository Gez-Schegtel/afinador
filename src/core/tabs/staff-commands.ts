// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Comandos reversibles específicos para Modo Partitura, alteraciones, enarmonía
 * e inserción rápida de tresillos/grupos irregulares (Spec 046). Núcleo 100 % puro.
 */

import {
  letterPitchClass,
  pitchNameFromAccidental,
  spelledToMidi,
  type Accidental,
} from '../music/spelling';
import { assignFrets } from './bridge/midi-fretting';
import {
  ensureVoice,
  makeTrackSliceCommand,
  uid,
  type CursorPosition,
  type ScoreCommand,
} from './command-core';
import { type ScoreBeat, type ScoreNote, type ScoreTrack } from './model';
import type { BaseDuration, TupletRatio } from './rhythm';
import {
  diatonicStepToLetterOctave,
  diatonicStepToMidi,
  spellNoteForKeySignature,
  spelledToDiatonicStep,
} from './staff-notation';
import { keySignatureAccidental } from '../music/key-signature';

export function makeDefaultScoreNote(
  id: string,
  stringIndex: number,
  fret: number,
  midi: number,
  spelledAccidental?: Accidental
): ScoreNote {
  return {
    id,
    stringIndex,
    fret,
    midi,
    ...(spelledAccidental !== undefined ? { spelledAccidental } : {}),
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
  };
}

/** Verifica si un MIDI cabe en el rango físico de una pista con cuerdas (0..maxFret). */
export function checkMidiTrackRange(
  midi: number,
  track: Pick<ScoreTrack, 'tuning' | 'capo' | 'isPercussion'>,
  maxFret = 24
): { readonly inRange: boolean; readonly minMidi: number; readonly maxMidi: number } {
  if (track.isPercussion || track.tuning.length === 0) {
    return { inRange: true, minMidi: 0, maxMidi: 127 };
  }
  const openMidis = track.tuning.map((n) => spelledToMidi(n) + track.capo);
  const minMidi = Math.min(...openMidis);
  const maxMidi = Math.max(...openMidis) + maxFret;
  return { inRange: midi >= minMidi && midi <= maxMidi, minMidi, maxMidi };
}

function assignNotesToTrack(
  track: ScoreTrack,
  entries: readonly ScoreNote[],
  maxFret: number
): ScoreNote[] {
  if (track.isPercussion || track.tuning.length === 0) {
    return [...entries]
      .map((n) => ({ ...n, stringIndex: 0, fret: 0 }))
      .sort((a, b) => a.midi - b.midi);
  }
  if (entries.length === 0) return [];
  const tuningMidis = track.tuning.map((n) => spelledToMidi(n) + track.capo);
  if (entries.length === 1) {
    const single = entries[0]!;
    const open = tuningMidis[single.stringIndex];
    if (open !== undefined) {
      const candidateFret = single.midi - open;
      if (candidateFret >= 0 && candidateFret <= maxFret) {
        return [{ ...single, fret: candidateFret }];
      }
    }
  }
  const res = assignFrets(
    [{ barNumber: 1, notes: entries.map((n) => ({ midi: n.midi })) }],
    tuningMidis,
    { maxFret }
  );
  const placed = res.beats[0]?.notes ?? [];
  const remaining = [...entries];
  const out: ScoreNote[] = [];
  for (const p of placed) {
    const idx = remaining.findIndex((e) => e.midi === p.originalMidi);
    const src = idx >= 0 ? remaining.splice(idx, 1)[0]! : entries[0]!;
    out.push({
      ...src,
      stringIndex: p.stringIndex,
      fret: p.fret,
      midi: p.midi,
    });
  }
  return out;
}

function findTargetNoteIndex(
  notes: readonly ScoreNote[],
  pos: CursorPosition,
  selectedNoteId?: string
): number {
  if (selectedNoteId) {
    const byId = notes.findIndex((n) => n.id === selectedNoteId);
    if (byId >= 0) return byId;
  }
  const byStr = notes.findIndex((n) => n.stringIndex === pos.stringIndex);
  if (byStr >= 0) return byStr;
  return notes.length > 0 ? 0 : -1;
}

/**
 * Escribe o alterna una nota desde el Modo Partitura: en modo `'replace'` sustituye la nota activa
 * (o rellena un silencio); en `'toggle-chord'` agrega o quita esa altura en el pulso sin pisar
 * las existentes (tanto en pistas sin cuerdas `tuning: []` como asignando cuerdas con `assignFrets`).
 */
export function createSetStaffNoteCommand(
  pos: CursorPosition,
  opts: {
    readonly midi: number;
    readonly spelledAccidental?: Accidental;
    readonly mode: 'replace' | 'toggle-chord';
    readonly maxFret?: number;
    readonly selectedNoteId?: string;
  }
): ScoreCommand {
  const fixedNoteId = uid('stnote');
  const maxFret = opts.maxFret ?? 24;
  return makeTrackSliceCommand('Escribir nota en pentagrama', pos.trackIndex, (_, track) => {
    const bar = track.bars[pos.barIndex];
    if (!bar) return;
    const voice = ensureVoice(bar, pos.voiceIndex, bar.id);
    const beat = voice.beats[pos.beatIndex] as { isRest: boolean; notes: ScoreNote[] } | undefined;
    if (!beat) return;

    const clampedMidi = Math.max(21, Math.min(108, Math.round(opts.midi)));

    if (track.isPercussion) {
      beat.isRest = false;
      const existingIdx = findTargetNoteIndex(beat.notes, pos, opts.selectedNoteId);
      const percNote = makeDefaultScoreNote(fixedNoteId, 0, 0, clampedMidi);
      if (existingIdx >= 0 && opts.mode === 'replace') {
        beat.notes[existingIdx] = { ...beat.notes[existingIdx]!, midi: clampedMidi, percussionArticulation: clampedMidi };
      } else {
        beat.notes.push({ ...percNote, percussionArticulation: clampedMidi });
      }
      return;
    }

    if (opts.mode === 'toggle-chord') {
      const sameIdx = beat.notes.findIndex((n) => n.midi === clampedMidi);
      if (sameIdx >= 0) {
        const filtered = beat.notes.filter((_, i) => i !== sameIdx);
        beat.notes = assignNotesToTrack(track, filtered, maxFret);
        if (beat.notes.length === 0) beat.isRest = true;
        return;
      }
      const nextList = [
        ...beat.notes,
        makeDefaultScoreNote(fixedNoteId, 0, 0, clampedMidi, opts.spelledAccidental),
      ];
      beat.isRest = false;
      beat.notes = assignNotesToTrack(track, nextList, maxFret);
      return;
    }

    beat.isRest = false;
    const targetIdx = findTargetNoteIndex(beat.notes, pos, opts.selectedNoteId);
    if (targetIdx >= 0) {
      const prev = beat.notes[targetIdx]!;
      const updated = beat.notes.map((n, i) =>
        i === targetIdx
          ? {
              ...prev,
              midi: clampedMidi,
              ...(opts.spelledAccidental !== undefined
                ? { spelledAccidental: opts.spelledAccidental }
                : (() => {
                    const rest = { ...prev };
                    delete (rest as { spelledAccidental?: Accidental }).spelledAccidental;
                    return rest;
                  })()),
            }
          : n
      );
      beat.notes = assignNotesToTrack(track, updated, maxFret);
    } else {
      beat.notes = assignNotesToTrack(
        track,
        [makeDefaultScoreNote(fixedNoteId, 0, 0, clampedMidi, opts.spelledAccidental)],
        maxFret
      );
    }
  });
}

/**
 * Desplaza una nota seleccionada por pasos diatónicos (respetando armadura), semitonos u octavas.
 */
export function createTransposeStaffNoteCommand(
  pos: CursorPosition,
  opts: {
    readonly noteId?: string;
    readonly diatonicSteps?: number;
    readonly semitones?: number;
    readonly octaves?: number;
    readonly maxFret?: number;
  }
): ScoreCommand {
  const maxFret = opts.maxFret ?? 24;
  return makeTrackSliceCommand('Mover altura de nota', pos.trackIndex, (next, track) => {
    const beat = track.bars[pos.barIndex]?.voices[pos.voiceIndex]?.beats[pos.beatIndex] as {
      notes: ScoreNote[];
    } | undefined;
    if (!beat || beat.notes.length === 0 || track.isPercussion) return;
    const idx = findTargetNoteIndex(beat.notes, pos, opts.noteId);
    if (idx < 0) return;

    const note = beat.notes[idx]!;
    const fifths = next.masterBars[pos.barIndex]?.keySignature.fifths ?? 0;
    let nextMidi = note.midi;
    let nextAccidental: Accidental | undefined = note.spelledAccidental;

    if (opts.diatonicSteps) {
      const curSpelled = spellNoteForKeySignature(note.midi, fifths, note.spelledAccidental);
      const nextStep = spelledToDiatonicStep(curSpelled) + opts.diatonicSteps;
      const { letter } = diatonicStepToLetterOctave(nextStep);
      const keyAcc = keySignatureAccidental(fifths, letter);
      nextMidi = Math.max(21, Math.min(108, diatonicStepToMidi(nextStep, keyAcc)));
      nextAccidental = undefined;
    } else if (opts.semitones) {
      nextMidi = Math.max(21, Math.min(108, note.midi + opts.semitones));
      const keySpelled = spellNoteForKeySignature(nextMidi, fifths);
      const curSpelled = spellNoteForKeySignature(note.midi, fifths, note.spelledAccidental);
      // Si la altura alterada corresponde a la letra actual con ±1, preservar esa ortografía explícita.
      if (opts.semitones === -1 && curSpelled.accidental > -2) {
        const candidateAcc = (curSpelled.accidental - 1) as Accidental;
        const p = pitchNameFromAccidental(nextMidi, candidateAcc);
        nextAccidental = p && candidateAcc !== keySpelled.accidental ? candidateAcc : undefined;
      } else if (opts.semitones === 1 && curSpelled.accidental < 2) {
        const candidateAcc = (curSpelled.accidental + 1) as Accidental;
        const p = pitchNameFromAccidental(nextMidi, candidateAcc);
        nextAccidental = p && candidateAcc !== keySpelled.accidental ? candidateAcc : undefined;
      } else {
        nextAccidental = undefined;
      }
    } else if (opts.octaves) {
      nextMidi = Math.max(21, Math.min(108, note.midi + opts.octaves * 12));
    }

    const updated = beat.notes.map((n, i) => {
      if (i !== idx) return n;
      const clone: { -readonly [K in keyof ScoreNote]: ScoreNote[K] } = {
        ...n,
        midi: nextMidi,
      };
      if (nextAccidental !== undefined) clone.spelledAccidental = nextAccidental;
      else delete clone.spelledAccidental;
      return clone;
    });
    beat.notes = assignNotesToTrack(track, updated, maxFret);
  });
}

/**
 * Fija o limpia la alteración escrita (`spelledAccidental`) de la nota seleccionada.
 * Si se pide una alteración cromática distinta a la vigente de esa letra, ajusta `midi`
 * conservando la letra diatónica (ej. `F♯3 → F♮3`).
 */
export function createSetNoteAccidentalCommand(
  pos: CursorPosition,
  accidental: Accidental | 'auto',
  opts: { readonly noteId?: string; readonly maxFret?: number } = {}
): ScoreCommand {
  const maxFret = opts.maxFret ?? 24;
  return makeTrackSliceCommand('Cambiar alteración de nota', pos.trackIndex, (next, track) => {
    const beat = track.bars[pos.barIndex]?.voices[pos.voiceIndex]?.beats[pos.beatIndex] as {
      notes: ScoreNote[];
    } | undefined;
    if (!beat || beat.notes.length === 0 || track.isPercussion) return;
    const idx = findTargetNoteIndex(beat.notes, pos, opts.noteId);
    if (idx < 0) return;

    const note = beat.notes[idx]!;
    const fifths = next.masterBars[pos.barIndex]?.keySignature.fifths ?? 0;
    const curSpelled = spellNoteForKeySignature(note.midi, fifths, note.spelledAccidental);

    if (accidental === 'auto') {
      const updated = beat.notes.map((n, i) => {
        if (i !== idx) return n;
        const clone: { -readonly [K in keyof ScoreNote]: ScoreNote[K] } = { ...n };
        delete clone.spelledAccidental;
        return clone;
      });
      beat.notes = updated;
      return;
    }

    const nextMidi = Math.max(
      21,
      Math.min(
        108,
        (curSpelled.octave + 1) * 12 + letterPitchClass(curSpelled.letter) + accidental
      )
    );
    const updated = beat.notes.map((n, i) =>
      i === idx ? { ...n, midi: nextMidi, spelledAccidental: accidental } : n
    );
    beat.notes = assignNotesToTrack(track, updated, maxFret);
  });
}

/** Alterna la ortografía enarmónica (`♯ ↔ ♭` o tecla natural con doble alteración) conservando `midi`. */
export function createToggleEnharmonicCommand(
  pos: CursorPosition,
  opts: { readonly noteId?: string } = {}
): ScoreCommand {
  return makeTrackSliceCommand('Cambiar enarmonía', pos.trackIndex, (next, track) => {
    const beat = track.bars[pos.barIndex]?.voices[pos.voiceIndex]?.beats[pos.beatIndex] as {
      notes: ScoreNote[];
    } | undefined;
    if (!beat || beat.notes.length === 0 || track.isPercussion) return;
    const idx = findTargetNoteIndex(beat.notes, pos, opts.noteId);
    if (idx < 0) return;

    const note = beat.notes[idx]!;
    const fifths = next.masterBars[pos.barIndex]?.keySignature.fifths ?? 0;
    const cur = spellNoteForKeySignature(note.midi, fifths, note.spelledAccidental);

    const candidates: Accidental[] = [1, -1, 0, 2, -2];
    const valid = candidates.filter((acc) => {
      const p = pitchNameFromAccidental(note.midi, acc);
      return p !== undefined && p.letter !== cur.letter;
    });
    if (valid.length === 0) return;
    const preferred =
      cur.accidental >= 0
        ? (valid.find((a) => a < 0) ?? valid[0]!)
        : (valid.find((a) => a > 0) ?? valid[0]!);

    beat.notes = beat.notes.map((n, i) =>
      i === idx ? { ...n, spelledAccidental: preferred } : n
    );
  });
}

/** Borra la nota identificada por `noteId` (útil en pistas sin cuerdas con acordes). */
export function createDeleteStaffNoteCommand(
  pos: CursorPosition,
  noteId?: string,
  deleteEntireBeatIfEmpty = false
): ScoreCommand {
  return makeTrackSliceCommand('Borrar nota de pentagrama', pos.trackIndex, (_, track) => {
    const bar = track.bars[pos.barIndex];
    const voice = bar?.voices[pos.voiceIndex];
    if (!voice) return;
    const beat = voice.beats[pos.beatIndex] as { isRest: boolean; notes: ScoreNote[] } | undefined;
    if (!beat) return;

    const noteIdx = findTargetNoteIndex(beat.notes, pos, noteId);
    if (noteIdx >= 0) {
      beat.notes.splice(noteIdx, 1);
      if (beat.notes.length === 0) {
        if (deleteEntireBeatIfEmpty && voice.beats.length > 1) {
          (voice.beats as ScoreBeat[]).splice(pos.beatIndex, 1);
        } else {
          beat.isRest = true;
        }
      }
    } else if (voice.beats.length > 1) {
      (voice.beats as ScoreBeat[]).splice(pos.beatIndex, 1);
    } else {
      beat.isRest = true;
      beat.notes = [];
    }
  });
}

/**
 * Inserta un grupo irregular completo (por defecto tresillo 3:2) usando la figura activa.
 * Si el pulso bajo el cursor es un silencio único o un pulso vacío sin grupo, lo convierte en
 * el primero de los `enter` pulsos y agrega los `enter - 1` restantes a continuación.
 */
export function createInsertTupletGroupCommand(
  pos: CursorPosition,
  duration: BaseDuration,
  ratio: TupletRatio = { enter: 3, in: 2 }
): ScoreCommand {
  const fixedSeed = uid('tup');
  return makeTrackSliceCommand(
    `Insertar grupo irregular (${ratio.enter}:${ratio.in})`,
    pos.trackIndex,
    (_, track) => {
      const bar = track.bars[pos.barIndex];
      if (!bar) return;
      const voice = ensureVoice(bar, pos.voiceIndex, bar.id);
      const curBeat = voice.beats[pos.beatIndex] as
        | {
            duration: BaseDuration;
            dots: 0 | 1 | 2;
            tuplet?: TupletRatio;
            isRest: boolean;
            notes: ScoreNote[];
          }
        | undefined;

      const replaceCurrentRest = Boolean(curBeat && curBeat.isRest && curBeat.notes.length === 0);
      const countToCreate = replaceCurrentRest ? ratio.enter - 1 : ratio.enter;
      const insertAt = replaceCurrentRest
        ? pos.beatIndex + 1
        : Math.max(0, Math.min(voice.beats.length, pos.beatIndex + 1));

      if (replaceCurrentRest && curBeat) {
        curBeat.duration = duration;
        curBeat.dots = 0;
        curBeat.tuplet = { ...ratio };
      }

      const added: ScoreBeat[] = Array.from({ length: countToCreate }, (_, idx) => ({
        id: `${fixedSeed}-${idx}`,
        duration,
        dots: 0,
        tuplet: { ...ratio },
        isRest: true,
        notes: [],
      }));

      (voice.beats as ScoreBeat[]).splice(insertAt, 0, ...added);
    }
  );
}
