# Spec 045 — Tonalidad: Constructor de Acordes y Cifrados Complejos con Alteraciones

- **ID:** `045`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-12`
- **Áreas afectadas:**
  - Núcleo puro de cifrados: `src/core/music/chord-parser.ts` (nuevo), `src/core/music/capo.ts`, `src/core/music/key-finder.ts`, `src/core/music/improv-scales.ts`
  - Interfaz de Tonalidad: `src/components/chords/ChordPickerBuilder.tsx` (nuevo), `src/components/chords/KeyFinderPanel.tsx`, `src/components/chords/key-finder-storage.ts`, `src/components/chords/ChordIdentifier.tsx`
  - Compatibilidad en Progresiones y ChordPro: `src/components/progressions/useProgressionState.ts`, `src/components/progressions/ProgressionChips.tsx`, `src/storage/progression-storage.ts`, `src/components/tabs/ChordProView.tsx`, `src/index.css`
- **Depende de:** [Spec 003](./003-acordes.md) y [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (catálogo de 45 tipos), [Spec 012](./012-herramientas-practica-integradas.md) (`parseChordSymbol` y ChordPro), [Spec 024](./024-accesibilidad.md), [Spec 035](./035-tonalidad-a-partir-de-acordes.md) (Tonalidad), [Spec 036](./036-progresiones-para-acompanar.md) (Progresiones), [Spec 039](./039-nombres-de-notas-en-ingles.md), [Spec 040](./040-escalas-para-improvisar.md) y [Spec 041](./041-ortografia-disminuidas-y-empate-de-tonalidades.md)
- **Origen:** Pedido del usuario del 12/12/2026 con referencia de partitura (*What Was*, Chick Corea, Real Book p. 438) y sus 3 decisiones del mismo día.

> **Pedido original:** «En la parte de tonalidad para identificar la tonalidad a partir de la armonía, debería tener una lista con acordes existentes así no los tengo que escribir siempre. Además, debería tener la posibilidad de escribir acordes complejos con alteraciones. A lo mejor además de la lista, vendría bien un pequeño editor para añadir acordes como estos que te muestro acá: `@[what_was.jpg]`» (12/12/2026).

---

## 1. Problema / Motivación

Hoy la pestaña **«Tonalidad»** (`KeyFinderPanel.tsx`) solo permite cargar acordes escribiéndolos en el campo de texto **«Escribí los acordes»** o sumándolos de a uno desde «Identificar». No ofrece un selector de acordes existentes ni controles para armar cifrados con alteraciones, y su analizador de texto rechaza cifrados habituales en partituras de jazz y música popular.

Al contrastar los **16 acordes distintos** de *What Was* (`what_was.jpg`: `Amaj7(#11) G#- Bmaj7 Eb7 Emaj7 Bb7/F Bb7b9 Eb7b9 Abmaj7 G7#5 F#- Dmaj7 Dbmaj7 C7#9 Fmaj7 Bb7`) contra `capo.ts` (`parseChordSymbol`), `chords.ts` (`CHORD_QUALITIES`) y `key-finder.ts` el 12/12/2026:

1. **`Amaj7(#11)` es rechazado:** el catálogo tiene `maj7♯11` sin paréntesis y `matchChordQuality` compara cadenas literales sin quitar paréntesis.
2. **`G#-` y `F#-` son rechazados:** `chords.ts` solo registra el signo menos Unicode `−` (U+2212) en `altSymbols`, no el guion ASCII `-` (U+002D) que se escribe desde el teclado.
3. **Combinaciones libres de alteraciones/tensiones fuera de los 45 tipos fijos** (como `C7b13`, `C7(b9,b13)`, `C7(b5,#9)`, `Cmaj9(#11)`, `C13(#11)`, `Cm9(b5)`, `C7sus4(b9)`, `Cdim(maj7)`) no se reconocen; además, `parseChordList` (`key-finder.ts`) y `parseTypedChords` (`useProgressionState.ts`) dividen por `/[\s,]+/`, partiendo por la mitad cifrados con coma dentro de paréntesis como `C7(b9,b13)`.
4. **El tope `KEY_FINDER_MAX_CHORDS = 8`** corta la lista antes de poder cargar una armonía completa como *What Was* (16 acordes distintos).

---

## 2. Propuesta Funcional y UX (Móvil y PC)

*(Incluye las 3 decisiones tomadas por el usuario el 12/12/2026: constructor integrado único, límite en 32 acordes y soporte de cifrados complejos donde se escriben cifrados en toda la app.)*

### 2.1 Constructor integrado de acordes en «Tonalidad»

Además del campo de texto **«Escribí los acordes»**, la tarjeta izquierda de Tonalidad incorpora un bloque **«Armar un acorde»** con controles integrados:

- **Raíz:** selector con las 17 raíces del diccionario (`C`, `C♯`, `D♭`, …, `B`).
- **Tipo:** selector con los 45 tipos de `CHORD_QUALITIES`, agrupados por `CHORD_GROUP_ORDER` (`<optgroup>`, igual que en el Diccionario) para elegir cualquier acorde existente en dos toques sin escribir.
- **Alteraciones y tensiones opcionales:** fila de 9 botones con `aria-pressed`: `♭5`, `♯5`, `♭9`, `9`, `♯9`, `11`, `♯11`, `♭13`, `13`.
  - **Coherencia armónica al combinar:** `♭5` y `♯5` son mutuamente excluyentes; en novenas se pueden combinar `♭9` y `♯9` (acorde alterado `7(♭9,♯9)`), excluyendo `9` natural cuando hay una novena alterada (y viceversa); `11` excluye `♯11` y `13` excluye `♭13` (y viceversa).
  - Los botones de intervalos ya incluidos en el tipo base elegido aparecen indicados/deshabilitados para evitar duplicados (por ejemplo, `♯11` en `maj7♯11`).
- **Bajo opcional:** selector con «Sin bajo» o cualquiera de las 17 notas (`/F`, `/E♭`, …).
- **Vista previa y botones:** muestra el cifrado resultante (p. ej. `Amaj7(♯11)`, `B♭7(♭9,♭13)/F`) y sus notas deletreadas (`A C♯ E G♯ D♯`), el botón **«Agregar acorde»** (suma el cifrado a la lista; deshabilitado al llegar a `32`) y **«Limpiar alteraciones»** (habilitado cuando haya alguna alteración marcada o un bajo elegido).

### 2.2 Parser de cifrados complejos y notación jazz en toda la app

Se habilita en **Tonalidad**, **Progresiones** y **ChordPro** (todos los consumidores de `parseChordSymbol` y tokenizadores de listas):

- **Separación de listas sin romper paréntesis (`tokenizeChordList`):** ignora espacios y comas que estén dentro de `(...)`, de modo que `C7(b9,b13) G7(b9, #11)` se separa en dos cifrados y no se parte en la coma.
- **Notación abreviada y ASCII:**
  - Menor con guion ASCII `-` (`G#-`, `F#-`, `D-7`, `C-6`, `A-maj7`, `B-7(b5)`), además de `m`, `min`, `−`.
  - Símbolos usuales de Real Book: `Δ` / `Δ7` (`maj7`), `ø` / `ø7` (`m7b5`), `o` / `o7` / `°` / `°7` (`dim` / `dim7`), `+` (`aug`).
  - Paréntesis opcionales alrededor de alteraciones y tensiones (`Amaj7(#11)`, `Bb7(b9)`, `G7(#5)`, `Dm7(b5)`, `C7(b9,b13)`).
- **Composición libre de alteraciones:** sobre cualquier calidad base del catálogo, admite una o más alteraciones/extensiones (`b5`/`♭5`, `#5`/`♯5`, `b9`/`♭9`, `9`/`add9`, `#9`/`♯9`, `11`/`add11`, `#11`/`♯11`, `b13`/`♭13`, `13`/`add13`, `no3`/`omit3`, `no5`/`omit5`) y bajo opcional `/Nota`.
  - Si el conjunto de intervalos resultante coincide con uno de los 45 tipos del catálogo (p. ej. `Amaj7(#11)` → `maj7#11`, `G7(b9,#5)` → `7#5b9`, `Dm7(b5)` → `m7b5`), devuelve esa `ChordQuality` canónica.
  - Si no coincide con los 45 (p. ej. `C7b13`, `C7(b9,b13)`, `Cmaj9(#11)`, `C13(#11)`), construye dinámicamente una `ChordQuality` pura con `intervals` exactos, `omittable` acorde (`[5]` si conserva 5.ª justa con `>= 4` notas; `[5, 9]` si tiene 11.ª/13.ª con 9.ª), nombre descriptivo en español y marca de calidad compuesta.
  - Mantiene intacta la regla actual de no aceptar sufijos ambiguos sin palabra clave como `C2` (`capo.test.ts`).
- **Tonalidad y Escalas para improvisar:** `findKeys`, `findModes`, `scalesForProgression` y `scalesForChords` consumen `chordPitchClasses(root, quality)` y `quality.intervals`, clasificando y sugiriendo escalas sobre los acordes compuestos. En `improv-scales.ts` (`outsideRow`) se verifica cómo responde ante acordes alterados combinados con 5.ª omitible cuando ninguna escala del catálogo incluye 5.ª natural junto con la alteración (si hace falta, buscar primero con todas las notas y, si no hay coincidencia, admitir omitir los grados en `quality.omittable`).
- **Progresiones y ChordPro:**
  - En Progresiones (`useProgressionState.ts`, `progression-storage.ts`), el campo «Escribí los acordes» usa `tokenizeChordList`, acepta los nuevos cifrados (subiendo `MAX_SYMBOL_LENGTH` a `32`), los rasguea con `chordStrumMidis`, transpone y calcula capo. En `ProgressionChips.tsx`, el enlace **«Ver en el diccionario»** solo se muestra cuando `findQuality(parsed.quality.id)` pertenece a los 45 tipos del catálogo, evitando enlaces rotos para acordes compuestos dinámicos.
  - En ChordPro (`ChordProView.tsx`), `parseChordSymbol` entrega `intervals` reales a `generateVoicings`, dibujando diagramas también para cifrados con `-`, paréntesis o alteraciones compuestas.

### 2.3 Límite ampliado a 32 acordes en Tonalidad

- `KEY_FINDER_MAX_CHORDS` pasa de `8` a `32`, permitiendo cargar temas completos como *What Was*.
- Los mensajes en `KeyFinderPanel.tsx` y `ChordIdentifier.tsx` («C agregado a la lista de Tonalidad (1 de 32).», «La lista admite hasta 32 acordes.») usan el nuevo límite, y la lista muestra el contador `(N de 32)`.

### 2.4 Celular (`< 900px`), escritorio (`>= 900px`) y accesibilidad (Spec 024)

- **Celular (`< 900px`):** selectores «Raíz» y «Tipo» en 2 columnas (`min-height: 44px`), fila de 9 chips de alteraciones con áreas táctiles `>= 44 × 44 px` (`aria-pressed`), selector «Bajo», vista previa y botones «Agregar acorde» / «Limpiar alteraciones» apilados sin desborde horizontal.
- **Escritorio (`>= 900px`):** el constructor vive dentro de la tarjeta izquierda «Lista de acordes» (`minmax(0, 2fr)`), debajo del campo de texto, con controles de `36px` de alto.
- **Accesibilidad:** `<fieldset>` con `<legend>` («Armar un acorde»), `aria-pressed` en los botones de alteraciones, vista previa con nombre accesible claro (sin `aria-live` ruidoso al cambiar cada control), navegación completa por teclado y contraste `axe` WCAG 2.2 AA.

### 2.5 Persistencia

- `endurend_key_finder` (`localStorage`) sigue guardando `{ chords, view }`, ampliando el tope de `chords` de `8` a `32` elementos. El borrador del constructor no se persiste (arranca en `C` mayor sin alteraciones).

---

## 3. Impacto Técnico

- **Módulo puro nuevo [`src/core/music/chord-parser.ts`](../../src/core/music/chord-parser.ts):** `tokenizeChordList`, parsing de notación jazz (`-`, paréntesis, `Δ`, `ø`, `o`), composición de alteraciones sobre `CHORD_QUALITIES`, coincidencia contra el catálogo canónico y construcción de `ChordQuality` compuesta. Reutilizado por [`capo.ts`](../../src/core/music/capo.ts) (`132` líneas) y [`key-finder.ts`](../../src/core/music/key-finder.ts) (`406` líneas).
- **Componente nuevo [`src/components/chords/ChordPickerBuilder.tsx`](../../src/components/chords/ChordPickerBuilder.tsx):** constructor integrado montado en [`KeyFinderPanel.tsx`](../../src/components/chords/KeyFinderPanel.tsx) (`334` líneas) para mantener todos los archivos muy por debajo del techo de `600` líneas.
- **Compatibilidad:** [`ChordIdentifier.tsx`](../../src/components/chords/ChordIdentifier.tsx) (`406` líneas), [`key-finder-storage.ts`](../../src/components/chords/key-finder-storage.ts) (`65` líneas), [`useProgressionState.ts`](../../src/components/progressions/useProgressionState.ts) (`166` líneas), [`ProgressionChips.tsx`](../../src/components/progressions/ProgressionChips.tsx) (`162` líneas), [`progression-storage.ts`](../../src/storage/progression-storage.ts) (`207` líneas), [`ChordProView.tsx`](../../src/components/tabs/ChordProView.tsx) (`385` líneas) e [`improv-scales.ts`](../../src/core/music/improv-scales.ts) (`441` líneas).
- **Pureza, red y dependencias:** `src/core/music/` permanece 100 % puro, cero peticiones de red, cero dependencias nuevas y sin cambios en `AudioWorklet` ni en el catálogo fijo de 45 tipos del Diccionario (`voicings.test.ts` de `45 × 17` intacto).
- **Alternativas descartadas:**
  - Multiplicar `CHORD_QUALITIES` a cientos de entradas fijas (inflaría el selector del Diccionario y los barridos de `voicings.test.ts` sin cubrir combinaciones libres).
  - Aplicar el parser nuevo solo en Tonalidad (generaría inconsistencia si un cifrado que funciona en Tonalidad falla al pegarlo en Progresiones o ChordPro).

---

## 4. Fuera de Alcance

- Sumar los acordes compuestos dinámicos al catálogo fijo del selector del Diccionario de acordes (el Diccionario conserva sus 45 tipos curados).
- Poliacordes (`D/Cmaj7` con dos acordes superpuestos) y cambios de compás o duración dentro de Tonalidad.
- Detección automática de modulaciones por sección en un tema largo (como las modulaciones de *What Was*): Tonalidad mantiene el ranking global de las 24 candidatas y la vista «Acorde por acorde» en Escalas para improvisar.
- Botón «Escuchar» dentro de la vista previa del constructor.

---

## 5. Criterios de Aceptación y Tests

- [x] `chord-parser.test.ts` y `capo.test.ts`: los 16 acordes de *What Was* (`Amaj7(#11)`, `G#-`, `F#-`, `Bb7/F`, `Bb7b9`, `Eb7b9`, `G7#5`, `C7#9`, etc.) se reconocen con sus notas exactas; `C7(b9,b13)`, `Cmaj9(#11)`, `C13(#11)`, `Dm7(b5)`, `C7(b9, #5)`, `CΔ`, `Cø`, `Co7` dan los intervalos esperados; `C2` sigue devolviendo `quality: null`; `tokenizeChordList` no parte comas dentro de paréntesis.
- [x] `key-finder.test.ts` e `improv-scales.test.ts`: soporta hasta 32 acordes (incluida la lista completa de *What Was*), clasificación diatónica/armónica/externa y escalas coherentes para `Amaj7(#11)` (A lidio), `G7#5` y `C7(b9,b13)`.
- [x] `KeyFinderPanel.test.tsx`, `ChordIdentifier.test.tsx` y `ProgressionsPanel.test.tsx`: armar `Amaj7(♯11)` y `B♭7(♭9,♭13)/F` desde el constructor y sumarlos a la lista; límite actualizado a `32`; `ProgressionChips` oculta «Ver en el diccionario» en acordes compuestos fuera de los 45.
- [x] E2E (`e2e/tonalidad.spec.ts` y `e2e/axe.spec.ts`): armar un acorde alterado desde el constructor, sumar cifrados jazz por texto (`Amaj7(#11) G#- Bb7/F C7#9`), verificar persistencia, áreas táctiles `>= 44 × 44 px` en `412×915`, sin desborde y sin violaciones de `axe`.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] Actualización de `README.md`, `ROADMAP.md`, índice de specs y cambio de estado de este spec a `Implementado`.

---

## 6. Notas de Implementación (12/12/2026)

- **Parser puro ([`chord-parser.ts`](../../src/core/music/chord-parser.ts)):**
  - `tokenizeChordList` separa por espacios, comas y `|` solo fuera de paréntesis (`depth === 0`), conservando `C7(b9,b13)` y `G7(b9, #5)`.
  - `parseComplexChordQuality` prueba primero coincidencia exacta contra los 45 tipos de `CHORD_QUALITIES` y luego normaliza notación jazz (`-` ASCII para menor, `Δ`/`Δ7`, `ø`/`ø7`, `o`/`o7`, paréntesis) componiendo intervalos sobre las calidades base. Cuando la combinación resultante coincide en intervalos con uno de los 45 tipos canónicos (p. ej. `Amaj7(#11)` → `maj7#11`, `Dm7(b5)` → `m7b5`, `G7(b9,#5)` → `7#5b9`), devuelve la calidad canónica; si no, genera una `ChordQuality` compuesta con `id` prefijado `custom:` (por lo que `findQuality` la distingue de las 45 fijas y `ProgressionChips.tsx` oculta «Ver en el diccionario»).
  - `outsideRow` en [`improv-scales.ts`](../../src/core/music/improv-scales.ts) mantiene la búsqueda con todas las notas y hace *fallback* a `requiredPitchClasses` solo cuando ninguna escala contiene 5.ª/9.ª omitibles junto con alteraciones combinadas (p. ej. `C7(#9,b13)` → `C alterada`).
- **Constructor integrado ([`ChordPickerBuilder.tsx`](../../src/components/chords/ChordPickerBuilder.tsx)):**
  - 17 raíces × 45 tipos agrupados en `<optgroup>`, 9 alteraciones/tensiones combinables (`♭5`, `♯5`, `♭9`, `9`, `♯9`, `11`, `♯11`, `♭13`, `13`) con deshabilitación automática de intervalos ya incluidos en el tipo base y exclusiones mutuas (`♭5`↔`♯5`, `9`↔`♭9`/`♯9` permitiendo `♭9`+`♯9`, `11`↔`♯11`, `13`↔`♭13`), más selector de bajo opcional.
  - Verificado en `412×915` (botones `≥ 44 × 44 px`, `overflow = 0`) y `1440×900` sin violaciones de `axe`.
- **Mayúsculas y relectura (24/12/2026, auditoría `T12` y `T14`):** la `M` sola es mayor (`CM7` = `Cmaj7`) y la `m` sola, menor; `Maj`, `MAJ`, `Min` y `SUS4` valen con cualquier mayúscula. Todo acorde que arma el constructor se vuelve a leer con las mismas notas. Si el tipo base ya trae una quinta alterada y se suma la otra (`C7♭5(♯5)`), quedan las dos, como dice el nombre.
- **`Cm(b6)` y `Cmaj11` (24/12/2026, decisión del usuario):** `b6` suma la sexta menor sin sacar la 5.ª, y `maj11` lleva todas sus terceras. `C2`, `C4` y `C7+` se rechazan a propósito, por ambiguos.
