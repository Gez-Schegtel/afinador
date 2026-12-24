# Spec 046 — Editor de Partituras: Modo Partitura, Ritmo/Tresillos, Armadura, Alteraciones y Claves

- **ID:** `046`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-13`
- **Áreas afectadas:**
  - Núcleo puro de partituras: [`src/core/tabs/model.ts`](../../src/core/tabs/model.ts), `src/core/tabs/staff-notation.ts` (nuevo), `src/core/tabs/staff-commands.ts` (nuevo), [`src/core/tabs/commands.ts`](../../src/core/tabs/commands.ts), [`src/core/tabs/structure-commands.ts`](../../src/core/tabs/structure-commands.ts), [`src/core/tabs/editor-shortcuts.ts`](../../src/core/tabs/editor-shortcuts.ts)
  - Puentes y exportadores: [`src/core/tabs/bridge/mappings.ts`](../../src/core/tabs/bridge/mappings.ts), [`src/core/tabs/bridge/to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts), [`src/core/tabs/bridge/from-alphatab.ts`](../../src/core/tabs/bridge/from-alphatab.ts), [`src/core/tabs/exporters/musicxml-parts.ts`](../../src/core/tabs/exporters/musicxml-parts.ts), [`src/core/tabs/exporters/musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts)
  - Interfaz del Editor (móvil y escritorio): [`src/components/tabs/ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx), [`src/components/tabs/TrackInspector.tsx`](../../src/components/tabs/TrackInspector.tsx), [`src/components/tabs/editor/EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx), [`src/components/tabs/editor/EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx), `src/components/tabs/editor/EditorStructureControls.tsx` (nuevo), [`src/components/tabs/editor/EditorCaretGrid.tsx`](../../src/components/tabs/editor/EditorCaretGrid.tsx), `src/components/tabs/editor/EditorStaffCanvas.tsx` (nuevo), `src/components/tabs/editor/EditorStaffTouchBar.tsx` (nuevo), [`src/components/tabs/editor/useEditorCaret.ts`](../../src/components/tabs/editor/useEditorCaret.ts), [`src/components/tabs/editor/useEditorShortcuts.ts`](../../src/components/tabs/editor/useEditorShortcuts.ts), [`src/index.css`](../../src/index.css)
- **Depende de:** [Spec 002](./002-afinaciones.md), [Spec 008](./008-motor-tablaturas-y-modelo-canonico.md) (`PPQ = 960`), [Spec 012](./012-herramientas-practica-integradas.md), [Spec 013](./013-editor-tablaturas-nucleo.md) (Editor núcleo), [Spec 014](./014-edicion-avanzada-exportacion-y-beat-mapper.md) (Exportadores), [Spec 020](./020-contenido-de-fabrica-y-notacion.md), [Spec 021](./021-exportadores-fieles-y-microfono.md) (MusicXML/MIDI fiel), [Spec 022](./022-calidad-de-codigo-y-tests.md) (límite `600` líneas por archivo), [Spec 024](./024-accesibilidad.md) (Accesibilidad WCAG 2.2 AA), [Spec 028](./028-pruebas-de-extremo-a-extremo.md) (E2E Playwright), [Spec 030](./030-exportar-partituras-a-pdf.md) (PDF), [Spec 031](./031-importacion-midi-con-cuerdas.md) (`assignFrets` en [`midi-fretting.ts`](../../src/core/tabs/bridge/midi-fretting.ts)) y [Spec 039](./039-nombres-de-notas-en-ingles.md) (nombres de notas en cifrado inglés `C D E F G A B`).
- **Origen:** Pedido del usuario del 12/12/2026 y su decisión del 13/12/2026 («Con elegir la clave al principio está bien»).

> **Pedido original:** «El editor de partituras debería ser más completo. Así como está no me deja escribir las negras, corcheas, si tienen tresillo, acomodar la tonalidad en la partitura con las alteraciones o modificar incluso si quiero escribir en clave de FA. Arreglar el editor para hacerlo bien completo y que permita no solamente editarlo como tablatura, sino que tenga su modo partitura también.» (12/12/2026).

---

## 1. Problema / Motivación

Al revisar el **Modo Edición** (Estudio, Spec 013) y el modelo canónico de partituras el 13/12/2026, el flujo funciona únicamente como una grilla básica de tablatura pensada para guitarra/bajo y deja cuatro brechas concretas para escribir música completa:

1. **Ritmo, figuras y tresillos incómodos, ocultos y rotos en teclado en español:**
   - [`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx) (`458` líneas) presenta los botones de «Duración activa» solo con fracciones crudas (`1/1`…`1/64`) sin símbolo ni nombre musical («Negra», «Corchea»…), y únicamente incluye **«Tresillo (3)»**, sin otros grupos irregulares ni inserción directa de un tresillo completo.
   - [`EditorCaretGrid.tsx`](../../src/components/tabs/editor/EditorCaretGrid.tsx) (`149` líneas) imprime `1/${beat.duration}` o `R/${beat.duration}`, ocultando por completo los puntillos y los grupos irregulares en la grilla.
   - `stickyDuration`, `stickyDots` y `stickyTuplet` en [`ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx) (`515` líneas) no se sincronizan con el pulso elegido al mover el cursor.
   - [`createEmptyScoreDocument`](../../src/core/tabs/model.ts#L259-L300) inicializa cada compás con un único silencio y [`useEditorCaret.ts`](../../src/components/tabs/editor/useEditorCaret.ts) solo agrega un compás al avanzar con `→` al final de un compás completo; escribir una nota no avanza ni crea el pulso siguiente, obligando a tocar **«+ Pulso (Ins)»** antes de cada nota.
   - [`resolveEditorShortcut`](../../src/core/tabs/editor-shortcuts.ts#L156-L159) detecta los grupos irregulares mediante `shiftKey && (key === '3' || key === '5' || key === '6' || key === '7')`, lo cual falla en teclados en español donde `Shift+3` produce `·` o `#` y nunca `'3'`.

2. **Tonalidad (armadura), alteraciones por nota y estructura del compás sin controles en la UI:**
   - `MasterBar.keySignature` (`{ fifths: -7..+7, mode: 'major' | 'minor' }`) y `ScoreNote.spelledAccidental` (`−2..+2`) ya están modelados y soportados en [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts), [`from-alphatab.ts`](../../src/core/tabs/bridge/from-alphatab.ts) y [`musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts). Sin embargo, ni **«+ Nueva partitura»** ([`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx)) ni **«Estructura, Acordes y Dinámica»** ([`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx)) tienen controles para elegir armadura (toda partitura nueva nace fija en Do mayor, `fifths: 0`), cambiar la cifra de compás de compases ya creados, editar repeticiones/casillas, ni elegir o alternar `spelledAccidental` (`♭`, `♮`, `♯`, `𝄫`, `𝄪`, enarmonía) en una nota.
   - [`createUpdateMasterBarCommand`](../../src/core/tabs/structure-commands.ts#L92-L120) actualiza un solo compás; sin una opción de propagación («desde este compás en adelante» / «toda la partitura»), cambiar la armadura en un compás vuelve a Do mayor en el siguiente.

3. **Clave fija según familia de instrumento (no se puede escribir en Clave de Fa ni otras claves libremente):**
   - `ScoreTrack` en [`model.ts`](../../src/core/tabs/model.ts#L188-L200) no tiene campo de clave.
   - Tanto [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts#L248-L253) como [`musicxml-parts.ts`](../../src/core/tabs/exporters/musicxml-parts.ts#L304-L317) deciden la clave exclusivamente por `family` y `tuning` (`bass` → `F4`, `keyboard` con `tuning: []` → gran pentagrama `G2+F4`, `guitar` con cuerdas → `G2 8vb`, resto → `G2`).
   - El asistente **«+ Nueva partitura»** ([`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx#L207-L269)) solo renderiza `TuningPicker` (guitarra 6/7/8 y bajo 4/5/6); no permite crear una partitura sin tablatura (Clave de Fa, Clave de Sol, Clave de Do o Gran Pentagrama) ni elegir clave inicial.

4. **Editor únicamente en tablatura y pistas sin cuerdas imposibilitadas de escribir acordes:**
   - [`EditorCaretGrid.tsx`](../../src/components/tabs/editor/EditorCaretGrid.tsx#L90-L120) es exclusivamente una tabla de cuerdas × trastes. En pistas sin cuerdas (`tuning: []`, como teclado o una pista en Clave de Fa sin tablatura), `stringCount` colapsa a `1`, las celdas muestran números MIDI crudos (`60` en vez de `C4`) y [`createSetNoteFretCommand`](../../src/core/tabs/commands.ts#L67-L69) busca `n.stringIndex === pos.stringIndex` (siempre `0`), **sobrescribiendo** la nota anterior e impidiendo armar acordes simultáneos.
   - [`ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx) no permite alternar entre **«Modo Tablatura»** y **«Modo Partitura»**, ni elegir qué pentagramas muestra `alphaTab` (`ScoreTab`, `Score`, `Tab`).

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Clave al principio de la pista y asistente «+ Nueva partitura»

*(Por decisión del usuario del 13/12/2026, la clave se elige al principio de cada pista y no cambia en compases intermedios.)*

1. **Campo opcional `clef?: TrackClef` en `ScoreTrack`:**
   ```ts
   export type TrackClef =
     | 'treble'     // Sol en 2.ª línea (G2)
     | 'treble-8vb' // Sol octava abajo (guitarra)
     | 'bass'       // Fa en 4.ª línea (F4, altura real: cello, fagot, bajo leído sin transporte)
     | 'bass-8vb'   // Fa en 4.ª línea octava abajo (bajo eléctrico/contrabajo con cuerdas)
     | 'alto'       // Do en 3.ª línea (C3, viola)
     | 'tenor'      // Do en 4.ª línea (C4)
     | 'grand'      // Gran pentagrama Sol + Fa (piano/teclado)
     | 'percussion';// Clave neutra de percusión
   ```
   - **Retrocompatibilidad:** cuando `track.clef` es `undefined`, `resolveTrackClef(track)` conserva exactamente el criterio actual (`isPercussion` → `'percussion'`; `keyboard` sin cuerdas → `'grand'`; `bass` → `'bass-8vb'`; `guitar` con cuerdas → `'treble-8vb'`; resto → `'treble'`).
   - **Correspondencia exacta en puentes y MusicXML:**

     | `TrackClef` | `alphaTab` `Clef` | `clefOttava` / `displayTranspositionPitch` | MusicXML `<clef>` |
     | --- | --- | --- | --- |
     | `treble` | `Clef.G2` (`4`) | `Ottavia.Regular` / `0` | `<sign>G</sign><line>2</line>` |
     | `treble-8vb` | `Clef.G2` (`4`) | `Ottavia._8vb` / `0` (o `-12` si `displayTransposition`) | `<sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change>` |
     | `bass` | `Clef.F4` (`3`) | `Ottavia.Regular` / `0` (altura real `C3` bajo la 1.ª adicional superior, sin transportar) | `<sign>F</sign><line>4</line>` |
     | `bass-8vb` | `Clef.F4` (`3`) | `Ottavia.Regular` / `-12` cuando tiene cuerdas | `<sign>F</sign><line>4</line><clef-octave-change>-1</clef-octave-change>` (también con cuerdas, desde el 24/12/2026: auditoría `X9`) |
     | `alto` | `Clef.C3` (`1`) | `Ottavia.Regular` / `0` | `<sign>C</sign><line>3</line>` |
     | `tenor` | `Clef.C4` (`2`) | `Ottavia.Regular` / `0` | `<sign>C</sign><line>4</line>` |
     | `grand` | Dos pentagramas: `G2` + `F4` | `Ottavia.Regular` / `0` | `<staves>2</staves>` (`G2` + `F4`) |
     | `percussion` | `Clef.Neutral` (`0`) | `Ottavia.Regular` / `0` | `<sign>percussion</sign><line>2</line>` |

   - En [`from-alphatab.ts`](../../src/core/tabs/bridge/from-alphatab.ts), al importar desde `.gp` / `.musicxml` / `.alphatex`, se lee `primaryStaff.bars[0].clef`, `bar.clefOttava` y `abTrack.staves.length` para poblar `track.clef` cuando corresponda (diferenciando `F4` sin transposición de `bass` con cuerdas `bass-8vb`).

2. **Asistente «+ Nueva partitura» ([`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx)):**
   - Permite elegir el tipo de pista inicial:
     - **«Con cuerdas (Tab + Partitura)»**: muestra `TuningPicker` (guitarra/bajo + afinación) y permite elegir clave compatible (por defecto `Sol 8vb` en guitarra o `Fa` en bajo).
     - **«Solo pentagrama»**: crea pista melódica/armónica sin tablatura (`tuning: []`, `family: 'other'` o `'keyboard'` en `grand`) con selector **«Clave inicial»** (`Clave de Sol`, `Clave de Fa`, `Clave de Do 3.ª (Alto)`, `Clave de Do 4.ª (Tenor)`, `Gran pentagrama (Sol + Fa)`).
   - Agrega **«Armadura inicial»** (las 15 armaduras del círculo de quintas, de `7♭` a `7♯`, con su tonalidad mayor y relativa menor) y **«Compás inicial»** ampliado (numerador `1..16`, denominador `2, 4, 8, 16`).

3. **Inspector de Pistas ([`TrackInspector.tsx`](../../src/components/tabs/TrackInspector.tsx)):**
   - Suma el botón **«+ Pentagrama»** junto a «+ Guitarra», «+ Bajo», «+ Batería» y «+ Teclado» para agregar una pista sin tablatura (pudiendo elegir Clave de Fa, Clave de Sol, Alto o Tenor).
   - En la configuración de la pista activa muestra el selector **«Clave de la pista»** (habilitado en pistas melódicas y sin cuerdas; en `percussion` queda fijo en clave neutra) y actualiza `track.clef` con comando reversible.

---

### 2.2 Ritmo fluido, figuras musicales y grupos irregulares (tresillos y más)

1. **Paleta «Duración activa» clara y completa ([`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx)):**
   - Cada botón muestra símbolo musical + nombre (y número de acceso rápido en Modo Partitura):
     - `𝅝 Redonda` (`1/1`)
     - `𝅗𝅥 Blanca` (`1/2`)
     - `𝅘𝅥 Negra` (`1/4`)
     - `𝅘𝅥𝅮 Corchea` (`1/8`)
     - `𝅘𝅥𝅯 Semicorchea` (`1/16`)
     - `𝅘𝅥𝅰 Fusa` (`1/32`)
     - `𝅘𝅥𝅱 Semifusa` (`1/64`)
   - Modificadores en la misma sección: **«Puntillo»** (`0`, `1 .`, `2 ..`), **«Silencio (R)»** y **«Ligadura (L)»**.
   - Control de **«Grupo irregular»**: `Normal`, `Tresillo (3:2)`, `Quintillo (5:4)`, `Seisillo (6:4)`, `Septillo (7:4)`. Al activarlo sobre una nota/pulso existente, actualiza el pulso mediante comando reversible; cuando `stickyTuplet` está activo, los nuevos pulsos heredan esa subdivisión.
   - Botón **«+ Tresillo»**: inserta en un solo toque/clic un tresillo completo de **3 pulsos consecutivos** (silencios listos para completar o convirtiendo el silencio actual y agregando los 2 restantes) con la figura activa (`stickyDuration`, típicamente negra o corchea) y `tuplet: { enter: 3, in: 2 }`, posicionando el cursor en el primer pulso del tresillo, como un comando atómico en el historial de deshacer (`Ctrl+Z`).

2. **Escritura fluida y «Avance automático»:**
   - Conmutador **«Avance automático»** en la barra de edición (activo por defecto, desactivable para editar notas sueltas sin mover el cursor).
   - Al escribir una nota (tanto en «Modo Tablatura» como en «Modo Partitura»):
     - Si el cursor está en el **último pulso** del compás actual y el compás queda **incompleto** (`actual < expected` según `PPQ = 960` en [`rhythm.ts`](../../src/core/tabs/rhythm.ts)), el mismo lote de comandos agrega a continuación un silencio con `stickyDuration`, `stickyDots` y `stickyTuplet` (acotando la figura si excediera el espacio restante o creando lo pedido si el usuario cambia luego) y mueve el cursor a ese nuevo pulso.
     - Si el cursor estaba en un pulso intermedio, avanza al pulso siguiente del compás.
     - Si el compás quedó **completo** (`status === 'complete'`), avanza al primer pulso del compás siguiente (creándolo al final si estaba en el último compás).
   - Botón visible **«Completar silencios»** accesible también en la paleta para rellenar cualquier compás incompleto reutilizando `completeVoiceWithRests` ([`rest-completion.ts`](../../src/core/tabs/rest-completion.ts)).

3. **Sincronización de la paleta e indicadores rítmicos visibles:**
   - Al mover el cursor a un pulso existente, `stickyDuration`, `stickyDots` y `stickyTuplet` se sincronizan con ese pulso (usando estado derivado o manejador al mover el cursor, sin disparar `setState` redundante dentro de efectos).
   - En [`EditorCaretGrid.tsx`](../../src/components/tabs/editor/EditorCaretGrid.tsx), cada columna de pulso muestra la figura con puntillos y marca de grupo irregular (p. ej. `1/4.`, `R/8 [3]`, `1/16 [5]`) en lugar de ocultar puntillos y tresillos.

4. **Atajos corregidos para teclado en español e internacionales ([`editor-shortcuts.ts`](../../src/core/tabs/editor-shortcuts.ts)):**
   - Además de comprobar `key`, evaluar `code` (`Digit3`, `Digit5`, `Digit6`, `Digit7`) para `Shift+3/5/6/7` y sumar `Alt+3`, `Alt+5`, `Alt+6`, `Alt+7` (evitando `Ctrl+número`, reservado para voces y pestañas del navegador). Así el tresillo funciona igual en teclado ISO español, latinoamericano y US.

---

### 2.3 Tonalidad (armadura), alteraciones por nota y estructura del compás

Se extrae un subpanel ordenado `EditorStructureControls.tsx` dentro de la paleta lateral para manejar la estructura armónica y métrica de la partitura:

1. **Tonalidad / Armadura de clave:**
   - Selector con las **15 armaduras estándar** del círculo de quintas: `7♭ (C♭ / A♭m)` … `0 (C / Am)` … `7♯ (C♯ / A♯m)`, más selector de modo (`Mayor` / `Menor`).
   - Selector de alcance al aplicar cambios de armadura o cifra de compás:
     - **«Desde este compás en adelante»** (por defecto): actualiza `cursor.barIndex` y todos los compases posteriores hasta encontrar otro cambio explícito o hasta el final (para esta iteración: aplica desde `cursor.barIndex` hasta el final o hasta el próximo compás cuya armadura difiera de la anterior; como regla simple y predecible, aplica a `[cursor.barIndex .. fin]` mientras mantengan el valor previo o a todo el rango según la opción elegida). En la UI las 3 opciones explícitas son:
       1. **«Desde este compás en adelante»** (propaga hasta el final o hasta el siguiente cambio distinto; si se elige **«Toda la partitura»**, actualiza todos los `masterBars`).
       2. **«Toda la partitura»**.
       3. **«Solo este compás»**.
   - Todo queda agrupado en un único comando reversible en `structure-commands.ts` (`createUpdateMasterBarRangeCommand`).

2. **Cifra de compás y compases:**
   - Numerador (`1..16`) y denominador (`2, 4, 8, 16`) editables en cualquier compás con el mismo selector de alcance y validación inmediata contra `RhythmTrafficLight`.
   - Controles para repeticiones y casillas del compás activo: **«Inicio `|:`»**, **«Fin `:|` (pasadas)»** (`0, 2..8`) y **«Casilla»** (`Ninguna`, `1.`, `2.`, `1. y 2.`).

3. **Alteraciones por nota (`spelledAccidental`):**
   - Grupo **«Alteración de la nota»** activo cuando hay una nota seleccionada (deshabilitado en silencio o percusión):
     - **«Según armadura»** (borra `spelledAccidental` para usar la ortografía de la armadura), **`♭`**, **`♮`**, **`♯`**, **`𝄫`**, **`𝄪`**, y **«Enarm.»** (`♯ ↔ ♭` conservando el mismo número MIDI, p. ej. `F♯3 ↔ G♭3`).
   - Si se elige una alteración distinta sobre una nota (p. ej. pasar `F♯` a `F♮` o `F𝄪`), se recalcula coherentemente el `midi` (manteniendo la misma letra diatónica cuando la operación es cambiar alteración, o conservando el `midi` cuando la operación es **«Enarm.»**), y en pistas con cuerdas se reasigna `(stringIndex, fret)` válido con `assignFrets` cuando cambia el `midi`.
   - En MusicXML ([`musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts)), cuando la nota lleva `spelledAccidental` distinto a lo que dicta la armadura/estado del compás, además de `<pitch>` (`<step>`, `<alter>`, `<octave>`) se emite `<accidental>` explícito (`sharp`, `flat`, `natural`, `double-sharp`, `flat-flat`) para que MuseScore/Finale/Dorico lo muestren exactamente igual.

---

### 2.4 «Modo Tablatura» ↔ «Modo Partitura» y selector de vista

1. **Conmutador de modo de edición y perfil visual en [`ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx):**
   - Barra segmentada visible sobre el área de edición:
     - Modo de entrada: **«Modo Tablatura»** | **«Modo Partitura»** (las pistas con `tuning.length === 0` —como Clave de Fa sin cuerdas, Clave de Sol o Gran Pentagrama— abren por defecto en «Modo Partitura» y deshabilitan «Modo Tablatura» con texto aclaratorio porque no tienen cuerdas).
     - Vista de la partitura completa (`alphaTab`): **«Pentagrama + Tab»** (`ScoreTab`), **«Solo pentagrama»** (`Score`) y **«Solo tablatura»** (`Tab`) — conectando `settings.display.staveProfile` vía `staveProfileToAlphaTab` (ya existente o equivalente en [`alphatab-runtime.ts`](../../src/audio/alphatab-runtime.ts)). En pistas sin cuerdas el perfil disponible es «Solo pentagrama».

2. **Pentagrama interactivo inmediato (`EditorStaffCanvas.tsx`):**
   - Para mantener respuesta instantánea (`< 16 ms` sin esperar al Web Worker ni al debounce de `alphaTab`), en «Modo Partitura» se muestra un pentagrama SVG propio, navegable por compases, sincronizado en tiempo real con el `ScoreDocument` y con el `cursor`:
     - Dibuja las 5 líneas del pentagrama (o los dos pentagramas Sol + Fa cuando `clef === 'grand'`) con líneas adicionales arriba y abajo según la altura.
     - Dibuja la clave elegida al inicio del sistema, la **armadura de clave** en los grados/líneas exactos de esa clave (`G2`, `F4`, `C3`, `C4`), la **cifra de compás** cuando inicia o cambia, y las líneas divisorias de compás (incluyendo barra doble / repetición).
     - Dibuja cada pulso del compás en curso y los compases vecinos:
       - Cabezas de nota (huecas en redonda/blanca, rellenas en negra/corchea/menores), plicas hacia arriba/abajo según posición en el pentagrama, corchetes/barras de subdivisión, puntillos simples y dobles.
       - Acordes simultáneos (varias cabezas apiladas en la misma plica, desplazando lateralmente intervalos de 2.ª).
       - Silencios proporcionales de redonda a semifusa cuando `beat.isRest` o `notes.length === 0`.
       - Alteraciones accidentales calculadas según la **armadura** y la **memoria del compás** (solo dibuja `♯`/`♭`/`♮` si difiere de la armadura o cancela una alteración previa en el mismo compás, o si la nota tiene `spelledAccidental` forzado distinto al vigente).
       - Ligaduras de prolongación y **corchetes con número** (`3`, `5`, `6`, `7`) para grupos irregulares.
       - Resalte claro del pulso activo y de la nota activa seleccionada dentro del acorde.

3. **Edición directa en «Modo Partitura» (ratón/toque, acorde y cuerdas):**
   - **Puntero y nota fantasma:** al mover el puntero sobre un pulso (o sobre una zona de inserción), muestra una nota fantasma en el paso diatónico correspondiente con su etiqueta real en cifrado inglés (`Spec 039`, ej. `F♯3`, `B♭2`, `E4`) calculada desde la armadura del compás.
   - **Clic / toque sobre el pentagrama:**
     - En modo normal: escribe la nota diatónica en el pulso clicado (reemplazando la altura principal o creando la nota si era silencio) y dispara el auto-avance si corresponde y el sonido de feedback (`ReferenceToneEngine`).
     - Con **«Modo acorde»** activo o manteniendo **`Shift + clic`**: **agrega o quita** esa nota dentro del mismo pulso para construir intervalos y acordes de N voces, tanto en pistas sin cuerdas (`tuning: []`) como en pistas con cuerdas (hasta tantas notas como cuerdas tenga el instrumento).
   - **Sincronización con cuerdas (`tuning.length > 0`):**
     - Cada nota escrita en «Modo Partitura» en una pista con cuerdas llama a [`assignFrets`](../../src/core/tabs/bridge/midi-fretting.ts) evitando repetir `stringIndex` ya ocupado dentro del mismo acorde/pulso, manteniendo actualizada la tablatura y la exportación `.gp` / MusicXML al instante.
     - Si una altura escrita en el pentagrama excede el rango físico de la afinación actual (más grave que la cuerda al aire más baja con capo o más aguda que el traste `24`), el editor muestra un aviso claro no bloqueante (sin inventar trastes imposibles en la tablatura ni bloquear pistas sin cuerdas).
   - **Acordes en pistas sin cuerdas (`tuning: []`):**
     - En [`staff-commands.ts`](../../src/core/tabs/staff-commands.ts) (y corregido también al escribir desde MIDI/teclado virtual en [`commands.ts`](../../src/core/tabs/commands.ts)), las notas de un mismo pulso sin cuerdas se identifican por altura/ortografía (`id` o `midi`) en vez de pisarse en `stringIndex === 0`.

4. **Mapa de teclado completo de «Modo Partitura» ([`editor-shortcuts.ts`](../../src/core/tabs/editor-shortcuts.ts)):**
   - Cuando el editor está en **«Modo Tablatura»**, se conservan intactos todos los atajos de Spec 013 (`0`–`9` trastes, `G`, `H`, `S`, `V`, `P`, `X`, `N`, `Alt+↑/↓` cambio de cuerda), sumando la corrección de grupos irregulares por `e.code` y `Alt+3/5/6/7`.
   - Cuando el editor está en **«Modo Partitura»**, `resolveEditorShortcut(input, 'staff')` mapea sin colisiones:
     - **`A`–`G`**: escribir la nota diatónica correspondiente en la octava más cercana a la altura actual del cursor (o al centro de la clave si es el primer pulso), respetando la armadura del compás.
     - **`Shift + A`–`G`**: agregar/quitar esa nota como parte de un acorde en el pulso actual.
     - **`1`–`7`**: seleccionar figura (`1` Redonda, `2` Blanca, `3` Negra, `4` Corchea, `5` Semicorchea, `6` Fusa, `7` Semifusa); `+` / `-` siguen cambiando de figura paso a paso.
     - **`↑` / `↓`**: subir/bajar 1 paso diatónico la nota seleccionada (o el cursor guía en un silencio); si hay un acorde y se usa `Ctrl+Alt+↑/↓` o clic, elegir qué nota del acorde está seleccionada.
     - **`Shift + ↑` / `Shift + ↓`**: subir/bajar 1 semitono cromático (`♭` / `♮` / `♯`).
     - **`Alt + ↑` / `Alt + ↓`**: subir/bajar 1 octava (`±12` semitonos manteniendo la letra diatónica).
     - **`J`**: cambiar enarmonía (`♯ ↔ ♭` con el mismo MIDI).
     - **`R`** silencio, **`L`** ligadura, **`.`** puntillo, **`Shift+Digit3/5/6/7`** o **`Alt+3/5/6/7`** grupos irregulares, **`←`/`→`** navegar pulsos, **`Ins`** insertar pulso, **`Delete`/`Backspace`** borrar nota o pulso, **`Ctrl+Z/Y/C/V/X/D`** y **`Ctrl+1/2`** iguales.

---

### 2.5 Celular (`< 900px`), escritorio (`>= 900px`) y accesibilidad (Spec 024)

- **Comportamiento en celular (`< 900px`):**
  - El conmutador **«Modo Tablatura»** | **«Modo Partitura»**, **«Avance automático»** y la vista (`Pentagrama + Tab`, `Solo pentagrama`, `Solo tablatura`) se apilan sin desborde horizontal con botones `>= 44 × 44 px`.
  - El pentagrama interactivo `EditorStaffCanvas` ocupa el 100 % del ancho útil con desplazamiento horizontal táctil suave (`overflow-x: auto`) centrado en el compás activo.
  - Debajo del pentagrama se muestra **`EditorStaffTouchBar.tsx`** (reemplazando al teclado numérico de 25 trastes cuando está en «Modo Partitura») con botones `>= 44 × 44 px`:
    - Fila de figuras rápidas (`𝅝`, `𝅗𝅥`, `𝅘𝅥`, `𝅘𝅥𝅮`, `𝅘𝅥𝅯`), puntillo, **«+ Tresillo»**, **«Silencio»** y **«Acorde»** (`aria-pressed`).
    - Botonera diatónica de 7 notas **`C D E F G A B`**, control de octava **`Oct -` / `Oct +`**, alteraciones **`♭` / `♮` / `♯`** y ajuste fino **`↑` / `↓`**. De este modo, en teléfonos chicos se escribe en partitura con total precisión sin depender de acertar un espacio de 4 px con el dedo.
- **Comportamiento en escritorio (`>= 900px`):**
  - Layout en 2 columnas existente (`1fr` área de partitura/canvas + `320px` paleta contextual [`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx)).
  - En «Modo Partitura», el pentagrama interactivo SVG reemplaza la grilla de trastes encima de la vista previa de `alphaTab` (manteniendo la barra de `RhythmTrafficLight` justo arriba y todos los compases navegables).
- **Accesibilidad (Spec 024):**
  - Todo control nuevo cumple contraste WCAG 2.2 AA (`>= 4,5:1` texto, `>= 3,0:1` bordes/gráficos) verificado en [`src/a11y-contrast.test.ts`](../../src/a11y-contrast.test.ts).
  - En áreas táctiles móviles `< 900px`, cada chip/botón de figura, alteración, nota y clave respeta `min-width: 44px; min-height: 44px`.
  - Cada pulso y nota en el pentagrama expone `aria-label` descriptivo en cifrado inglés (Spec 039, ej. «Compás 2, pulso 1: negra F♯3, tresillo») sin saturar `aria-live`.
  - Navegación completa por teclado sin trampa de foco involuntaria; cierre con `Esc` y retorno de foco en asistentes/modales.
  - Respeto de `prefers-reduced-motion: reduce` (sin animaciones de desplazamiento ni transiciones bruscas al mover el cursor).

---

### 2.6 Persistencia / Estado

- `ScoreDocument` conserva `schemaVersion: 1`. Solo se agrega el campo opcional `clef?: TrackClef` en `ScoreTrack` ([`model.ts`](../../src/core/tabs/model.ts)), por lo que todas las partituras guardadas en `IndexedDB` (`endurend_tabs_db`), las de fábrica y las importadas de catálogos siguen cargando sin migración destructiva.
- Las preferencias ligeras del editor (último modo elegido en pistas con cuerdas, perfil de vista `ScoreTab`/`Score`/`Tab` y «Avance automático») se guardan en `localStorage` bajo `endurend_editor_prefs` con saneamiento estricto ante valores inválidos.

---

## 3. Impacto Técnico (Arquitectura, Módulos y Restricciones)

### 3.1 Control de tamaño de archivos (`src/file-size.test.ts` — máximo `600` líneas)

Medición verificada del 13/12/2026 sobre los archivos existentes:
- [`ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx): `515` líneas (margen de `85` líneas).
- [`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx): `458` líneas (`142` de margen).
- [`mappings.ts`](../../src/core/tabs/bridge/mappings.ts): `449` líneas (`151` de margen).
- [`model.ts`](../../src/core/tabs/model.ts): `394` líneas (`206` de margen).
- [`musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts): `389` líneas (`211` de margen).
- [`TrackInspector.tsx`](../../src/components/tabs/TrackInspector.tsx): `360` líneas (`240` de margen).
- [`commands.ts`](../../src/core/tabs/commands.ts): `352` líneas (`248` de margen).
- [`from-alphatab.ts`](../../src/core/tabs/bridge/from-alphatab.ts): `343` líneas (`257` de margen).
- [`musicxml-parts.ts`](../../src/core/tabs/exporters/musicxml-parts.ts): `338` líneas (`262` de margen).
- [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts): `284` líneas (`316` de margen).
- [`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx): `273` líneas (`327` de margen).
- [`useEditorShortcuts.ts`](../../src/components/tabs/editor/useEditorShortcuts.ts): `256` líneas (`344` de margen).
- [`structure-commands.ts`](../../src/core/tabs/structure-commands.ts): `243` líneas (`357` de margen).
- [`useEditorCaret.ts`](../../src/components/tabs/editor/useEditorCaret.ts): `193` líneas (`407` de margen).
- [`editor-shortcuts.ts`](../../src/core/tabs/editor-shortcuts.ts): `166` líneas (`434` de margen).
- [`EditorCaretGrid.tsx`](../../src/components/tabs/editor/EditorCaretGrid.tsx): `149` líneas (`451` de margen).

Dado el poco margen en `ScoreEditor.tsx` y `EditorPalette.tsx`, la nueva lógica se separa en módulos enfocados para mantener **todos** los archivos `<= 600` líneas (verificado por [`src/file-size.test.ts`](../../src/file-size.test.ts)):

### 3.2 Plan de implementación por etapas

1. **Etapa 1 — Claves, ritmo/tresillos, armadura, alteraciones y auto-avance (base compartida):**
   - [`model.ts`](../../src/core/tabs/model.ts): tipo `TrackClef`, campo `clef?: TrackClef` en `ScoreTrack`, `clef` y `keySignature` opcionales en `CreateEmptyScoreOptions` / `createEmptyScoreDocument`.
   - Puentes y exportadores ([`mappings.ts`](../../src/core/tabs/bridge/mappings.ts), [`to-alphatab.ts`](../../src/core/tabs/bridge/to-alphatab.ts), [`from-alphatab.ts`](../../src/core/tabs/bridge/from-alphatab.ts), [`musicxml-parts.ts`](../../src/core/tabs/exporters/musicxml-parts.ts), [`musicxml-exporter.ts`](../../src/core/tabs/exporters/musicxml-exporter.ts)): resolución unificada `resolveTrackClef(track)`, soporte completo de `G2`, `G2 8vb`, `F4` real, `F4 8vb`, `C3`, `C4`, `grand`, `percussion`, y emisión de `<accidental>` explícito en MusicXML cuando corresponde.
   - Comandos ([`commands.ts`](../../src/core/tabs/commands.ts), [`structure-commands.ts`](../../src/core/tabs/structure-commands.ts)): `createUpdateMasterBarRangeCommand`, `createInsertTupletGroupCommand`, `createSetNoteAccidentalCommand`, `createToggleEnharmonicCommand`, soporte de `clef` en `createAddTrackCommand` / `createUpdateTrackConfigCommand` y guardado de notas multi-altura sin pisarse en pistas `tuning: []`.
   - Atajos y paleta ([`editor-shortcuts.ts`](../../src/core/tabs/editor-shortcuts.ts), [`EditorPalette.tsx`](../../src/components/tabs/editor/EditorPalette.tsx), nuevo `src/components/tabs/editor/EditorStructureControls.tsx`, [`EditorCaretGrid.tsx`](../../src/components/tabs/editor/EditorCaretGrid.tsx), [`EditorToolbar.tsx`](../../src/components/tabs/editor/EditorToolbar.tsx), [`TrackInspector.tsx`](../../src/components/tabs/TrackInspector.tsx), [`useEditorCaret.ts`](../../src/components/tabs/editor/useEditorCaret.ts)): figuras con nombres/símbolos, grupos irregulares (3/5/6/7 + «+ Tresillo»), armadura con alcance, alteraciones por nota, clave en asistente e inspector, auto-avance inteligente y sincronización de `stickyDuration`/`stickyDots`/`stickyTuplet` al mover el cursor.

2. **Etapa 2 — Núcleo puro de notación en pentagrama (`src/core/tabs/staff-notation.ts` + `staff-commands.ts`):**
   - `staff-notation.ts` (100 % puro, cero React/DOM):
     - Mapeo diatónico absoluto `diatonicStep = octave * 7 + letterIndex` (`C0 = 0`, `D4 = 30`…).
     - Tabla de referencia por clave (`treble` / `treble-8vb`, `bass` / `bass-8vb`, `alto`, `tenor`) indicando el paso diatónico de la línea inferior y de cada línea/espacio del pentagrama y la transposición escrita vs. sonido real (en `treble-8vb` / `bass-8vb` se escribe una octava arriba del MIDI real, coincidiendo con guitarra/bajo).
     - Posiciones exactas de los `1..7` sostenidos/bemoles de la armadura en cada clave.
     - Resolución de alteraciones por compás (`resolveBarAccidentals`): decide para cada nota su letra/octava escrita y qué símbolo accidental (`♯`, `♭`, `♮`, `𝄪`, `𝄫` o ninguno) debe dibujarse según la armadura y notas anteriores del mismo compás.
     - Geometría pura de maquetación por compás: posición vertical (`staffStep`) de cabezas, desplazamiento de segundas en acordes, dirección de plicas, agrupación de tresillos/corchetes y prueba de impacto (*hit-test* por coordenada `y` a paso diatónico).
   - `staff-commands.ts` (100 % puro):
     - Comandos reversibles para escribir/alternar una nota en `(barIndex, voiceIndex, beatIndex)` desde un paso diatónico o letra+octava: calcula el `midi` según armadura/alteración, respeta `spelledAccidental` si difiere de la armadura, agrega/quita notas dentro de un acorde sin pisar notas en pistas `tuning: []`, y en pistas con cuerdas asigna `(stringIndex, fret)` válido con `assignFrets` ([`midi-fretting.ts`](../../src/core/tabs/bridge/midi-fretting.ts)) evitando colisiones de cuerda dentro del mismo acorde.
     - Comandos de desplazamiento diatónico (`↑`/`↓`), cromático (`Shift+↑/↓`) y de octava (`Alt+↑/↓`).

3. **Etapa 3 — Interfaz de «Modo Partitura», `alphaTab StaveProfile` y vista móvil táctil:**
   - Nuevos componentes `src/components/tabs/editor/EditorStaffCanvas.tsx` (SVG interactivo + nota fantasma + navegación por compases) y `src/components/tabs/editor/EditorStaffTouchBar.tsx` (controles móviles `>= 44 × 44 px` con teclado `C..B`, octava, figuras, `+ Tresillo`, `Acorde` y `♭/♮/♯`).
   - Extracción del hook de vista previa `alphaTab` (`useEditorPreview.ts`) desde [`ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx) si hace falta para mantener el archivo cómodo debajo de `600` líneas e integrar allí el conmutador «Modo Tablatura / Modo Partitura», selector de perfil (`Pentagrama + Tab` / `Solo pentagrama` / `Solo tablatura`), «Avance automático» y las rutas de teclado de Modo Partitura en [`useEditorShortcuts.ts`](../../src/components/tabs/editor/useEditorShortcuts.ts).
   - Estilos responsivos y de contraste verificado en [`src/index.css`](../../src/index.css) (móvil `< 900px` y escritorio `>= 900px`).

4. **Etapa 4 — Verificación integral, accesibilidad, capturas y documentación:**
   - Tests unitarios, *round-trip* de exportación (`.gp`, `.musicxml`, `.mid`), tests de componente, pruebas E2E en Chromium/Firefox + `axe` WCAG 2.2 AA, inspección visual de escritorio (`1440×900`) y móvil (`412×915`), y actualización de `README.md`, `ROADMAP.md`, [`docs/pendientes-manuales.md`](../pendientes-manuales.md) y estado de este spec.

### 3.3 Invariantes técnicas

- **Pureza de núcleos (`GEMINI.md` §2.4):** `src/core/tabs/` y `src/core/music/` permanecen 100 % libres de imports de React, DOM o navegador.
- **AudioWorklet / DSP intactos:** no se toca el motor del afinador ni los buffers de tiempo real.
- **Software libre y offline (`GEMINI.md` §4.1 y §4.4):** cero peticiones de red y cero dependencias nuevas en `package.json`.

### 3.4 Alternativas descartadas

1. **Interceptar clics sobre el SVG interno generado por `alphaTab`:** depende de detalles internos del renderizador de terceros, está sujeto al *debounce* del Web Worker (`220 ms`) y no permite mostrar notas fantasma inmediatas ni controles táctiles de `44 × 44 px`.
2. **Cambios de clave a mitad de obra (por compás):** descartado explícitamente por el usuario el 13/12/2026 para mantener la UI simple y directa.
3. **Obligar a definir cuerdas virtuales para escribir en Clave de Fa:** introduciría límites artificiales de rango y haría imposible escribir para piano, violonchelo o solfeo sin generar tablaturas erróneas.

---

## 4. Fuera de Alcance

- Cambios de clave dentro de una misma pista en compases intermedios (la clave se define al inicio de cada pista).
- Maquetación polifónica avanzada con cruce automático de voces y separación automática de plicas opuestas más allá del soporte actual de `Voz 1` y `Voz 2`.
- Transcripción automática por micrófono o reconocimiento óptico de partituras (OMR).
- Ligaduras de expresión (*slurs*) gráficas multi-compás arbitrarias (se mantienen ligaduras de prolongación `tieDestination` y *hammer-on/pull-off*).

---

## 5. Criterios de Aceptación y Tests

### Regresiones que reproducen §1
- [x] **Atajos en teclado español:** `resolveEditorShortcut` con `{ key: '·', code: 'Digit3', shiftKey: true }` y con `{ key: '3', altKey: true }` emite `set-tuplet` (`{ enter: 3, in: 2 }`).
- [x] **Clave de Fa real sin cuerdas:** una pista con `clef: 'bass'` y `tuning: []` genera `<clef><sign>F</sign><line>4</line></clef>` sin `<clef-octave-change>` en MusicXML y `Clef.F4` con `displayTranspositionPitch: 0` en `alphaTab`, conservando `bass-8vb` el comportamiento previo para bajos eléctricos con cuerdas.
- [x] **Acordes en pistas sin cuerdas:** agregar dos o más notas distintas (`C3` y `G3`) en un mismo pulso sobre una pista con `tuning: []` conserva todas las notas en `beat.notes` en vez de sobrescribir la primera.
- [x] **Propagación de armadura:** cambiar la armadura a Sol mayor (`fifths: 1`) desde el compás 1 con alcance «Desde este compás en adelante» actualiza todos los compases correspondientes y es reversible en un solo `undo()`.

### Tests unitarios (Vitest)
- [x] `staff-notation.test.ts`: geometría por clave (`treble`, `treble-8vb`, `bass`, `bass-8vb`, `alto`, `tenor`, `grand`), posiciones de armadura, cancelación de alteraciones dentro del compás y conversión coordenada ↔ paso diatónico.
- [x] `staff-commands.test.ts`: escritura/borrado de notas individuales y acordes en pentagrama, movimiento diatónico, semitono, octava, enarmonía, sincronización con `assignFrets` en pistas con cuerdas y reversibilidad `undo`/`redo`.
- [x] `structure-commands.test.ts` y `commands.test.ts`: `createUpdateMasterBarRangeCommand`, `createInsertTupletGroupCommand` (`3:2` en negra/corchea y en compases `4/4` y `6/8`), `createSetNoteAccidentalCommand`, `createToggleEnharmonicCommand` y cambios de `clef`.
- [x] `editor-shortcuts.test.ts`: cobertura completa de ambos mapas (`'tab'` y `'staff'`) sin colisiones.
- [x] `alphatab-bridge.test.ts` y `exporters.test.ts`: *round-trip* de una partitura en **Clave de Fa** con armadura (`2♭`), negras, corcheas, tresillo, acorde y alteración accidental forzada (`♮` / `♯`) en `.gp` y MusicXML (`<accidental>`).
- [x] [`src/file-size.test.ts`](../../src/file-size.test.ts) (`<= 600` líneas por archivo) y [`src/a11y-contrast.test.ts`](../../src/a11y-contrast.test.ts) en verde.

### Tests de componente y E2E (Playwright)
- [x] Tests de componente en Vitest: `EditorPalette.test.tsx`, `useEditorShortcuts.test.tsx`, `EditorStaffCanvas.test.tsx` y `TrackInspector.test.tsx`.
- [x] Recorrido E2E en `e2e/` (`editor-partitura.spec.ts` en Chromium y Firefox, `412×915` y `1440×900`): crear partitura en Clave de Fa con armadura, escribir negras, corcheas y un tresillo con auto-avance, fijar una alteración accidental, agregar un acorde, exportar a MusicXML verificando contenido y alternar «Modo Partitura» ↔ «Modo Tablatura» en guitarra; auditoría `axe` WCAG 2.2 AA (`e2e/axe.spec.ts`) sin violaciones.
- [x] Verificación visual de capturas en escritorio (`1440×900`) y móvil (`412×915`) sin recortes ni solapamientos (`editor-modo-partitura.png`).

### Documentación y pruebas manuales
- [x] Registrar en [`docs/pendientes-manuales.md`](../pendientes-manuales.md) la verificación manual táctil de «Modo Partitura» en teléfono Android real y la lectura con TalkBack / NVDA.
- [x] Actualizar [`README.md`](../../README.md), [`ROADMAP.md`](../../ROADMAP.md), [`docs/specs/README.md`](./README.md) y cambiar el estado de este spec a `Implementado`.

---

## 6. Notas de Implementación (`2026-12-14`)

- Para mantener todos los archivos dentro del techo de `600` líneas ([`src/file-size.test.ts`](../../src/file-size.test.ts)), además de [`EditorStructureControls.tsx`](../../src/components/tabs/editor/EditorStructureControls.tsx), [`EditorStaffCanvas.tsx`](../../src/components/tabs/editor/EditorStaffCanvas.tsx) (`492` líneas) y [`EditorStaffTouchBar.tsx`](../../src/components/tabs/editor/EditorStaffTouchBar.tsx), se extrajeron [`useEditorPreview.ts`](../../src/components/tabs/editor/useEditorPreview.ts), [`useEditorHistory.ts`](../../src/components/tabs/editor/useEditorHistory.ts), [`useEditorNoteInput.ts`](../../src/components/tabs/editor/useEditorNoteInput.ts) y [`editor-prefs.ts`](../../src/components/tabs/editor/editor-prefs.ts), dejando [`ScoreEditor.tsx`](../../src/components/tabs/ScoreEditor.tsx) en `544` líneas.
- En la inspección visual sobre `412×915` y `1440×900` se ajustó la alineación vertical de la clave de Fa (`𝄢`) sobre la 4.ª línea, se amplió el selector «Armadura» a ancho completo en la paleta y se agruparon en filas parejas los botones de octava y alteraciones/grados en la barra táctil móvil.
- Quedan registradas en [`docs/pendientes-manuales.md`](../pendientes-manuales.md) (§2 y §4) las comprobaciones reales pendientes en teléfono Android y con lector de pantalla (TalkBack / NVDA).
