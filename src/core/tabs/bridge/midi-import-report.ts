// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tipos de inspección e informe de cambios al importar archivos MIDI y formateo puro en español
 * (Spec 031 §2.1 y §2.3).
 */

import { formatSpelledNote, type SpelledNote } from '../../music/spelling';
import { defaultSharpSpelling } from '../../music/spelling';
import type { TuningDefinition } from '../../music/tunings';

export type MidiTuningSource = 'embedded' | 'suggested' | 'user';
export type TrackFamilyLike = 'guitar' | 'bass' | 'drums' | 'keyboard' | 'other';

export interface MidiTrackInspection {
  readonly trackIndex: number;
  readonly name: string;
  readonly family: TrackFamilyLike;
  readonly noteCount: number;
  readonly lowestMidi: number | null;
  readonly highestMidi: number | null;
  readonly lowestNoteLabel: string | null;
  readonly highestNoteLabel: string | null;
  readonly embeddedTuning: readonly SpelledNote[] | null;
  readonly embeddedTuningLabel: string | null;
  readonly suggestedTuning: TuningDefinition | null;
}

export interface MidiFileInspection {
  readonly fileName: string;
  readonly title: string;
  readonly bpm: number;
  readonly timeSignature: string;
  readonly tracks: readonly MidiTrackInspection[];
  readonly needsTuningDialog: boolean;
}

export interface MidiTrackTuningOverride {
  readonly tuning: readonly SpelledNote[];
  readonly label: string;
  readonly source: MidiTuningSource;
}

export interface MidiImportOptions {
  readonly trackTunings?: Readonly<Record<number, MidiTrackTuningOverride>>;
  readonly customTunings?: readonly TuningDefinition[];
  readonly maxFret?: number;
}

export interface MidiImportTrackReport {
  readonly trackIndex: number;
  readonly trackName: string;
  readonly family: TrackFamilyLike;
  readonly tuningLabel?: string;
  readonly tuningSource?: MidiTuningSource;
  readonly lowestNoteLabel?: string | null;
  readonly octaveShiftedCount: number;
  readonly octaveShiftedBars: readonly number[];
  readonly droppedCount: number;
  readonly droppedBars: readonly number[];
  readonly roundedDurationCount: number;
  readonly roundedDurationBars: readonly number[];
  readonly importedAsNonTab?: 'keyboard';
}

export interface MidiImportReport {
  readonly tracks: readonly MidiImportTrackReport[];
  readonly hasChanges: boolean;
}

export interface FormattedMidiImportReport {
  readonly hasChanges: boolean;
  readonly headline: string;
  readonly tracks: readonly {
    readonly trackIndex: number;
    readonly trackName: string;
    readonly lines: readonly string[];
  }[];
}

export function formatMidiPitchLabel(midi: number | null): string | null {
  if (midi === null || !Number.isFinite(midi)) return null;
  return formatSpelledNote(defaultSharpSpelling(midi));
}

/** Formatea una lista de compases mostrando hasta 5 y después «y N más» (Spec 031 §2.3). */
export function formatBarList(bars: readonly number[]): string {
  if (bars.length === 0) return '';
  if (bars.length === 1) return `(compás ${bars[0]})`;
  if (bars.length <= 5) {
    return `(compases ${bars.slice(0, -1).join(', ')} y ${bars[bars.length - 1]})`;
  }
  return `(compases ${bars.slice(0, 5).join(', ')} y ${bars.length - 5} más)`;
}

/** Genera las líneas del informe para una pista (Spec 031 §2.3). */
export function formatMidiImportTrackLines(tr: MidiImportTrackReport): string[] {
  const lines: string[] = [];

  if (tr.importedAsNonTab === 'keyboard') {
    lines.push(`${tr.trackName}: importada como teclado (sin tablatura)`);
  } else if (tr.tuningLabel && tr.tuningSource) {
    if (tr.tuningSource === 'embedded') {
      lines.push(`${tr.trackName}: ${tr.tuningLabel} (la traía el archivo)`);
    } else if (tr.tuningSource === 'suggested') {
      const lowSuffix = tr.lowestNoteLabel ? `, ${tr.lowestNoteLabel}` : '';
      lines.push(`${tr.trackName}: ${tr.tuningLabel} (sugerida por la nota más grave${lowSuffix})`);
    } else {
      lines.push(`${tr.trackName}: ${tr.tuningLabel} (elegida al importar)`);
    }
  }

  if (tr.octaveShiftedCount > 0) {
    const noun =
      tr.octaveShiftedCount === 1 ? '1 nota se movió' : `${tr.octaveShiftedCount} notas se movieron`;
    const bars = formatBarList(tr.octaveShiftedBars);
    lines.push(`${noun} de octava para entrar en el mástil${bars ? ` ${bars}` : ''}`);
  }

  if (tr.droppedCount > 0) {
    const noun = tr.droppedCount === 1 ? '1 nota omitida' : `${tr.droppedCount} notas omitidas`;
    const bars = formatBarList(tr.droppedBars);
    lines.push(`${noun}: había más notas simultáneas que cuerdas${bars ? ` ${bars}` : ''}`);
  }

  if (tr.roundedDurationCount > 0) {
    const noun =
      tr.roundedDurationCount === 1
        ? '1 nota con duración redondeada'
        : `${tr.roundedDurationCount} notas con duración redondeada`;
    const bars = formatBarList(tr.roundedDurationBars);
    lines.push(`${noun} a la figura más cercana${bars ? ` ${bars}` : ''}`);
  }

  return lines;
}

/** Formatea el informe completo de importación MIDI (§2.3). */
export function formatMidiImportReport(report: MidiImportReport): FormattedMidiImportReport {
  if (!report.hasChanges) {
    return {
      hasChanges: false,
      headline: 'Importado sin cambios',
      tracks: [],
    };
  }

  const tracks = report.tracks
    .map((tr) => ({
      trackIndex: tr.trackIndex,
      trackName: tr.trackName,
      lines: formatMidiImportTrackLines(tr),
    }))
    .filter((tr) => tr.lines.length > 0);

  return {
    hasChanges: true,
    headline: 'Resumen de importación MIDI',
    tracks,
  };
}
