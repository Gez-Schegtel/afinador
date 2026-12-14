# Spec 047 — Editor de Partituras: Modo *Lead Sheet* y Acordes

- **ID:** `047`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-14`
- **Áreas afectadas:**
  - Núcleo puro de partituras y exportadores: [`src/core/tabs/editor-shortcuts.ts`](../../src/core/tabs/editor-shortcuts.ts), [`src/core/tabs/structure-commands.ts`](../../src/core/tabs/structure-commands.ts), [`src/core/tabs/bridge/to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts), [`src/core/tabs/exporters/musicxml-parts.ts`](../../src/core/tabs/exporters/musicxml-parts.ts), [`src/core/tabs/exporters/musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts), `src/core/tabs/exporters/musicxml-harmony.ts` (nuevo) y `src/core/tabs/chord-backing.ts` (nuevo)
  - Interfaz del Editor (móvil y escritorio): [`src/components/chords/ChordPickerBuilder.tsx`](../../src/components/chords/ChordPickerBuilder.tsx), `src/components/tabs/editor/EditorChordModal.tsx` (nuevo), [`src/components/tabs/editor/EditorStaffCanvas.tsx`](../../src/components/tabs/editor/EditorStaffCanvas.tsx), [`src/components/tabs/editor/EditorStructureControls.tsx`](../../src/components/tabs/editor/EditorStructureControls.tsx), [`src/components/tabs/editor/EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx), [`src/components/tabs/editor/EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx), [`src/components/tabs/editor/EditorStaffTouchBar.tsx`](../../src/components/tabs/editor/EditorStaffTouchBar.tsx), [`src/components/tabs/editor/editor-prefs.ts`](../../src/components/tabs/editor/editor-prefs.ts), [`src/components/tabs/editor/useEditorPreview.ts`](../../src/components/tabs/editor/useEditorPreview.ts), [`src/components/tabs/editor/EditorSidePanel.tsx`](../../src/components/tabs/editor/EditorSidePanel.tsx), [`src/components/tabs/ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx) y [`src/index.css`](../../src/index.css)
- **Depende de:** [Spec 013](./013-editor-tablaturas-nucleo.md), [Spec 014](./014-edicion-avanzada-exportacion-y-beat-mapper.md), [Spec 021](./021-exportadores-fieles-y-microfono.md), [Spec 022](./022-calidad-de-codigo-y-tests.md) (`<= 600` líneas), [Spec 024](./024-accesibilidad.md) (WCAG 2.2 AA), [Spec 028](./028-pruebas-de-extremo-a-extremo.md) (Playwright + `axe`), [Spec 045](./045-tonalidad-selector-y-acordes-alterados.md) (constructor y parser de acordes) y [Spec 046](./046-editor-modo-partitura-y-ritmo.md) (Modo Partitura).
- **Origen:** Pedido del usuario del 14/12/2026 con referencia de Real Book (*What Was*, Chick Corea, p. 438: 3/4, Clave de Sol, 72 BPM, 16 acordes de jazz con alteraciones como `Amaj7(#11)`, `G#-`, `Bb7/F`, `Bb7b9`, `Eb7b9`, `G7#5`, `C7#9`, cambios de acorde dentro del compás, cuatrillo `4:3`, calderón `𝄐`, doble barra y compositor) y aprobación directa del alcance completo más pruebas de regresión.

> **Pedido original:** «Ahora se podría trabajar y hacer partituras (teniendo en cuenta los acordes) como en la imagen @[what_was.jpg]» → «Hacé eso. Hacé pruebas de regresión o busca la forma de asegurarte de no romper nada.» (14/12/2026).

---

## 1. Problema / Motivación

Con las Specs [045](./045-tonalidad-selector-y-acordes-alterados.md) y [046](./046-editor-modo-partitura-y-ritmo.md) implementadas, el Editor ya permite escribir partituras solo-pentagrama en cualquier clave y armadura, pero al intentar transcribir un *lead sheet* real como *What Was* aparecen cinco trabas concretas:

1. **Los cifrados del pulso están desconectados del pentagrama interactivo y del constructor de acordes:** aunque `ScoreBeat.chordSymbol` existe, [`EditorStaffCanvas.tsx`](../../src/components/tabs/editor/EditorStaffCanvas.tsx) no dibuja el cifrado sobre los pulsos, obligando a bajar hasta la vista previa de `alphaTab`, y el campo **«Acorde pulso»** solo acepta texto manual sin acceso al constructor visual de Spec 045. Además, [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts) marca `chord.showDiagram = true` incluso cuando la pista no tiene cuerdas (`tuning: []`).
2. **Los cifrados de acordes no suenan durante la preescucha si la melodía es monódica:** un *lead sheet* tiene solo la melodía en la pista principal y la armonía escrita arriba como cifrados; sin un acompañamiento opcional efímero derivado de esos cifrados, al tocar **«▶ Probar audio»** se escucha la melodía sin contexto armónico.
3. **Faltan cuatrillos (`4:3`) y dosillos (`2:3`):** [`TUPLET_OPTIONS`](../../src/core/tabs/editor-shortcuts.ts) solo lista `3:2`, `5:4`, `6:4` y `7:4`; el cuatrillo de cuatro figuras en un compás ternario (como `Bmaj7` en *What Was*) no está disponible en el selector ni en atajos, ni se inserta como grupo desde **«+ Tresillo»**.
4. **Faltan calderón (`𝄐`), doble barra (`||`) y campo «Compositor / Artista» en el Editor:** `MasterBar.isDoubleBar` y `MasterBar.fermata` ya existen parcialmente en el modelo y `from-alphatab.ts`, pero faltan controles en [`EditorStructureControls.tsx`](../../src/components/tabs/editor/EditorStructureControls.tsx), exportación de `fermata` en `to-alphatab.ts` y `musicxml-exporter.ts`, y un campo visible para editar `doc.artist` en [`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx).
5. **MusicXML exporta los acordes alterados como `other` sin `<degree>`:** [`buildHarmonyXml`](../../src/core/tabs/exporters/musicxml-parts.ts) solo reconoce 18 sufijos simples y degrada `Amaj7(#11)`, `Eb7b9`, `G7#5` o `C7#9` a `<kind text="...">other</kind>`, perdiendo la semántica armónica estándar de MusicXML 4.0.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Cifrados visibles en el pentagrama interactivo + Modal «Elegir acorde»
- [`EditorStaffCanvas.tsx`](../../src/components/tabs/editor/EditorStaffCanvas.tsx) dibuja `beat.chordSymbol` arriba de cada columna de pulso (`staff-chord-symbol`), reservando margen superior para no chocar con los corchetes de grupos irregulares, y lo incluye en el `aria-label` de cada botón de pulso.
- [`ChordPickerBuilder.tsx`](../../src/components/chords/ChordPickerBuilder.tsx) suma props opcionales `legend` y `actionLabel` (conservando sin cambios su comportamiento en Tonalidad).
- El nuevo diálogo [`EditorChordModal.tsx`](../../src/components/tabs/editor/EditorChordModal.tsx) (trampa de foco, cierre con `Escape` y retorno al disparador vía `useDialogFocusTrap`) se abre desde:
  - el botón **«Elegir…»** junto a **«Acorde pulso»** en [`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx), y
  - el chip **«Acorde»** en [`EditorStaffTouchBar.tsx`](../../src/components/tabs/editor/EditorStaffTouchBar.tsx) para uso directo en móvil.
- Permite armar acordes alterados y con bajo invertido o limpiar el cifrado del pulso (**«Quitar acorde»**).

### 2.2 Acompañamiento de audio opcional desde cifrados (`Acompañar acordes`)
- Nuevo interruptor **«Acompañar acordes»** en `EditorModeBar` ([`EditorStaffTouchBar.tsx`](../../src/components/tabs/editor/EditorStaffTouchBar.tsx)), persistido en `endurend_editor_prefs` (`playChordBacking`, **`false` por defecto**).
- Nuevo módulo puro `src/core/tabs/chord-backing.ts` (`withPreviewChordBacking`, `buildChordBackingTrack`, `voiceChordSymbolToMidis`):
  - Reutiliza `parseChordSymbol` ([`capo.ts`](../../src/core/music/capo.ts)) y `safeSpellChord` ([`chord-parser.ts`](../../src/core/music/chord-parser.ts)) para generar acordes de piano en registro grave/medio (`C2–E5`, respetando bajos invertidos como `Bb7/F`), soportando varios cifrados dentro del mismo compás (`Emaj7` + `Dmaj7`) y arrastrando la armonía entre compases sin cifrado nuevo, con métrica exacta en `PPQ = 960`.
  - Se inyecta **solo de manera efímera** dentro de [`useEditorPreview.ts`](../../src/components/tabs/editor/useEditorPreview.ts) antes de llamar a `documentToAlphaTabScore(previewDoc)` mientras `api.renderScore(ab, [activeTrackIndex])` renderiza únicamente la pista del usuario. Nunca muta `ScoreDocument`, ni el historial Undo/Redo, ni IndexedDB, ni las exportaciones.
- En [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts), `chord.showDiagram = trackDoc.tuning.length > 0` evita grillas de trastes vacías en partituras solo-pentagrama.

### 2.3 Cuatrillo (`4:3`) y Dosillo (`2:3`)
- [`TUPLET_OPTIONS`](../../src/core/tabs/editor-shortcuts.ts) suma `Dosillo (2:3)` (`{ enter: 2, in: 3 }`) y `Cuatrillo (4:3)` (`{ enter: 4, in: 3 }`), ambos exactos en `PPQ = 960` (`960 * 3 / 4 = 720` y `960 * 3 / 2 = 1440` ticks por negra).
- Atajos `Shift+2` / `Alt+2` (`2:3`) y `Shift+4` / `Alt+4` (`4:3`) usando `key` o `code`.
- En [`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx), el botón de inserción completa respeta `stickyTuplet` cuando es distinto de `3:2` (**«+ Grupo (4:3)»**) y mantiene exactamente **«+ Tresillo»** por defecto o con `3:2`.

### 2.4 Calderón (`𝄐`), Doble barra (`||`) y Compositor / Artista
- `MasterBarPatch` y `applyMasterBarPatch` en [`structure-commands.ts`](../../src/core/tabs/structure-commands.ts) soportan `isDoubleBar` y `fermata`.
- [`EditorStructureControls.tsx`](../../src/components/tabs/editor/EditorStructureControls.tsx) suma los conmutadores **«Doble barra ||»** y **«Calderón 𝄐»** (`aria-pressed`).
- [`EditorStaffCanvas.tsx`](../../src/components/tabs/editor/EditorStaffCanvas.tsx) dibuja la doble barra y `𝄐` en el SVG y en la cabecera de cada compás.
- [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts) agrega `alphaTab.model.Fermata` (`FermataType.Medium`, `length = 1.5`) sobre el último pulso del compás cuando `mbDoc.fermata` es verdadero; [`musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts) emite `<fermata type="upright"/>` dentro de `<notations>` en el último pulso de la voz principal.
- [`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx) suma el campo **«Compositor / Artista»** tanto en la barra superior (`createUpdateMetadataCommand({ artist })`) como en el asistente **«+ Nueva partitura»**.

### 2.5 MusicXML `<harmony>` con `<degree>` para acordes alterados
- Nuevo módulo puro `src/core/tabs/exporters/musicxml-harmony.ts` re-exportado desde [`musicxml-parts.ts`](../../src/core/tabs/exporters/musicxml-parts.ts):
  - Conserva **bit a bit** la salida actual de todos los sufijos simples existentes (`''`, `m`, `7`, `maj7`, `m7b5`, `dim7`, `9`, `sus4`, etc.) sin añadir `<degree>` espurios.
  - Para cifrados alterados o extendidos (`Amaj7(#11)`, `Bb7b9`, `Eb7b9`, `G7#5`, `C7#9`, `C7(b9,b13)`, etc.), usa `parseChordSymbol` para emitir la calidad base (`<kind text="maj7">major-seventh</kind>`) más nodos `<degree>` con `<degree-value>`, `<degree-alter>` y `<degree-type>` (`add` / `alter` / `subtract`), más `<bass>` si existe bajo invertido.

---

## 3. Impacto Técnico y Restricciones

- `src/core/tabs/chord-backing.ts` y `src/core/tabs/exporters/musicxml-harmony.ts` son 100 % puros (cero imports de React/DOM/navegador).
- Ninguna llamada externa de red ni dependencias nuevas (`package.json` sin cambios).
- Todos los archivos fuente bajo `src/` respetan estrictamente el límite de **`<= 600` líneas** ([`src/file-size.test.ts`](../../src/file-size.test.ts)).
- Contraste WCAG 2.2 AA verificado con [`src/a11y-contrast.test.ts`](../../src/a11y-contrast.test.ts) y `axe-core`; botones táctiles móviles `< 900px` de al menos `44 × 44 px`.

---

## 4. Fuera de Alcance

- Edición libre de letras de tipografía manuscrita o múltiples voces de cifrados simultáneos por pulso.
- Acordes automáticos armonizados a partir de la melodía (el acompañamiento parte exclusivamente de los `chordSymbol` escritos por el usuario).

---

## 5. Criterios de Aceptación y Pruebas de Regresión

- [x] [`chord-backing.test.ts`](../../src/core/tabs/chord-backing.test.ts): cifrados jazz, bajos invertidos (`Bb7/F`), cambios mid-bar (`Emaj7` + `Dmaj7`), silencios iniciales, cuantización en tresillos, invariancia de `doc` y validez `PPQ = 960`.
- [x] [`lead-sheet-regression.test.ts`](../../src/core/tabs/lead-sheet-regression.test.ts):
  - Caso completo *What Was* (3/4, Clave de Sol sin armadura, 72 BPM, `artist: 'Chick Corea'`, los 16 cifrados del original, cuatrillo `4:3`, dosillo `2:3`, tresillo `3:2`, ligaduras, `isDoubleBar`, `fermata`) con verificación en `alphaTab`, `.gp`, MusicXML + re-importación y `withPreviewChordBacking`.
  - Barrido de **no regresión** sobre **todos los 26 ejemplos de fábrica** (`getFactoryExamples()`) en `validateScoreDocument`, `documentToAlphaTabScore`, `exportMusicXmlString` y `exportGpBytes`.
  - Guardia de **no regresión** en `<harmony>` de cifrados simples y validación de los 16 cifrados individuales de *What Was* al re-importar en `alphaTab`.
- [x] Tests actualizados en [`editor-shortcuts.test.ts`](../../src/core/tabs/editor-shortcuts.test.ts), [`EditorStaffCanvas.test.tsx`](../../src/components/tabs/editor/EditorStaffCanvas.test.tsx) y [`EditorPalette.test.tsx`](../../src/components/tabs/editor/EditorPalette.test.tsx).
- [x] Recorrido E2E en [`e2e/editor-partitura.spec.ts`](../../e2e/editor-partitura.spec.ts) + auditoría WCAG 2.2 AA en [`e2e/axe.spec.ts`](../../e2e/axe.spec.ts) + revisión visual desktop (`1440×900`) y móvil (`412×915`).
- [x] Sincronización de este spec (`Implementado`), `docs/specs/README.md`, `ROADMAP.md`, `README.md` y `docs/pendientes-manuales.md`, más suite completa de `GEMINI.md` §5 en verde.
