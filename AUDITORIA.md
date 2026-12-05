# Auditoría — 03/12/2026 (3.ª revisión completa)

- **Commit analizado:** `2de55c6` (`main`)
- **Revisión anterior:** `28/11/2026` (ver `git show 4a35c85:AUDITORIA.md`)
- **Alcance:** diagnóstico integral de código, teoría musical, DSP, pruebas, seguridad, accesibilidad, compilación Android/PWA, documentación y ficha de tienda, sin modificaciones de código ni nuevas especificaciones.

---

## Mediciones automáticas (`2de55c6`)

### Suite, tipado, linter, E2E y CI

| Verificación | Resultado medido | Observaciones |
| :--- | :--- | :--- |
| `npx tsc --noEmit` | Salida `0` | Sin errores en `src/` |
| `npx tsc -p e2e` | Salida `0` | Sin errores en `e2e/` |
| `npm run lint` (`oxlint`) | `0` advertencias, `0` errores | `269` archivos, `128` reglas |
| `npm test -- --run` | `85 passed \| 2 skipped (87)` archivos · `376 passed \| 2 skipped (378)` tests | Los `2` omitidos son `.perf.test.ts` salvo `VITE_BENCH=1` |
| `npm run e2e` (Playwright) | `169 passed`, `4 skipped` (`173` en `16` archivos) | Proyectos `movil`, `escritorio`, `firefox-escritorio`, `github-pages` (`5.1m` local, `4m35s` en CI) |
| `npm run bench` | `detect(): 1.152 ms` promedio en `300` cuadros | Hardware de escritorio |
| `VITE_BENCH=1` (`voicings.perf.test.ts`) | `generateAllVoicings() máx: 4.73 ms (Cm11)` | Dentro del presupuesto |
| `npm audit --omit=dev` | `found 0 vulnerabilities` | Cero vulnerabilidades en producción |
| `npm audit` | `6 vulnerabilities` (`4 moderate`, `1 high`, `1 critical`) | Solo en `devDependencies` (ver **`X5`**) |
| GitHub Actions (`gh run list`, commit `2de55c6`) | `3/3` workflows en `success` | `Tests` (`47102674333`, `5m30s`), `Deploy PWA to GitHub Pages` (`47102674187`, `59s`), `Build Android APK` (`47102674039`, `1m55s`) |

### Cobertura (`npm run coverage` vs. umbrales en `vite.config.ts`)

| Área | Cobertura de líneas medida | Conteo |
| :--- | :--- | :--- |
| Global (`lines` / `statements` / `branches` / `functions`) | `78.75%` / `76.89%` / `68.6%` / `71.59%` | `9399 / 11935` líneas |
| `src/core/` | `91.79%` | `5054 / 5506` |
| `src/storage/` | `75.77%` | `591 / 780` |
| `src/audio/` | `86.68%` | `859 / 991` |
| `src/shell` + `src/navigation/` | `86.65%` | `383 / 442` |
| `src/{components,sections}/` | `59.45%` | `2495 / 4197` |

Archivos que estaban por debajo de `25%` de cobertura (ver **`Q8`**, resuelto el 05/12/2026): `BeatMapperView.tsx` (`0.0%` → `62.2%`), `TrackInspector.tsx` (`1.9%` → `100%`), `EditorPalette.tsx` (`8.6%` → `97.7%`), `BackupPanel.tsx` (`12.8%` → `97.7%`), `useEditorShortcuts.ts` (`21.1%` → `100%`).

### Límites de tamaño de archivo (`src/file-size.test.ts`)

`MAX_LINES = 600` fuera de `LEGACY_FILE_LINE_CAPS`; `8` de los `10` archivos *legacy* quedaron con margen `0` (ver **`Q7`**):

| Archivo (`LEGACY_FILE_LINE_CAPS`) | Líneas / Techo | Margen |
| :--- | :--- | :--- |
| `core/tabs/scale-generator.ts` | `1557 / 1557` | `0` |
| `components/tabs/PracticePlayer.tsx` | `1490 / 1491` | `1` |
| `core/tabs/factory-examples.ts` | `1144 / 1144` | `0` |
| `components/tabs/ScaleGym.tsx` | `1132 / 1132` | `0` |
| `core/rhythm/meters.ts` | `1012 / 1012` | `0` |
| `core/tabs/scale-fingering.ts` | `806 / 806` | `0` |
| `components/tabs/ScaleNeckMap.tsx` | `771 / 780` (`766 / 766` tras Spec 029, 05/12/2026) | `9` |
| `core/tabs/exporters/musicxml-exporter.ts` | `713 / 713` | `0` |
| `core/tabs/commands.ts` | `677 / 677` | `0` |
| `sections/MetronomeSection.tsx` | `654 / 654` | `0` |

Fuera de `LEGACY_FILE_LINE_CAPS`, bordean el límite de `600` líneas: `ChordDictionary.tsx` (`599`) y `TunerSection.tsx` (`595`).

### Empaquetado PWA y recursos pesados (`dist/`)

- **Precache inicial PWA:** `27 entries` (`661.27 KiB`).
- **Chunks principales y trabajadores:** `TabsSection-BEtTsx9t.js` (`1,667.34 kB`), `alphatab-audio.worklet-D3oj6nQL.js` (`1,254.36 kB`), `alphatab-render.worker-BgiPCTqn.js` (`1,254.36 kB`), `index-CddgQ0U9.js` (`338.87 kB`), `index-DoarvNtI.css` (`58.81 kB`), `ChordsSection` (`23K`), `MetronomeSection` (`15K`), `ChordDiagram` (`11K`), `pitch-worklet` (`7,4K`), `wsola.worklet` (`2,3K`), `metronome-timer.worker` (`175 B`).
- **Activos locales de alphaTab (excluidos del precache inicial):** `sonivox.sf2` (`1,351.89 kB`), `Bravura.woff2` (`313.34 kB`).

---

## Cómo se verificó y estado de la revisión anterior

1. **Barrido teórico y de formatos:** verificación por script sobre `42` escalas × `17` raíces (armonización de 7 notas y acordes compatibles), `45` calidades de acorde × `17` raíces (`generateAllVoicings` + `identifyChord`), bajos alternados (`C/E`, `G/B`, `D/F#`, `C/D`, `Am/G` con `badBass = 0`), `26` ejemplos de fábrica (estructura, MIDI, MusicXML 4.0 y `.gp`), `7` afinaciones estándar + `2` personalizadas × `5` sistemas de posición × `42` escalas, `34` afinaciones, compases y entonación (`0` errores teóricos fuera de **`T8`** y **`X6`**).
2. **Seguridad y red:** única petición externa HTTPS en [`src/storage/catalogs-remote.ts`](./src/storage/catalogs-remote.ts) (manual, reemplazada por `catalogs-remote-offline.ts` bajo `VITE_OFFLINE_ONLY=1`); [`src/audio/alphatab-runtime.ts:69`](./src/audio/alphatab-runtime.ts#L69) solo precarga activos del mismo origen; cero usos de `XMLHttpRequest`, `WebSocket`, `EventSource`, `innerHTML`, `eval` o `new Function`.
3. **Inspección visual (`test-results/capturas-*`):** revisión en `412×915` y `1440×900` (`acordes-diccionario.png`, `metronomo.png`, `tablaturas-biblioteca.png`, `tablaturas-escalas.png`, `metronomo-fuera-de-su-seccion.png`, `practica-diapason-en-vivo.png`, `acordes-identificar.png`, `afinador.png`, `dialogo-pdf.png`).
4. **Heredados del `28/11/2026`:**
   - **Cerrados (`21` hallazgos resueltos, IDs no reutilizados):** `T1–T7`, `P1–P3`, `M1–M2`, `X1–X3`, `Q1–Q4`, `Q6`, `F1–F6`, `I1`.
   - **Siguen abiertos (conservan ID):** **`Q5`** (checklist de publicación y firma Android) y **`X4`** (empaquetado triplicado de `@coderline/alphatab`).
5. **Re-verificación de los 7 puntos solicitados el `03/12/2026`:**
   - **Resueltos / descartados (no quedan abiertos):**
     - *Fallos del job `e2e` en CI en `0a432d6`, `18ec6eb` y `210b7bc`:* **resuelto en `2de55c6`** (`Tests` `47102674333` pasó completo en `5m30s` con `e2e` verde en `4m35s`).
     - *Supuestas pruebas manuales faltantes de Specs 027 y 028 en [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md):* **descartado**; ni la [Spec 027](./docs/specs/027-metronomo-visible-fuera-de-su-seccion.md) ni la Spec 028 contemplan pruebas manuales en su §5 (todos sus puntos son automatizados y figuran `[x]`).
   - **Vigentes (registrados abajo):** vulnerabilidades de compilación `cross-spawn`/`tar` (**`X5`**), backlog del ROADMAP (**`D1`**), tabla de prompts toda en `☐` (**`D2`**), changelog y falta de aclaración de idioma en Fastlane (**`D3`**), y archivo `temp.md` suelto en la raíz (**`D5`**).

---

## 1. Teoría Musical y Funcionalidad

### T8 · `generateVoicings` trunca en 12 resultados y oculta cejillas estándar en zona media

- **Prioridad:** Media
- **Estado:** Resuelto (04/12/2026 — [Spec 032](./docs/specs/032-diccionario-digitaciones-en-todo-el-mastil.md))
- **Ubicación:** [`src/core/music/voicings.ts`](./src/core/music/voicings.ts), [`src/components/chords/useVoicingPages.ts`](./src/components/chords/useVoicingPages.ts), [`src/components/chords/VoicingGrid.tsx`](./src/components/chords/VoicingGrid.tsx) y [`src/components/chords/ChordDictionary.tsx`](./src/components/chords/ChordDictionary.tsx)
- **Evidencia:** en `DEFAULTS`, `perPosition = 2` y `maxResults = 12`. `generateVoicings()` recorre `byPosition` en orden ascendente de traste y corta con `result.slice(0, maxResults)` antes de cubrir trastes altos cuando el usuario no filtra por zona (`zone: 'all'`). Como los parciales de 4–5 cuerdas en posiciones bajas llenan el tope de `12` resultados, en guitarra de 6 cuerdas estándar el diccionario omite formas básicas de cejilla en posición media como `8-10-10-9-8-8` en `C` mayor y `10-12-12-11-10-10` en `D` mayor, que `generateAllVoicings()` sí devuelve.
- **Propuesta de arreglo:** priorizar formas completas de 6/5 cuerdas o formas movibles clásicas frente a parciales al seleccionar el cupo global de `12` digitaciones, o distribuir los resultados entre zonas del mástil cuando `zone === 'all'`.
- **Resolución:** implementada la **Spec 032** con `selectVoicingsAcrossNeck` y `orderVoicingsForPaging` en [`voicings.ts`](./src/core/music/voicings.ts) (abiertas primero, al menos la mejor forma completa/movible de cada zona `1–5`, `5–9`, `9–12` y `12+`, cupo restante alternando zonas y orden por traste ascendente; verificado el barrido de `45 × 17` en guitarra 6, guitarra 7 y bajo 4 sin duplicados y todos los tests del Spec 018 intactos) más el botón accesible **«Mostrar más digitaciones»** en [`useVoicingPages.ts`](./src/components/chords/useVoicingPages.ts) y [`VoicingGrid.tsx`](./src/components/chords/VoicingGrid.tsx) (manteniendo `ChordDictionary.tsx` en `567` líneas), verificado por tests de componente y recorrido E2E en [`e2e/acordes.spec.ts`](./e2e/acordes.spec.ts).
- **Spec sugerida:** [Spec 032](./docs/specs/032-diccionario-digitaciones-en-todo-el-mastil.md).

---

## 2. Calidad Técnica, Seguridad, Pruebas y Publicación

### X6 · La importación MIDI coloca todas las notas en la cuerda 0 y recorta al traste 24

- **Prioridad:** Alta
- **Estado:** Resuelto (03/12/2026 — [Spec 031](./docs/specs/031-importacion-midi-con-cuerdas.md))
- **Ubicación:** [`src/core/tabs/bridge/midi-fretting.ts`](./src/core/tabs/bridge/midi-fretting.ts), [`src/core/tabs/bridge/midi-import.ts`](./src/core/tabs/bridge/midi-import.ts), [`src/core/tabs/exporters/midi-exporter.ts`](./src/core/tabs/exporters/midi-exporter.ts) y [`src/components/tabs/library/MidiImportDialog.tsx`](./src/components/tabs/library/MidiImportDialog.tsx)
- **Evidencia:** el importador SMF fijaba `stringIndex: 0` para todas las notas importadas sin asignar cuerda en función de la afinación del instrumento, y recortaba al traste `24` toda altura superior a `E4`. Al importar el MIDI del ejemplo #21 de fábrica, las `132/132` notas quedaron en la cuerda `0`, generando `25` tiempos con múltiples notas simultáneas colisionando sobre la misma cuerda y `13` notas recortadas al traste `24`.
- **Resolución:** implementado `assignFrets` (apertura `<= 4` trastes, continuidad entre tiempos, tope `24` trastes, desplazamiento de octava y descarte con registro de compases), escritura/lectura de `FF 03` y `FF 01` (`endurend:tuning=…`) en `midi-exporter.ts`/`midi-import.ts`, diálogo `MidiImportDialog` con sugerencia automática (`suggestTuning`) e informe `aria-live="polite"` en Biblioteca. Verificado con regresión de #21 (`0` colisiones, `0` desajustes), *round-trip* de los `26` ejemplos de fábrica y recorrido E2E.
- **Spec sugerida:** [Spec 031](./docs/specs/031-importacion-midi-con-cuerdas.md) (`Implementado`).

### Q5 · Publicación Android firmada y verificación en hardware real pendientes (heredado)

- **Prioridad:** Alta
- **Estado:** Confirmado
- **Ubicación:** [`android/app/build.gradle`](./android/app/build.gradle), [`.github/workflows/build-apk.yml:49-95`](./.github/workflows/build-apk.yml#L49-L95) y [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md)
- **Evidencia:** el flujo automatizado en CI compila los APK `fullRelease` y `offlineRelease`, pero los releases firmados con etiqueta `v*`, la carga de los *Secrets* del *keystore* (`ANDROID_KEYSTORE_BASE64`, etc.), la verificación en teléfono Android físico (micrófono real, pantalla encendida con `Wake Lock` / `KeepScreenOnPlugin`, impresión/PDF nativo de `Spec 030` y el resto del protocolo de 8 pruebas) y el alta en F-Droid siguen pendientes en [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md).
- **Propuesta de arreglo:** ejecutar las pruebas manuales pendientes en dispositivo Android, configurar los *Secrets* de firma antes del primer tag `v*` y completar el alta en F-Droid.
- **Spec sugerida:** seguimiento operativo en [Spec 025](./docs/specs/025-android-y-publicacion.md) y [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md) (sin cambios de arquitectura).

### X5 · Vulnerabilidades nuevas de compilación (`cross-spawn` crítica y `tar` alta)

- **Prioridad:** Media
- **Estado:** Confirmado
- **Ubicación:** `package-lock.json` (`devDependencies`, vía `@capacitor/cli` y `vite-plugin-pwa`)
- **Evidencia:** `npm audit --omit=dev` reporta `0` vulnerabilidades en producción, pero `npm audit` detecta `6` vulnerabilidades en herramientas de compilación:
  - `cross-spawn` `7.0.0 - 7.0.6` (`critical`, `GHSA-ghv9-86vm-4v8m`), transitiva desde `@capacitor/cli -> @ionic/utils-subprocess` y `vite-plugin-pwa -> workbox-build -> glob -> foreground-child`. Versiones corregidas `7.1.1`/`7.1.2`/`8.0.0` publicadas el `28–29/11/2026` (elegibles desde el `12–13/12/2026` bajo la regla de 2 semanas de `GEMINI.md` §4.4).
  - `tar <= 8.0.1` (`high`, 19 avisos `GHSA-25mm-r35j-6hgm`..`GHSA-9hmx-4f52-v64x`), versión instalada `7.5.24` vía `@capacitor/cli`. Versiones `8.0.2`..`8.1.2` publicadas entre `28/11/2026` y `03/12/2026` (elegibles desde el `12–17/12/2026`).
  - Persistentes conocidas en `devDependencies`: `glob` (`GHSA-3g3m-2fjr-6pw4`) y `minimatch` (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`).
- **Propuesta de arreglo:** mantener el monitoreo en [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md) §6 y aplicar `overrides` o actualización compatible de `devDependencies` a partir del `12–17/12/2026`, verificando `npm run lint`, `npm test`, `npm run build` y `npm run cap:sync`.
- **Spec sugerida:** mantenimiento directo bajo [Spec 023](./docs/specs/023-datos-seguros-y-actualizaciones.md) (sin spec nueva; documentado en [`ROADMAP.md`](./ROADMAP.md) y [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md)).

### Q7 · Archivos *legacy* al límite de líneas bloquean nuevas features (Spec 029)

- **Prioridad:** Media
- **Estado:** Resuelto parcialmente (05/12/2026)
- **Ubicación:** [`src/file-size.test.ts:27-60`](./src/file-size.test.ts#L27-L60), [`src/components/tabs/ScaleGym.tsx`](./src/components/tabs/ScaleGym.tsx) y [`src/core/tabs/scale-fingering.ts`](./src/core/tabs/scale-fingering.ts)
- **Evidencia:** `8` de `10` archivos en `LEGACY_FILE_LINE_CAPS` tenían margen `0` (`scale-generator.ts 1557`, `factory-examples.ts 1144`, `ScaleGym.tsx 1132`, `meters.ts 1012`, `scale-fingering.ts 806`, `musicxml-exporter.ts 713`, `commands.ts 677`, `MetronomeSection.tsx 654`), y sin dividir `ScaleGym.tsx` y `scale-fingering.ts` no se podía implementar `Spec 029`.
- **Propuesta de arreglo:** dividir en módulos puros y subcomponentes (`<= 600` líneas) los archivos que vayan a recibir cambios próximos, empezando por `ScaleGym.tsx` y `scale-fingering.ts` antes de `Spec 029`.
- **Resolución:** divididos los dos archivos que requería [Spec 029](./docs/specs/029-escalas-empezar-desde-una-tonica.md) y retiradas sus excepciones de `LEGACY_FILE_LINE_CAPS` en [`src/file-size.test.ts`](./src/file-size.test.ts), manteniendo reexportaciones intactas y cero cambios de comportamiento:
  - `src/core/tabs/scale-fingering.ts` (`806` → fachada de `23` líneas) + [`src/core/tabs/fingering/`](./src/core/tabs/fingering/types.ts) (`types.ts` `69`, `fretboard-map.ts` `111`, `caged.ts` `160`, `nps.ts` `91`, `two-octaves.ts` `125`, `single-string.ts` `65`, `sweep.ts` `124`, `positions.ts` `146`, todos puros);
  - `src/components/tabs/ScaleGym.tsx` (`1132` → fachada de `93` líneas) + [`src/components/tabs/gym/`](./src/components/tabs/gym/useScaleGymState.ts) (`useScaleGymState.ts` `387`, `ScaleGymControls.tsx` `438`, `ScaleHarmonyPanel.tsx` `326`, `ScaleGymPreview.tsx` `151`).
  - Quedan únicamente los `8` archivos *legacy* restantes en `LEGACY_FILE_LINE_CAPS` (`scale-generator.ts`, `PracticePlayer.tsx`, `factory-examples.ts`, `meters.ts`, `ScaleNeckMap.tsx`, `musicxml-exporter.ts`, `commands.ts`, `MetronomeSection.tsx`), que se dividirán bajo demanda cuando una spec los modifique.
- **Spec sugerida:** refactor interno sin spec previa (`GEMINI.md` §1.2), acompañado del test existente `src/file-size.test.ts`.

### ~~Q8 · Cobertura `< 25%` en editor avanzado y helper temporal de `20 ms` en tests~~

- **Prioridad:** Media
- **Estado:** Resuelto el 05/12/2026 (prompt 29)
- **Ubicación:** [`src/components/tabs/TabsLibrary.test.tsx:79-83`](./src/components/tabs/TabsLibrary.test.tsx#L79-L83) y módulo `src/components/tabs/`
- **Evidencia:** `flushUi()` espera un tiempo fijo `setTimeout(r, 20)` para drenar promesas de `IndexedDB` en memoria, frágil bajo carga o instrumentación de cobertura; además, cinco módulos clave de edición y respaldo siguen debajo del `25%` de cobertura de líneas en `npm run coverage` (`BeatMapperView.tsx 0.0%`, `TrackInspector.tsx 1.9%`, `EditorPalette.tsx 8.6%`, `BackupPanel.tsx 12.8%`, `useEditorShortcuts.ts 21.1%`).
- **Propuesta de arreglo:** reemplazar `setTimeout(r, 20)` por drenaje determinístico de microtareas o espera por estado observable del DOM (`waitFor`), y sumar pruebas unitarias/de componente para `BeatMapperView`, `TrackInspector`, `EditorPalette`, `BackupPanel` y `useEditorShortcuts`.
- **Spec sugerida:** mejora interna de pruebas bajo [Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md) (sin spec nueva).
- **Resolución:**
  - `flushUi()` reemplazado por `waitForUi(condición, qué)`, que espera un estado observable del DOM (texto o botón visible) turno a turno y falla con un mensaje claro: `0` fallos en `20` corridas seguidas de `TabsLibrary.test.tsx` y `0` en otras `20` con cobertura instrumentada.
  - Tests de componente nuevos (`BeatMapperView.test.tsx`, `TrackInspector.test.tsx`, `EditorPalette.test.tsx`, `useEditorShortcuts.test.tsx`, `BackupPanel.test.tsx`; `44` tests junto con `TabsLibrary`). Cobertura de líneas medida antes → después: `BeatMapperView.tsx` `0.0%` → `62.2%`, `TrackInspector.tsx` `1.9%` → `100%`, `EditorPalette.tsx` `8.6%` → `97.7%`, `BackupPanel.tsx` `12.8%` → `97.7%`, `useEditorShortcuts.ts` `21.1%` → `100%`. Total de `src/{components,sections}/`: `60.66%` → `67.39%` (`2962 / 4395` líneas); global `81.85%`. El umbral de `src/{components,sections}/**` en `vite.config.ts` se mantiene en `40%` (subirlo queda a decisión del usuario).
  - Errores encontrados y arreglados directamente, cada uno con su test de regresión:
    - `BackupPanel`: un fallo al exportar el backup quedaba silencioso; ahora muestra «No se pudo exportar el backup: …» (mismo mensaje en `ImportPanel`).
    - `EditorPalette`: «BPM compás» acotaba cada tecla a `25–350`, así que escribir `120` sobre el campo vacío dejaba `350`; ahora aplica el tempo cuando el número es válido y lo acota al salir del campo.
    - `TrackInspector`: el tipo de pista se mostraba en inglés («guitar», «bass»); sumar cuerdas agregaba siempre Si1 (ahora una 4.ª justa debajo de la más grave: Si0 en el bajo, Fa♯1 en la guitarra de 8); un bajo de 6 cuerdas mostraba afinaciones de guitarra; «Dupl.» y «×» ganaron nombre accesible con el nombre de la pista.
    - `BeatMapperView`: un audio que no se podía decodificar, un guardado fallido o una reproducción rechazada no avisaban nada; elegir un compás en 3/4 (o cualquier compás no 4/4) llevaba el audio a un tiempo distinto del que mostraba el selector.

### X4 · Empaquetado triplicado de `@coderline/alphatab` en Vite (heredado)

- **Prioridad:** Baja
- **Estado:** Confirmado
- **Ubicación:** [`src/audio/alphatab-runtime.ts:8-10`](./src/audio/alphatab-runtime.ts#L8-L10) y [`vite.config.ts:173-182`](./vite.config.ts#L173-L182)
- **Evidencia:** Vite/Rollup genera tres copias separadas del código de `@coderline/alphatab`: `TabsSection` (`1,667.34 kB`), `alphatab-render.worker` (`1,254.36 kB`) y `alphatab-audio.worklet` (`1,254.36 kB`), además de `sonivox.sf2` (`1,351.89 kB`) y `Bravura.woff2` (`313.34 kB`). Aunque quedan excluidos del precache inicial de la PWA, incrementan el tamaño total en disco y de descarga bajo demanda en Tablaturas.
- **Propuesta de arreglo:** evaluar *entry points* más delgados en el *worker* y *worklet* o actualización de `@coderline/alphatab` cuando permita separar módulos de render, audio y núcleo sin requerir `SharedArrayBuffer`.
- **Spec sugerida:** optimización interna de empaquetado bajo [Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md) / [Spec 023](./docs/specs/023-datos-seguros-y-actualizaciones.md).

---

## 3. Interfaz, Experiencia de Usuario y Accesibilidad

### U1 · Fondo externo ocre visible debajo del primer pliegue en escritorio

- **Prioridad:** Media
- **Estado:** Resuelto (05/12/2026)
- **Ubicación:** [`src/index.css:47-52`](./src/index.css#L47-L52) y [`src/index.css:2322-2339`](./src/index.css#L2322-L2339)
- **Evidencia:** en el diseño de escritorio (`>= 900 px`), el fondo exterior alrededor del chasis del pedal solo cubre hasta `100dvh`; al desplazarse verticalmente en secciones altas (por ejemplo en Tablaturas o Gimnasio de Escalas), la zona inferior fuera del chasis revierte al fondo ocre `--bg-chassis`, rompiendo la continuidad visual del escritorio.
- **Propuesta de arreglo:** aplicar el fondo oscuro de escritorio de forma continua sobre `html, body` o usando `min-height: 100%` / `background-attachment: fixed` dentro de `@media (min-width: 900px)`, verificando en las capturas `1440×900` de `e2e`.
- **Resolución:** trasladados `background-color: var(--bg-outer)` y el `radial-gradient` con `background-attachment: fixed` a `html` (y `background: transparent` en `body`) dentro de `@media (min-width: 900px)` en [`src/index.css`](./src/index.css), verificado visualmente en `1440×900` sobre Tablaturas/Gimnasio y mediante aserción E2E en [`e2e/navegacion.spec.ts`](./e2e/navegacion.spec.ts).
- **Spec sugerida:** ajuste visual directo sobre [Spec 007](./docs/specs/007-identidad-visual-endurend.md) (`GEMINI.md` §1.2, sin spec nueva si mantiene contraste).

### U2 · Detalles de maquetación móvil y escritorio en selectores, chips y cabecera

- **Prioridad:** Baja
- **Estado:** Resuelto (05/12/2026)
- **Ubicación:** [`src/components/tabs/ScaleGym.tsx:524-620`](./src/components/tabs/ScaleGym.tsx#L524-L620), [`src/sections/MetronomeSection.tsx:575-591`](./src/sections/MetronomeSection.tsx#L575-L591) y [`src/index.css`](./src/index.css)
- **Evidencia:** al revisar las capturas `test-results/capturas-*` en `412×915` y `1440×900` se observan cuatro detalles menores de espaciado/envoltura:
  1. En `412×915`, las grillas de 2 columnas `.gym-row-2` en `ScaleGym.tsx` dejan poco ancho a los `<select>` con nombres largos de escalas/digitaciones y los truncan.
  2. En `412×915`, `.chip-btn { flex: 1 1 auto }` dentro de `.preset-chips` estira el botón `Seisillos` a ancho completo cuando salta solo a una segunda fila.
  3. Densidad/separación ajustada entre el subtítulo de cabecera y la insignia del sol, así como entre el LED de pulso de `Spec 027` y la etiqueta de «Tablaturas» en la barra de navegación estrecha, y entre título/subtítulo de Tablaturas.
- **Propuesta de arreglo:** ajustar apilamiento/ancho mínimo en `.gym-row-2` bajo móvil estrecho, limitar el estiramiento de la última fila en `.preset-chips` (por ejemplo con *grid* o `flex-grow` acotado respetando `min-height: 44px` en `< 900 px`), y afinar el espaciado en cabecera y `.section-nav-btn`.
- **Resolución:** resuelto tocando únicamente [`src/index.css`](./src/index.css) (sin sumar líneas a `ScaleGym.tsx` ni `MetronomeSection.tsx` y conservando `>= 44×44 px` en móvil y los contrastes de [`a11y-contrast.test.ts`](./src/a11y-contrast.test.ts)):
  - `.gym-controls .gym-row-2` a 1 columna (`minmax(0, 1fr)`) para leer completos los selectores del Gimnasio en móvil y escritorio (`380 px`);
  - `.sub-sound-block .preset-chips .chip-btn` con `flex: 0 1 auto` y `padding: 6px 12px` en `@media (max-width: 899px)` para que «Seisillos» no ocupe el ancho completo;
  - `.pedal-header` (`align-items: flex-start`) + `.brand { flex: 1 1 160px }` en `@media (max-width: 899px)` para envolver subtítulos largos a la izquierda sin empujar «Atajos de teclado» ni invadir el sol;
  - `.section-nav` flexible en `361–899 px` para dar aire al LED del metrónomo respecto a «Tablaturas».
  - **Descartado:** el espaciado propio de título/subtítulo dentro de Tablaturas (`Biblioteca Local (BYOT)` / Práctica / Gimnasio) y la cabecera de escritorio (`1440×900`) se ven equilibrados y legibles en las capturas, por lo que no se modificaron.
  - Verificado con aserciones E2E en [`e2e/tablaturas.spec.ts`](./e2e/tablaturas.spec.ts) y [`e2e/metronomo.spec.ts`](./e2e/metronomo.spec.ts) más revisión visual «antes vs. después».
  - **Complemento (05/12/2026, pedido del usuario con capturas):** el encabezado de las partituras (título, subtítulo, artista y álbum) se veía pegado porque alphaTab `1.9.0` separa esas líneas exactamente por el tamaño de la letra (interlineado `1,0`, sin ajuste en `Settings`). `createAlphaTabSettings` ya no lo dibuja y [`ScoreSheetHeader.tsx`](./src/components/tabs/ScoreSheetHeader.tsx) lo muestra en HTML (interlineado `1,35`, colores del tema) en Práctica y en la vista previa del Editor; el PDF ya tenía encabezado propio. También se separaron los títulos de grupo del menú «Atajos de teclado» (`.shortcuts-group`, `gap: 8px`), que no tenían estilos.
- **Spec sugerida:** ajuste visual menor (`GEMINI.md` §1.2) validado con capturas `412×915` y `1440×900` de `npm run e2e`.

---

## 4. Documentación, Ficha de Tienda e Higiene del Repositorio

### D1 · Backlog del `ROADMAP.md` desactualizado respecto a lo implementado

- **Prioridad:** Media
- **Estado:** Resuelto (03/12/2026)
- **Ubicación:** [`ROADMAP.md:162`](./ROADMAP.md#L162), [`ROADMAP.md:175-182`](./ROADMAP.md#L175-L182) y [`ROADMAP.md:197`](./ROADMAP.md#L197)
- **Evidencia:** el backlog mantiene casillas `[ ]` desactualizadas para trabajo ya realizado o desfasado (metadatos Fastlane, variante sin `INTERNET` y `FLAG_KEEP_SCREEN_ON`, además de seguir listando el bloque de `Specs 015–026` como `[ ]` en la línea 182 cuando ya figuran implementadas en las fases superiores y en [`docs/specs/README.md`](./docs/specs/README.md)).
- **Propuesta de arreglo:** depurar el backlog de [`ROADMAP.md`](./ROADMAP.md) moviendo lo completado al historial/fases o cerrando sus casillas y dejando exclusivamente los pendientes reales de esta auditoría y la publicación móvil/F-Droid.
- **Resolución:** backlog depurado en [`ROADMAP.md`](./ROADMAP.md), cerrando `Specs 015–024, 026–028 y 030` y dejando únicamente `Q5`, los prompts `24–30` y el bloque `X5` con todas sus GHSA y fechas elegibles.
- **Spec sugerida:** actualización documental directa (en la tarea posterior a la auditoría).

### D2 · Tabla de `docs/prompts-implementacion.md` con todas las etapas en `☐`

- **Prioridad:** Media
- **Estado:** Resuelto (03/12/2026)
- **Ubicación:** [`docs/prompts-implementacion.md:12-36`](./docs/prompts-implementacion.md#L12-L36)
- **Evidencia:** las filas de etapas `1–23` en la tabla resumen están todas marcadas `☐` aunque las Specs `015–028` y `030` ya están implementadas y `029` permanece como borrador.
- **Propuesta de arreglo:** actualizar la columna de estado de [`docs/prompts-implementacion.md:12-36`](./docs/prompts-implementacion.md#L12-L36) marcando como completadas las etapas ya ejecutadas y dejando abiertas únicamente las que sigan pendientes.
- **Resolución:** marcadas con `✓` las etapas `1–23` en [`docs/prompts-implementacion.md`](./docs/prompts-implementacion.md), dejando en `☐` las etapas `24–30`.
- **Spec sugerida:** actualización documental directa.

### D3 · Metadatos de Fastlane sin Specs 027/030 y sin aviso de idioma en `en-US`

- **Prioridad:** Media
- **Estado:** Resuelto (03/12/2026)
- **Ubicación:** [`fastlane/metadata/android/es-AR/changelogs/100.txt`](./fastlane/metadata/android/es-AR/changelogs/100.txt), [`fastlane/metadata/android/en-US/changelogs/100.txt`](./fastlane/metadata/android/en-US/changelogs/100.txt) y [`fastlane/metadata/android/en-US/full_description.txt`](./fastlane/metadata/android/en-US/full_description.txt)
- **Evidencia:** el changelog `100.txt` en ambos idiomas omite dos funciones visibles recientes —el metrónomo visible fuera de su sección ([Spec 027](./docs/specs/027-metronomo-visible-fuera-de-su-seccion.md)) y la exportación vectorial de partituras a PDF sin recortes ([Spec 030](./docs/specs/030-exportar-partituras-a-pdf.md))— y la descripción en inglés (`en-US/`) no aclara que la interfaz de la aplicación está disponible solo en español.
- **Propuesta de arreglo:** actualizar `100.txt` en `es-AR` y `en-US` resumiendo Specs 027 y 030, y agregar una aclaración explícita en `en-US/full_description.txt` indicando que la UI está en español (*Spanish-only interface*).
- **Resolución:** actualizados `100.txt` en `es-AR` y `en-US` incluyendo `Spec 027` y `Spec 030` dentro del límite F-Droid de `<= 500` caracteres, y agregada la aclaración de interfaz solo en español en `en-US/full_description.txt`.
- **Spec sugerida:** actualización documental / ficha F-Droid bajo [Spec 025](./docs/specs/025-android-y-publicacion.md).

### D4 · Cifras medidas y alcance desactualizados en `README.md` y `docs/pendientes-manuales.md`

- **Prioridad:** Baja
- **Estado:** Resuelto (03/12/2026)
- **Ubicación:** [`README.md:39`](./README.md#L39), [`README.md:154`](./README.md#L154) y [`docs/pendientes-manuales.md:3`](./docs/pendientes-manuales.md#L3)
- **Evidencia:** `README.md:39` cita `~1.3 ms` por cuadro frente a `1.152 ms` medidos con `npm run bench` en `2de55c6`; `README.md:154` menciona un precache anterior de `540 KiB` frente a `661.27 KiB` (`27 entries`) en la compilación actual; y `docs/pendientes-manuales.md:3` presenta el alcance como `Specs 001–028` cuando la §1 ya incluye la prueba Android de `Spec 030`.
- **Propuesta de arreglo:** sincronizar esos números medidos en `README.md` y actualizar el encabezado de `docs/pendientes-manuales.md:3` para abarcar hasta `Spec 030`.
- **Resolución:** actualizados en [`README.md`](./README.md) los valores medidos (`1.375 ms` promedio en `300` cuadros con `npm run bench` y precache `661,43 KiB`, `27` archivos) y el alcance de [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md) a `Specs 001–032`.
- **Spec sugerida:** mantenimiento documental directo (`GEMINI.md` §1.3).

### D5 · Archivo temporal `temp.md` suelto en la raíz del repositorio

- **Prioridad:** Baja
- **Estado:** Resuelto (03/12/2026)
- **Ubicación:** `temp.md` (raíz, `411 B` sin seguimiento en git)
- **Evidencia:** existe `temp.md` sin rastrear en la raíz de trabajo; si es un apunte temporal, conviene incorporarlo a documentación formal o eliminarlo para mantener limpio el árbol antes de etiquetar un *release*.
- **Propuesta de arreglo:** revisar su contenido manualmente y eliminarlo (o mover lo útil a `docs/`), registrado como recordatorio en [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md).
- **Resolución:** eliminado `temp.md` (contenido ya volcado en `Specs 027–029`) y retirado su ítem de [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md) §6.
- **Spec sugerida:** higiene operativa (sin spec).

---

## Orden sugerido

1. ~~**Corregir bugs funcionales y visuales con mayor impacto al usuario:** **`X6`** (resuelto en Spec 031 el 03/12/2026), **`T8`** (resuelto en Spec 032 el 04/12/2026) y **`U1`** (resuelto el 05/12/2026).~~
2. **Habilitar la evolución limpia de Escalas y mejorar cobertura:** ~~**`Q7` (parcial)** (`ScaleGym.tsx` y `scale-fingering.ts` divididos el 05/12/2026; quedan 8 archivos *legacy* bajo techo en `LEGACY_FILE_LINE_CAPS` para dividir cuando una spec los toque)~~, ~~**`Q8`** (resuelto el 05/12/2026: esperas por estado observable y cobertura del editor/backup `>= 62%`)~~ y ~~**`U2`** (resuelto el 05/12/2026; espaciados internos de Tablaturas descartados tras revisar capturas)~~.
3. ~~**Poner al día documentación de gestión y tienda antes de la próxima etiqueta:** **`D1`**, **`D2`**, **`D3`** y **`D4`**, más la limpieza manual de **`D5`**.~~ *(Resueltos el 03/12/2026.)*
4. **Publicación y mantenimiento programado:** completar **`Q5`** (pruebas en dispositivo Android real, *Secrets* de firma y F-Droid), vigilar **`X5`** para actualizar `cross-spawn`/`tar` a partir del **`12–17/12/2026`**, y evaluar **`X4`** cuando `@coderline/alphatab` permita desacoplar su empaquetado.

---

## Último ID usado por prefijo

| Prefijo | Área | Último ID usado | Abiertos actualmente |
| :--- | :--- | :--- | :--- |
| `T` | Teoría musical | `T8` | *(ninguno)* |
| `P` | Posiciones y diapasón | `P3` | *(ninguno)* |
| `M` | Metrónomo y ritmo | `M2` | *(ninguno)* |
| `X` | Exportación, importación, seguridad y bundle | `X6` | `X4`, `X5` |
| `Q` | Calidad de código, pruebas y publicación | `Q8` | `Q5`, `Q7 (parcial: 8 legacy)` |
| `F` | Catálogo, afinaciones y biblioteca | `F6` | *(ninguno)* |
| `I` | Interfaz histórica (revisión 1) | `I1` | *(ninguno)* |
| `U` | Interfaz, UX y accesibilidad | `U2` | *(ninguno)* |
| `D` | Documentación, Fastlane e higiene | `D5` | *(ninguno)* |
