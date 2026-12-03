// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Puente de impresión del sistema para Web, PWA y Android (Spec 030 §2.3 y §2.4).
 * En web/PWA usa `window.print()` sincronizado con `afterprint`; en la app instalada Android
 * delega en el plugin nativo `PrintPlugin` (`PrintManager` + `createPrintDocumentAdapter`).
 */

interface NativePrintPlugin {
  print(options: { jobName: string }): Promise<void>;
}

const PRINT_PAGE_STYLE_ID = 'endurend-pdf-page-style';

function getNativePrintPlugin(): NativePrintPlugin | null {
  const cap = (
    globalThis as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { Print?: NativePrintPlugin };
      };
    }
  ).Capacitor;
  if (!cap || cap.isNativePlatform?.() !== true) return null;
  return cap.Plugins?.Print ?? null;
}

export function isNativePrintAvailable(): boolean {
  return getNativePrintPlugin() !== null;
}

export interface SystemPrintHandle {
  readonly promise: Promise<void>;
  cancel(): void;
}

/**
 * Inyecta o actualiza la regla `@page` activa y devuelve una función para eliminarla.
 */
export function setPrintPageStyle(css: string): () => void {
  if (typeof document === 'undefined') return () => {};
  let styleEl = document.getElementById(PRINT_PAGE_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = PRINT_PAGE_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css;
  return () => {
    document.getElementById(PRINT_PAGE_STYLE_ID)?.remove();
  };
}

/**
 * Cambia temporalmente `document.title` para sugerir el nombre de archivo en «Guardar como PDF».
 */
export function setTemporaryDocumentTitle(titleStem: string): () => void {
  if (typeof document === 'undefined') return () => {};
  const previous = document.title;
  const next = titleStem.trim();
  if (next) {
    document.title = next;
  }
  return () => {
    document.title = previous;
  };
}

/**
 * Inicia el diálogo de impresión del sistema y resuelve cuando termina (o al cancelar).
 */
export function startSystemPrint(jobName: string): SystemPrintHandle {
  const native = getNativePrintPlugin();
  let settled = false;
  let cleanup = () => {};
  let resolvePromise!: () => void;

  const promise = new Promise<void>((resolve) => {
    resolvePromise = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
  });

  if (native) {
    void native.print({ jobName }).then(
      () => resolvePromise(),
      () => resolvePromise()
    );
    return {
      promise,
      cancel: resolvePromise,
    };
  }

  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    resolvePromise();
    return {
      promise,
      cancel: resolvePromise,
    };
  }

  const onAfterPrint = () => {
    resolvePromise();
  };
  window.addEventListener('afterprint', onAfterPrint, { once: true });
  cleanup = () => {
    window.removeEventListener('afterprint', onAfterPrint);
  };

  try {
    window.print();
  } catch {
    resolvePromise();
  }

  return {
    promise,
    cancel: resolvePromise,
  };
}
