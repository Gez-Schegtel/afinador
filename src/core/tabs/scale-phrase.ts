// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Escribe una frase de ejercicio en compases de 4/4 exactos (`PPQ = 960`): figura, púa, ligados, palm
 * mute y tónica larga de cierre (Specs 010 y 049).
 */

import type { PickStroke, ScoreBar, ScoreBeat } from './model';
import { barCapacityTicks, ticksToNumberFloor } from './rhythm';
import { fillTrailingRestBeats, makeNote, rhythmSpec } from './scale-backing';
import type { ScaleArticulation, ScaleRhythmFigure } from './scale-exercise-options';
import type { FrettedScaleNote } from './scale-fingering';
import { economyPickStrokes } from './scale-sequences';

export interface PhraseStyle {
  readonly rhythm: ScaleRhythmFigure;
  readonly articulation: ScaleArticulation;
  /** Púa económica (en el sentido del cambio de cuerda) en vez de púa alterna estricta. */
  readonly economyPicking: boolean;
}

/**
 * Compases de una frase, que empieza siempre en un compás nuevo.
 *
 * `closing` es la tónica larga del final: si la frase ya termina en esa misma nota, se alarga en vez de
 * repetirse. En tresillos solo se puede alargar si deja grupos completos de 3.
 */
export function buildPhraseBars(
  notes: readonly FrettedScaleNote[],
  closing: FrettedScaleNote | undefined,
  style: PhraseStyle,
  firstBarNumber = 1
): ScoreBar[] {
  const sequence = [...notes];
  const isTriplet = style.rhythm === 'triplet-eighth';
  let closingNote = closing;
  if (closingNote !== undefined && closingNote === sequence[sequence.length - 1] && sequence.length > 1) {
    if (!isTriplet || (sequence.length - 1) % 3 === 0) {
      sequence.pop();
    } else {
      closingNote = undefined;
    }
  }
  const strokes: PickStroke[] = style.economyPicking
    ? economyPickStrokes(sequence)
    : sequence.map((_, i) => (i % 2 === 0 ? 'down' : 'up'));

  const bars: ScoreBar[] = [];
  const rSpec = rhythmSpec(style.rhythm);
  const barTicks = ticksToNumberFloor(barCapacityTicks(4, 4)); // 3840 exacto
  let seqIdx = 0;

  let closingPending = closingNote !== undefined;
  while (seqIdx < sequence.length || bars.length === 0 || closingPending) {
    const barNumber = firstBarNumber + bars.length;
    const barPrefix = `t1-b-${barNumber}`;
    const beats: ScoreBeat[] = [];
    let used = 0;

    while (seqIdx < sequence.length && used + rSpec.ticks <= barTicks) {
      const noteData = sequence[seqIdx]!;
      const beatId = `${barPrefix}-bt${beats.length + 1}`;
      const isPalm = style.articulation === 'palm-mute';
      const beat: ScoreBeat = {
        id: beatId,
        duration: rSpec.duration,
        dots: rSpec.dots,
        ...(rSpec.tuplet ? { tuplet: rSpec.tuplet } : {}),
        isRest: false,
        ...(style.articulation === 'alternate' ? { pickStroke: strokes[seqIdx]! } : {}),
        ...(isPalm ? { palmMute: true } : {}),
        notes: [makeNote(`${beatId}-n1`, noteData, isPalm)],
      };

      // Ligado automático en notas contiguas sobre la misma cuerda (también entre compases)
      if (style.articulation === 'legato') {
        const prevBar = bars[bars.length - 1];
        const prevBeats = beats.length > 0 ? beats : (prevBar?.voices[0]?.beats ?? []);
        const prevBeat = prevBeats[prevBeats.length - 1];
        const prevNote = prevBeat?.notes[0];
        if (
          prevBeat &&
          prevNote &&
          prevNote.stringIndex === noteData.stringIndex &&
          prevNote.fret !== noteData.fret
        ) {
          const linked: ScoreBeat = {
            ...prevBeat,
            notes: [{ ...prevNote, hammerOrPull: true }, ...prevBeat.notes.slice(1)],
          };
          if (beats.length > 0) {
            beats[beats.length - 1] = linked;
          } else if (prevBar) {
            bars[bars.length - 1] = {
              ...prevBar,
              voices: [
                { ...prevBar.voices[0]!, beats: [...prevBeats.slice(0, -1), linked] },
                ...prevBar.voices.slice(1),
              ],
            };
          }
        }
      }

      beats.push(beat);
      used += rSpec.ticks;
      seqIdx++;
    }

    // Completa el último grupo de tresillo con silencios del mismo valor.
    if (isTriplet && seqIdx >= sequence.length) {
      while (used % (rSpec.ticks * 3) !== 0) {
        beats.push({
          id: `${barPrefix}-bt${beats.length + 1}`,
          duration: rSpec.duration,
          dots: rSpec.dots,
          ...(rSpec.tuplet ? { tuplet: rSpec.tuplet } : {}),
          isRest: true,
          notes: [],
        });
        used += rSpec.ticks;
      }
    }

    if (seqIdx >= sequence.length && used < barTicks) {
      beats.push(
        ...fillTrailingRestBeats(
          barTicks - used,
          barPrefix,
          beats.length + 1,
          closingPending ? closingNote : undefined,
          style.articulation === 'palm-mute'
        )
      );
      closingPending = false;
    }

    bars.push({
      id: barPrefix,
      voices: [{ id: `${barPrefix}-v1`, beats }],
    });
  }

  return bars;
}
