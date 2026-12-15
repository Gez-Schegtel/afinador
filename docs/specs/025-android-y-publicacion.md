# Spec 025 — Android y Publicación: Verificación en Dispositivo, Pantalla Encendida, Botón Atrás, Variante sin Internet, F-Droid y Versión Firmada

- **ID:** `025`
- **Estado:** `En progreso` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Android: `android/app/build.gradle`, `MainActivity.java`, `AndroidManifest.xml`
  - CI: `.github/workflows/build-apk.yml`
  - Metadatos: nuevo `fastlane/metadata/android/`
  - Web: `src/audio/wake-lock.ts`, `src/navigation/`
  - Rendimiento: `npm run bench`, medición en el dispositivo
- **Depende de:** [Spec 004](./004-metrónomo.md), [Spec 006](./006-navegacion-por-secciones.md), [Spec 011](./011-catalogos-externos-json.md) y [Spec 023](./023-datos-seguros-y-actualizaciones.md)
- **Origen:** ítems pendientes de «Próximos Hitos» en [`ROADMAP.md`](../../ROADMAP.md) y revisión técnica del 28/11/2026.

---

## 1. Problema / Motivación

El APK se compila en la CI (versión `0.1.0`, `versionCode 100`, Capacitor `9.0.0`, Gradle `9.8.2`, AGP `9.4.1`, `minSdk 26`, `targetSdk 37`), pero:

1. **Nunca se verificó en un teléfono real:**
   - el costo del análisis del afinador (en escritorio, `npm run bench` da ~1,3 ms por cuadro);
   - el botón «Atrás» con las rutas por *hash*;
   - el metrónomo con la pantalla bloqueada;
   - el soporte de la *Screen Wake Lock API* en la WebView.
2. **La pantalla queda siempre encendida:** `MainActivity` aplica `FLAG_KEEP_SCREEN_ON` a toda la app, aunque el afinador y el metrónomo estén apagados. La versión web ya mantiene la pantalla encendida solo mientras hay audio activo.
3. **Permiso de internet:** el APK lo tiene y hoy solo lo usan los Catálogos Externos ([Spec 011](./011-catalogos-externos-json.md)), a pedido del usuario. Una variante sin ese permiso cumpliría a nivel del sistema operativo la promesa «100 % offline», que es un argumento fuerte en F-Droid.
4. **No hay versión pública firmada** ni metadatos para F-Droid.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Verificación en dispositivo (protocolo)

Se escribe `docs/verificacion-android.md` con un protocolo reproducible en un teléfono de gama media (Android 10 o superior), con resultados anotados con fecha, modelo y versión:

| # | Prueba | Criterio |
|---|---|---|
| 1 | Costo del análisis en el `AudioWorklet` | Tiempo medio por cuadro y percentil 95, medidos con una versión de diagnóstico que registra `performance.now()` en el worklet. Sin cortes audibles ni cuadros perdidos en 5 minutos |
| 2 | Afinador con `latencyHint: 'interactive'` y `'playback'` | Si hay cortes con `interactive`, se pasa a `playback` (la salida del afinador es silenciosa) |
| 3 | Botón «Atrás» de Android | Vuelve a la sección anterior por *hash*; en la primera sección, sale de la app |
| 4 | Metrónomo con pantalla bloqueada y en segundo plano | Sigue sonando estable (sin deriva audible en 3 minutos); medición con grabación externa |
| 5 | Wake Lock en la WebView | Se verifica si `navigator.wakeLock` existe y funciona |
| 6 | Tablaturas sin conexión | Con el teléfono en modo avión, se abren la biblioteca, un ejercicio y el reproductor |
| 7 | Micrófono tomado por otra app | Aviso del [Spec 021](./021-exportadores-fieles-y-microfono.md) |
| 8 | Almacenamiento | Los datos sobreviven a reiniciar el teléfono y a actualizar el APK |

Los números medidos se anotan en `README.md`, solo los medidos (`GEMINI.md` §1.3).

### 2.2 Pantalla encendida solo cuando hace falta

- **Si la WebView soporta Wake Lock** (prueba 5): se elimina `FLAG_KEEP_SCREEN_ON` y se usa el mismo bloqueo que la web, activo solo con el afinador, el metrónomo o la reproducción de tablaturas encendidos.
- **Si no lo soporta:** un *plugin* mínimo propio (en `MainActivity`, sin dependencias cerradas) expone `keepScreenOn(true/false)` a la web, que lo llama en los mismos momentos.
- En ambos casos, la pantalla vuelve a apagarse sola cuando no hay audio activo.

### 2.3 Botón Atrás

- Si la prueba 3 falla, se agrega el manejo con `@capacitor/app`, que es libre (MIT).
  - Con historial de *hash*: «Atrás» navega dentro de la app.
  - Sin historial: cierra la app.
  - Un diálogo abierto se cierra con «Atrás» antes de navegar.
- Si la prueba pasa sin plugin, se documenta y no se agrega nada.

### 2.4 Variante sin internet (F-Droid)

Dos variantes de compilación (*product flavors*) en `build.gradle`:

- **`full`:** la actual, con permiso `INTERNET` y Catálogos Externos por `https://`.
- **`offline`:** sin permiso `INTERNET`. En la sección Catálogos se oculta la conexión por URL y queda solo la importación `.zip` local. Se muestra: «Esta versión no usa internet. Para catálogos en línea, usá la versión web o la variante completa».

La web sabe en qué variante corre por una variable de compilación (`VITE_OFFLINE_ONLY=1`). La variante `offline` no incluye el código de `fetch` de catálogos; lo verifica un test sobre el bundle.

La CI genera ambos APK. **F-Droid publica la `offline`** (o las dos, según lo que acepten los revisores).

### 2.5 Metadatos y publicación

- **`fastlane/metadata/android/es-AR/` y `en-US/`:**
  - título;
  - descripción corta (80 caracteres) y larga;
  - capturas de pantalla (afinador, acordes, metrónomo y tablaturas, en 412×915);
  - ícono;
  - *changelog* por `versionCode`.

  Las capturas se generan con un script nuevo, `scripts/capturas.mjs`, sin dependencias: maneja Chromium sin ventana por el protocolo DevTools. Así se pueden rehacer en cada versión.
- **Versión `v0.1.0`:**
  - clave de firma propia (`release.jks`, guardada **fuera del repositorio**);
  - Secrets de GitHub configurados;
  - tag `v0.1.0`.

  La CI ya rechaza los tags sin clave de release.
- **Política de versiones:** `versionName` sigue SemVer y `versionCode` = mayor·10000 + menor·100 + parche (0.1.0 → 100). Se documenta en `README.md`.
- **Solicitud en F-Droid:** se abre en el repositorio `fdroiddata` con la receta de compilación desde la fuente, sin binarios precompilados. Se verifica que la compilación sea **reproducible**: el APK de F-Droid debe coincidir con el de la CI.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`android/app/build.gradle`:** *flavors* `full` y `offline` (manifiesto con el permiso solo en `full`). Se mantiene `dependenciesInfo { includeInApk = false; includeInBundle = false }` (`GEMINI.md` §4.2).
- **`MainActivity.java`:** se elimina `FLAG_KEEP_SCREEN_ON`, o se agrega el *plugin* mínimo (§2.2).
- **`src/audio/wake-lock.ts`:** usa Wake Lock o el *plugin*, sin cambiar su API.
- **`.github/workflows/build-apk.yml`:** compila las dos variantes y publica ambas en el release del tag.
- **`vite.config.ts`:** `VITE_OFFLINE_ONLY` elimina el código de catálogos remotos en la variante `offline`.
- **DSP:** si la prueba 2 lo indica, cambia `latencyHint` del afinador, sin tocar el detector.

---

## 4. Fuera de Alcance

- Publicación en Google Play (requiere servicios y cuentas propietarias; contradice el espíritu de `GEMINI.md` §4).
- iOS.
- Widgets o notificaciones persistentes del metrónomo.
- Compilación con otros motores web distintos de la WebView del sistema.

---

## 5. Criterios de Aceptación y Tests

- [ ] `docs/verificacion-android.md` con las 8 pruebas hechas y sus resultados (fecha, modelo y Android). *(Protocolo y tabla vacía creados; restan las 8 mediciones en teléfono real.)*
- [ ] La pantalla se apaga sola con la app abierta y sin audio activo (prueba manual), y sigue encendida con el afinador. *(`KeepScreenOnPlugin` y `wake-lock.ts` implementados; resta prueba manual.)*
- [ ] El APK `offline` no declara el permiso `INTERNET` (`aapt dump permissions`), y su bundle no contiene el código de `fetch` de catálogos. *(Bundle sin `fetch` remoto verificado en `src/offline-bundle.test.ts` y chequeo `aapt` agregado a `build-apk.yml`; resta corrida en CI/APK real.)*
- [ ] La CI genera los APK `full` y `offline`. *(`.github/workflows/build-apk.yml` actualizado; resta corrida en GitHub Actions.)*
- [x] Metadatos de Fastlane completos en es-AR y en-US *(título, descripciones, `changelogs/100.txt`, ícono y 4 capturas `412×915` generadas con `scripts/capturas.mjs`)*.
- [ ] Release `v0.1.0` firmado y publicado en GitHub.
- [ ] Solicitud a F-Droid abierta con compilación reproducible verificada.
- [ ] Actualización de `README.md` (instalación, variantes y números medidos), `ROADMAP.md` (cierra los ítems de «Próximos Hitos») y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Dos variantes, `full` y `offline`, y cuál publica F-Droid.
2. Metadatos en español rioplatense e inglés.
3. `@capacitor/app` solo si la prueba 3 (botón «Atrás») lo requiere.
