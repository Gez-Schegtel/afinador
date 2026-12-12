// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generadores puros de descripciones accesibles para lector de pantalla (Spec 024):
 * diagramas de acordes, posiciones de escalas/diapasón, lecturas del afinador y compás en práctica.
 * 100 % puro sin dependencias de React ni del DOM.
 */

import {
  chordNameEs,
  chordNameWithBassEs,
  spellChord,
  type ChordQuality,
} from './chords';
import { intervalLabel } from './intervals';
import type { ChromaticMatch } from './notes';
import {
  defaultSharpPitchName,
  spokenPitchName,
  mod12,
  pitchClassOf,
  spelledToMidi,
  type PitchName,
  type SpelledNote,
} from './spelling';
import type { TuningDefinition } from './tunings';
import type { Voicing } from './voicings';
import type { FrettedScaleNote } from '../tabs/scale-fingering';

function resolveTuningNotes(
  tuning: TuningDefinition | readonly SpelledNote[]
): readonly SpelledNote[] {
  return 'notes' in tuning ? tuning.notes : tuning;
}

function formatDegreeEs(rawDegree: string): string {
  const normalized = rawDegree.replace(/b/g, '♭').replace(/#/g, '♯');
  if (normalized === '1') return 'fundamental';
  const match = /^([♭♯𝄫𝄪]*)(\d+)$/u.exec(normalized);
  if (!match) return normalized;
  return `${match[1]}${match[2]}.ª`;
}

export interface DescribeVoicingOptions {
  readonly root?: PitchName;
  readonly quality?: ChordQuality;
  readonly bass?: PitchName;
  readonly chordName?: string;
}

/**
 * Describe un diagrama de acorde en español con posición y cuerda por cuerda (Spec 024 §2.3).
 * Ejemplo (C mayor abierto):
 * «C mayor, posición abierta: 6.ª cuerda muda, 5.ª traste 3 (C, fundamental), …»
 */
export function describeVoicing(
  voicing: Voicing,
  tuning: TuningDefinition | readonly SpelledNote[],
  options: DescribeVoicingOptions = {}
): string {
  const tuningNotes = resolveTuningNotes(tuning);
  const nStrings = tuningNotes.length;

  let bassDegree: number | null = null;
  if (options.root && options.quality && options.bass) {
    const rootPc = pitchClassOf(options.root);
    const bassPc = pitchClassOf(options.bass);
    const matchedIv = options.quality.intervals.find(
      (iv) => mod12(rootPc + iv.semitones) === bassPc
    );
    bassDegree = matchedIv?.degree ?? null;
  }

  const title =
    options.root && options.quality
      ? options.bass
        ? chordNameWithBassEs(options.root, options.quality, options.bass, bassDegree, spokenPitchName)
        : chordNameEs(options.root, options.quality, spokenPitchName)
      : options.chordName ?? 'Acorde';

  const posText =
    voicing.position === 0 ? 'posición abierta' : `posición en traste ${voicing.position}`;

  const pcInfo = new Map<number, { readonly pitch: PitchName; readonly degreeEs: string }>();
  if (options.root && options.quality) {
    const spelled = spellChord(options.root, options.quality);
    options.quality.intervals.forEach((iv, idx) => {
      const pitch = spelled[idx];
      if (!pitch) return;
      const pc = pitchClassOf(pitch);
      if (!pcInfo.has(pc)) {
        pcInfo.set(pc, { pitch, degreeEs: formatDegreeEs(intervalLabel(iv)) });
      }
    });
    if (options.bass) {
      const bassPc = pitchClassOf(options.bass);
      if (!pcInfo.has(bassPc)) {
        pcInfo.set(bassPc, { pitch: options.bass, degreeEs: 'bajo' });
      }
    }
  }

  const seenPcs = new Set<number>();
  const parts: string[] = [];

  for (let i = 0; i < nStrings; i++) {
    const stringNumber = nStrings - i;
    const prefix = i === 0 ? `${stringNumber}.ª cuerda` : `${stringNumber}.ª`;
    const fret = voicing.frets[i] ?? null;
    if (fret === null) {
      parts.push(`${prefix} muda`);
      continue;
    }

    const openMidi = spelledToMidi(tuningNotes[i]!);
    const midi = voicing.midis[i] ?? openMidi + fret;
    const pc = mod12(midi);
    const info = pcInfo.get(pc);
    const pitch = info?.pitch ?? defaultSharpPitchName(midi);
    const noteEs = spokenPitchName(pitch);

    const includeDegree = info !== undefined && !seenPcs.has(pc);
    seenPcs.add(pc);

    const noteParen = includeDegree ? `(${noteEs}, ${info.degreeEs})` : `(${noteEs})`;
    const fretDesc = fret === 0 ? 'al aire' : `traste ${fret}`;
    parts.push(`${prefix} ${fretDesc} ${noteParen}`);
  }

  return `${title}, ${posText}: ${parts.join(', ')}`;
}

/**
 * Describe una posición de escala o arpegio cuerda por cuerda (Spec 024 §2.3).
 * Ejemplo: «6.ª cuerda: trastes 5 (A, tónica) y 8 (C, ♭3); …»
 */
export function describeScalePosition(
  notes: readonly FrettedScaleNote[],
  tuning: readonly SpelledNote[],
  header?: string
): string {
  const nStrings = tuning.length;
  const byString = new Map<number, FrettedScaleNote[]>();
  for (const n of notes) {
    const list = byString.get(n.stringIndex) ?? [];
    list.push(n);
    byString.set(n.stringIndex, list);
  }

  const stringChunks: string[] = [];
  for (let i = 0; i < nStrings; i++) {
    const list = byString.get(i);
    if (!list || list.length === 0) continue;
    const sorted = [...list].sort((a, b) => a.fret - b.fret);
    const formatted = sorted.map((n) => {
      const roleText = n.role === 'root' || n.degreeLabel === '1' ? 'tónica' : n.degreeLabel;
      const fretText = n.fret === 0 ? 'al aire' : String(n.fret);
      return `${fretText} (${spokenPitchName(n.pitch)}, ${roleText})`;
    });
    const listText =
      formatted.length === 1
        ? `traste ${formatted[0]}`
        : `trastes ${formatted.slice(0, -1).join(', ')} y ${formatted[formatted.length - 1]}`;
    stringChunks.push(`${nStrings - i}.ª cuerda: ${listText}`);
  }

  const body = stringChunks.join('; ');
  if (!header) return body;
  return body ? `${header}: ${body}` : header;
}

/** Describe de forma resumida las notas activas en un diapasón interactivo. */
export function describeFretboardState(
  tuning: readonly SpelledNote[],
  activeNotes: readonly { readonly stringIndex: number; readonly fret: number }[],
  labelPrefix = 'Diapasón en vivo'
): string {
  if (activeNotes.length === 0) {
    return `${labelPrefix}: sin notas sonando`;
  }
  const nStrings = tuning.length;
  const sorted = [...activeNotes].sort(
    (a, b) => a.stringIndex - b.stringIndex || a.fret - b.fret
  );
  const parts = sorted.map((n) => {
    const base = tuning[n.stringIndex];
    const midi = base ? spelledToMidi(base) + n.fret : 60 + n.fret;
    const noteEs = spokenPitchName(defaultSharpPitchName(midi));
    const strNum = nStrings - n.stringIndex;
    const pos = n.fret === 0 ? 'al aire' : `traste ${n.fret}`;
    return `${strNum}.ª ${pos} (${noteEs})`;
  });
  return `${labelPrefix}: ${parts.join(', ')}`;
}

/** Formatea una lectura cromática del afinador para la región `aria-live` (Spec 024 §2.2). */
export function formatTunerAnnouncement(match: ChromaticMatch | null): string {
  if (!match) return '';
  // En el modo Cuerdas se nombra la cuerda reconocida (Spec 044 §2.4).
  const stringPrefix = match.stringNumber ? `${match.stringNumber}.ª cuerda, ` : '';
  const noteLabel = `${stringPrefix}${spokenPitchName(match.note, match.note.octave)}`;
  if (match.direction === 'in-tune') {
    return `${noteLabel}, afinado`;
  }
  if (match.pendingInTune) {
    return `${noteLabel}, casi afinado`;
  }
  const absCents = Math.max(1, Math.round(Math.abs(match.cents)));
  const unit = absCents === 1 ? 'cent' : 'cents';
  const dir = match.direction === 'flat' ? 'bajo' : 'alto';
  return `${noteLabel}, ${absCents} ${unit} ${dir}`;
}

export interface TunerAnnouncementState {
  readonly text: string;
  readonly lastStateKey: string | null;
  readonly lastAnnouncedAtMs: number;
}

export const INITIAL_TUNER_ANNOUNCEMENT: TunerAnnouncementState = {
  text: '',
  lastStateKey: null,
  lastAnnouncedAtMs: -Infinity,
};

/**
 * Actualiza el texto de la región `aria-live` del afinador como máximo una vez cada `minIntervalMs`
 * (1000 ms por defecto) y únicamente cuando cambia la nota o el estado de afinación.
 */
export function stepTunerAnnouncement(
  prev: TunerAnnouncementState,
  match: ChromaticMatch | null,
  nowMs: number,
  minIntervalMs = 1000
): TunerAnnouncementState {
  if (!match) {
    if (prev.lastStateKey === null) return prev;
    return { ...prev, lastStateKey: null };
  }
  const stateKey = `${match.note.midi}:${match.direction}:${match.pendingInTune ? 1 : 0}:${match.stringNumber ?? 0}`;
  if (stateKey === prev.lastStateKey) {
    return prev;
  }
  if (nowMs - prev.lastAnnouncedAtMs < minIntervalMs) {
    return prev;
  }
  return {
    text: formatTunerAnnouncement(match),
    lastStateKey: stateKey,
    lastAnnouncedAtMs: nowMs,
  };
}

/** Formatea un anuncio discreto de compás y tiempo en Práctica al pausar o saltar (Spec 024 §2.3). */
export function formatPracticeAnnouncement(
  kind: 'paused' | 'jump',
  barIndex: number,
  totalBars: number,
  timeLabel: string
): string {
  const safeTotal = Math.max(1, totalBars);
  const safeBar = Math.max(1, Math.min(safeTotal, barIndex + 1));
  if (kind === 'paused') {
    return `En pausa, compás ${safeBar} de ${safeTotal}, ${timeLabel}`;
  }
  return `Compás ${safeBar} de ${safeTotal}, ${timeLabel}`;
}
