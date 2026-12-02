// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Exportador puro a MusicXML 4.0 (`.musicxml`) y formato comprimido `.mxl` en PPQ = 960
 * (Specs 014, 020 y 021): cambios de compás/armadura en cualquier compás, tempo,
 * ligaduras, repeticiones, casillas, tresillos, técnicas, dinámicas, cifrados, letras y swing.
 */

import { strToU8, zipSync } from 'fflate';
import {
  defaultFlatPitchName,
  defaultSharpPitchName,
  pitchNameFromAccidental,
  spellMidi,
} from '../../music/spelling';
import {
  scoreBeatTicks,
  type MasterBar,
  type ScoreBeat,
  type ScoreDocument,
  type ScoreNote,
  type ScoreTrack,
  type TripletFeel,
} from '../model';
import { barCapacityTicks, beatDurationTicks, PPQ, ticksToNumberFloor, type BaseDuration } from '../rhythm';

function xmlEscape(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function durationTypeName(d: BaseDuration): string {
  switch (d) {
    case 1:
      return 'whole';
    case 2:
      return 'half';
    case 4:
      return 'quarter';
    case 8:
      return 'eighth';
    case 16:
      return '16th';
    case 32:
      return '32nd';
    case 64:
      return '64th';
  }
}

function notePosKey(barIdx: number, voiceIdx: number, beatIdx: number, noteIdx: number): string {
  return `${barIdx}:${voiceIdx}:${beatIdx}:${noteIdx}`;
}

interface TrackNoteLinks {
  readonly tieOriginKeys: ReadonlySet<string>;
  readonly hpStart: ReadonlyMap<string, 'hammer-on' | 'pull-off'>;
  readonly hpStop: ReadonlyMap<string, 'hammer-on' | 'pull-off'>;
  readonly slideStartKeys: ReadonlySet<string>;
  readonly slideStopKeys: ReadonlySet<string>;
}

/** Precomputa pares origen/destino entre compases y pulsos para ligaduras, hammer/pull y slides. */
function collectTrackLinks(track: ScoreTrack): TrackNoteLinks {
  const tieOriginKeys = new Set<string>();
  const hpStart = new Map<string, 'hammer-on' | 'pull-off'>();
  const hpStop = new Map<string, 'hammer-on' | 'pull-off'>();
  const slideStartKeys = new Set<string>();
  const slideStopKeys = new Set<string>();

  const maxVoices = track.bars.reduce((m, b) => Math.max(m, b.voices.length), 1);

  for (let vi = 0; vi < maxVoices; vi++) {
    const lastByString = new Map<
      number,
      { readonly posKey: string; readonly midi: number; readonly isHpOrigin: boolean; readonly isSlideOut: boolean }
    >();

    track.bars.forEach((bar, bi) => {
      const voice = bar.voices[vi];
      if (!voice) return;
      voice.beats.forEach((beat, bti) => {
        if (beat.isRest || beat.notes.length === 0) {
          lastByString.clear();
          return;
        }
        beat.notes.forEach((note, ni) => {
          const curKey = notePosKey(bi, vi, bti, ni);
          const prev = lastByString.get(note.stringIndex);

          if (note.tieDestination && prev && prev.midi === note.midi) {
            tieOriginKeys.add(prev.posKey);
          }

          if (prev?.isHpOrigin) {
            const tech: 'hammer-on' | 'pull-off' = note.midi < prev.midi ? 'pull-off' : 'hammer-on';
            hpStart.set(prev.posKey, tech);
            hpStop.set(curKey, tech);
          }

          if (note.slideIn || prev?.isSlideOut) {
            slideStopKeys.add(curKey);
          }
          if (note.slideOut) {
            slideStartKeys.add(curKey);
          }

          lastByString.set(note.stringIndex, {
            posKey: curKey,
            midi: note.midi,
            isHpOrigin: note.hammerOrPull,
            isSlideOut: note.slideOut === 'legato' || note.slideOut === 'shift',
          });
        });
      });
    });
  }

  return { tieOriginKeys, hpStart, hpStop, slideStartKeys, slideStopKeys };
}

function buildSwingXml(feel: TripletFeel | undefined): string | null {
  switch (feel) {
    case 'triplet-8th':
      return '<swing><first>2</first><second>1</second><swing-type>eighth</swing-type></swing>';
    case 'triplet-16th':
      return '<swing><first>2</first><second>1</second><swing-type>16th</swing-type></swing>';
    case 'dotted-8th':
      return '<swing><first>3</first><second>1</second><swing-type>eighth</swing-type></swing>';
    case 'dotted-16th':
      return '<swing><first>3</first><second>1</second><swing-type>16th</swing-type></swing>';
    case 'scottish-8th':
      return '<swing><first>1</first><second>3</second><swing-type>eighth</swing-type></swing>';
    case 'scottish-16th':
      return '<swing><first>1</first><second>3</second><swing-type>16th</swing-type></swing>';
    case 'none':
      return '<swing><straight/></swing>';
    default:
      return null;
  }
}

function accidentalTextToAlter(raw: string | undefined): number {
  switch (raw) {
    case 'bb':
    case '♭♭':
    case '𝄫':
      return -2;
    case 'b':
    case '♭':
      return -1;
    case '#':
    case '♯':
      return 1;
    case '##':
    case '♯♯':
    case 'x':
    case '𝄪':
      return 2;
    default:
      return 0;
  }
}

function mapChordSuffixToMusicXmlKind(suffix: string): string {
  const s = suffix.replace(/♯/g, '#').replace(/♭/g, 'b');
  if (s === '') return 'major';
  if (s === 'm' || s === '-' || s === 'min') return 'minor';
  if (s === '+') return 'augmented';
  if (s === '°' || s === 'dim') return 'diminished';
  if (s === '7') return 'dominant';
  if (s === 'maj7' || s === '7M' || s === 'Δ7') return 'major-seventh';
  if (s === 'm7' || s === '-7') return 'minor-seventh';
  if (s === '°7' || s === 'dim7') return 'diminished-seventh';
  if (s === 'm7b5' || s === 'ø7') return 'half-diminished';
  if (s === 'm(maj7)' || s === 'mΔ7') return 'major-minor';
  if (s === '6') return 'major-sixth';
  if (s === 'm6') return 'minor-sixth';
  if (s === '9') return 'dominant-ninth';
  if (s === 'maj9') return 'major-ninth';
  if (s === 'm9') return 'minor-ninth';
  if (s === 'sus2') return 'suspended-second';
  if (s === 'sus4') return 'suspended-fourth';
  if (s === '5') return 'power';
  return 'other';
}

function buildHarmonyXml(symbol: string): string | null {
  const match =
    /^([A-Ga-g])(𝄫|𝄪|♭♭|♯♯|bb|##|b|#|♭|♯|x)?(.*?)(?:\/([A-Ga-g])(𝄫|𝄪|♭♭|♯♯|bb|##|b|#|♭|♯|x)?)?$/.exec(
      symbol.trim()
    );
  if (!match) return null;

  const rootStep = match[1]!.toUpperCase();
  const rootAlter = accidentalTextToAlter(match[2]);
  const suffix = match[3] ?? '';
  const bassStep = match[4]?.toUpperCase();
  const bassAlter = accidentalTextToAlter(match[5]);

  const kindName = mapChordSuffixToMusicXmlKind(suffix);
  const parts: string[] = ['      <harmony>', '        <root>', `          <root-step>${rootStep}</root-step>`];
  if (rootAlter !== 0) parts.push(`          <root-alter>${rootAlter}</root-alter>`);
  parts.push('        </root>');
  parts.push(`        <kind text="${xmlEscape(suffix)}">${kindName}</kind>`);
  if (bassStep) {
    parts.push('        <bass>');
    parts.push(`          <bass-step>${bassStep}</bass-step>`);
    if (bassAlter !== 0) parts.push(`          <bass-alter>${bassAlter}</bass-alter>`);
    parts.push('        </bass>');
  }
  parts.push('      </harmony>');
  return parts.join('\n');
}

function buildBendsXml(note: ScoreNote): string[] {
  if (note.bendPoints.length === 0) return [];
  const out: string[] = [];
  const first = note.bendPoints[0]!;
  const last = note.bendPoints[note.bendPoints.length - 1]!;
  let peakQ = first.value;
  for (const bp of note.bendPoints) {
    if (Math.abs(bp.value) > Math.abs(peakQ)) peakQ = bp.value;
  }

  if (first.value !== 0) {
    out.push(`          <bend><bend-alter>${first.value / 2}</bend-alter><pre-bend/></bend>`);
    if (peakQ > first.value) {
      out.push(`          <bend><bend-alter>${(peakQ - first.value) / 2}</bend-alter></bend>`);
    }
  } else if (peakQ !== 0) {
    out.push(`          <bend><bend-alter>${peakQ / 2}</bend-alter></bend>`);
  }

  if (Math.abs(last.value) < Math.abs(peakQ)) {
    out.push(`          <bend><bend-alter>${(peakQ - last.value) / 2}</bend-alter><release/></bend>`);
  }
  return out;
}

function buildDirectionsAttrsXml(mb: MasterBar): string {
  const dirs = mb.directions ?? [];
  const attrs: string[] = [];
  if (dirs.includes('dc')) attrs.push('dacapo="yes"');
  if (dirs.includes('ds')) attrs.push('dalsegno="yes"');
  if (dirs.includes('segno')) attrs.push('segno="segno"');
  if (dirs.includes('coda')) attrs.push('coda="coda"');
  if (dirs.includes('fine')) attrs.push('fine="yes"');
  return attrs.join(' ');
}

function formatEndingNumbers(endings: readonly number[]): string {
  return [...endings].sort((a, b) => a - b).join(',');
}

/** Calcula para cada índice de pulso si inicia y/o cierra un corchete de tresillo/grupo irregular. */
function computeTupletMarkers(beats: readonly ScoreBeat[]): Array<{ start: boolean; stop: boolean }> {
  const markers = beats.map(() => ({ start: false, stop: false }));
  let i = 0;
  while (i < beats.length) {
    const first = beats[i]!;
    if (!first.tuplet) {
      i++;
      continue;
    }
    const { enter, in: normal } = first.tuplet;
    // Buscar tramo contiguo con la misma razón
    let j = i;
    let minUnit = ticksToNumberFloor(beatDurationTicks(first.duration, first.dots));
    while (j + 1 < beats.length) {
      const next = beats[j + 1]!;
      if (!next.tuplet || next.tuplet.enter !== enter || next.tuplet.in !== normal) break;
      j++;
      const u = ticksToNumberFloor(beatDurationTicks(next.duration, next.dots));
      if (u < minUnit) minUnit = u;
    }

    const groupTarget = enter * minUnit;
    let acc = 0;
    let inGroup = false;
    for (let k = i; k <= j; k++) {
      const b = beats[k]!;
      const unscaled = ticksToNumberFloor(beatDurationTicks(b.duration, b.dots));
      if (!inGroup) {
        markers[k]!.start = true;
        inGroup = true;
      }
      acc += unscaled;
      if (acc >= groupTarget || k === j) {
        markers[k]!.stop = true;
        inGroup = false;
        acc = 0;
      }
    }
    i = j + 1;
  }
  return markers;
}

function buildStaffAttributesXml(
  track: ScoreTrack,
  mb: MasterBar | undefined,
  isGrandStaff: boolean,
  isGuitar8vb: boolean
): string[] {
  const out: string[] = [];
  const num = mb?.timeSignature.numerator ?? 4;
  const den = mb?.timeSignature.denominator ?? 4;
  const fifths = mb?.keySignature.fifths ?? 0;
  const mode = mb?.keySignature.mode ?? 'major';

  out.push('      <attributes>');
  out.push(`        <divisions>${PPQ}</divisions>`);
  out.push(`        <key><fifths>${fifths}</fifths><mode>${mode}</mode></key>`);
  out.push(`        <time><beats>${num}</beats><beat-type>${den}</beat-type></time>`);
  if (isGrandStaff) {
    out.push('        <staves>2</staves>');
    out.push('        <clef number="1"><sign>G</sign><line>2</line></clef>');
    out.push('        <clef number="2"><sign>F</sign><line>4</line></clef>');
  } else if (track.isPercussion) {
    out.push('        <clef><sign>percussion</sign><line>2</line></clef>');
  } else {
    if (track.family === 'bass') {
      out.push('        <clef><sign>F</sign><line>4</line></clef>');
    } else if (isGuitar8vb) {
      out.push('        <clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>');
    } else {
      out.push('        <clef><sign>G</sign><line>2</line></clef>');
    }
    if (track.tuning.length > 0) {
      out.push('        <staff-details>');
      out.push(`          <staff-lines>${track.tuning.length}</staff-lines>`);
      track.tuning.forEach((spelled, sIdx) => {
        out.push(`          <staff-tuning line="${sIdx + 1}">`);
        out.push(`            <tuning-step>${spelled.letter}</tuning-step>`);
        if (spelled.accidental !== 0) {
          out.push(`            <tuning-alter>${spelled.accidental}</tuning-alter>`);
        }
        out.push(`            <tuning-octave>${spelled.octave}</tuning-octave>`);
        out.push('          </staff-tuning>');
      });
      if (track.capo > 0) {
        out.push(`          <capo>${track.capo}</capo>`);
      }
      out.push('        </staff-details>');
    }
  }
  out.push('      </attributes>');
  return out;
}

export function exportMusicXmlString(doc: ScoreDocument): string {
  const out: string[] = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push('<score-partwise version="4.0">');
  out.push('  <work><work-title>' + xmlEscape(doc.title || 'Sin título') + '</work-title></work>');
  if (doc.artist) {
    out.push('  <identification><creator type="composer">' + xmlEscape(doc.artist) + '</creator></identification>');
  }

  out.push('  <part-list>');
  doc.tracks.forEach((track, ti) => {
    const pid = `P${ti + 1}`;
    const ch = track.isPercussion ? 10 : Math.min(16, ti === 9 ? 11 : ti + 1);
    out.push(`    <score-part id="${pid}">`);
    out.push(`      <part-name>${xmlEscape(track.name || pid)}</part-name>`);
    out.push(`      <midi-instrument id="${pid}-I1">`);
    out.push(`        <midi-channel>${ch}</midi-channel>`);
    out.push(`        <midi-program>${Math.max(1, Math.min(128, track.midiProgram + 1))}</midi-program>`);
    out.push('      </midi-instrument>');
    out.push('    </score-part>');
  });
  out.push('  </part-list>');

  doc.tracks.forEach((track, ti) => {
    const pid = `P${ti + 1}`;
    const links = collectTrackLinks(track);
    const isGrandStaff =
      !track.isPercussion && track.family === 'keyboard' && track.tuning.length === 0;
    const isGuitar8vb =
      !track.isPercussion && track.family === 'guitar' && track.tuning.length > 0;

    out.push(`  <part id="${pid}">`);

    let prevFeel: TripletFeel = 'none';
    let lastDynamic: string | undefined;

    track.bars.forEach((bar, bi) => {
      const mb = doc.masterBars[bi];
      const prevMb = bi > 0 ? doc.masterBars[bi - 1] : undefined;
      const num = mb?.timeSignature.numerator ?? 4;
      const den = mb?.timeSignature.denominator ?? 4;
      const barCap = ticksToNumberFloor(barCapacityTicks(num, den));

      out.push(`    <measure number="${bi + 1}">`);

      // Barra de repetición o casilla izquierda
      const prevEndings = prevMb?.alternateEndings ?? [];
      const curEndings = mb?.alternateEndings ?? [];
      const curEndingKey = formatEndingNumbers(curEndings);
      const prevEndingKey = formatEndingNumbers(prevEndings);
      const endingStartsHere = curEndings.length > 0 && curEndingKey !== prevEndingKey;
      if (mb?.repeatStart || endingStartsHere) {
        out.push('      <barline location="left">');
        if (mb?.repeatStart) out.push('        <bar-style>heavy-light</bar-style>');
        if (endingStartsHere) {
          out.push(`        <ending number="${curEndingKey}" type="start"/>`);
        }
        if (mb?.repeatStart) out.push('        <repeat direction="forward"/>');
        out.push('      </barline>');
      }

      // Atributos iniciales o cambios mid-score de armadura / compás
      if (bi === 0) {
        out.push(...buildStaffAttributesXml(track, mb, isGrandStaff, isGuitar8vb));
      } else if (mb && prevMb) {
        const keyChanged =
          mb.keySignature.fifths !== prevMb.keySignature.fifths ||
          mb.keySignature.mode !== prevMb.keySignature.mode;
        const timeChanged =
          mb.timeSignature.numerator !== prevMb.timeSignature.numerator ||
          mb.timeSignature.denominator !== prevMb.timeSignature.denominator;
        if (keyChanged || timeChanged) {
          out.push('      <attributes>');
          if (keyChanged) {
            out.push(
              `        <key><fifths>${mb.keySignature.fifths}</fifths><mode>${mb.keySignature.mode}</mode></key>`
            );
          }
          if (timeChanged) {
            out.push(`        <time><beats>${num}</beats><beat-type>${den}</beat-type></time>`);
          }
          out.push('      </attributes>');
        }
      }

      // Swing / Direcciones estructurales en el compás (P1)
      const curFeel: TripletFeel = mb?.tripletFeel ?? 'none';
      const swingXml = curFeel !== prevFeel ? buildSwingXml(curFeel) : null;
      prevFeel = curFeel;
      const dirAttrs = mb ? buildDirectionsAttrsXml(mb) : '';
      if (ti === 0 && (swingXml || dirAttrs)) {
        if (swingXml) {
          out.push(`      <sound${dirAttrs ? ` ${dirAttrs}` : ''}>${swingXml}</sound>`);
        } else {
          out.push(`      <sound ${dirAttrs}/>`);
        }
      }

      // Tempo al inicio del compás (tickOffset === 0) en P1
      const zeroTempo = ti === 0 ? mb?.tempoChanges.find((tc) => tc.tickOffset === 0) : undefined;
      if (zeroTempo) {
        out.push(
          `      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${zeroTempo.bpm}</per-minute></metronome></direction-type><sound tempo="${zeroTempo.bpm}"/></direction>`
        );
      }

      const midBarTempos =
        ti === 0 && mb
          ? mb.tempoChanges
              .filter((tc) => tc.tickOffset > 0)
              .sort((a, b) => a.tickOffset - b.tickOffset)
          : [];
      let nextMidTempoIdx = 0;

      const emitVoiceNotes = (
        voice: (typeof bar.voices)[number],
        vi: number,
        xmlVoice: number,
        staffNumber?: 1 | 2,
        noteFilter?: (midi: number) => boolean
      ) => {
        const staffXml = staffNumber !== undefined ? `<staff>${staffNumber}</staff>` : '';
        const isPrimaryEmit = vi === 0 && (staffNumber === undefined || staffNumber === 1);
        const tupletMarkers = computeTupletMarkers(voice.beats);
        let voiceTickCursor = 0;

        voice.beats.forEach((beat, bti) => {
          const dur = Math.max(1, ticksToNumberFloor(scoreBeatTicks(beat)));
          const typeName = durationTypeName(beat.duration);
          const dotsXml = '<dot/>'.repeat(beat.dots);
          const tupletXml = beat.tuplet
            ? `<time-modification><actual-notes>${beat.tuplet.enter}</actual-notes><normal-notes>${beat.tuplet.in}</normal-notes></time-modification>`
            : '';
          const tMark = tupletMarkers[bti] ?? { start: false, stop: false };

          if (isPrimaryEmit) {
            while (
              nextMidTempoIdx < midBarTempos.length &&
              midBarTempos[nextMidTempoIdx]!.tickOffset <= voiceTickCursor
            ) {
              const tc = midBarTempos[nextMidTempoIdx++]!;
              out.push(
                `      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${tc.bpm}</per-minute></metronome></direction-type><sound tempo="${tc.bpm}"/></direction>`
              );
            }
            if (beat.dynamic && beat.dynamic !== lastDynamic) {
              lastDynamic = beat.dynamic;
              out.push(
                `      <direction placement="below"><direction-type><dynamics><${beat.dynamic}/></dynamics></direction-type></direction>`
              );
            }
            if (beat.chordSymbol) {
              const harmonyXml = buildHarmonyXml(beat.chordSymbol);
              if (harmonyXml) out.push(harmonyXml);
            }
          }

          const notesToEmit =
            beat.isRest || beat.notes.length === 0
              ? []
              : noteFilter
                ? beat.notes.filter((n) => noteFilter(n.midi))
                : beat.notes;

          if (notesToEmit.length === 0) {
            const restNotations: string[] = [];
            if (tMark.start) restNotations.push('<tuplet type="start" bracket="yes"/>');
            if (tMark.stop) restNotations.push('<tuplet type="stop"/>');
            const restNotationsXml =
              restNotations.length > 0 ? `<notations>${restNotations.join('')}</notations>` : '';
            out.push(
              `      <note><rest/><duration>${dur}</duration><voice>${xmlVoice}</voice><type>${typeName}</type>${dotsXml}${tupletXml}${staffXml}${restNotationsXml}</note>`
            );
            voiceTickCursor += dur;
            return;
          }

          notesToEmit.forEach((note, ni) => {
            const key = notePosKey(bi, vi, bti, ni);
            const tieStart = links.tieOriginKeys.has(key);
            const tieStop = note.tieDestination;

            out.push('      <note>');
            if (ni > 0) out.push('        <chord/>');
            if (track.isPercussion) {
              out.push(
                '        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>'
              );
            } else {
              const written =
                note.spelledAccidental !== undefined
                  ? pitchNameFromAccidental(note.midi, note.spelledAccidental)
                  : undefined;
              const sp = spellMidi(
                note.midi,
                written ??
                  ((mb?.keySignature.fifths ?? 0) < 0
                    ? defaultFlatPitchName(note.midi)
                    : defaultSharpPitchName(note.midi))
              );
              out.push('        <pitch>');
              out.push(`          <step>${sp.letter}</step>`);
              if (sp.accidental !== 0) out.push(`          <alter>${sp.accidental}</alter>`);
              out.push(`          <octave>${sp.octave}</octave>`);
              out.push('        </pitch>');
            }
            out.push(`        <duration>${dur}</duration>`);
            if (tieStop) out.push('        <tie type="stop"/>');
            if (tieStart) out.push('        <tie type="start"/>');
            out.push(`        <voice>${xmlVoice}</voice>`);
            out.push(`        <type>${typeName}</type>`);
            if (dotsXml) out.push(`        ${dotsXml}`);
            if (tupletXml) out.push(`        ${tupletXml}`);
            if (note.deadNote) {
              out.push('        <notehead>x</notehead>');
            } else if (note.ghostNote) {
              out.push('        <notehead parentheses="yes">normal</notehead>');
            }
            if (staffXml) out.push(`        ${staffXml}`);

            const technical: string[] = [];
            if (!track.isPercussion && track.tuning.length > 0) {
              const xmlStr = Math.max(1, track.tuning.length - note.stringIndex);
              technical.push(`<string>${xmlStr}</string>`);
              technical.push(`<fret>${note.fret}</fret>`);
            }
            const hpStartTech = links.hpStart.get(key) ?? (note.hammerOrPull ? 'hammer-on' : undefined);
            const hpStopTech = links.hpStop.get(key);
            if (hpStopTech) technical.push(`<${hpStopTech} number="1" type="stop"/>`);
            if (hpStartTech) technical.push(`<${hpStartTech} number="1" type="start"/>`);
            for (const bLine of buildBendsXml(note)) {
              technical.push(bLine.trim());
            }
            if (note.palmMute || beat.palmMute) technical.push('<palm-mute/>');
            if (note.harmonic) {
              if (note.harmonic === 'natural') {
                technical.push('<harmonic><natural/></harmonic>');
              } else {
                technical.push('<harmonic><artificial/></harmonic>');
              }
            }
            if (note.leftHandFinger !== undefined) {
              technical.push(`<fingering>${note.leftHandFinger}</fingering>`);
            }
            if (note.rightHandFinger !== undefined) {
              technical.push(`<pluck>${note.rightHandFinger}</pluck>`);
            }

            const articulations: string[] = [];
            if (note.staccato) articulations.push('<staccato/>');
            if (note.accent === 'normal') articulations.push('<accent/>');
            if (note.accent === 'heavy') articulations.push('<strong-accent/>');

            const notations: string[] = [];
            if (tieStop) notations.push('<tied type="stop"/>');
            if (tieStart) notations.push('<tied type="start"/>');
            if (links.slideStopKeys.has(key)) notations.push('<slide type="stop" number="1"/>');
            if (links.slideStartKeys.has(key)) notations.push('<slide type="start" number="1"/>');
            if (ni === 0 && tMark.start) notations.push('<tuplet type="start" bracket="yes"/>');
            if (ni === 0 && tMark.stop) notations.push('<tuplet type="stop"/>');

            if (notations.length > 0 || technical.length > 0 || articulations.length > 0) {
              out.push('        <notations>');
              for (const nItem of notations) out.push(`          ${nItem}`);
              if (technical.length > 0) {
                out.push('        <technical>');
                for (const tItem of technical) out.push(`          ${tItem}`);
                out.push('        </technical>');
              }
              if (articulations.length > 0) {
                out.push('        <articulations>');
                for (const aItem of articulations) out.push(`          ${aItem}`);
                out.push('        </articulations>');
              }
              out.push('        </notations>');
            }

            if (ni === 0 && isPrimaryEmit && beat.lyrics) {
              out.push(
                `        <lyric number="1"><syllabic>single</syllabic><text>${xmlEscape(beat.lyrics)}</text></lyric>`
              );
            }

            if (note.palmMute || beat.palmMute || note.deadNote) {
              out.push(
                `        <play><mute>${note.deadNote ? 'straight' : 'palm'}</mute></play>`
              );
            }

            out.push('      </note>');
          });

          voiceTickCursor += dur;
        });
      };

      bar.voices.forEach((voice, vi) => {
        if (voice.beats.length === 0) return;
        if (vi > 0) {
          out.push(`      <backup><duration>${barCap}</duration></backup>`);
        }
        if (isGrandStaff) {
          emitVoiceNotes(voice, vi, vi + 1, 1, (midi) => midi >= 60);
          out.push(`      <backup><duration>${barCap}</duration></backup>`);
          emitVoiceNotes(voice, vi, bar.voices.length + vi + 1, 2, (midi) => midi < 60);
        } else {
          emitVoiceNotes(voice, vi, vi + 1);
        }
      });

      // Barra de repetición / casilla derecha / barra doble
      const nextMb = bi + 1 < doc.masterBars.length ? doc.masterBars[bi + 1] : undefined;
      const nextEndingKey = formatEndingNumbers(nextMb?.alternateEndings ?? []);
      const endingStopsHere =
        curEndings.length > 0 && (curEndingKey !== nextEndingKey || (mb?.repeatEndCount ?? 0) > 1);
      const hasRightRepeat = (mb?.repeatEndCount ?? 0) > 1;
      if (hasRightRepeat || endingStopsHere || mb?.isDoubleBar) {
        out.push('      <barline location="right">');
        if (hasRightRepeat) {
          out.push('        <bar-style>light-heavy</bar-style>');
        } else if (mb?.isDoubleBar) {
          out.push('        <bar-style>light-light</bar-style>');
        }
        if (endingStopsHere) {
          const endType = hasRightRepeat ? 'stop' : 'discontinue';
          out.push(`        <ending number="${curEndingKey}" type="${endType}"/>`);
        }
        if (hasRightRepeat) {
          out.push(`        <repeat direction="backward" times="${mb!.repeatEndCount}"/>`);
        }
        out.push('      </barline>');
      }

      out.push('    </measure>');
    });

    out.push('  </part>');
  });

  out.push('</score-partwise>');
  return out.join('\n');
}

export function exportMusicXmlBytes(doc: ScoreDocument): Uint8Array {
  return strToU8(exportMusicXmlString(doc));
}

export function exportMxlBytes(doc: ScoreDocument): Uint8Array {
  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/>
  </rootfiles>
</container>`;
  return zipSync({
    'META-INF/container.xml': strToU8(containerXml),
    'score.musicxml': exportMusicXmlBytes(doc),
  });
}
