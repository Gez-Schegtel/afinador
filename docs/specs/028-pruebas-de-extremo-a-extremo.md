# Spec 028 — Pruebas de Extremo a Extremo (E2E): Recorridos de Usuario Automatizados en el Navegador

- **ID:** `028`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-03`
- **Áreas afectadas:**
  - Herramientas: `package.json` (dependencia de desarrollo `@playwright/test` `1.65.1` y scripts `e2e`, `e2e:build`, `e2e:ui`), nuevo `playwright.config.ts`, nueva carpeta `e2e/`, `vite.config.ts` (Vitest solo en `src/`), `.oxlintrc.json` y `.gitignore`
  - CI: `.github/workflows/tests.yml` (job `e2e`)
  - Reglas: `GEMINI.md` §5 y `CLAUDE.md` (checklist de verificación)
- **Depende de:** [Spec 022](./022-calidad-de-codigo-y-tests.md) (tests y cobertura en CI) y [Spec 024](./024-accesibilidad.md)
- **Origen:** pedido del usuario del 03/12/2026.

> **Pedido original:** «¿Podés automatizar pruebas en la página como simulando un usuario que prueba todas las opciones y usa la aplicación? Como una prueba de uso (no sé si esto tiene un nombre o no).»

---

## 1. Problema / Motivación

Tiene nombre: son **pruebas de extremo a extremo** (*end-to-end*, **E2E**). Un programa abre la app en un navegador real y la usa como una persona: toca botones, elige opciones, navega entre secciones y comprueba lo que aparece en pantalla.

El proyecto tenía una buena base de tests unitarios y de componentes (Vitest + `happy-dom`), pero ninguno corría la app completa en un navegador real. Por eso no detectaban:

1. **Errores visuales y de estilo:** `happy-dom` no calcula CSS. Ejemplo real: el diapasón en vivo de Tablaturas se dibujaba sobre el chasis dorado y casi no se veía.
2. **Fallas al combinar secciones:** por ejemplo, metrónomo sonando + abrir el micrófono + volver a Tablaturas.
3. **Rutas rotas en `/endurend-guitar-toolkit/`** (GitHub Pages) o en `/` (Capacitor): activos de `public/` sin `BASE_URL`.
4. **Pedidos de red no permitidos** (`GEMINI.md` §4.1) introducidos por una dependencia.
5. **Errores de JavaScript en la consola** que no rompen ningún test unitario.

Además, la verificación visual en `412×915` y `1440×900` de `GEMINI.md` §5 era manual.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

No cambia nada visible para el usuario de la app. Es una herramienta para quien desarrolla.

### 2.1 Herramienta

**Playwright** (`@playwright/test`, licencia Apache-2.0, compatible con GPLv3):

- solo como dependencia de desarrollo: no entra en el *bundle*, ni en el APK, ni en el build de F-Droid;
- corre en **Chromium** y **Firefox** (§2.8).

### 2.2 Dos tamaños de pantalla, Firefox y el build de GitHub Pages

| Proyecto | Pantalla | Servidor | Detalles |
|---|---|---|---|
| `movil` | `412 × 915` | `http://localhost:4173/` | Chromium, `isMobile`, `hasTouch` |
| `escritorio` | `1440 × 900` | `http://localhost:4173/` | Chromium, mouse y teclado |
| `firefox-escritorio` | `1440 × 900` | `http://localhost:4173/` | Firefox, sin micrófono simulado ni `subdirectorio` |
| `github-pages` | `412 × 915` | `http://localhost:4174/endurend-guitar-toolkit/` | Chromium, solo `subdirectorio.spec.ts` |

### 2.3 Micrófono simulado con sonidos conocidos

Chromium reemplaza el micrófono por un archivo de audio (`--use-fake-device-for-media-stream`, `--use-file-for-fake-audio-capture`, `--use-fake-ui-for-media-stream`). Así se prueba el afinador de punta a punta con notas exactas:

- los `.wav` **se generan al iniciar las pruebas** (`e2e/global-setup.ts`) en `e2e/.generated/`, ignorado por git: `A2 = 110 Hz`, `E2 = 82,41 Hz`, `A2 +15 cents` y silencio. Son sinusoides con 2.º y 3.er armónico, PCM 16 bits mono a 48 kHz, 4 s en bucle;
- el generador (`e2e/fixtures/audio.ts`) usa `midiToFrequency` de `src/core/music/notes.ts`;
- Playwright no permite cambiar el micrófono dentro de un mismo archivo, así que hay un archivo de recorrido por sonido (`afinador*.spec.ts`). El resto de las pruebas usa el silencio.

### 2.4 Guardas que corren en todas las pruebas

`e2e/fixtures/test.ts` extiende `test` con un *fixture* automático. Cada prueba falla si durante el recorrido:

1. **se pide algo a otro servidor:** todo pedido fuera de `localhost` se bloquea y se reporta (`GEMINI.md` §4.1);
2. **hay un `console.error`** o una excepción sin capturar (`pageerror`);
3. **queda un diálogo modal abierto** al terminar.

Dos pruebas de control (`navegacion.spec.ts`) demuestran que las guardas 1 y 2 detectan un `fetch('https://example.com/')` y un `console.error` provocados a propósito.

### 2.5 Recorridos

Comprueban el estado visible (textos, roles ARIA, atributos), no el sonido. Los selectores usan roles y nombres accesibles.

| Archivo | Qué recorre |
|---|---|
| `navegacion.spec.ts` | Las cuatro secciones desde la barra y desde su ruta `#/…`; «Atrás» del navegador; ruta desconocida → Afinador; sin desborde horizontal; controles de las guardas |
| `afinador.spec.ts` | Con `A2`: «La 2, afinado» y `110.0 Hz`; con A4 = 442 Hz queda bajo; detener; modo Manual |
| `afinador-mi2.spec.ts` | Con `E2`: «Mi 2, afinado» |
| `afinador-desafinado.spec.ts` | Con `A2 +15 cents`: «alto» y `+14,x`/`+15,x ct` |
| `afinador-sin-permiso.spec.ts` | Permiso denegado: aviso y el afinador no queda tomado |
| `metronomo.spec.ts` | BPM, compás, subdivisión, sonido, acentos, *tap tempo*, iniciar/detener; [Spec 027](./027-metronomo-visible-fuera-de-su-seccion.md) (barra mínima, LED, «Detener», enlace); el micrófono y una tablatura lo detienen con aviso |
| `acordes.spec.ts` | Diccionario (raíz, zona, rótulos, escuchar, tipo → fórmula); identificador `x32010` → Do mayor, «Limpiar», flechas del teclado |
| `tablaturas.spec.ts` | Biblioteca (subtítulo = cantidad de ejemplos, búsqueda, filtros, favoritos); Práctica (reproducir, pausar, velocidad, **diapasón en vivo sobre panel oscuro**, acordes/capo); gimnasio (escala, tonalidad, posición, practicar, etiquetas); editor (escribir un traste, deshacer, rehacer) |
| `persistencia.spec.ts` | Tras recargar se conservan tempo y compás, A4, preferencias del gimnasio y favoritos (IndexedDB) |
| `accesibilidad.spec.ts` | Trampa de foco y retorno con `Esc` en «Atajos de teclado»; todo control enfocado con `Tab` tiene nombre; áreas táctiles ≥ 44 px en celular; con `reducedMotion: 'reduce'` no hay animaciones infinitas y el LED del metrónomo queda fijo |
| `subdirectorio.spec.ts` | Build `/endurend-guitar-toolkit/`: secciones, alphaTab, Bravura y SoundFont sin errores `4xx/5xx` ni pedidos fuera de `/endurend-guitar-toolkit/` |
| `offline.spec.ts` | Con el Service Worker activo: cortar la red, recargar y usar afinador, metrónomo y acordes |
| `tablaturas-motor.spec.ts` | Motor de partituras (auditoría `X4`, Chromium): el núcleo de alphaTab va en dos archivos del build (Tablaturas y el compartido por *worker* y *worklet*); la partitura se dibuja y suena por su `AudioWorkletNode` con menos de `3,6 MB` de JavaScript; el metrónomo no descarga el motor; después de abrir Tablaturas, sin conexión las partituras se dibujan y suenan |
| `mono.spec.ts` | **Prueba «del mono»** (*monkey testing*): 60 acciones al azar desde cada una de 6 rutas, con semilla fija (`MONO_SEED`, `MONO_ACTIONS`); omite imprimir y los selectores de archivos |
| `capturas.spec.ts` | Capturas de cada sección, de Práctica con diapasón en vivo y del metrónomo fuera de su sección |
| `axe.spec.ts` | Auditoría automática WCAG 2.2 AA (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`) en 6 rutas principales y una partitura en Práctica (§2.8) |

### 2.6 Capturas de pantalla

`capturas.spec.ts` guarda las capturas en `test-results/` (ignorado por git) para la revisión visual de `GEMINI.md` §5. **No** se comparan píxel a píxel (§4). Ante una falla, Playwright guarda además captura y *trace* del paso que falló.

### 2.7 Comandos

| Comando | Uso |
|---|---|
| `npx playwright install chromium firefox` | Una sola vez: descarga Chromium y Firefox |
| `npm run e2e` | Compila `dist-e2e/root` (base `/`) y `dist-e2e/pages` (base `/endurend-guitar-toolkit/`) y corre todo sin ventana |
| `npm run e2e:ui` | Lo mismo, con la interfaz de Playwright para ver cada paso |
| `npm run e2e -- --project=movil` | Solo el tamaño móvil |
| `npm run e2e -- --project=firefox-escritorio` | Solo Firefox en escritorio |
| `MONO_SEED=7 MONO_ACTIONS=200 npm run e2e -- mono` | Prueba del mono más larga con otra semilla |

### 2.8 Etapa 2: Firefox y auditoría `axe`

- **`firefox-escritorio` (`playwright.config.ts`):** segundo navegador en `1440×900` que corre solo los recorridos que dependen del navegador (sonido, partituras, PDF, almacenamiento, *service worker*, foco y navegación). Desde el 12/12/2026 no corre los de micrófono simulado (`afinador*.spec.ts`, `metronomo.spec.ts`), `subdirectorio.spec.ts` ni los que dan igual en cualquier navegador y ya corren en Chromium: `mono`, `axe`, `capturas`, `ortografia`, `nombres-de-notas` y `tonalidad` (eran el 43 % del tiempo de `npm run e2e` y casi todas sus fallas al azar); en `offline.spec.ts`, las guardas de red usan el evento `request` (`watchRequestsWithoutRoute()`) al activar `setOffline(true)` porque en Playwright Firefox toda `page.route` activa bloquea la recarga desde caché del Service Worker.
- **Auditoría automática WCAG 2.2 AA (`e2e/axe.spec.ts`):** usa `@axe-core/playwright` (`4.14.0`, licencia MPL-2.0) con etiquetas `wcag2a`, `wcag2aa`, `wcag21aa` y `wcag22aa` sobre `#/afinador`, `#/acordes/diccionario`, `#/acordes/identificar`, `#/metronomo`, `#/tablaturas`, `#/tablaturas/escalas` y una partitura abierta en Práctica, sin excluir reglas.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`playwright.config.ts`:** dos `webServer` con `vite preview` sobre los builds de `npm run e2e:build` (se prueba lo mismo que se publica); `serviceWorkers: 'block'` en todo menos `offline.spec.ts`; reporte en lista y HTML en `playwright-report/`; en CI, 2 *workers* y 1 reintento.
- **Vitest:** `include: ['src/**/*.test.{ts,tsx}']`, para que `npm test` no corra `e2e/`.
- **Tipos:** `e2e/tsconfig.json` extiende el del proyecto; la CI corre `npx tsc -p e2e`.
- **`oxlint`:** cubre `e2e/` e ignora `dist-e2e/`, `test-results/` y `playwright-report/`.
- **CI:** job `e2e` después de `test`: instala Chromium y Firefox (`npx playwright install --with-deps chromium firefox`), chequea tipos, corre `npm run e2e` y, si falla, sube el reporte y las capturas 7 días. Límite: 15 minutos.
- **Sin cambios** en el DSP ni en el audio. Los cambios en la interfaz son las correcciones de §6.

---

## 4. Fuera de Alcance

- **Comparación de capturas píxel a píxel:** las fuentes, el *antialiasing* y el lienzo de 60 FPS cambian entre máquinas y darían falsas alarmas.
- **Comprobar el sonido de salida** (clics del metrónomo, tonos de referencia, sintetizador): se verifica el estado de la interfaz, no el audio.
- **Pruebas dentro del APK de Android** (Appium o similares): quedan en la verificación manual del [Spec 025](./025-android-y-publicacion.md).
- **Safari / WebKit:** Playwright lo soporta, pero el micrófono simulado no.
- Medir rendimiento o FPS en el navegador (`npm run bench` sigue siendo la referencia del DSP).
- Catálogos Externos por red: requieren un servidor simulado; quedan cubiertos por sus tests unitarios.

---

## 5. Criterios de Aceptación y Tests

- [x] `npm run e2e` corre todos los recorridos en `movil`, `escritorio`, `firefox-escritorio` y `github-pages`: **160 pasan y 4 se omiten a propósito** (solo móvil o solo escritorio, sobre `164` casos en `16` archivos), en **4.0 min** en la PC de desarrollo (con Chromium + Firefox + auditoría `axe`).
- [x] Las guardas de §2.4 están activas en todas las pruebas; las pruebas de control demuestran que detectan un pedido externo y un `console.error`.
- [x] El recorrido del afinador reconoce `A2` y `E2` simulados y detecta el `A2 +15 cents` como alto.
- [x] La prueba del diapasón en vivo falla con el código anterior (fondo transparente sobre el chasis) y pasa con la corrección.
- [x] `npm test -- --run` no corre archivos de `e2e/`.
- [x] No quedan `.wav`, builds ni capturas en git: `dist-e2e/`, `e2e/.generated/`, `test-results/` y `playwright-report/` están en `.gitignore`.
- [x] Prueba del mono: 2.400 acciones al azar (semillas `1` y `777`, 200 acciones por ruta) sin errores.
- [x] Job `e2e` en CI que sube el reporte si falla.
- [x] `GEMINI.md` §5, `CLAUDE.md` y `README.md` documentan `npm run e2e`.
- [x] `ROADMAP.md` actualizado y estado `Implementado`.
- [x] Etapa 2 (§2.8): Firefox (`firefox-escritorio`) y `@axe-core/playwright` (`e2e/axe.spec.ts`, sin exclusiones de reglas).

---

## 6. Hallazgos de las Corridas y Correcciones

Problemas que las pruebas encontraron y que se corrigieron junto con este spec:

1. **Diapasón y teclado en vivo casi invisibles:** `LiveFretboard` y `VirtualKeyboard` se dibujaban sobre el chasis dorado (`--bg-chassis`), con trastes y cuerdas en `--border-chassis` y `--text-muted`. Ahora van dentro de `panel-card` (fondo `--bg-panel`), como ChordPro y la batería. Test de regresión: `LiveInstrumentPanels.test.tsx` y `tablaturas.spec.ts`.
2. **Subtítulo de la Biblioteca desactualizado:** decía «16 Ejemplos de Fábrica» cuando hay 26 desde el [Spec 020](./020-contenido-de-fabrica-y-notacion.md). Ahora se calcula con `getFactoryExamples().length`.
3. **Subtítulo duplicado en Estudio:** la sección y el editor escribían los dos en el encabezado («Modo Edición estilo Guitar Pro (Spec 013)Estudio · …»). Ahora, como en Práctica, solo escribe el editor.
4. **Botón «Detener» de la barra del metrónomo estirado** a todo el ancho por `.chip-btn { flex: 1 1 auto }` (visto en las capturas mientras se implementaba el [Spec 027](./027-metronomo-visible-fuera-de-su-seccion.md)).
5. **`Fretboard.tsx` (`aria-required-children`, crítico en `axe`):** dentro de `.fb-row[role="row"]`, `.fb-string-ctrl` no tenía `role` y cada `.fb-cell` era un `<button>` directo. Se agregó `role="rowheader"` a `.fb-string-ctrl` y `<span role="gridcell" style={{ display: 'contents' }}>` envolviendo cada botón de traste (regresión en `ChordIdentifier.test.tsx`).
6. **`ScaleNeckMap.tsx` (`nested-interactive`, serio en `axe`):** los `<svg>` con franjas enfocables `g[role="button"][tabindex="0"]` declaraban `role="img"`, lo que prohíbe descendientes interactivos. Pasaron a `role="group"` conservando el `aria-label` completo de Spec 024 y la referencia de autodesplazamiento (regresión en `ScaleNeckMap.test.tsx`).
7. **`PracticePlayer.tsx` (`scrollable-region-focusable`, serio en `axe`):** `.practice-scroll-frame` tenía `overflow: auto` sin elemento enfocable para desplazarse con teclado. Ahora tiene `tabIndex={0}`, `role="group"` y `aria-label` con el título de la partitura (regresión en `PracticePlayer.a11y.test.tsx`).
8. **`offline.spec.ts` en Firefox (`NS_ERROR_OFFLINE`) y carrera inicial en `tablaturas.spec.ts`:** `page.route` activa en Firefox bloquea la recarga desde caché del Service Worker con `setOffline(true)`, por lo que `offline.spec.ts` suspende la interceptación activa manteniendo el escucha `request` (`watchRequestsWithoutRoute()`); y `tablaturas.spec.ts` espera `Fábrica (N >= 1)` antes de leer la cantidad.
9. **Timeouts intermitentes en CI (2 *workers* y `firefox-escritorio`):** en `mono.spec.ts`, `target.evaluate(...)` no tenía un `timeout` explícito, de modo que cuando un control desaparecía entre `candidates()` y `evaluate()`, Playwright esperaba los `120 s` completos de la prueba (se fijó `{ timeout: 1500 }` en `evaluate`, `selectOption`, `fill` y `click`, rango válido por `min`/`max`/`step` y stub de `window.print` para Firefox headless); en `playwright.config.ts`, `testIgnore` usa `/(?:^|[/\\])afinador[^/\\]*\.spec\.ts$/` para que la ruta del repositorio en GitHub Actions (`/home/runner/work/<repositorio>/<repositorio>/...`) no excluya `firefox-escritorio`; y `.brand-subtitle` fija `min-height: 1.4em` junto con `body { align-items: flex-start }` bajo `@media (min-width: 900px)` para evitar saltos verticales de la barra de navegación durante la carga diferida (`Suspense`).
10. **Web Audio de Firefox sin dispositivo de salida en CI (`Closed before resume completed` y bloqueo de `AudioContext.resume()`):** en máquinas `ubuntu-latest` sin PulseAudio/PipeWire, `cubeb` de Firefox *headless* deja colgado `AudioContext.resume()` en el metrónomo (bloques en `accesibilidad.spec.ts`, `capturas.spec.ts`, `offline.spec.ts` y `pdf.spec.ts`); además, si `ReferenceToneEngine.dispose()` o `SyncAudioPlayer.dispose()` cierran el contexto mientras `resume()` está pendiente, Firefox rechaza `Closed before resume completed` (detectado por `mono.spec.ts`). Se capturó el cierre durante `resume()` con guarda `disposed` y test de regresión en `reference-tone.test.ts`, se añadió un sumidero virtual PulseAudio (`module-null-sink`) en `.github/workflows/tests.yml` junto a `'media.autoplay.default': 0` en `playwright.config.ts`, y se evitó la carrera del reloj de tiempo en `e2e/pdf.spec.ts` verificando compás, avance `> 0` y valor exacto del deslizador tras `afterprint`.
11. **Clic sobre la partitura todavía en maquetación (Firefox con varias pruebas en paralelo, 12/12/2026):** el worker de alphaTab cambia la altura de la partitura mientras dibuja y empuja los botones de abajo; el clic en «Diapasón en vivo» caía sobre la partitura (2 fallas en 20 corridas). `waitForScoreDrawn()` (`e2e/fixtures/test.ts`) espera la partitura dibujada y de altura estable: `0` fallas en `40` corridas con `6` *workers*.
12. **`registro-practica.spec.ts` dependía de que el sintetizador sonara (12/12/2026):** bajo carga alphaTab pasaba solo a «En pausa» y la prueba fallaba sin que el registro tuviera la culpa. La parte de partitura pasó a `usePracticeTracking.test.tsx` (eventos de alphaTab simulados); la prueba de punta a punta usa `70 s` de metrónomo y la recarga.
13. **Error `staves` en `mono.spec.ts` (12/12/2026):** no era inestabilidad sino un error real de la app: «Solo Tab» con una pista de batería dejaba a alphaTab sin pentagramas. Corregido, con su prueba en `tablaturas.spec.ts`.
