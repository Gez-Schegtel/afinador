// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef, useState } from 'react';
import type { TuningDefinition } from '../../../core/music/tunings';
import { useCustomTunings } from '../../../shell/useCustomTunings';
import { flushPendingWork } from '../../../shell/activity';
import { practiceTracker } from '../../../shell/practice-tracker';
import {
  applyPreferences,
  preferencesDiffer,
  readPreferences,
  type PortablePreferences,
} from '../../../storage/preferences-backup';
import { importSavedProgressions, loadProgressionStore } from '../../../storage/progression-storage';
import { recordBackupExported, type TabsLibraryService } from '../../../storage/tabs-db';
import { ConfirmDialog } from '../../ConfirmDialog';

export function downloadUint8(bytes: Uint8Array, fileName: string, mime = 'application/zip'): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Aviso para el usuario cuando falla la exportación del backup (auditoría Q8). */
export function backupExportErrorMessage(err: unknown): string {
  return err instanceof Error && err.message
    ? `No se pudo exportar el backup: ${err.message}`
    : 'No se pudo exportar el backup.';
}

export async function runFullBackupExport(
  libraryService: TabsLibraryService,
  customTunings: readonly TuningDefinition[]
): Promise<void> {
  await practiceTracker.flush();
  const zipBytes = await libraryService.exportFullBackupZip({
    customTunings,
    progressions: loadProgressionStore().saved,
    preferences: readPreferences(),
  });
  downloadUint8(zipBytes, `endurend-backup-${new Date().toISOString().slice(0, 10)}.zip`);
  recordBackupExported();
}

interface BackupPanelProps {
  libraryService: TabsLibraryService;
  onRefreshLibrary: () => Promise<void>;
  onStatusMsg: (msg: string | null) => void;
  onBackupExported?: () => void;
  /** Recarga la app después de cambiar los ajustes. */
  reloadApp?: () => void;
}

export function BackupPanel({
  libraryService,
  onRefreshLibrary,
  onStatusMsg,
  onBackupExported,
  reloadApp = () => window.location.reload(),
}: BackupPanelProps) {
  const { customTunings, importCustomTunings } = useCustomTunings();
  const backupImportRef = useRef<HTMLInputElement | null>(null);
  const [offered, setOffered] = useState<PortablePreferences | null>(null);

  const handleExportBackup = async () => {
    try {
      await runFullBackupExport(libraryService, customTunings);
    } catch (err) {
      onStatusMsg(backupExportErrorMessage(err));
      return;
    }
    onBackupExported?.();
    onStatusMsg('Backup exportado correctamente.');
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const {
        restoredCount,
        keptNewerCount,
        customTunings: backupTunings,
        ignoredCustomTunings,
        progressions,
        preferences,
      } = await libraryService.importFullBackupZip(bytes);
      const addedProgressions = importSavedProgressions(progressions);
      await practiceTracker.reload();
      const merged =
        backupTunings.length > 0
          ? importCustomTunings(backupTunings)
          : { addedCount: 0, skippedDuplicates: 0 };
      await onRefreshLibrary();
      const parts = [`${restoredCount} partituras`];
      if (keptNewerCount > 0) {
        parts.push(`${keptNewerCount} sin tocar porque acá están más nuevas`);
      }
      if (merged.addedCount > 0) {
        parts.push(`${merged.addedCount} afinaciones propias nuevas`);
      }
      if (addedProgressions > 0) {
        parts.push(`${addedProgressions} progresiones nuevas`);
      }
      if (ignoredCustomTunings > 0) {
        parts.push(`${ignoredCustomTunings} afinaciones inválidas omitidas`);
      }
      onStatusMsg(`Backup restaurado (${parts.join(', ')}).`);
      if (preferencesDiffer(preferences)) setOffered(preferences);
    } catch (err) {
      onStatusMsg(err instanceof Error ? err.message : 'Backup inválido.');
    }
  };

  const takePreferences = async (preferences: PortablePreferences) => {
    setOffered(null);
    try {
      await flushPendingWork();
      applyPreferences(preferences);
    } catch {
      onStatusMsg('No se pudieron cambiar los ajustes. Lo demás del backup quedó restaurado.');
      return;
    }
    reloadApp();
  };

  return (
    <>
      <button type="button" className="chip-btn" onClick={() => void handleExportBackup()}>
        Exportar Backup
      </button>
      <input
        ref={backupImportRef}
        type="file"
        hidden
        accept=".zip"
        onChange={(e) => {
          void handleImportBackup(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        className="chip-btn"
        onClick={() => backupImportRef.current?.click()}
      >
        Restaurar Backup
      </button>
      {offered && (
        <ConfirmDialog
          title="¿Usar también los ajustes del backup?"
          cancelLabel="Dejar los de acá"
          confirmLabel="Usar los del backup"
          onCancel={() => setOffered(null)}
          onConfirm={() => void takePreferences(offered)}
        >
          Tus partituras y listas ya se restauraron. El backup también trae ajustes: el instrumento y el
          A4 del afinador, el tempo del metrónomo y lo elegido en Práctica, Escalas y Oído. Si los usás,
          reemplazan a los de este dispositivo y la app se recarga.
        </ConfirmDialog>
      )}
    </>
  );
}
