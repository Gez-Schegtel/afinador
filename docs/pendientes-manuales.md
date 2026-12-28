# Tareas y Verificaciones Manuales Pendientes

Este documento centraliza **todo lo que requiere intervención humana** (pruebas con instrumento real, teléfono Android, lectores de pantalla, navegadores, claves criptográficas, Secrets, publicación y mantenimiento periódico), tanto de lo implementado y planificado hasta ahora (`Specs 001–051`) como de lo que se incorpore en el futuro.

> **Regla de mantenimiento continuo ([`GEMINI.md`](../GEMINI.md) §1.3):** toda nueva funcionalidad, spec o cambio futuro que agregue, modifique o cierre pruebas manuales, pasos de despliegue/publicación o decisiones del mantenedor debe actualizar este documento antes de darse por terminado.

---

## Tabla Resumen de Estado

| # | Área | Origen | Estado | Resumen |
|---|---|---|---|---|
| 1 | Hardware real (guitarra / bajo y micrófono) | [Spec 026](./specs/026-afinador-octavacion-y-diagnostico-de-audio.md) · [Spec 044](./specs/044-afinador-respuesta-rapida-y-modo-cuerdas.md) | `Pendiente` | Octavación de 6 cuerdas con ajuste físico de silleta, curva de 4 s, diagnóstico real y modo Cuerdas con aguja rápida en el teléfono |
| 2 | Lectores de pantalla reales | [Spec 024](./specs/024-accesibilidad.md) · [Spec 039](./specs/039-nombres-de-notas-en-ingles.md) · [Spec 046](./specs/046-editor-modo-partitura-y-ritmo.md) | `Pendiente` | Recorrido completo con TalkBack (Android) y Orca / NVDA (escritorio) + foco y atajo `F` + notas alteradas habladas («C sostenido», «B bemol») + lectura de pulsos en «Modo Partitura» |
| 3 | Navegadores y PWA (persistencia y recarga) | [Spec 023](./specs/023-datos-seguros-y-actualizaciones.md) | `Pendiente` | Estado del almacenamiento en Chrome sin instalar, PWA instalada y APK Android + banner PWA |
| 4 | Verificación en teléfono Android real | [Spec 021](./specs/021-exportadores-fieles-y-microfono.md) · [Spec 025](./specs/025-android-y-publicacion.md) · [Spec 030](./specs/030-exportar-partituras-a-pdf.md) · [Spec 042](./specs/042-afinador-sin-desplazamiento-en-celular.md) · [Spec 046](./specs/046-editor-modo-partitura-y-ritmo.md) · [Spec 048](./specs/048-sonido-de-guitarra-grabada.md) · [Spec 049](./specs/049-escalas-por-varias-posiciones.md) · [Spec 050](./specs/050-la-app-te-escucha-practicar-escalas.md) · [Spec 051](./specs/051-cajas-completas-en-afinaciones-alteradas.md) | `Pendiente` | Chequeo CI/`aapt` + las 8 pruebas en [`verificacion-android.md`](./verificacion-android.md) + PDF ([`Spec 030`](./specs/030-exportar-partituras-a-pdf.md)) + afinador sin desplazar ([`Spec 042`](./specs/042-afinador-sin-desplazamiento-en-celular.md)) + «Modo Partitura» táctil ([`Spec 046`](./specs/046-editor-modo-partitura-y-ritmo.md)) + guitarra grabada ([`Spec 048`](./specs/048-sonido-de-guitarra-grabada.md)) + escalas por varias posiciones ([`Spec 049`](./specs/049-escalas-por-varias-posiciones.md)) + «Que me escuche» ([`Spec 050`](./specs/050-la-app-te-escucha-practicar-escalas.md)) + cajas en Drop D ([`Spec 051`](./specs/051-cajas-completas-en-afinaciones-alteradas.md)) |
| 5 | Infraestructura, firma, Release `v0.1.0` y F-Droid | [Spec 025](./specs/025-android-y-publicacion.md) | `Pendiente` | GitHub Pages, `release.jks`, 4 Secrets, tag `v0.1.0` y envío reproducible a `fdroiddata` |
| 6 | Mantenimiento periódico y decisiones humanas | [Spec 023](./specs/023-datos-seguros-y-actualizaciones.md) · `ROADMAP.md` | `Continuo` | Revisiones semanales de Dependabot, vulnerabilidades de compilación (`X5`) y saltos mayores de Capacitor/Gradle |
| 7 | Comprobaciones opcionales externas | [Specs 012–014, 021 y 030](./specs/README.md) | `Opcional` | Exportaciones en DAW/MuseScore/Guitar Pro, entrada Web MIDI real e impresión física en papel |

---

## 1. Hardware Real: Guitarra / Bajo y Micrófono (`Spec 026`)

Referencia: [Spec 026 — Afinador: Modo Octavación, Monitor de Estabilidad y Diagnóstico](./specs/026-afinador-octavacion-y-diagnostico-de-audio.md) (§5).

- [ ] **Octavación con guitarra real:**
  1. Abrí **Afinador → Octavación**.
  2. Medí las **6 cuerdas** comparando la cuerda al aire contra el traste 12 (y probá opcionalmente **«Usar armónico del traste 12»**).
  3. Elegí una cuerda desviada y ajustá físicamente la silleta del puente según la indicación (`> +2 cents` → **hacia atrás**, alejando del mástil; `< −2 cents` → **hacia adelante**, acercando al mástil).
  4. Aflojá antes de mover, reafiná y volvé a medir hasta entrar en `±2 cents` (**«Octavación correcta»**).
- [ ] **Curva de afinación (`4 s`) y diagnóstico de entrada:**
  1. Activá **«Curva de afinación»** y verificá con notas reales el trazado en tiempo real (`-25` a `+25 cents`) y el resumen ataque → *sustain* al decaer la nota.
  2. En escritorio (`>= 900 px`), revisá el panel de diagnóstico de entrada (`AudioContext.sampleRate`, factor de decimación y ajustes reales `echoCancellation`, `noiseSuppression` y `autoGainControl` de `track.getSettings()`).

- [ ] **Modo Cuerdas y aguja rápida ([Spec 044](./specs/044-afinador-respuesta-rapida-y-modo-cuerdas.md)), con guitarra real en el teléfono:**
  1. Abrí el Afinador (arranca en **Cuerdas**) y tocá cada cuerda al aire: el cartel tiene que nombrar la cuerda correcta («6ª · …», «5ª · …») aunque esté bastante desafinada.
  2. Girá la clavija despacio mientras suena: la aguja tiene que acompañar el giro sin quedar atrás y, con la cuerda quieta, quedarse serena.
  3. Al acercarte al centro tiene que aparecer «CASI · MANTENÉ» y, a los 0,3 s, **«✓ AFINADO»**.
  4. Probá también en **Cromático** y **Manual**, y una afinación distinta (por ejemplo, Drop D).
  5. En **Afinación guiada** (desde una pista en Tablaturas), la cuerda se tiene que marcar mientras suena afinada, sin tener que apagarla.
  6. Contame si la aguja se siente bien o si preferís que sea más rápida o más calma: el ajuste es un número.
  7. **Con la guitarra eléctrica desenchufada (enmiendas del 12/12, 20/12 y 22/12/2026):** probalo en **Cuerdas** y también en **Cromático**: los dos tienen que andar bien. afiná de la 6.ª a la 1.ª sin apagar las cuerdas. El cartel tiene que nombrar siempre la cuerda que tocaste y la aguja no tiene que irse de golpe a un extremo. Con la cuerda quieta, la aguja tiene que quedarse firme: antes temblaba de 10 a 20 cents. También tiene que seguir marcando mientras la nota se apaga. Si algo falla, mandame otro video de la pantalla con el sonido del micrófono, como el del 22/12: sirvió para encontrar la causa.
     **24/12/2026:** el usuario lo probó en el teléfono y confirmó que funciona bien.
  8. **Margen nuevo ([Spec 044 §10](./specs/044-afinador-respuesta-rapida-y-modo-cuerdas.md), 24/12/2026), junto al pedal:** con los dos en `440 Hz`, afiná cada cuerda con el pedal y fijate en la app: tiene que decir **«✓ AFINADO»** y quedarse en verde mientras la nota se apaga. Después aflojá un poco la cuerda hasta que el pedal la marque baja: la app también la tiene que marcar.

*Al completar:* tildá la prueba manual en [`Spec 026`](./specs/026-afinador-octavacion-y-diagnostico-de-audio.md) §5 y quitá la nota «resta prueba manual con guitarra real» de [`docs/specs/README.md`](./specs/README.md) y [`ROADMAP.md`](../ROADMAP.md).

---

## 2. Accesibilidad con Lectores de Pantalla Reales (`Spec 024`)

Referencia: [Spec 024 — Accesibilidad](./specs/024-accesibilidad.md) (§5).

- [ ] **Recorrido completo con TalkBack (Android) y Orca (Linux) o NVDA (Windows):** sin mirar la pantalla, comprobá que podés:
  1. **Afinar** escuchando la región `aria-live="polite"` (como máximo 1 anuncio por segundo, sin saturar) y probando la opción **«Avisos sonoros de afinado»** (desactivada por defecto).
  2. **Buscar un acorde** en **Acordes → Diccionario** y escuchar la descripción cuerda por cuerda del diagrama (`role="img"`).
  3. **Identificar un acorde** en **Acordes → Identificar** navegando por el mástil con teclado o gestos.
  4. **Arrancar y detener el Metrónomo** ajustando compás y BPM.
- [ ] **Notas alteradas en forma hablada ([Spec 039](./specs/039-nombres-de-notas-en-ingles.md) §2.3):** con TalkBack y con NVDA u Orca, comprobá que se escucha **«C sostenido»** / **«B bemol»** (y no «ce» o «ce numeral») en: el anuncio del afinador (`aria-live`), el mástil de **Acordes → Identificar** (p. ej. «Cuerda 5, traste 4: C sostenido»), la descripción de un diagrama del Diccionario y la leyenda del nombre completo de un acorde (en el celular, tocar el cifrado `C♯m7` abre la leyenda y el lector anuncia «C sostenido menor séptima»). Si algún motor lee mal, anotá cuál y con qué texto. Al terminar, pasá la [Spec 039](./specs/039-nombres-de-notas-en-ingles.md) a `Implementado`.
- [ ] **Teclado físico y trampa de foco:** verificá apertura, trampa de foco, cierre con `Esc` y retorno al botón disparador en todos los diálogos modales (**Atajos de teclado**, **+ Crear afinación…**, **Exportar**, **Bend**, **Importar**, **Revisiones**), además del atajo **`F`** en **Tablaturas → Práctica**.
- [ ] **Modo Partitura con lector de pantalla ([Spec 046](./specs/046-editor-modo-partitura-y-ritmo.md) §5):** en **Tablaturas → Estudio → Modo Partitura**, comprobá con TalkBack y NVDA u Orca que los botones de pulso bajo el pentagrama leen claro compás, pulso, figura y notas (p. ej. «Compás 1, pulso 1: negra C3») y que toda la barra táctil y el asistente «+ Nueva partitura» se navegan sin ratón.

*Al completar:* tildá la revisión con lector de pantalla en [`Spec 024`](./specs/024-accesibilidad.md) §5 y actualizá [`docs/specs/README.md`](./specs/README.md) y [`ROADMAP.md`](../ROADMAP.md).

---

## 3. Navegadores y PWA: Almacenamiento Persistente y Actualizaciones (`Spec 023`)

Referencia: [Spec 023 — Datos Seguros y Actualizaciones sin Pérdidas](./specs/023-datos-seguros-y-actualizaciones.md) (§5).

- [ ] **Chrome web sin instalar:** guardá una primera partitura propia (importada o creada), entrá en **Tablaturas → Biblioteca → Backup** y comprobá que muestra el espacio usado y disponible (`navigator.storage.estimate()`) junto con el aviso correspondiente cuando el navegador aún no concedió almacenamiento persistente.
- [ ] **Chrome con PWA instalada** (*⋮ → Instalar aplicación*): volvé a **Biblioteca → Backup** y confirmá el mensaje protegido (*«Tu biblioteca está protegida contra el borrado automático del navegador»*).
- [ ] **APK Android (Capacitor):** comprobá en **Biblioteca → Backup** el mensaje *«Los datos se guardan en la app.»* (sin pedir permiso web).
- [ ] *(Recomendado)* **Banner de actualización PWA:** con la PWA abierta en GitHub Pages tras un nuevo despliegue, comprobá que aparece *«Hay una versión nueva…»* con el botón **«Actualizar ahora»** y que la página **no** recarga mientras haya audio activo o cambios sin guardar en el editor.

*Al completar:* tildá la prueba manual en [`Spec 023`](./specs/023-datos-seguros-y-actualizaciones.md) §5 y actualizá [`docs/specs/README.md`](./specs/README.md) y [`ROADMAP.md`](../ROADMAP.md).

---

## 4. Verificación en Teléfono Android Real (`Spec 021` + `Spec 025` + `Spec 030` + `Spec 042`)

Referencias: [Protocolo Android (`docs/verificacion-android.md`)](./verificacion-android.md) · [Spec 025](./specs/025-android-y-publicacion.md) · [Spec 021](./specs/021-exportadores-fieles-y-microfono.md) · [Spec 030](./specs/030-exportar-partituras-a-pdf.md).

- [ ] **Chequeo en GitHub Actions y `aapt`:** comprobá que [`.github/workflows/build-apk.yml`](../.github/workflows/build-apk.yml) generó los APK `full` y `offline` y aprobó el paso `Verify offline APK has zero INTERNET permission`. Para verificar también en tu máquina:
  ```bash
  "$ANDROID_HOME"/build-tools/<versión>/aapt dump permissions app-offline-release.apk
  ```
  Confirmá que **no** aparece `android.permission.INTERNET`.
- [ ] **Ejecutar las 8 pruebas en teléfono con Android 10 o superior** (anotando fecha, modelo, versión de Android/WebView y valores medidos en [`docs/verificacion-android.md`](./verificacion-android.md)):
  1. **Costo del análisis en `AudioWorklet` (5 min):** tiempo medio y percentil 95 (`p95`) por debajo de `~21,3 ms` a `48 kHz`, cero cortes audibles *(sirve además para evaluar el punto X4 de [`AUDITORIA.md`](../AUDITORIA.md) sobre el empaquetado triple de `alphaTab`)*.
  2. **`latencyHint: 'interactive'` vs. `'playback'`:** 5 min sin cortes ni *xruns*; anotar si hace falta pasar a `'playback'` en Android.
  3. **Botón «Atrás» de Android:** retroceso paso a paso por el historial `#` entre secciones, salida de la app desde `#/afinador` y comportamiento al abrir modales *(define si corresponde agregar `@capacitor/app` según [`Spec 025`](./specs/025-android-y-publicacion.md) §2.3/§6.3)*.
  4. **Metrónomo a `120 BPM` (`4/4`) con pantalla bloqueada y en segundo plano (3 min):** verificar frente a grabadora externa si hay deriva o suspensión de la WebView.
  5. **Wake Lock / `KeepScreenOnPlugin`:** con apagado mínimo de pantalla (`15–30 s`), debe apagarse a los `45 s` sin audio y permanecer encendida con Afinador, Metrónomo o Tablaturas reproduciendo; verificar en `chrome://inspect` si actuó `navigator.wakeLock` o `KeepScreenOnPlugin`.
  6. **Tablaturas en Modo Avión:** Biblioteca, Ejercicio 01 en Práctica reproduciendo, importación de un `.zip` local y aviso *«Esta versión no usa internet…»* en la variante `offline`.
  7. **Micrófono tomado por otra app (`Spec 021` §5):** con el afinador encendido, abrir otra app que capture audio (grabadora o llamada) y volver para verificar el aviso por evento `ended`.
  8. **Persistencia entre reinicios y actualización del APK (`Spec 023` + `Spec 025`):** importar una partitura y crear una afinación propia, reiniciar el teléfono e instalar encima una nueva compilación del mismo sabor y firma (`adb install -r`) comprobando cero pérdidas.
  9. **Exportar partituras a PDF (`Spec 030` §5):** probar tanto en la variante **`full`** como en **`offline`**:
     - confirmar primero (opcionalmente con un APK previo) que antes del cambio tocar **«Imprimir / PDF»** no hacía nada en la WebView de Android;
     - con el APK actualizado (`PrintPlugin`), abrir «Modo Dórico en D» y «Pentatónica Menor de A por Todo el Mástil», tocar **«Imprimir / PDF» → «Generar PDF» → «Guardar como PDF»** en el diálogo nativo de Android y verificar que el PDF resulta vectorial, completo y sin recortes ni hojas en blanco (también en la vista ChordPro).
  10. **Afinador sin desplazamiento (`Spec 042` §5):** con el navegador (barra de direcciones visible) y con la app instalada, abrir el Afinador: el indicador y «ACTIVAR AFINADOR» tienen que verse enteros sin desplazar, en Automático y en Manual, también con la «Curva de afinación» encendida (la curva aparece debajo del botón al desplazar); las rayitas del arco no se ven apiñadas. Abrir «⚙ Ajustes», cambiar a `432 Hz`, cerrar tocando fuera del panel y con el botón «Atrás» del teléfono (anotar qué hace «Atrás» con el panel abierto), y confirmar que el resumen dice «A4 432 Hz».
  11. **Tablaturas después del cambio del motor (`X4`, 12/12/2026):** abrir una partitura en Práctica y reproducirla (tiene que sonar y avanzar la línea), también con la app instalada en Android y, en la PWA, sin conexión después de haber abierto Tablaturas una vez.
  12. **Escritura táctil en «Modo Partitura» (`Spec 046` §5):** en el teléfono Android (navegador y APK), abrir **Tablaturas → Estudio → + Nueva partitura**, crear una pista **«Solo pentagrama»** en **Clave de Fa** con armadura `2♭`, escribir negras, corcheas, un **«+ Tresillo»**, un acorde con **«Modo acorde»** y una alteración `♮` usando la barra táctil y tocando líneas del pentagrama; comprobar que es cómodo con el pulgar (`>= 44 px`), suena la vista previa y no hay desbordes horizontales.
  13. **Modo *Lead Sheet* y «Acompañar acordes» (`Spec 047` §5, opcional):** en **Tablaturas → Estudio → + Nueva partitura**, crear una pista **«Solo pentagrama»** en `3/4`, cargar un par de acordes desde el chip **«Acorde»** (p. ej. `Amaj7(♯11)` y `Bb7/F`), activar **«Acompañar acordes»** y tocar **«▶ Probar audio»** en el teléfono para verificar por oído que la armonía de piano acompaña sin tapar la melodía.
  14. **Guitarra grabada (`Spec 048` §5):** en el teléfono, con el navegador y con la app instalada: en **Acordes → Diccionario** tocar **«▶ Escuchar»**, en **Acordes → Tonalidad** (`Am F C G`) tocar **«▶ Escuchar la escala»** y en **Tablaturas → Gimnasio** practicar una pentatónica. Tiene que sonar una guitarra eléctrica limpia, sin cortes ni demora en el primer toque, y con volumen parejo respecto del metrónomo y el acompañamiento. Si tenés un iPhone o un iPad a mano, probar también en Safari: es el único navegador que no se pudo verificar (si no puede leer el archivo, tiene que sonar el tono de antes, nunca quedar mudo).
  15. **Escalas por varias posiciones (`Spec 049` §5), con la guitarra en la mano:** en **Tablaturas → Escalas**, elegir Pentatónica Menor en `A`, tocar **«Varias»** y marcar `3`, `4`, `5` y `6`, algunas con los botones y otras tocando el mástil. Con **«Relativas enlazadas»**, tocar **«Practicar ahora»**: tiene que sentirse que cada posición descansa en su tónica (`A`, `C`, `A`, `C`) y el pase de una a otra tiene que ser cómodo. Probar también **«Todo el mástil»** con **«Encadenadas»**. Anotar si algún salto resulta incómodo y si los botones se tocan bien con el pulgar.
  16. **Partitura propia con piano y backup (auditoría `X8` y `Q10`, 24/12/2026):** importar un archivo de Guitar Pro o MusicXML **tuyo** que tenga piano y comprobar que se ven y suenan las dos manos (las que importaste antes de esa fecha hay que volver a importarlas). Después, **Exportar Backup**, marcar un favorito más, **Restaurar Backup** y ver que el favorito nuevo sigue.
  17. **«Que me escuche» (`Spec 050` §5), con el instrumento en la mano y el celular apoyado:** en **Tablaturas → Escalas**, elegir una escala que conozcas y tocar **«Que me escuche»**. Tocala entera, despacio primero y más rápido después: tiene que avanzar con cada nota y no marcar errores que no hiciste. Tocá alguna mal a propósito: tiene que decir cuál sonó. Probar con la **acústica**, la **eléctrica enchufada y desenchufada** y el **bajo**, que todavía no se midió. Anotar si se queda esperando una nota que sí tocaste, con qué instrumento y en qué cuerda, y si la pantalla se lee bien desde donde tocás.
  18. **Cajas en Drop D (`Spec 051` §5), con la guitarra en la mano:** en **Tablaturas → Escalas**, elegir afinación **Drop D**, Pentatónica Menor en `D` y **«Caja / Posición fija»**. Tocar las posiciones `1` a `5`: la escala tiene que sonar completa, sin saltos entre la 6.ª y la 5.ª cuerda. Anotar si en alguna la mano se estira demasiado y cuál es.

*Al completar:* completá la tabla en [`docs/verificacion-android.md`](./verificacion-android.md), tildá la prueba Android en [`Spec 021`](./specs/021-exportadores-fieles-y-microfono.md) §5 y [`Spec 030`](./specs/030-exportar-partituras-a-pdf.md) §5, actualizá [`docs/specs/README.md`](./specs/README.md) / [`ROADMAP.md`](../ROADMAP.md) y dejá constancia para volcar los números medidos en [`README.md`](../README.md) y decidir eventuales ajustes (`@capacitor/app` o `latencyHint`).

---

## 5. Infraestructura, Clave de Firma, Release `v0.1.0` y F-Droid (`Spec 025`)

Referencia: [`README.md`](../README.md) §6 y [Spec 025](./specs/025-android-y-publicacion.md) §2.5.

- [ ] **GitHub Pages (verificación única):** en GitHub → **Settings → Pages → Build and deployment → Source**, confirmá que esté seleccionado **GitHub Actions**.
- [ ] **Generar `release.jks` fuera del repositorio** (nunca subir `.jks` ni `.keystore` al repo según [`GEMINI.md`](../GEMINI.md) §4.3; guardar respaldo en lugar seguro):
  ```bash
  keytool -genkeypair -v -keystore release.jks -keyalg RSA -keysize 4096 -validity 10000 -alias afinador
  base64 -w 0 release.jks
  ```
- [ ] **Cargar los 4 Secrets en GitHub** (**Settings → Secrets and variables → Actions**):
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
- [ ] **Crear y subir el tag `v0.1.0`** *(una vez aprobadas las 8 pruebas en Android y verificado que coinciden `version` en [`package.json`](../package.json) con `versionName` y `versionCode` en [`android/app/build.gradle`](../android/app/build.gradle))*:
  ```bash
  git tag v0.1.0
  git push origin v0.1.0
  ```
  Comprobá que el *Release* de GitHub adjunte los 4 archivos firmados: `afinador-v0.1.0-full.apk`, `afinador-v0.1.0-full.apk.sha256`, `afinador-v0.1.0-offline.apk` y `afinador-v0.1.0-offline.apk.sha256`.
- [ ] **Publicar en F-Droid (`fdroiddata`):** abrí el *merge request* para la variante `offline` (`VITE_OFFLINE_ONLY=1`, sin permiso `INTERNET`, metadatos Fastlane ya en [`fastlane/metadata/android/`](../fastlane/metadata/android/)) verificando compilación reproducible contra el APK firmado de CI.

*Al completar:* avisá para cerrar [`Spec 025`](./specs/025-android-y-publicacion.md) (`Estado: Implementado`), actualizar [`README.md`](../README.md) y tildar los pendientes de «Próximos Hitos» en [`ROADMAP.md`](../ROADMAP.md).

---

## 6. Mantenimiento Periódico y Decisiones Humanas

- [ ] **Dependabot y `devDependencies` ([`GEMINI.md`](../GEMINI.md) §4.4 · [Spec 023](./specs/023-datos-seguros-y-actualizaciones.md)):**
  - Revisar los PR semanales de [`.github/dependabot.yml`](../.github/dependabot.yml) respetando el mínimo de **2 semanas** desde la publicación de cada paquete.
  - Vulnerabilidades de compilación (`X5` en [`AUDITORIA.md`](../AUDITORIA.md)): resueltas el `12/12/2026` (`tar`, `glob`, `cross-spawn` y `minimatch` con `overrides`); `npm audit` = `0`.
  - `#10` (`oxlint`) y `#14` (`vite` y `@vitejs/plugin-react`) quedaron instalados en `main` el `12/12/2026` sin esperar las 2 semanas, por tu pedido; Dependabot los cierra solo.
  - Capacitor: instalado `9.2.0` desde el `27/12/2026`. La `9.2.1` cumple las 2 semanas el `05/01/2027`. En el teléfono, con el APK nuevo: que abra, que el afinador pida el micrófono y escuche, y que nada quede tapado por las barras del sistema.
  - También esperan su fecha: `#18` (`31/12/2026`), `#22` (`02/01/2027`) y `#23` (`05/01/2027`). `#16` (Gradle `9.9.4`) quedó fusionado el `24/12/2026`.
  - Recordar que los saltos de versión mayor de `@capacitor/*`, `gradle-wrapper` y `com.android.tools.build:gradle` están ignorados en Dependabot: deben hacerse manualmente con `npx cap migrate` probando el build del APK.
- [x] **Decisiones de la auditoría del 05/12/2026 (tomadas el 07/12/2026):** `U3` nombre sin la forma también en escritorio (hecho); Specs 033, 034, 035, 036, 037 y 039 aprobadas (039: acordes con solo el cifrado y el nombre completo en una leyenda; sin la píldora latina del afinador); Spec 038 descartada. Siguiente paso: pegar los prompts 31–36 de [`prompts-implementacion.md`](./prompts-implementacion.md) en ese orden (el 30, no antes del `17/12/2026`).
- [ ] **Entrenamiento auditivo ([Spec 034](./specs/034-entrenamiento-auditivo.md)), en un teléfono Android:** en Acordes → Oído, «Escuchar» tiene que sonar sin cortes en intervalos, acordes (rasgueados y arpegiados) y modos (escala y acorde), y sin solaparse con el metrónomo: con el metrónomo andando, «Escuchar» lo pausa y lo avisa. Al terminar, pasar la Spec 034 a `Implementado`.
- [ ] **Progresiones para acompañar ([Spec 036](./specs/036-progresiones-para-acompanar.md)), en un teléfono Android:** en Acordes → Progresiones, reproducir «Pop (I–V–vi–IV)» 5 minutos a `120 BPM` con «Abajo–arriba en corcheas». Clic y acorde no tienen que desfasarse de forma audible. Si el metrónomo sigue sonando con la pantalla bloqueada, repetir la prueba así. Probar también cambiar la lista mientras suena (entra en el compás siguiente) y «Detener» desde la barra mínima en otra sección. Probar también desmarcar «Clic del metrónomo» en vivo (silencia solo el clic) y confirmar que al iniciar el Metrónomo por separado sigue sonando a su volumen. Al terminar, pasar la Spec 036 a `Implementado`.
- [ ] **Escalas para improvisar ([Spec 040](./specs/040-escalas-para-improvisar.md)), en el teléfono:** en Acordes → Tonalidad, con `Am Dm E7 Am`, tocar «▶ Escuchar la escala» en A menor armónica y en E frigio dominante. Tienen que subir y bajar una octava con volumen parejo, y con el afinador escuchando no deben sonar, sino avisar.
- [x] **Decidir (Spec 040 §6):** disminuidas sin doble sostenido y empate `D♯`/`E♭` menor según cómo se escribieron los acordes; resuelto el 09/12/2026 con la [Spec 041](./specs/041-ortografia-disminuidas-y-empate-de-tonalidades.md).
- [x] **Decidir (Spec 041 §6):** blues menor de E♭ con `B𝄫` y la alterada sobre `Bb7`; decidido el 12/12/2026 («B𝄫 con aviso» en toda escala con dobles alteraciones y «B♭ alterada»), implementado en la [Spec 043](./specs/043-dobles-alteraciones-con-aviso.md).
- [x] **Decidir (Spec 051):** completar las cajas de escalas en afinaciones alteradas; aprobado e implementado el 27/12/2026 ([Spec 051](./specs/051-cajas-completas-en-afinaciones-alteradas.md)).
- [ ] **Después de cada `push`:** controlar GitHub Actions (`gh run list --limit 3`) hasta ver los tres flujos en verde ([`GEMINI.md`](../GEMINI.md) §5).

> **Nota histórica (pruebas manuales previas ya completadas):** las comprobaciones manuales de [`Spec 004`](./specs/004-metrónomo.md) §5 (activar el micrófono detiene el metrónomo) y [`Spec 017`](./specs/017-metronomo-configurable.md) §5 (doble toque rápido en «Iniciar» crea un solo contexto de audio) ya figuran tildadas y verificadas.

---

## 7. Comprobaciones Opcionales con Software o Hardware Externo

*(No bloquean el cierre de ninguna spec; sirven como validación adicional en tu entorno real.)*

- [ ] **Interoperabilidad de exportaciones ([Specs 014](./specs/014-edicion-avanzada-exportacion-y-beat-mapper.md) y [021](./specs/021-exportadores-fieles-y-microfono.md)):** exportar desde Estudio archivos `.gp`, `.musicxml` (`4.0`) y `.mid` y abrirlos en **Guitar Pro**, **MuseScore**, **TuxGuitar** o un **DAW** verificando ligaduras, *swing* 2:1 en los ejercicios 13 y 15, repeticiones/casillas, bends amplios (`±12 st`) y los dos pentagramas del acompañamiento.
- [ ] **Entrada Web MIDI ([Spec 013](./specs/013-editor-tablaturas-nucleo.md)):** probar la escritura de notas en **Tablaturas → Estudio** conectando un teclado o controlador MIDI USB real.
- [ ] **Impresión física en papel ([Specs 012](./specs/012-herramientas-practica-integradas.md) y [030](./specs/030-exportar-partituras-a-pdf.md)):** enviar a una impresora física desde **Práctica** (**«Imprimir / PDF»**) y **ChordPro** verificando maquetación limpia en papel sin restos de interfaz.

---

## 8. Registro de Futuros Pendientes Manuales

<!-- Copiar este formato al agregar nuevos pendientes en futuras specs o tareas:
### N. Título breve (`Spec NNN`)

Referencia: [Spec NNN](./specs/NNN-nombre.md) (§5).

- [ ] **Qué hacer:** pasos exactos para reproducir y verificar.
  - **Criterio de aceptación:** qué resultado confirma que está bien.

*Al completar:* qué tildar/actualizar (`Spec NNN` §5, `docs/specs/README.md`, `ROADMAP.md`, `README.md` y este archivo).
-->
