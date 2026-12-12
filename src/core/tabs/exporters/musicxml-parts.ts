// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Piezas del exportador MusicXML 4.0: escape de texto, duraciones, ligaduras y slides entre notas,
 * swing, acordes, bends, direcciones, finales alternativos, tresillos y atributos del pentagrama
 * (Specs 014 y 021).
 */

import type { MasterBar, ScoreBeat, ScoreNote, ScoreTrack, TripletFeel } from '../model';
import { beatDurationTicks, PPQ, ticksToNumberFloor, type BaseDuration } from '../rhythm';

export function xmlEscape(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function durationTypeName(d: BaseDuration): string {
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

export function notePosKey(barIdx: number, voiceIdx: number, beatIdx: number, noteIdx: number): string {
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
export function collectTrackLinks(track: ScoreTrack): TrackNoteLinks {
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

export function buildSwingXml(feel: TripletFeel | undefined): string | null {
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

export function buildHarmonyXml(symbol: string): string | null {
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

export function buildBendsXml(note: ScoreNote): string[] {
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

export function buildDirectionsAttrsXml(mb: MasterBar): string {
  const dirs = mb.directions ?? [];
  const attrs: string[] = [];
  if (dirs.includes('dc')) attrs.push('dacapo="yes"');
  if (dirs.includes('ds')) attrs.push('dalsegno="yes"');
  if (dirs.includes('segno')) attrs.push('segno="segno"');
  if (dirs.includes('coda')) attrs.push('coda="coda"');
  if (dirs.includes('fine')) attrs.push('fine="yes"');
  return attrs.join(' ');
}

export function formatEndingNumbers(endings: readonly number[]): string {
  return [...endings].sort((a, b) => a - b).join(',');
}

/** Calcula para cada índice de pulso si inicia y/o cierra un corchete de tresillo/grupo irregular. */
export function computeTupletMarkers(beats: readonly ScoreBeat[]): Array<{ start: boolean; stop: boolean }> {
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

export function buildStaffAttributesXml(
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
