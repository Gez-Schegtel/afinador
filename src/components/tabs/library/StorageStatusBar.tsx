// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Indicador de almacenamiento persistente/cuota y recordatorio discreto de backup en
 * Biblioteca → Backup (Spec 023 §2.1).
 */

import { useEffect, useState } from 'react';
import {
  dismissBackupReminder,
  formatStorageUsageText,
  loadBackupReminderMeta,
  shouldShowBackupReminder,
  storageStatus,
  type BackupReminderMeta,
  type StorageStatus,
} from '../../../storage/tabs-db';

interface StorageStatusBarProps {
  readonly ownScoreCount: number;
  readonly refreshToken: number;
  readonly backupVersion: number;
  readonly onBackupNow: () => Promise<void>;
}

function persistenceMessage(status: StorageStatus): string {
  if (status.isNative) return 'Los datos se guardan en la app.';
  if (status.persisted) {
    return 'Tu biblioteca está protegida contra el borrado automático del navegador.';
  }
  return 'El navegador podría borrar tu biblioteca si le falta espacio. Instalá la app o hacé un backup.';
}

export function StorageStatusBar({
  ownScoreCount,
  refreshToken,
  backupVersion,
  onBackupNow,
}: StorageStatusBarProps) {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [meta, setMeta] = useState<BackupReminderMeta>(() => loadBackupReminderMeta());

  useEffect(() => {
    let cancelled = false;
    void storageStatus().then((nextStatus) => {
      if (cancelled) return;
      setStatus(nextStatus);
      setMeta(loadBackupReminderMeta());
    });
    return () => {
      cancelled = true;
    };
  }, [refreshToken, backupVersion]);

  if (!status) return null;

  const usageText = formatStorageUsageText(status);
  const showReminder = shouldShowBackupReminder({
    status,
    ownScoreCount,
    meta,
  });

  const handleDismiss = () => {
    setMeta(dismissBackupReminder());
  };

  return (
    <div className="storage-meta-group">
      <div
        className={`storage-status-bar ${status.persisted || status.isNative ? 'is-protected' : 'is-volatile'}`}
      >
        <span>{persistenceMessage(status)}</span>
        {usageText && <span className="storage-usage-text">{usageText}</span>}
      </div>

      {showReminder && (
        <div className="backup-reminder-banner" role="status">
          <span>
            Tenés {ownScoreCount} partituras propias sin backup reciente y el navegador aún puede
            limpiar datos locales.
          </span>
          <div className="tabs-toolbar-actions">
            <button
              type="button"
              className="chip-btn is-active"
              onClick={() => void onBackupNow()}
            >
              Hacer backup ahora
            </button>
            <button type="button" className="chip-btn" onClick={handleDismiss}>
              Recordarme en 30 días
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
