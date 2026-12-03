// SPDX-License-Identifier: GPL-3.0-or-later
/** Aviso no intrusivo de actualización PWA protegida contra pérdida de edición (Spec 023 §2.3). */

import { useSyncExternalStore } from 'react';
import {
  applyPwaUpdateNow,
  getPwaUpdateSnapshot,
  subscribePwaUpdate,
} from '../shell/pwa-updates';

export function PwaUpdateBanner() {
  const { updateAvailable, applying } = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot,
    getPwaUpdateSnapshot
  );

  if (!updateAvailable) return null;

  return (
    <div className="pwa-update-banner" role="status" aria-live="polite">
      <span>Hay una versión nueva. Se aplica sola cuando dejes de tocar o de editar.</span>
      <button
        type="button"
        className="chip-btn is-active pwa-update-btn"
        disabled={applying}
        onClick={() => void applyPwaUpdateNow()}
      >
        {applying ? 'Actualizando…' : 'Actualizar ahora'}
      </button>
    </div>
  );
}
