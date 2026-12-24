// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Exportador puro a MusicXML 4.0 (`.musicxml`) y formato comprimido `.mxl` en PPQ = 960
 * (Specs 014, 020 y 021): cambios de compás/armadura en cualquier compás, tempo,
 * ligaduras, repeticiones, casillas, tresillos, técnicas, dinámicas, cifrados, letras y swing.
 */

import { strToU8, zipSync } from 'fflate';
import { keySignatureAccidental } from '../../music/key-signature';
import type { Accidental } from '../../music/spelling';
import { resolveTrackClef, scoreBeatTicks, type ScoreDocument, type TripletFeel } from '../model';
import { barCapacityTicks, ticksToNumberFloor } from '../rhythm';
import { spellNoteForKeySignature } from '../staff-notation';
import {
  xmlEscape,
  durationTypeName,
  musicXmlAccidentalName,
  notePosKey,
  collectTrackLinks,
  buildSwingXml,
  buildHarmonyXml,
  buildBendsXml,
  buildDirectionsAttrsXml,
  formatEndingNumbers,
  computeTupletMarkers,
  buildStaffAttributesXml,
} from './musicxml-parts';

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
    // Sin `<score-instrument>`, el `id` de `<midi-instrument>` no apunta a nada y se pierde el instrumento.
    out.push(`      <score-instrument id="${pid}-I1">`);
    out.push(`        <instrument-name>${xmlEscape(track.name || pid)}</instrument-name>`);
    out.push('      </score-instrument>');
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
    const isGrandStaff = resolveTrackClef(track) === 'grand';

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
        out.push(...buildStaffAttributesXml(track, mb));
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

      const barAccMap = new Map<string, Accidental>();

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

          const isFermataBeat =
            Boolean(mb?.fermata) && vi === 0 && isPrimaryEmit && bti === voice.beats.length - 1;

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
            if (isFermataBeat) restNotations.push('<fermata type="upright"/>');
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
            const fifths = mb?.keySignature.fifths ?? 0;
            let accidentalXml = '';

            out.push('      <note>');
            if (ni > 0) out.push('        <chord/>');
            if (track.isPercussion) {
              out.push(
                '        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>'
              );
            } else {
              const sp = spellNoteForKeySignature(note.midi, fifths, note.spelledAccidental);
              const accKey = `${staffNumber ?? 1}:${sp.letter}:${sp.octave}`;
              const keyAcc = keySignatureAccidental(fifths, sp.letter);
              const activeAcc = barAccMap.has(accKey) ? barAccMap.get(accKey)! : keyAcc;
              if (sp.accidental !== activeAcc) {
                accidentalXml = `        <accidental>${musicXmlAccidentalName(sp.accidental)}</accidental>`;
                barAccMap.set(accKey, sp.accidental);
              }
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
            if (accidentalXml) out.push(accidentalXml);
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
            if (ni === 0 && isFermataBeat) notations.push('<fermata type="upright"/>');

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
