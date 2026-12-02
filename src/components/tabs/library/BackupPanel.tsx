// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef } from 'react';
import { useCustomTunings } from '../../../shell/useCustomTunings';
import type { TabsLibraryService } from '../../../storage/tabs-db';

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

interface BackupPanelProps {
  libraryService: TabsLibraryService;
  onRefreshLibrary: () => Promise<void>;
  onStatusMsg: (msg: string | null) => void;
}

export function BackupPanel({
  libraryService,
  onRefreshLibrary,
  onStatusMsg,
}: BackupPanelProps) {
  const { customTunings, importCustomTunings } = useCustomTunings();
  const backupImportRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = async () => {
    const zipBytes = await libraryService.exportFullBackupZip({ customTunings });
    downloadUint8(zipBytes, `endurend-backup-${new Date().toISOString().slice(0, 10)}.zip`);
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { restoredCount, customTunings: backupTunings, ignoredCustomTunings } =
        await libraryService.importFullBackupZip(bytes);
      const merged =
        backupTunings.length > 0
          ? importCustomTunings(backupTunings)
          : { addedCount: 0, skippedDuplicates: 0 };
      await onRefreshLibrary();
      const parts = [`${restoredCount} partituras`];
      if (merged.addedCount > 0) {
        parts.push(`${merged.addedCount} afinaciones propias nuevas`);
      }
      if (ignoredCustomTunings > 0) {
        parts.push(`${ignoredCustomTunings} afinaciones inválidas omitidas`);
      }
      onStatusMsg(`Backup restaurado (${parts.join(', ')}).`);
    } catch (err) {
      onStatusMsg(err instanceof Error ? err.message : 'Backup inválido.');
    }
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
    </>
  );
}
