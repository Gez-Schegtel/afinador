# Spec 030 — Exportar Partituras a PDF sin Recortes (Web, PWA y Android)

- **ID:** `030`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-03`
- **Áreas afectadas:**
  - Tablaturas y audio: nuevo `src/core/tabs/print-layout.ts` (puro), nuevo `src/audio/print-bridge.ts`, nuevo `src/components/tabs/PdfExportDialog.tsx`, `PracticePlayer.tsx`, `ExportScorePanel.tsx`, `ChordProView.tsx`, `src/audio/alphatab-runtime.ts`
  - Estilos: `src/index.css` (`@media print`, `@page`, `.pdf-export-modal`, `.print-sheet`)
  - Android: nuevo `PrintPlugin.java` y `MainActivity.java`
  - E2E: nuevos `e2e/fixtures/pdf-inspect.ts` y `e2e/pdf.spec.ts`
- **Depende de:** [Spec 012](./012-herramientas-practica-integradas.md) §2.4 (impresión limpia, a la que reemplaza en partituras), [Spec 014](./014-edicion-avanzada-exportacion-y-beat-mapper.md) (panel Exportar), [Spec 025](./025-android-y-publicacion.md) (capa Android) y [Spec 028](./028-pruebas-de-extremo-a-extremo.md) (pruebas E2E)
- **Origen:** pedido del usuario del 03/12/2026.

> **Pedido original:** «¿Podemos hacer un spec para exportar las partituras a PDF?» · «Existe la función de exportar a PDF, pero sale recortado.»

---

## 1. Problema / Motivación

Hoy el botón **«Imprimir / PDF»** de Práctica llama a `window.print()` sobre la misma partitura que se ve en pantalla. Las reglas de `@media print` ([Spec 012](./012-herramientas-practica-integradas.md) §2.4) ocultan la interfaz y pasan los colores a negro, pero la partitura sigue maquetada para la pantalla.

**Medido el 03/12/2026** en Chromium, hoja A4, con «Modo Dórico en Re» (7 compases) y el tema Oscuro Endurend:

| Pantalla | Resultado |
|---|---|
| Escritorio (`1440×900`) | La partitura mide `1296 px` de ancho y la hoja tiene unos `718 px` útiles: **el final de cada sistema queda cortado** a la derecha |
| Celular (`412×915`) | **Solo salen 2 de los 7 compases.** La segunda hoja sale en blanco, con el borde redondeado del panel |

Causas:

1. **Ancho de pantalla, no de hoja.** alphaTab acomoda los compases al ancho del contenedor en pantalla. Al imprimir no se vuelve a maquetar, así que todo lo que pasa del ancho de la hoja se pierde.
2. **Carga diferida** (`core.enableLazyLoading = true` en `alphatab-runtime.ts`). alphaTab solo dibuja los sistemas que entraron en pantalla. Los demás son cajas vacías, y salen en blanco en el papel. La documentación de alphaTab lo advierte: *«la vista normal no es adecuada para imprimir: se carga de forma diferida, el ancho es dinámico y la escala es de pantalla»*.
3. **Restos de la interfaz:**
   - borde gris de los paneles;
   - la barra del metrónomo del [Spec 027](./027-metronomo-visible-fuera-de-su-seccion.md), que no está entre los elementos ocultos al imprimir;
   - los avisos de la app.
4. **Colores forzados con CSS.** El tema oscuro se convierte a negro con reglas `!important` sobre los atributos `fill` y `stroke`. Funciona, pero depende de que alphaTab no cambie cómo pinta.
5. **Android:** en la app instalada (WebView de Capacitor), `window.print()` no tiene implementación nativa. Se espera que **el botón no haga nada**; hay que confirmarlo en el teléfono (§5).
6. **Solo desde Práctica:** Estudio y su panel Exportar ofrecen `.gp`, MusicXML, MIDI, alphaTex y ChordPro, pero no PDF.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Diálogo «Exportar a PDF»

El botón **«Imprimir / PDF»** de Práctica y una opción nueva **«PDF»** en el panel Exportar de Estudio abren el mismo diálogo:

| Opción | Valores | Por defecto |
|---|---|---|
| Hoja | A4 · Carta | A4 |
| Orientación | Vertical · Horizontal | Vertical |
| Pistas | Pista actual · Todas · Elegir | Pista actual |
| Notación | Tablatura · Tablatura + pentagrama · Pentagrama | La que se está viendo |
| Tamaño | 70 % · 80 % · 90 % · 100 % · 110 % | 80 % |
| Encabezado | Título, subtítulo, artista, afinación, cejilla y tempo | Activado |
| Números de página | «Página N de M» al pie | Activado |

Botones: **«Generar PDF»** y **«Cancelar»**.

- El diálogo cumple el [Spec 024](./024-accesibilidad.md): trampa de foco, `Esc` y retorno del foco al botón que lo abrió.
- **Celular (`< 900px`):** ocupa la pantalla completa, con los controles en una columna y áreas táctiles de al menos `44 × 44 px`.
- **Escritorio (`>= 900px`):** diálogo centrado de `480 px`, con las adaptaciones dentro de `@media (min-width: 900px)`.

### 2.2 Maquetado para papel

Al tocar **«Generar PDF»**:

1. Se muestra **«Preparando PDF… (compás N de M)»**, con «Cancelar».
2. Se arma una **segunda partitura solo para imprimir**, fuera de la vista. La vista de Práctica no cambia, no salta ni pierde la posición de reproducción.
   - **Ancho:** el ancho útil de la hoja elegida, con márgenes de `15 mm`. Lo calcula `print-layout.ts`.
   - **Sin carga diferida:** se dibujan todos los compases.
   - **Colores:** tema claro propio de impresión, negro sobre blanco, sin reglas `!important`.
   - **Paginado:** maquetado de página (`LayoutMode.Page`) con el tamaño elegido.
3. Cuando alphaTab avisa que terminó de dibujar (`renderFinished`), se abre la impresión del sistema. Desde ahí se elige **«Guardar como PDF»** o una impresora.
4. Al cerrar la impresión, la partitura de impresión se descarta.

**Reglas de la hoja impresa:**

- `@page { size: A4 | letter; margin: 15mm }`, según lo elegido.
- **Ningún sistema se corta entre dos hojas** (`break-inside: avoid` en cada sistema).
- **Se imprime solo la partitura de impresión.** Nada de la interfaz: navegación, paneles, barra del metrónomo, avisos ni bordes.
- **No sale ninguna hoja en blanco al final.**
- **Encabezado** solo en la primera hoja; «Página N de M» al pie de cada una.

El PDF es **vectorial**: se puede ampliar sin perder calidad y el texto se puede seleccionar. No se agregan bibliotecas de PDF: lo genera el navegador o el sistema.

### 2.3 Android (app instalada)

Se agrega un plugin nativo mínimo, sin dependencias, en la misma línea que `KeepScreenOnPlugin`:

- `PrintPlugin.print({ jobName })` llama a `PrintManager` con `webView.createPrintDocumentAdapter(jobName)`, sobre la misma partitura de impresión;
- Android abre su diálogo de impresión, que incluye **«Guardar como PDF»**;
- en la web y la PWA se usa `window.print()`, y el código elige según `Capacitor.isNativePlatform()`.

El nombre del trabajo es el nombre de archivo sugerido: `<título de la partitura>.pdf`, con los caracteres inválidos reemplazados.

### 2.4 Vista de acordes / letra (ChordPro)

La vista ChordPro ya se imprime como texto que se adapta al ancho de la hoja, sin el problema de alphaTab. Solo se le aplican las reglas de limpieza de §2.2 (bordes y restos de interfaz) y el mismo camino de Android (§2.3).

### 2.5 Persistencia / Estado

Las opciones del diálogo se guardan en `localStorage` (`endurend_pdf_export`): hoja, orientación, notación, tamaño, encabezado y números de página. La elección de pistas no se guarda, porque depende de cada partitura.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/tabs/print-layout.ts` (puro, sin DOM):** `printableWidthPx({ paper, orientation, marginMm })` (A4 `210 × 297 mm`, Carta `215,9 × 279,4 mm`, a `96 px/pulgada`) y `pdfFileName(title)`. Con tests en Vitest.
- **`src/audio/alphatab-runtime.ts`:** `createPrintSettings(options)` parte de `createAlphaTabSettings` con:
  - `enableLazyLoading = false`;
  - `player.enablePlayer = false` (no carga el SoundFont);
  - tema claro de impresión, escala y notación elegidas.
- **`PdfExportDialog.tsx`:** diálogo, progreso y cancelación.
  - Monta la partitura de impresión en un contenedor `.print-sheet` fuera de la vista, con `position: fixed; left: -10000px`. No usa `display: none`, porque alphaTab necesita medir.
  - La destruye al terminar o al cancelar (`api.destroy()`).
- **¿Por qué no `api.print()` de alphaTab?** Hace casi lo mismo, pero en una ventana emergente (`window.open`). Los bloqueadores de ventanas la frenan, en la PWA instalada se abre fuera de la app y en la WebView de Android no funciona. Además no permite el encabezado ni los números de página propios.
- **`index.css` (`@media print`):** mientras hay un PDF en preparación, `body` lleva la clase `is-printing-score`. Con esa clase se oculta todo menos `.print-sheet`, que se muestra en su lugar. Se quitan las reglas que fuerzan colores sobre la partitura de pantalla.
- **Android:** `PrintPlugin.java` (API estándar de `android.print` + `WebView.createPrintDocumentAdapter`, sin dependencias externas) registrado en `MainActivity.java`. No se agregan dependencias a `build.gradle` (`GEMINI.md` §4.2).
- **Rendimiento:** sin carga diferida, el ejemplo de fábrica más largo («Pentatónica Menor de La por Todo el Mástil», `14` compases, medido el `03/12/2026` desde «Generar PDF» hasta disparar la impresión del sistema) tardó **`1190 ms`** en Chromium móvil (`412×915`), **`2257 ms`** en Chromium escritorio (`1440×900`) y **`2515 ms`** en Firefox escritorio (`1440×900`). El dibujo corre en el *worker* de alphaTab y el aviso de progreso evita que parezca colgada. El audio no se toca.
- **Tamaño del código:** `PracticePlayer.tsx` está cerca de su techo en `LEGACY_FILE_LINE_CAPS`. La lógica va en archivos nuevos y el reproductor solo abre el diálogo.

---

## 4. Fuera de Alcance

- **Generar el `.pdf` dentro de la app**, sin pasar por el diálogo de impresión del sistema (con jsPDF o similares): suma unos cientos de KB y fuentes incrustadas, y el sistema ya ofrece «Guardar como PDF».
- **Elegir un rango de compases o de páginas:** se elige en el diálogo de impresión del sistema.
- **Diseño de página editable** (márgenes a medida, compases por sistema fijos, saltos de página manuales).
- **Exportar a PNG o SVG.**
- **Imprimir la vista del metrónomo, del afinador o del diccionario de acordes.**

---

## 5. Criterios de Aceptación y Tests

- [x] `print-layout.test.ts`: ancho útil de A4 y Carta en vertical y horizontal con márgenes de `15 mm` (A4 vertical: `180 mm` → `680 px`); `pdfFileName` reemplaza caracteres inválidos y conserva acentos.
- [x] `PdfExportDialog.test.tsx` (y `print-bridge.test.ts` / `alphatab-runtime.test.ts` / `offline-bundle.test.ts`): opciones por defecto, persistencia en `endurend_pdf_export`, trampa de foco, `Esc` y cancelación que destruye la partitura de impresión.
- [x] `e2e/pdf.spec.ts` ([Spec 028](./028-pruebas-de-extremo-a-extremo.md)), con el ejemplo de fábrica más largo (`14` compases), en `movil`, `escritorio` y `firefox-escritorio`:
  - con `emulateMedia({ media: 'print' })`, la partitura de impresión tiene **todos** los compases dibujados y ningún sistema pasa del ancho útil de la hoja;
  - no se imprime ningún elemento de la interfaz, tampoco la barra del metrónomo;
  - `page.pdf()` de A4 (Chromium) genera un PDF sin hojas en blanco y con «Página 1 de N»;
  - la vista de Práctica conserva su posición al cerrar el diálogo.
- [x] Regresión de este spec: el mismo recorrido de §1 («Modo Dórico en Re», A4, celular y escritorio + Firefox) genera los 7 compases completos.
- [x] Verificación visual del diálogo en `412×915` y `1440×900`, y de los PDF generados rasterizados con `pdftoppm` (fondo blanco, todos los compases, sin recortes, encabezado solo en la primera hoja).
- [ ] **Prueba manual en Android** (en [`docs/pendientes-manuales.md`](../pendientes-manuales.md)): **«Imprimir / PDF» → «Guardar como PDF»** en un teléfono real genera el PDF completo, tanto en la variante `full` como en `offline`. Confirmar también que antes del cambio el botón no hacía nada.
- [x] Actualización de `README.md`, `ROADMAP.md`, la referencia en el [Spec 012](./012-herramientas-practica-integradas.md) §2.4 y cambio de estado de este spec a `Implementado`.
