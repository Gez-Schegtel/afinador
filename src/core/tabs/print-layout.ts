// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Cálculos puros de maquetación en papel, nombres de archivo, reglas `@page` y persistencia
 * de opciones para la exportación de partituras a PDF sin recortes (Spec 030).
 * Módulo 100 % puro sin dependencias de DOM, React ni navegador.
 */

import { formatPitchName } from '../music/spelling';
import type { ScoreDocument } from './model';

export type PdfPaperSize = 'a4' | 'letter';
export type PdfOrientation = 'portrait' | 'landscape';
export type PdfStaveMode = 'Tab' | 'ScoreTab' | 'Score';
export type PdfTrackSelectionMode = 'current' | 'all' | 'custom';

export const DEFAULT_PRINT_MARGIN_MM = 15;
export const PDF_EXPORT_STORAGE_KEY = 'endurend_pdf_export';
export const PDF_SCALE_OPTIONS = [0.7, 0.8, 0.9, 1.0, 1.1] as const;

export const PRINT_PAPER_DIMENSIONS_MM: Readonly<
  Record<PdfPaperSize, { readonly widthMm: number; readonly heightMm: number; readonly cssSize: string }>
> = {
  a4: { widthMm: 210, heightMm: 297, cssSize: 'A4' },
  letter: { widthMm: 215.9, heightMm: 279.4, cssSize: 'letter' },
};

export interface PrintableWidthInput {
  readonly paper: PdfPaperSize;
  readonly orientation: PdfOrientation;
  readonly marginMm?: number;
}

/**
 * Calcula el ancho útil de impresión en píxeles CSS (a 96 px/pulgada) restando ambos márgenes.
 * Ejemplo: A4 vertical (`210 mm`, margen `15 mm`) → `180 mm` → `680 px`.
 */
export function printableWidthPx({
  paper,
  orientation,
  marginMm = DEFAULT_PRINT_MARGIN_MM,
}: PrintableWidthInput): number {
  const dims = PRINT_PAPER_DIMENSIONS_MM[paper];
  const pageWidthMm = orientation === 'landscape' ? dims.heightMm : dims.widthMm;
  const usableMm = Math.max(10, pageWidthMm - 2 * marginMm);
  return Math.floor((usableMm * 96) / 25.4);
}

function stripControlAndInvalidChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    const code = ch.charCodeAt(0);
    out += code < 32 || '\\/:*?"<>|'.includes(ch) ? '_' : ch;
  }
  return out;
}

/**
 * Normaliza el título de la partitura en un nombre de archivo `.pdf` seguro conservando acentos.
 */
export function pdfFileName(title: string): string {
  const collapsed = title.trim().replace(/\s+/g, ' ');
  const withoutExt = collapsed.replace(/\.pdf$/i, '');
  const cleaned = stripControlAndInvalidChars(withoutExt)
    .replace(/_+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[\s._]+|[\s._]+$/g, '');
  const stem = cleaned || 'partitura';
  return `${stem}.pdf`;
}

export interface PersistedPdfExportOptions {
  readonly paper: PdfPaperSize;
  readonly orientation: PdfOrientation;
  readonly staveProfile: PdfStaveMode;
  readonly scale: number;
  readonly showHeader: boolean;
  readonly showPageNumbers: boolean;
}

const VALID_STAVE_MODES: ReadonlySet<PdfStaveMode> = new Set(['Tab', 'ScoreTab', 'Score']);

function defaultPdfExportOptions(fallbackStaveProfile: PdfStaveMode): PersistedPdfExportOptions {
  return {
    paper: 'a4',
    orientation: 'portrait',
    staveProfile: fallbackStaveProfile,
    scale: 0.8,
    showHeader: true,
    showPageNumbers: true,
  };
}

/**
 * Parsea de forma resiliente las opciones guardadas en `endurend_pdf_export` (sin pistas).
 */
export function parsePdfExportOptions(
  raw: string | null,
  fallbackStaveProfile: PdfStaveMode = 'ScoreTab'
): PersistedPdfExportOptions {
  const defaults = defaultPdfExportOptions(fallbackStaveProfile);
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof PersistedPdfExportOptions, unknown>>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const paper: PdfPaperSize = parsed.paper === 'letter' ? 'letter' : 'a4';
    const orientation: PdfOrientation =
      parsed.orientation === 'landscape' ? 'landscape' : 'portrait';
    const staveProfile: PdfStaveMode =
      typeof parsed.staveProfile === 'string' && VALID_STAVE_MODES.has(parsed.staveProfile as PdfStaveMode)
        ? (parsed.staveProfile as PdfStaveMode)
        : defaults.staveProfile;
    const scale =
      typeof parsed.scale === 'number' &&
      (PDF_SCALE_OPTIONS as readonly number[]).includes(parsed.scale)
        ? parsed.scale
        : defaults.scale;
    const showHeader =
      typeof parsed.showHeader === 'boolean' ? parsed.showHeader : defaults.showHeader;
    const showPageNumbers =
      typeof parsed.showPageNumbers === 'boolean'
        ? parsed.showPageNumbers
        : defaults.showPageNumbers;

    return {
      paper,
      orientation,
      staveProfile,
      scale,
      showHeader,
      showPageNumbers,
    };
  } catch {
    return defaults;
  }
}

/** Serializa exclusivamente las 6 opciones persistibles de Spec 030 §2.5 (excluyendo pistas). */
export function serializePdfExportOptions(options: PersistedPdfExportOptions): string {
  const payload: PersistedPdfExportOptions = {
    paper: options.paper,
    orientation: options.orientation,
    staveProfile: options.staveProfile,
    scale: options.scale,
    showHeader: options.showHeader,
    showPageNumbers: options.showPageNumbers,
  };
  return JSON.stringify(payload);
}

export interface PageCssRuleOptions {
  readonly paper: PdfPaperSize;
  readonly orientation: PdfOrientation;
  readonly marginMm?: number;
  readonly showPageNumbers: boolean;
}

/**
 * Genera la regla `@page` dinámica con tamaño de hoja, orientación, márgenes de 15 mm
 * y pie de página «Página N de M» opcional.
 */
export function buildPageCssRule({
  paper,
  orientation,
  marginMm = DEFAULT_PRINT_MARGIN_MM,
  showPageNumbers,
}: PageCssRuleOptions): string {
  const { cssSize } = PRINT_PAPER_DIMENSIONS_MM[paper];
  const bottomRule = showPageNumbers
    ? `@bottom-center { content: "Página " counter(page) " de " counter(pages); font-family: system-ui, -apple-system, sans-serif; font-size: 9pt; color: #333333; }`
    : `@bottom-center { content: none; }`;
  return `@page {\n  size: ${cssSize} ${orientation};\n  margin: ${marginMm}mm;\n  background: #ffffff;\n  ${bottomRule}\n}`;
}

/** Resuelve los índices de pistas válidos y ordenados según el modo elegido en el diálogo. */
export function resolveSelectedTrackIndices(
  doc: ScoreDocument,
  mode: PdfTrackSelectionMode,
  activeTrackIndex: number,
  customIndices: readonly number[]
): number[] {
  const count = doc.tracks.length;
  if (count === 0) return [];
  if (mode === 'all') {
    return doc.tracks.map((_, idx) => idx);
  }
  if (mode === 'custom') {
    const valid = new Set<number>();
    for (const idx of customIndices) {
      if (Number.isInteger(idx) && idx >= 0 && idx < count) {
        valid.add(idx);
      }
    }
    return [...valid].sort((a, b) => a - b);
  }
  const clamped = Math.max(0, Math.min(count - 1, activeTrackIndex));
  return [clamped];
}

export interface PrintHeaderMeta {
  readonly title: string;
  readonly subtitle: string;
  readonly artist: string;
  readonly tuningLabel: string;
  readonly capoLabel: string;
  readonly tempoLabel: string;
  readonly tracksLabel: string;
}

/** Construye los metadatos del encabezado impreso para la primera página (Spec 030 §2.1). */
export function buildPrintHeaderMeta(
  doc: ScoreDocument,
  selectedTrackIndices: readonly number[]
): PrintHeaderMeta {
  const tracks = selectedTrackIndices
    .map((idx) => doc.tracks[idx])
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const fallbackTrack = doc.tracks[0];
  const effectiveTracks = tracks.length > 0 ? tracks : fallbackTrack ? [fallbackTrack] : [];

  const tuningDescriptions = effectiveTracks.map((t) =>
    t.isPercussion
      ? 'Percusión GM'
      : t.tuning.length > 0
        ? t.tuning.map(formatPitchName).join(' ')
        : 'Estándar'
  );
  const uniqueTunings = [...new Set(tuningDescriptions)];
  const tuningLabel =
    effectiveTracks.length > 1 && uniqueTunings.length > 1
      ? effectiveTracks.map((t, i) => `${t.name}: ${tuningDescriptions[i]}`).join(' · ')
      : (uniqueTunings[0] ?? 'Estándar');

  const capos = effectiveTracks.filter((t) => !t.isPercussion).map((t) => t.capo);
  const activeCapos = capos.filter((c) => c > 0);
  const capoLabel =
    activeCapos.length > 0
      ? `Cejilla traste ${[...new Set(activeCapos)].join('/')}`
      : 'Sin cejilla';

  const bpm = doc.masterBars[0]?.tempoChanges[0]?.bpm ?? 100;
  const tempoLabel = `${bpm} BPM`;
  const tracksLabel = effectiveTracks.map((t) => t.name).join(', ');

  return {
    title: doc.title.trim() || 'Sin título',
    subtitle: doc.subtitle.trim(),
    artist: doc.artist.trim(),
    tuningLabel,
    capoLabel,
    tempoLabel,
    tracksLabel,
  };
}
