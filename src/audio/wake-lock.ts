// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Gestión segura de Screen Wake Lock API (y plugin nativo Capacitor KeepScreenOn de respaldo)
 * para evitar que Android apague la pantalla mientras hay audio activo (Specs 006 y 025 §2.2).
 */

interface NativeKeepScreenOnPlugin {
  keepScreenOn(options: { enabled: boolean }): Promise<void>;
}

function getNativeKeepScreenOnPlugin(): NativeKeepScreenOnPlugin | null {
  const cap = (
    globalThis as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { KeepScreenOn?: NativeKeepScreenOnPlugin };
      };
    }
  ).Capacitor;
  if (!cap || cap.isNativePlatform?.() !== true) return null;
  return cap.Plugins?.KeepScreenOn ?? null;
}

export class ScreenWakeLocker {
  private sentinel: WakeLockSentinel | null = null;
  private nativeLocked = false;
  private shouldKeepAwake = false;
  private readonly onStatusChange?: (locked: boolean) => void;

  constructor(onStatusChange?: (locked: boolean) => void) {
    this.onStatusChange = onStatusChange;
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
  }

  public static isSupported(): boolean {
    const webSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
    return webSupported || getNativeKeepScreenOnPlugin() !== null;
  }

  public async enable(): Promise<boolean> {
    this.shouldKeepAwake = true;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    return this.acquire();
  }

  public async disable(): Promise<void> {
    this.shouldKeepAwake = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // Ignorar errores al liberar sentinel ya cerrado
      }
      this.sentinel = null;
    }
    if (this.nativeLocked) {
      this.nativeLocked = false;
      const native = getNativeKeepScreenOnPlugin();
      if (native) {
        try {
          await native.keepScreenOn({ enabled: false });
        } catch {
          // Ignorar errores al apagar respaldo nativo
        }
      }
    }
    this.onStatusChange?.(false);
  }

  private async tryNativeFallback(): Promise<boolean> {
    const native = getNativeKeepScreenOnPlugin();
    if (!native || !this.shouldKeepAwake) {
      this.onStatusChange?.(false);
      return false;
    }
    if (this.nativeLocked) {
      return true;
    }
    try {
      await native.keepScreenOn({ enabled: true });
      if (!this.shouldKeepAwake) {
        try {
          await native.keepScreenOn({ enabled: false });
        } catch {
          // Ignorar errores al liberar tras cancelación en carrera
        }
        this.nativeLocked = false;
        this.onStatusChange?.(false);
        return false;
      }
      this.nativeLocked = true;
      this.onStatusChange?.(true);
      return true;
    } catch {
      this.nativeLocked = false;
      this.onStatusChange?.(false);
      return false;
    }
  }

  private async acquire(): Promise<boolean> {
    if (!ScreenWakeLocker.isSupported() || !this.shouldKeepAwake) {
      this.onStatusChange?.(false);
      return false;
    }
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return false;
    }

    if (this.sentinel && !this.sentinel.released) {
      return true;
    }

    const webAvailable = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
    if (webAvailable) {
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        // Si disable() llegó mientras esperábamos, liberar el bloqueo recién obtenido.
        if (!this.shouldKeepAwake) {
          try {
            await sentinel.release();
          } catch {
            // Ignorar errores al liberar
          }
          return false;
        }
        this.sentinel = sentinel;
        sentinel.addEventListener?.('release', () => {
          if (this.sentinel === sentinel) {
            this.onStatusChange?.(false);
          }
        });
        this.onStatusChange?.(true);
        return true;
      } catch {
        // Recurrir al plugin nativo si la WebView rechaza o no soporta Wake Lock
        return this.tryNativeFallback();
      }
    }

    return this.tryNativeFallback();
  }

  private handleVisibilityChange(): void {
    if (
      this.shouldKeepAwake &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible'
    ) {
      void this.acquire();
    }
  }
}
