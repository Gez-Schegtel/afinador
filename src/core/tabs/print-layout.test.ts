// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { getFactoryExamples } from './factory-examples';
import {
  DEFAULT_PRINT_MARGIN_MM,
  buildPageCssRule,
  buildPrintHeaderMeta,
  parsePdfExportOptions,
  pdfFileName,
  printableWidthPx,
  resolveSelectedTrackIndices,
  serializePdfExportOptions,
} from './print-layout';

describe('print-layout (Spec 030)', () => {
  it('calcula el ancho útil en píxeles (96 dpi) para A4 y Carta en vertical y horizontal con márgenes de 15 mm', () => {
    expect(DEFAULT_PRINT_MARGIN_MM).toBe(15);
    expect(printableWidthPx({ paper: 'a4', orientation: 'portrait' })).toBe(680);
    expect(printableWidthPx({ paper: 'a4', orientation: 'landscape' })).toBe(1009);
    expect(printableWidthPx({ paper: 'letter', orientation: 'portrait' })).toBe(702);
    expect(printableWidthPx({ paper: 'letter', orientation: 'landscape' })).toBe(942);
  });

  it('genera pdfFileName seguro reemplazando caracteres inválidos y conservando acentos', () => {
    expect(pdfFileName('Modo Dórico en Re (Grupos de 3 + Vamp Dm7)')).toBe(
      'Modo Dórico en Re (Grupos de 3 + Vamp Dm7).pdf'
    );
    expect(pdfFileName('Canción: Ñandú / Test?*<>|')).toBe('Canción_ Ñandú _ Test.pdf');
    expect(pdfFileName('Ya termina.pdf')).toBe('Ya termina.pdf');
    expect(pdfFileName('   ///   ')).toBe('partitura.pdf');
  });

  it('valida, carga y serializa opciones persistibles sin guardar selección de pistas', () => {
    expect(parsePdfExportOptions(null, 'Tab')).toEqual({
      paper: 'a4',
      orientation: 'portrait',
      staveProfile: 'Tab',
      scale: 0.8,
      showHeader: true,
      showPageNumbers: true,
    });

    expect(parsePdfExportOptions('{corrupt', 'Score')).toEqual({
      paper: 'a4',
      orientation: 'portrait',
      staveProfile: 'Score',
      scale: 0.8,
      showHeader: true,
      showPageNumbers: true,
    });

    const json = serializePdfExportOptions({
      paper: 'letter',
      orientation: 'landscape',
      staveProfile: 'Score',
      scale: 1.1,
      showHeader: false,
      showPageNumbers: true,
    });
    expect(parsePdfExportOptions(json)).toEqual({
      paper: 'letter',
      orientation: 'landscape',
      staveProfile: 'Score',
      scale: 1.1,
      showHeader: false,
      showPageNumbers: true,
    });
    expect(json).not.toContain('track');
  });

  it('arma la regla @page con tamaño, orientación, margen de 15 mm y pie «Página N de M» opcional', () => {
    const withNumbers = buildPageCssRule({
      paper: 'a4',
      orientation: 'portrait',
      showPageNumbers: true,
    });
    expect(withNumbers).toContain('size: A4 portrait');
    expect(withNumbers).toContain('margin: 15mm');
    expect(withNumbers).toContain('counter(page)');
    expect(withNumbers).toContain('counter(pages)');

    const withoutNumbers = buildPageCssRule({
      paper: 'letter',
      orientation: 'landscape',
      showPageNumbers: false,
    });
    expect(withoutNumbers).toContain('size: letter landscape');
    expect(withoutNumbers).toContain('@bottom-center { content: none; }');
  });

  it('resuelve pistas seleccionadas y arma los metadatos del encabezado', () => {
    const dorian = getFactoryExamples().find((d) => d.id === 'factory-05-dorian-d')!;
    expect(resolveSelectedTrackIndices(dorian, 'current', 1, [])).toEqual([1]);
    expect(resolveSelectedTrackIndices(dorian, 'all', 0, [])).toEqual([0, 1, 2]);
    expect(resolveSelectedTrackIndices(dorian, 'custom', 0, [2, 0, 99])).toEqual([0, 2]);

    const meta = buildPrintHeaderMeta(dorian, [0]);
    expect(meta.title).toBe(dorian.title);
    expect(meta.subtitle).toBe(dorian.subtitle);
    expect(meta.tuningLabel).toContain('E');
    expect(meta.tempoLabel).toBe('105 BPM');
  });
});
