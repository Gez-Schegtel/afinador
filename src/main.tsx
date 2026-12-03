// SPDX-License-Identifier: GPL-3.0-or-later
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { notifyPwaUpdateAvailable } from './shell/pwa-updates';
import './index.css';

const isNativeApp =
  (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ===
  true;

if (isNativeApp) {
  // En el APK los archivos ya son locales: un Service Worker no aporta y podría servir una
  // versión vieja tras actualizar. Se dan de baja los que hayan quedado de versiones anteriores.
  void navigator.serviceWorker?.getRegistrations().then((registrations) => {
    for (const registration of registrations) void registration.unregister();
  });
} else {
  // PWA offline. Ante una versión nueva, avisar y esperar a que no haya audio ni cambios sin guardar.
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      notifyPwaUpdateAvailable(() => updateSW(true));
    },
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('No se encontró el contenedor #root');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
