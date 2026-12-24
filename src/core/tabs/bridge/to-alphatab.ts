// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Conversión modelo canónico `ScoreDocument` → ejecutable/renderizable `alphaTab.model.Score`.
 */

import * as alphaTab from '@coderline/alphatab/core';
import { spelledToMidi } from '../../music/spelling';
import { resolveTrackClef, scoreBeatTicks, type ScoreDocument } from '../model';
import { barCapacityTicks, ticksToFloat, ticksToNumberFloor } from '../rhythm';
import {
  ACCIDENTAL_TO_MODE,
  durationFromBase,
  encodeAlternateEndingsMask,
  mapAccentToAlphaTab,
  mapBrushToAlphaTab,
  mapDynamicToAlphaTab,
  mapGraceToAlphaTab,
  mapHarmonicToAlphaTab,
  mapPickToAlphaTab,
  mapSlideInToAlphaTab,
  mapSlideOutToAlphaTab,
  mapTrackClefToAlphaTab,
  mapVibratoToAlphaTab,
  TRIPLET_FEEL_TO_ALPHATAB,
} from './mappings';

const { model: m, Settings } = alphaTab;

/** Paneo del modelo (`-1…1`) → balance MIDI de alphaTab (`0…16`, centro `8`). */
export function applyTrackPan(abTrack: alphaTab.model.Track, pan: number): void {
  abTrack.playbackInfo.balance = Math.max(0, Math.min(16, Math.round((pan + 1) * 8)));
}

/** Convierte un `ScoreDocument` al modelo ejecutable y renderizable `alphaTab.model.Score`. */
export function documentToAlphaTabScore(doc: ScoreDocument): alphaTab.model.Score {
  const score = new m.Score();
  score.title = doc.title;
  score.artist = doc.artist;
  score.album = doc.album;
  score.subTitle = doc.subtitle;
  score.copyright = doc.copyright;

  // 1. MasterBars (agregar primero al Score para que `keySignature` tenga contexto)
  doc.masterBars.forEach((mbDoc, idx) => {
    const abMb = new m.MasterBar();
    abMb.timeSignatureNumerator = mbDoc.timeSignature.numerator;
    abMb.timeSignatureDenominator = mbDoc.timeSignature.denominator;
    abMb.isRepeatStart = mbDoc.repeatStart;
    abMb.repeatCount = mbDoc.repeatEndCount;
    abMb.alternateEndings = encodeAlternateEndingsMask(mbDoc.alternateEndings);
    abMb.isDoubleBar = Boolean(mbDoc.isDoubleBar);
    abMb.tripletFeel = TRIPLET_FEEL_TO_ALPHATAB[
      mbDoc.tripletFeel ?? 'none'
    ] as alphaTab.model.TripletFeel;

    if (mbDoc.fermata) {
      const refBeats = doc.tracks[0]?.bars[idx]?.voices[0]?.beats ?? [];
      let lastBeatOffsetTicks = 0;
      for (let bi = 0; bi < refBeats.length - 1; bi++) {
        lastBeatOffsetTicks += ticksToNumberFloor(scoreBeatTicks(refBeats[bi]!));
      }
      const fermata = new m.Fermata();
      fermata.type = m.FermataType.Medium;
      fermata.length = 1.5;
      abMb.addFermata(lastBeatOffsetTicks, fermata);
    }

    if (mbDoc.section?.text) {
      const sec = new m.Section();
      sec.text = mbDoc.section.text;
      sec.marker = mbDoc.section.marker ?? '';
      abMb.section = sec;
    }

    const cap = ticksToFloat(
      barCapacityTicks(mbDoc.timeSignature.numerator, mbDoc.timeSignature.denominator)
    );
    for (const tc of mbDoc.tempoChanges) {
      const ratio = cap > 0 ? Math.max(0, Math.min(0.999, tc.tickOffset / cap)) : 0;
      const auto = m.Automation.buildTempoAutomation(false, ratio, tc.bpm, 0, true);
      if (tc.label) auto.text = tc.label;
      abMb.tempoAutomations.push(auto);
    }

    score.addMasterBar(abMb);
  });

  // 2. Tracks, Staves, Bars, Voices, Beats y Notes
  doc.tracks.forEach((trackDoc, trackIdx) => {
    const abTrack = new m.Track();
    abTrack.name = trackDoc.name;
    abTrack.shortName = trackDoc.shortName;
    abTrack.playbackInfo.program = trackDoc.midiProgram;
    abTrack.playbackInfo.volume = Math.max(0, Math.min(16, Math.round(trackDoc.mix.volume * 15)));
    applyTrackPan(abTrack, trackDoc.mix.pan);
    abTrack.playbackInfo.isMute = trackDoc.mix.mute;
    abTrack.playbackInfo.isSolo = trackDoc.mix.solo;
    if (trackDoc.isPercussion) {
      abTrack.playbackInfo.primaryChannel = 9;
      abTrack.playbackInfo.secondaryChannel = 9;
    } else {
      const ch = trackIdx === 9 ? 10 : trackIdx * 2;
      abTrack.playbackInfo.primaryChannel = ch;
      abTrack.playbackInfo.secondaryChannel = ch + 1;
    }

    const hasTuning = trackDoc.tuning.length > 0;
    const resolvedClef = resolveTrackClef(trackDoc);
    const clefCfg = mapTrackClefToAlphaTab(resolvedClef, hasTuning);
    const isGrandStaff = clefCfg.isGrandStaff;

    const createUntabbedStaff = (): alphaTab.model.Staff => {
      const s = new m.Staff();
      s.isPercussion = trackDoc.isPercussion;
      s.capo = trackDoc.capo;
      s.showTablature = false;
      s.showStandardNotation = true;
      s.displayTranspositionPitch = 0;
      return s;
    };

    const staff =
      trackDoc.isPercussion || isGrandStaff || !hasTuning
        ? createUntabbedStaff()
        : (() => {
            const s = new m.Staff();
            s.isPercussion = false;
            s.capo = trackDoc.capo;
            s.showTablature = true;
            s.showStandardNotation = true;
            s.displayTranspositionPitch = clefCfg.displayTranspositionPitch;
            // Nuestra afinación es grave -> aguda; alphaTab exige aguda (1ª) -> grave (Nª).
            s.stringTuning.tunings = [...trackDoc.tuning].reverse().map(spelledToMidi);
            return s;
          })();
    const bassStaff = isGrandStaff ? createUntabbedStaff() : undefined;

    abTrack.addStaff(staff);
    if (bassStaff) {
      abTrack.addStaff(bassStaff);
    }
    score.addTrack(abTrack);

    const registeredChords = new Set<string>();

    const populateStaffBar = (
      targetStaff: alphaTab.model.Staff,
      barDoc: ScoreDocument['tracks'][number]['bars'][number],
      barClef: alphaTab.model.Clef,
      barOttava: alphaTab.model.Ottavia,
      isPrimaryStaff: boolean,
      noteFilter?: (midi: number) => boolean
    ): void => {
      const abBar = new m.Bar();
      abBar.clef = barClef;
      abBar.clefOttava = barOttava;

      // Con varias voces, la que suena entera en la otra mano no llena esta de silencios repetidos.
      const isHere = (v: (typeof barDoc.voices)[number]) =>
        !noteFilter || v.beats.some((b) => b.notes.some((n) => noteFilter(n.midi)));
      const isSilentHere = (v: (typeof barDoc.voices)[number]) =>
        !isHere(v) &&
        v.beats.some((b) => b.notes.length > 0) &&
        !(isPrimaryStaff && v.beats.some((b) => b.chordSymbol || b.lyrics !== undefined)) &&
        barDoc.voices.some(isHere);

      barDoc.voices.forEach((voiceDoc) => {
        const abVoice = new m.Voice();
        if (isSilentHere(voiceDoc)) {
          const placeholder = new m.Beat();
          placeholder.isEmpty = true;
          abVoice.addBeat(placeholder);
          abBar.addVoice(abVoice);
          return;
        }

        voiceDoc.beats.forEach((beatDoc) => {
          const abBeat = new m.Beat();
          abBeat.duration = durationFromBase(beatDoc.duration);
          abBeat.dots = beatDoc.dots;
          if (beatDoc.tuplet) {
            abBeat.tupletNumerator = beatDoc.tuplet.enter;
            abBeat.tupletDenominator = beatDoc.tuplet.in;
          }
          abBeat.isPalmMute = Boolean(beatDoc.palmMute);
          abBeat.isLetRing = Boolean(beatDoc.letRing);
          abBeat.slap = Boolean(beatDoc.slap);
          abBeat.pop = Boolean(beatDoc.pop);
          abBeat.tap = Boolean(beatDoc.tap);
          if (beatDoc.pickStroke) abBeat.pickStroke = mapPickToAlphaTab(beatDoc.pickStroke);
          if (beatDoc.brush) abBeat.brushType = mapBrushToAlphaTab(beatDoc.brush);
          if (beatDoc.dynamic) abBeat.dynamics = mapDynamicToAlphaTab(beatDoc.dynamic);
          if (beatDoc.grace) abBeat.graceType = mapGraceToAlphaTab(beatDoc.grace);
          if (beatDoc.vibrato) abBeat.vibrato = mapVibratoToAlphaTab(beatDoc.vibrato);
          if (isPrimaryStaff) {
            if (beatDoc.lyrics !== undefined) abBeat.lyrics = [beatDoc.lyrics];

            if (beatDoc.chordSymbol) {
              if (!registeredChords.has(beatDoc.chordSymbol)) {
                const chord = new m.Chord();
                chord.name = beatDoc.chordSymbol;
                chord.showDiagram = hasTuning;
                chord.showName = true;
                targetStaff.addChord(beatDoc.chordSymbol, chord);
                registeredChords.add(beatDoc.chordSymbol);
              }
              abBeat.chordId = beatDoc.chordSymbol;
            }

            for (const wp of beatDoc.whammyBarPoints ?? []) {
              abBeat.addWhammyBarPoint(
                new m.BendPoint(Math.round((wp.offset / 100) * 60), wp.value)
              );
            }
          }

          const selectedNotes = beatDoc.isRest
            ? []
            : noteFilter
              ? beatDoc.notes.filter((n) => noteFilter(n.midi))
              : beatDoc.notes;
          abBeat.isEmpty = selectedNotes.length === 0;

          selectedNotes.forEach((noteDoc) => {
            const abNote = new m.Note();
            if (trackDoc.isPercussion) {
              abNote.percussionArticulation = noteDoc.percussionArticulation ?? noteDoc.midi;
            } else if (trackDoc.tuning.length === 0) {
              abNote.tone = noteDoc.midi % 12;
              // En pentagramas sin afinación, alphaTab calcula realValue = octave * 12 + tone.
              abNote.octave = Math.floor(noteDoc.midi / 12);
            } else {
              abNote.fret = noteDoc.fret;
              abNote.string = noteDoc.stringIndex + 1;
            }
            if (!trackDoc.isPercussion && noteDoc.spelledAccidental !== undefined) {
              abNote.accidentalMode = ACCIDENTAL_TO_MODE[
                noteDoc.spelledAccidental
              ] as alphaTab.model.NoteAccidentalMode;
            }
            abNote.isTieDestination = noteDoc.tieDestination;
            abNote.isHammerPullOrigin = noteDoc.hammerOrPull;
            abNote.slideInType = mapSlideInToAlphaTab(noteDoc.slideIn);
            abNote.slideOutType = mapSlideOutToAlphaTab(noteDoc.slideOut);
            abNote.vibrato = mapVibratoToAlphaTab(noteDoc.vibrato);
            abNote.isPalmMute = noteDoc.palmMute;
            abNote.isLetRing = noteDoc.letRing;
            abNote.isDead = noteDoc.deadNote;
            abNote.isGhost = noteDoc.ghostNote;
            abNote.harmonicType = mapHarmonicToAlphaTab(noteDoc.harmonic);
            if (noteDoc.harmonicValue !== undefined) {
              abNote.harmonicValue = noteDoc.harmonicValue;
            }
            abNote.isLeftHandTapped = noteDoc.leftHandTapped;
            abNote.isStaccato = noteDoc.staccato;
            abNote.accentuated = mapAccentToAlphaTab(noteDoc.accent);

            for (const bp of noteDoc.bendPoints) {
              abNote.addBendPoint(
                new m.BendPoint(Math.round((bp.offset / 100) * 60), bp.value)
              );
            }

            abBeat.addNote(abNote);
          });

          abVoice.addBeat(abBeat);
        });

        abBar.addVoice(abVoice);
      });

      targetStaff.addBar(abBar);
    };

    trackDoc.bars.forEach((barDoc) => {
      if (isGrandStaff && bassStaff) {
        populateStaffBar(staff, barDoc, m.Clef.G2, m.Ottavia.Regular, true, (midi) => midi >= 60);
        populateStaffBar(
          bassStaff,
          barDoc,
          m.Clef.F4,
          m.Ottavia.Regular,
          false,
          (midi) => midi < 60
        );
      } else {
        populateStaffBar(staff, barDoc, clefCfg.clef, clefCfg.ottava, true);
      }
    });
  });

  // La armadura va en cada compás de cada pentagrama: `masterBar.keySignature` solo la escribe en
  // el primero, y el bajo, el acompañamiento y la mano izquierda quedaban sin ella (auditoría X10).
  score.tracks.forEach((abTrack, trackIndex) => {
    for (const staff of abTrack.staves) {
      if (staff.isPercussion && trackIndex > 0) continue;
      staff.bars.forEach((abBar, idx) => {
        const key = doc.masterBars[idx]?.keySignature;
        if (!key) return;
        abBar.keySignature = key.fifths as alphaTab.model.KeySignature;
        abBar.keySignatureType =
          key.mode === 'minor' ? m.KeySignatureType.Minor : m.KeySignatureType.Major;
      });
    }
  });

  score.finish(new Settings());
  return score;
}
