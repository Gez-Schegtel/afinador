// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Conversión `alphaTab.model.Score` → modelo canónico `ScoreDocument` (PPQ = 960).
 */

import * as alphaTab from '@coderline/alphatab/core';
import { spelledToMidi, type SpelledNote } from '../../music/spelling';
import {
  type BeatCrescendo,
  type KeySignature,
  type MasterBar,
  type ScoreBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
  type ScoreOrigin,
  type ScoreTrack,
  type ScoreVoice,
  type TempoChange,
} from '../model';
import { barCapacityTicks, ticksToFloat, type DotCount } from '../rhythm';
import {
  clampBaseDuration,
  decodeAlternateEndingsMask,
  inferTrackClefFromAlphaTab,
  inferTrackFamily,
  mapAccentFromAlphaTab,
  mapAccidentalModeFromAlphaTab,
  mapBendPointsFromAlphaTab,
  mapBrushFromAlphaTab,
  mapDirectionsFromMasterBar,
  mapDynamicFromAlphaTab,
  mapGraceFromAlphaTab,
  mapHarmonicFromAlphaTab,
  mapPickFromAlphaTab,
  mapSlideInFromAlphaTab,
  mapSlideOutFromAlphaTab,
  mapTripletFeelFromAlphaTab,
  mapVibratoFromAlphaTab,
  spellOpenMidiForKey,
} from './mappings';

const { model: m } = alphaTab;

export interface BridgeImportOptions {
  readonly id?: string;
  readonly origin?: ScoreOrigin;
  readonly fallbackTitle?: string;
}

/** Convierte un `alphaTab.model.Score` al modelo canónico `ScoreDocument` (PPQ = 960). */
export function alphaTabScoreToDocument(
  score: alphaTab.model.Score,
  options: BridgeImportOptions = {}
): ScoreDocument {
  const docId = options.id ?? `score-${Math.abs(score.title.length * 31 + score.masterBars.length)}`;

  const masterBars: MasterBar[] = score.masterBars.map((abMb, barIdx) => {
    const capFloat = ticksToFloat(
      barCapacityTicks(abMb.timeSignatureNumerator || 4, abMb.timeSignatureDenominator || 4)
    );

    const tempoChanges: TempoChange[] = [];
    for (const auto of abMb.tempoAutomations ?? []) {
      tempoChanges.push({
        tickOffset: Math.max(0, Math.round(capFloat * (auto.ratioPosition || 0))),
        bpm: auto.value,
        ...(auto.text ? { label: auto.text } : {}),
      });
    }
    if (barIdx === 0 && tempoChanges.length === 0 && score.tempo > 0) {
      tempoChanges.push({ tickOffset: 0, bpm: score.tempo });
    }

    const keySignature: KeySignature = {
      fifths: Number(abMb.keySignature) || 0,
      mode: abMb.keySignatureType === m.KeySignatureType.Minor ? 'minor' : 'major',
    };

    const directions = mapDirectionsFromMasterBar(abMb);
    const tripletFeel = mapTripletFeelFromAlphaTab(Number(abMb.tripletFeel) || 0);

    return {
      id: `mb-${barIdx + 1}`,
      timeSignature: {
        numerator: abMb.timeSignatureNumerator || 4,
        denominator: abMb.timeSignatureDenominator || 4,
      },
      tempoChanges,
      keySignature,
      repeatStart: Boolean(abMb.isRepeatStart),
      repeatEndCount: abMb.repeatCount || 0,
      alternateEndings: decodeAlternateEndingsMask(abMb.alternateEndings || 0),
      ...(abMb.section?.text
        ? {
            section: {
              text: abMb.section.text,
              ...(abMb.section.marker ? { marker: abMb.section.marker } : {}),
            },
          }
        : {}),
      ...(abMb.isDoubleBar ? { isDoubleBar: true } : {}),
      ...(directions ? { directions } : {}),
      ...(abMb.fermata && abMb.fermata.size > 0 ? { fermata: true } : {}),
      ...(tripletFeel ? { tripletFeel } : {}),
    };
  });

  const keyFifths = masterBars[0]?.keySignature.fifths ?? 0;

  const tracks: ScoreTrack[] = score.tracks.map((abTrack, trackIdx) => {
    const primaryStaff = abTrack.staves[0];
    const isPercussion = Boolean(
      primaryStaff?.isPercussion || abTrack.playbackInfo.primaryChannel === 9
    );
    // alphaTab almacena `staff.tuning` de cuerda aguda (1ª) a grave (Nª). Nuestra convención es grave -> aguda.
    const alphaTuningHighToLow = primaryStaff ? [...primaryStaff.tuning] : [];
    const tuningLowToHighMidis = isPercussion ? [] : [...alphaTuningHighToLow].reverse();
    const tuning: SpelledNote[] = tuningLowToHighMidis.map((midi) =>
      spellOpenMidiForKey(midi, keyFifths)
    );
    const family = inferTrackFamily(
      primaryStaff,
      abTrack.playbackInfo.program,
      abTrack.playbackInfo.primaryChannel,
      tuningLowToHighMidis,
      abTrack.name,
      abTrack.staves.length
    );

    const extraStaves =
      !isPercussion && tuning.length === 0 && abTrack.staves.length > 1
        ? abTrack.staves.slice(1)
        : [];

    const readStaffBeatNotes = (
      abBeat: alphaTab.model.Beat,
      staff: alphaTab.model.Staff | undefined,
      barIdx: number,
      voiceIdx: number,
      beatIdx: number,
      noteIdxOffset: number
    ): ScoreNote[] =>
      abBeat.notes.map((abNote, localIdx) => {
        const noteIdx = noteIdxOffset + localIdx;
        // En alphaTab, `note.string` es 1-based desde el final de `staff.tuning` (1 = más grave).
        const rawStringIndex =
          !isPercussion && tuning.length > 0
            ? Math.max(0, Math.min(tuning.length - 1, abNote.string - 1))
            : 0;
        const fallbackMidi = isPercussion
          ? abNote.percussionArticulation >= 0
            ? abNote.percussionArticulation
            : 38
          : tuning[rawStringIndex] !== undefined
            ? spelledToMidi(tuning[rawStringIndex]!) + (staff?.capo ?? 0) + abNote.fret
            : abNote.realValue;
        const midi = abNote.realValue > 0 ? abNote.realValue : fallbackMidi;
        const percArt = isPercussion && midi >= 0 ? midi : undefined;

        const harmonic = mapHarmonicFromAlphaTab(abNote.harmonicType);
        const slideIn = mapSlideInFromAlphaTab(abNote.slideInType);
        const slideOut = mapSlideOutFromAlphaTab(abNote.slideOutType);
        const crescendo: BeatCrescendo | undefined = undefined;
        void crescendo;
        const spelledAccidental = isPercussion
          ? undefined
          : mapAccidentalModeFromAlphaTab(Number(abNote.accidentalMode) || 0);

        return {
          id: `t${trackIdx + 1}-b${barIdx + 1}-v${voiceIdx + 1}-bt${beatIdx + 1}-n${noteIdx + 1}`,
          stringIndex: rawStringIndex,
          fret: isPercussion || tuning.length === 0 || !Number.isFinite(abNote.fret) ? 0 : abNote.fret,
          midi,
          ...(spelledAccidental !== undefined ? { spelledAccidental } : {}),
          ...(percArt !== undefined ? { percussionArticulation: percArt } : {}),
          tieDestination: Boolean(abNote.isTieDestination),
          hammerOrPull: Boolean(abNote.isHammerPullOrigin),
          ...(slideIn ? { slideIn } : {}),
          ...(slideOut ? { slideOut } : {}),
          bendPoints: mapBendPointsFromAlphaTab(abNote.bendPoints),
          vibrato: mapVibratoFromAlphaTab(abNote.vibrato),
          palmMute: Boolean(abNote.isPalmMute || abBeat.isPalmMute),
          letRing: Boolean(abNote.isLetRing || abBeat.isLetRing),
          deadNote: Boolean(abNote.isDead),
          ghostNote: Boolean(abNote.isGhost),
          ...(harmonic ? { harmonic, harmonicValue: abNote.harmonicValue } : {}),
          leftHandTapped: Boolean(abNote.isLeftHandTapped),
          slap: Boolean(abBeat.slap),
          pop: Boolean(abBeat.pop),
          staccato: Boolean(abNote.isStaccato),
          accent: mapAccentFromAlphaTab(abNote.accentuated),
          ...(abBeat.isTremolo
            ? { tremoloPicking: clampBaseDuration(abBeat.duration) }
            : {}),
          ...(abNote.isTrill
            ? {
                trill: {
                  fret: abNote.trillFret,
                  duration: clampBaseDuration(abNote.trillSpeed),
                },
              }
            : {}),
        };
      });

    const bars: ScoreBar[] = (primaryStaff?.bars ?? []).map((abBar, barIdx) => {
      const voices: ScoreVoice[] = abBar.voices
        .filter((v, vIdx) => vIdx === 0 || !v.isEmpty)
        .slice(0, 2)
        .map((abVoice, voiceIdx) => {
          const beats: ScoreBeat[] = abVoice.beats.map((abBeat, beatIdx) => {
            const duration = clampBaseDuration(abBeat.duration);
            const dots: DotCount = abBeat.dots >= 2 ? 2 : abBeat.dots === 1 ? 1 : 0;
            const hasTuplet = abBeat.tupletNumerator > 0 && abBeat.tupletDenominator > 0;

            const chordObj =
              abBeat.chordId && primaryStaff ? primaryStaff.getChord(abBeat.chordId) : null;
            const lyricsText =
              abBeat.lyrics && abBeat.lyrics.length > 0
                ? abBeat.lyrics.filter(Boolean).join(' ')
                : undefined;

            const notes: ScoreNote[] = readStaffBeatNotes(
              abBeat,
              primaryStaff,
              barIdx,
              voiceIdx,
              beatIdx,
              0
            );
            for (const extraStaff of extraStaves) {
              const extraVoice = extraStaff.bars[barIdx]?.voices[voiceIdx];
              if (!extraVoice) continue;
              const extraBeat =
                extraVoice.beats[beatIdx] ??
                extraVoice.beats.find((eb) => eb.playbackStart === abBeat.playbackStart);
              if (extraBeat && !extraBeat.isRest && extraBeat.notes.length > 0) {
                notes.push(
                  ...readStaffBeatNotes(
                    extraBeat,
                    extraStaff,
                    barIdx,
                    voiceIdx,
                    beatIdx,
                    notes.length
                  )
                );
              }
            }
            if (extraStaves.length > 0 && notes.length > 1) {
              notes.sort((a, b) => a.midi - b.midi);
            }

            const brush = mapBrushFromAlphaTab(abBeat.brushType);
            const pickStroke = mapPickFromAlphaTab(abBeat.pickStroke);
            const dynamic = mapDynamicFromAlphaTab(abBeat.dynamics);
            const grace = mapGraceFromAlphaTab(abBeat.graceType);
            const beatVibrato = mapVibratoFromAlphaTab(abBeat.vibrato);
            const whammy = mapBendPointsFromAlphaTab(abBeat.whammyBarPoints);

            return {
              id: `t${trackIdx + 1}-b${barIdx + 1}-v${voiceIdx + 1}-bt${beatIdx + 1}`,
              duration,
              dots,
              ...(hasTuplet
                ? {
                    tuplet: {
                      enter: abBeat.tupletNumerator,
                      in: abBeat.tupletDenominator,
                    },
                  }
                : {}),
              isRest: notes.length === 0,
              ...(chordObj?.name ? { chordSymbol: chordObj.name } : {}),
              ...(lyricsText ? { lyrics: lyricsText } : {}),
              ...(pickStroke ? { pickStroke } : {}),
              ...(brush ? { brush } : {}),
              ...(dynamic ? { dynamic } : {}),
              ...(grace ? { grace } : {}),
              ...(beatVibrato !== 'none' ? { vibrato: beatVibrato } : {}),
              ...(whammy.length > 0 ? { whammyBarPoints: whammy } : {}),
              ...(abBeat.isPalmMute ? { palmMute: true } : {}),
              ...(abBeat.isLetRing ? { letRing: true } : {}),
              ...(abBeat.slap ? { slap: true } : {}),
              ...(abBeat.pop ? { pop: true } : {}),
              ...(abBeat.tap ? { tap: true } : {}),
              notes,
            };
          });

          return {
            id: `t${trackIdx + 1}-b${barIdx + 1}-v${voiceIdx + 1}`,
            beats,
          };
        });

      return {
        id: `t${trackIdx + 1}-b${barIdx + 1}`,
        voices: voices.length > 0 ? voices : [{ id: `t${trackIdx + 1}-b${barIdx + 1}-v1`, beats: [] }],
      };
    });

    const volume = Number.isFinite(abTrack.playbackInfo.volume)
      ? Math.max(0, Math.min(1.5, abTrack.playbackInfo.volume / 15))
      : 1;
    const balance = Number.isFinite(abTrack.playbackInfo.balance)
      ? Math.max(-1, Math.min(1, (abTrack.playbackInfo.balance - 8) / 8))
      : 0;

    const clef = inferTrackClefFromAlphaTab(abTrack, isPercussion, tuning.length > 0);

    return {
      id: `track-${trackIdx + 1}`,
      name: abTrack.name || `Pista ${trackIdx + 1}`,
      shortName: abTrack.shortName || abTrack.name.slice(0, 4) || `P${trackIdx + 1}`,
      family,
      ...(clef ? { clef } : {}),
      midiProgram: abTrack.playbackInfo.program,
      isPercussion,
      tuning,
      capo: primaryStaff?.capo ?? 0,
      mix: {
        volume,
        pan: balance,
        mute: Boolean(abTrack.playbackInfo.isMute),
        solo: Boolean(abTrack.playbackInfo.isSolo),
      },
      bars,
    };
  });

  return {
    schemaVersion: 1,
    id: docId,
    title: (score.title || options.fallbackTitle || 'Sin título').replace(/\u00a0/g, ' ').trim(),
    artist: (score.artist || '').replace(/\u00a0/g, ' ').trim(),
    album: (score.album || '').replace(/\u00a0/g, ' ').trim(),
    subtitle: (score.subTitle || '').replace(/\u00a0/g, ' ').trim(),
    copyright: (score.copyright || '').replace(/\u00a0/g, ' ').trim(),
    license: 'GPL-3.0-or-later',
    tags: [],
    origin: options.origin ?? { kind: 'byot' },
    masterBars,
    tracks,
  };
}
