// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Diálogo «Exportar a PDF» y renderizador fuera de vista para impresión vectorial sin recortes
 * en Web, PWA y Android (Spec 030).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as alphaTab from '@coderline/alphatab/core';
import {
  createPrintSettings,
  staveProfileToAlphaTab,
} from '../../audio/alphatab-runtime';
import {
  setPrintPageStyle,
  setTemporaryDocumentTitle,
  startSystemPrint,
  type SystemPrintHandle,
} from '../../audio/print-bridge';
import { documentToAlphaTabScore } from '../../core/tabs/alphatab-bridge';
import type { ScoreDocument } from '../../core/tabs/model';
import {
  PDF_EXPORT_STORAGE_KEY,
  PDF_SCALE_OPTIONS,
  buildPageCssRule,
  buildPrintHeaderMeta,
  parsePdfExportOptions,
  pdfFileName,
  printableWidthPx,
  resolveSelectedTrackIndices,
  serializePdfExportOptions,
  type PdfOrientation,
  type PdfPaperSize,
  type PdfStaveMode,
  type PdfTrackSelectionMode,
  type PersistedPdfExportOptions,
} from '../../core/tabs/print-layout';
import { useDialogFocusTrap } from '../../shell/useDialogFocusTrap';

export interface PdfExportDialogProps {
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly defaultStaveProfile?: PdfStaveMode;
  readonly onClose: () => void;
}

interface PrintPreparationState {
  readonly renderedBars: number;
  readonly totalBars: number;
  readonly printReady: boolean;
  readonly trackIndices: readonly number[];
  readonly sheetWidthPx: number;
}

function loadInitialOptions(fallbackStave: PdfStaveMode): PersistedPdfExportOptions {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(PDF_EXPORT_STORAGE_KEY)
        : null;
    return parsePdfExportOptions(raw, fallbackStave);
  } catch {
    return parsePdfExportOptions(null, fallbackStave);
  }
}

export function PdfExportDialog({
  doc,
  activeTrackIndex,
  defaultStaveProfile = 'ScoreTab',
  onClose,
}: PdfExportDialogProps) {
  const [options, setOptions] = useState<PersistedPdfExportOptions>(() =>
    loadInitialOptions(defaultStaveProfile)
  );
  const [trackMode, setTrackMode] = useState<PdfTrackSelectionMode>('current');
  const [customTrackIndices, setCustomTrackIndices] = useState<number[]>(() =>
    doc.tracks.length > 0
      ? [Math.max(0, Math.min(doc.tracks.length - 1, activeTrackIndex))]
      : []
  );
  const [prep, setPrep] = useState<PrintPreparationState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const printScoreContainerRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const optionsRef = useRef(options);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const updateOptions = useCallback(
    (patch: Partial<PersistedPdfExportOptions>) => {
      setOptions((prev) => {
        const next: PersistedPdfExportOptions = { ...prev, ...patch };
        try {
          localStorage.setItem(PDF_EXPORT_STORAGE_KEY, serializePdfExportOptions(next));
        } catch {
          // Ignorar errores de almacenamiento privado
        }
        return next;
      });
    },
    []
  );

  const handleCancel = useCallback(() => {
    setPrep(null);
    onCloseRef.current();
  }, []);

  useDialogFocusTrap(dialogRef, handleCancel);

  const selectedTrackIndices = useMemo(
    () => resolveSelectedTrackIndices(doc, trackMode, activeTrackIndex, customTrackIndices),
    [doc, trackMode, activeTrackIndex, customTrackIndices]
  );

  const headerMeta = useMemo(
    () => buildPrintHeaderMeta(doc, selectedTrackIndices),
    [doc, selectedTrackIndices]
  );

  const totalBars = Math.max(1, doc.masterBars.length);
  const isPreparing = prep !== null;
  const canGenerate = !isPreparing && selectedTrackIndices.length > 0;

  const toggleCustomTrack = (idx: number) => {
    setCustomTrackIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleGenerate = () => {
    if (!canGenerate) return;
    setErrorMsg(null);
    const widthPx = printableWidthPx({
      paper: options.paper,
      orientation: options.orientation,
    });
    setPrep({
      renderedBars: 0,
      totalBars,
      printReady: false,
      trackIndices: selectedTrackIndices,
      sheetWidthPx: widthPx,
    });
    cancelBtnRef.current?.focus();
  };

  const isPreparingActive = prep !== null;
  const prepTrackKey = prep ? prep.trackIndices.join(',') : '';

  useEffect(() => {
    if (!isPreparingActive) return;
    const scoreContainer = printScoreContainerRef.current;
    if (!scoreContainer) return;

    const currentOptions = optionsRef.current;
    const trackIndices = prepTrackKey
      ? prepTrackKey.split(',').map((v) => Number.parseInt(v, 10))
      : [0];
    const barCount = Math.max(1, doc.masterBars.length);

    let cancelled = false;
    let cleaned = false;
    let effectUnmounted = false;
    let printHandle: SystemPrintHandle | null = null;
    let restoreTitle: (() => void) | null = null;
    let rafA = 0;
    let rafB = 0;

    document.body.classList.add('is-printing-score');
    const cleanPageCss = setPrintPageStyle(
      buildPageCssRule({
        paper: currentOptions.paper,
        orientation: currentOptions.orientation,
        showPageNumbers: currentOptions.showPageNumbers,
      })
    );

    const settings = createPrintSettings({
      scale: currentOptions.scale,
      staveProfile: staveProfileToAlphaTab(
        currentOptions.staveProfile,
        trackIndices.every((i) => doc.tracks[i]?.isPercussion)
      ),
    });
    const api = new alphaTab.AlphaTabApi(scoreContainer, settings);

    let unsubPartial: (() => void) | undefined;
    let unsubPost: (() => void) | undefined;
    let unsubError: (() => void) | undefined;

    const cleanupNow = () => {
      if (cleaned) return;
      cleaned = true;
      cancelled = true;
      if (rafA) cancelAnimationFrame(rafA);
      if (rafB) cancelAnimationFrame(rafB);
      unsubPartial?.();
      unsubPost?.();
      unsubError?.();
      printHandle?.cancel();
      restoreTitle?.();
      cleanPageCss();
      document.body.classList.remove('is-printing-score');
      api.destroy();
    };

    unsubPartial = api.renderer?.partialRenderFinished?.on((ev) => {
      if (cancelled || ev.lastMasterBarIndex < 0) return;
      const reached = Math.min(barCount, ev.lastMasterBarIndex + 1);
      setPrep((prev) =>
        prev && reached > prev.renderedBars ? { ...prev, renderedBars: reached } : prev
      );
    });

    unsubError = api.error?.on((err) => {
      if (cancelled) return;
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'No se pudo preparar la partitura para imprimir.';
      cleanupNow();
      setPrep(null);
      setErrorMsg(msg);
    });

    unsubPost = api.postRenderFinished?.on(() => {
      if (cancelled) return;
      setPrep((prev) =>
        prev ? { ...prev, renderedBars: barCount, printReady: true } : prev
      );

      rafA = requestAnimationFrame(() => {
        if (cancelled) return;
        rafB = requestAnimationFrame(() => {
          if (cancelled) return;
          const fileName = pdfFileName(doc.title);
          restoreTitle = setTemporaryDocumentTitle(fileName.replace(/\.pdf$/i, ''));
          printHandle = startSystemPrint(fileName);
          void printHandle.promise.then(() => {
            if (cancelled) return;
            cleanupNow();
            setPrep(null);
            onCloseRef.current();
          });
        });
      });
    });

    try {
      const score = documentToAlphaTabScore(doc);
      api.renderScore(score, trackIndices);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al maquetar la partitura.';
      cleanupNow();
      queueMicrotask(() => {
        if (!effectUnmounted) {
          setPrep(null);
          setErrorMsg(msg);
        }
      });
    }

    return () => {
      effectUnmounted = true;
      cleanupNow();
    };
  }, [doc, isPreparingActive, prepTrackKey]);

  return (
    <>
      <div
        ref={dialogRef}
        className="modal-backdrop pdf-export-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Exportar a PDF"
      >
        <section className="panel-card pdf-export-modal">
          <div className="tabs-toolbar">
            <strong className="pdf-export-title">Exportar a PDF</strong>
            <button
              type="button"
              className="chip-btn pdf-export-close"
              aria-label="Cerrar diálogo de PDF"
              onClick={handleCancel}
            >
              ×
            </button>
          </div>

          <p className="tuning-changes">
            PDF vectorial mediante «Guardar como PDF» del sistema, maquetado al ancho exacto del
            papel.
          </p>

          <div className="pdf-export-field">
            <span className="pdf-export-label">Hoja</span>
            <div className="preset-chips" role="group" aria-label="Hoja">
              {(
                [
                  ['a4', 'A4'],
                  ['letter', 'Carta'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`chip-btn ${options.paper === value ? 'is-active' : ''}`}
                  aria-pressed={options.paper === value}
                  disabled={isPreparing}
                  onClick={() => updateOptions({ paper: value as PdfPaperSize })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="pdf-export-field">
            <span className="pdf-export-label">Orientación</span>
            <div className="preset-chips" role="group" aria-label="Orientación">
              {(
                [
                  ['portrait', 'Vertical'],
                  ['landscape', 'Horizontal'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`chip-btn ${options.orientation === value ? 'is-active' : ''}`}
                  aria-pressed={options.orientation === value}
                  disabled={isPreparing}
                  onClick={() => updateOptions({ orientation: value as PdfOrientation })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="pdf-export-field">
            <span className="pdf-export-label">Pistas</span>
            <div className="preset-chips" role="group" aria-label="Pistas">
              {(
                [
                  ['current', 'Pista actual'],
                  ['all', 'Todas'],
                  ['custom', 'Elegir'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`chip-btn ${trackMode === value ? 'is-active' : ''}`}
                  aria-pressed={trackMode === value}
                  disabled={isPreparing}
                  onClick={() => setTrackMode(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {trackMode === 'custom' && (
              <div className="pdf-track-list" role="group" aria-label="Seleccionar pistas">
                {doc.tracks.map((track, idx) => (
                  <label key={track.id} className="toggle-row">
                    <input
                      type="checkbox"
                      checked={customTrackIndices.includes(idx)}
                      disabled={isPreparing}
                      onChange={() => toggleCustomTrack(idx)}
                    />
                    <span>{track.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <label className="pdf-export-field">
            <span className="pdf-export-label">Notación</span>
            <select
              className="target-select"
              aria-label="Notación"
              value={options.staveProfile}
              disabled={isPreparing}
              onChange={(e) => updateOptions({ staveProfile: e.target.value as PdfStaveMode })}
            >
              <option value="Tab">Tablatura</option>
              <option value="ScoreTab">Tablatura + pentagrama</option>
              <option value="Score">Pentagrama</option>
            </select>
          </label>

          <div className="pdf-export-field">
            <span className="pdf-export-label">Tamaño</span>
            <div className="preset-chips" role="group" aria-label="Tamaño">
              {PDF_SCALE_OPTIONS.map((scaleVal) => {
                const label = `${Math.round(scaleVal * 100)} %`;
                return (
                  <button
                    key={scaleVal}
                    type="button"
                    className={`chip-btn ${options.scale === scaleVal ? 'is-active' : ''}`}
                    aria-pressed={options.scale === scaleVal}
                    disabled={isPreparing}
                    onClick={() => updateOptions({ scale: scaleVal })}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={options.showHeader}
              disabled={isPreparing}
              onChange={(e) => updateOptions({ showHeader: e.target.checked })}
            />
            <span>Encabezado (título, subtítulo, artista, afinación, cejilla y tempo)</span>
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={options.showPageNumbers}
              disabled={isPreparing}
              onChange={(e) => updateOptions({ showPageNumbers: e.target.checked })}
            />
            <span>Números de página («Página N de M» al pie)</span>
          </label>

          {prep && (
            <p className="info-banner pdf-export-progress" role="status" aria-live="polite">
              Preparando PDF… (compás {prep.renderedBars} de {prep.totalBars})
            </p>
          )}

          {errorMsg && (
            <p className="error-banner" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="tabs-toolbar-actions pdf-export-actions">
            <button
              type="button"
              className="chip-btn is-active"
              disabled={!canGenerate}
              onClick={handleGenerate}
            >
              Generar PDF
            </button>
            <button
              ref={cancelBtnRef}
              type="button"
              className="chip-btn"
              onClick={handleCancel}
            >
              Cancelar
            </button>
          </div>
        </section>
      </div>

      {prep &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="print-sheet"
            style={{ width: `${prep.sheetWidthPx}px` }}
            data-print-ready={prep.printReady ? 'true' : 'false'}
            data-rendered-bars={String(prep.renderedBars)}
            data-total-bars={String(prep.totalBars)}
            aria-hidden="true"
          >
            {options.showHeader && (
              <header className="print-sheet-header">
                <h2 className="print-sheet-title">{headerMeta.title}</h2>
                {(headerMeta.subtitle || headerMeta.artist) && (
                  <p className="print-sheet-subtitle">
                    {[headerMeta.subtitle, headerMeta.artist].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="print-sheet-meta">
                  {[
                    headerMeta.tracksLabel,
                    `Afinación: ${headerMeta.tuningLabel}`,
                    headerMeta.capoLabel,
                    `Tempo: ${headerMeta.tempoLabel}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </header>
            )}
            <div ref={printScoreContainerRef} className="print-sheet-score" />
          </div>,
          document.body
        )}
    </>
  );
}
