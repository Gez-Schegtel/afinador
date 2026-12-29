# Protocolo de Verificación en Dispositivo Android (`Spec 025`)

Este documento define el protocolo reproducible para validar los compilados `.apk` (`full` y `offline`) en un teléfono de gama media con **Android 10 o superior** antes de dar por cerrada la [Spec 025](./specs/025-android-y-publicacion.md) y publicar en F-Droid.

> **Referencia de escritorio (`npm run bench`):** en PC, una pasada completa de `MPMDetector` + QIFFT cuesta `1,589 ms` por cuadro (mediana de `npm run bench` del 24/12/2026; con la computadora ocupada puede dar más del doble) (~21,3 ms disponibles por salto de `1024` muestras a `48 kHz`).

---

## Preparación previa

1. Compilá e instalá el APK a probar (`endurend-guitar-toolkit-v0.1.0-full.apk` o `endurend-guitar-toolkit-v0.1.0-offline.apk`) mediante `adb install -r <archivo.apk>` o desde los artefactos de CI.
2. La CI ya comprueba en cada `push` que la variante `offline` no pida internet. Para repetirlo en tu máquina, verificá con `aapt dump permissions` (dentro de `$ANDROID_HOME/build-tools/<versión>/aapt`) que la variante `offline` **no** declare `android.permission.INTERNET`:
   ```bash
   aapt dump permissions app-offline-release.apk
   ```
3. Para las pruebas de latencia de análisis en el `AudioWorklet` (Prueba 1), podés conectar Chrome DevTools por USB (`chrome://inspect`) contra una compilación de diagnóstico local que registre el tiempo por cuadro con `performance.now()` en `pitch-worklet.ts`.

---

## Las 8 Pruebas Obligatorias (§2.1 de Spec 025)

### 1. Costo del análisis en el `AudioWorklet`
- **Procedimiento:** Abrí el **Afinador**, encendé el pedal (`ACTIVAR AFINADOR`) con guitarra o tono continuo y dejalo corriendo **5 minutos** continuos mientras tocás distintas cuerdas (`E2` a `E4` / `B0` si es bajo).
- **Medición:** Registrá tiempo medio por cuadro y **percentil 95 (`p95`)** con una compilación temporal de diagnóstico (`performance.now()` dentro de `PitchWorkletProcessor.process()`).
- **Criterio de aceptación:** Cero cortes audibles, cero pérdida perceptible de cuadros y tiempo `p95` ampliamente inferior al presupuesto del salto (`~21,3 ms` a `48 kHz`).

### 2. Afinador con `latencyHint: 'interactive'` y `'playback'`
- **Procedimiento:** Repetí la prueba anterior en el dispositivo real con `latencyHint: 'interactive'` (valor actual) y, solo si se producen *xruns* o cortes de audio, compará con `latencyHint: 'playback'` (la salida del afinador es silenciosa).
- **Criterio de aceptación:** Sin cortes ni zumbidos en 5 minutos; anotá si alcanzó con `'interactive'` o si conviene pasar a `'playback'` en Android.

### 3. Botón «Atrás» de Android
- **Procedimiento:**
  1. En la pantalla inicial (`#/afinador`), pasá a **Acordes** (`#/acordes/diccionario`), luego a **Metrónomo** (`#/metronomo`) y después a **Tablaturas → Biblioteca** (`#/tablaturas`).
  2. Pulsá el botón/gesto **«Atrás»** del sistema Android paso a paso.
  3. Estando ya en la primera sección (`#/afinador`), volvé a pulsar **«Atrás»**.
  4. Probá también abrir un diálogo modal (p. ej. **Atajos de teclado** o **+ Crear afinación…**) y observar qué ocurre al navegar hacia atrás.
- **Criterio de aceptación:** Retrocede sección por sección siguiendo el historial por *hash* y, desde la primera vista, sale de la app. *(Nota: si falla en WebView sin `@capacitor/app`, se activa la decisión §2.3/§6.3 de agregar `@capacitor/app`.)*

### 4. Metrónomo con pantalla bloqueada y en segundo plano
- **Procedimiento:** Abrí **Metrónomo** en `120 BPM` (`4/4`), activá **INICIAR**, bloqueá la pantalla con el botón físico de encendido y dejalo **3 minutos** sonando junto a un micrófono o grabadora externa. Luego repetí cambiando a otra app de Android (segundo plano).
- **Criterio de aceptación:** Sigue sonando estable y sin deriva audible durante los 3 minutos. Documentá si Android suspende la WebView en segundo plano o bajo bloqueo en tu modelo.

### 5. Wake Lock en la WebView (`KeepScreenOn`)
- **Procedimiento:**
  1. Configurá el tiempo de apagado automático de pantalla del teléfono al mínimo (p. ej. `15 s` o `30 s`).
  2. Abrí la app en **Afinador** detenido (sin audio activo) y dejá el teléfono quieto `45 s`: **la pantalla debe apagarse sola**.
  3. Desbloqueá, encendé el **Afinador** (`ACTIVAR AFINADOR`) y dejalo `45 s`: **la pantalla debe permanecer encendida**.
  4. Apagá el pedal, esperá `45 s`: vuelve a apagarse. Repetí con el **Metrónomo** y con **Tablaturas → Práctica** reproduciendo.
  5. Con `chrome://inspect`, verificá también si `Boolean(navigator.wakeLock)` existe y responde o si actuó el plugin nativo de respaldo `KeepScreenOnPlugin`.
- **Criterio de aceptación:** La pantalla permanece encendida solo mientras hay audio activo y se apaga al detenerlo.

### 6. Tablaturas sin conexión
- **Procedimiento:** Activá el **Modo Avión** (Wi-Fi y datos apagados). Abrí la app desde cero, entrá en **Tablaturas → Biblioteca**, abrí el **Ejercicio 01** en **Práctica** y dale **▶ Reproducir**. Probá también importar un paquete `.zip` local en **Catálogos** (en la variante `offline`, confirmá que se muestra el aviso *«Esta versión no usa internet…»*).
- **Criterio de aceptación:** Biblioteca, 26 ejemplos de fábrica, SoundFont, Bravura y reproductor funcionan 100 % sin conexión.

### 7. Micrófono tomado por otra app
- **Procedimiento:** Enciende el **Afinador** (`ACTIVAR AFINADOR`), luego abrí otra aplicación que capture audio (p. ej. grabadora de voz o llamada) para que Android revoque el foco del micrófono, y volvé a Endurend.
- **Criterio de aceptación:** El motor detecta `ended` o la interrupción irrecuperable del `AudioContext` y muestra el aviso claro para reactivar el micrófono ([Spec 021](./specs/021-exportadores-fieles-y-microfono.md)).

### 8. Persistencia de almacenamiento entre reinicios y actualizaciones
- **Procedimiento:**
  1. Importá una tablatura en **Tablaturas → Biblioteca** y creá una afinación personalizada en **Afinador → Manual**.
  2. En **Biblioteca → Backup**, comprobá que aparece el mensaje *«Los datos se guardan en la app.»* (o en Chrome PWA/web el estado correspondiente de `navigator.storage`).
  3. Cerrá la app desde recientes, **reiniciá el teléfono** y volvé a abrirla: comprobá que partituras y afinación siguen intactas.
  4. Instalá encima una nueva compilación del mismo sabor y firma (`adb install -r`) y verificá que todos los datos sobreviven.
- **Criterio de aceptación:** Cero pérdidas de partituras ni afinaciones al reiniciar el equipo o actualizar el APK.

---

## Tabla de Resultados (completar al ejecutar en dispositivo)

- **Fecha:** `____-__-__`
- **Modelo de teléfono:** `________________________`
- **Versión de Android / WebView:** `________________________`
- **Variante probada (`full` / `offline`) y versión:** `________________________`

| # | Prueba | Resultado (`PASS` / `FAIL`) | Valores medidos y observaciones |
|---|---|---|---|
| 1 | Costo del análisis en `AudioWorklet` (5 min) | `Pendiente` | Media: `____ ms` · `p95`: `____ ms` · Cortes: `____` |
| 2 | `latencyHint` (`'interactive'` vs `'playback'`) | `Pendiente` | Modo usado: `__________` · Estabilidad: `__________` |
| 3 | Botón «Atrás» de Android (`hash` / salida) | `Pendiente` | ¿Requiere `@capacitor/app`?: `____` |
| 4 | Metrónomo con pantalla bloqueada / segundo plano (3 min) | `Pendiente` | Deriva / cortes: `______________________________` |
| 5 | Wake Lock / `KeepScreenOn` (pantalla encendida solo con audio) | `Pendiente` | `navigator.wakeLock`: `____` · Apaga sin audio: `____` |
| 6 | Tablaturas en modo avión (biblioteca + práctica) | `Pendiente` | Observaciones: `_________________________________` |
| 7 | Micrófono tomado por otra app (aviso `ended`) | `Pendiente` | Observaciones: `_________________________________` |
| 8 | Almacenamiento persistente tras reiniciar y actualizar APK | `Pendiente` | Estado Backup: `_________________________________` |
