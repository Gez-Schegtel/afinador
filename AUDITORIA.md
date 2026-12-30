# Auditoría — 24/12/2026 (5.ª revisión completa)

Revisión anterior: 05/12/2026, ver `git show 841ed02:AUDITORIA.md`.

- **Commit analizado:** `a8d9274` (`main`), el mismo de la etiqueta `checkpoint-afinador-2026-12-24`.
- **Después de la auditoría:** los ítems con **✓** se arreglaron el mismo día, cada uno con su prueba de regresión. Las mediciones de abajo son las de antes de esos arreglos.
- **Lo que vino después** (Specs 050 y 051, revisión de errores del 27/12, Capacitor `9.2.0`, saltos de compás) no está acá: ver [`docs/estado-actual.md`](./docs/estado-actual.md).
- **Alcance:** diagnóstico de teoría musical, calidad técnica, datos, UI/UX, pruebas y documentación, sin cambios en la app ([`docs/guia-auditoria.md`](./docs/guia-auditoria.md)). Por pedido del usuario, el foco está en errores de teoría o de funcionamiento y en qué pruebas faltan o sobran.
- **Cambios desde la revisión anterior:** `38` commits (Specs 033–049): escala alterada, oído, tonalidad, progresiones, registro de práctica, nombres en inglés, improvisación, afinador rápido con reconocimiento por armónicos, cifrados jazz, Modo Partitura, Lead Sheet, guitarra grabada y posiciones enlazadas.

---

## Estado general medido (`a8d9274`)

| Qué | Resultado medido | Observaciones |
| :--- | :--- | :--- |
| `npm run lint` | Salida `0` | Sin advertencias |
| `npm test -- --run` | `132 passed \| 2 skipped (134)` archivos · `805 passed \| 3 skipped (808)` tests | Los omitidos son los `.perf.test.ts` (solo con `VITE_BENCH=1`) |
| `npm run e2e` | Código `0`: **273 pasados, 33 omitidos** en 5,9 min | `28` archivos; ver **`Q13`** |
| `npm run bench` | `detect()`: `1.589 ms` de mediana (`7` tandas de `300` cuadros; mín. `1.566`, máx. `3.255`) | Presupuesto por cuadro: `~21,3 ms` a `48 kHz` |
| `npm run afinador:comparar` | Idéntico al checkpoint: `13` grabaciones, `64` pasadas, `42 527` cuadros (`37 744` con lectura) en `~40 s` | Herramienta nueva, solo local |
| Build (`dist/assets`) | `TabsSection` `1744.8 kB`, `index` `376.9 kB`, `ChordsSection` `77.6 kB`; `dist/` completo `5.9 MB` | Tablaturas se carga aparte, recién al abrirla |
| GitHub Actions | Los `3` flujos en `success` en los últimos `5` commits de `main` | Última falla de `Tests` en `main`: `14/12/2026` |
| `npm audit` (producción y compilación) | `0` vulnerabilidades | — |
| `npm outdated` | Capacitor `9.2.1`, Playwright `1.66.1`, Vite `8.4.6`, TypeScript `7.1.2`, `fflate 0.8.4`, `oxlint 1.99.0`, `@vitejs/plugin-react 6.4.0`, `@types/react 19.3.4` | Con `7` PR de Dependabot abiertos; se instalan a las 2 semanas de publicados |
| Techos de líneas | Ningún archivo exceptuado (`LEGACY_FILE_LINE_CAPS` vacío); el mayor de la app tiene `595` de `600` | `PracticePlayer.tsx` y `ChordDictionary.tsx` (`585`) casi sin margen |
| Red | Solo `src/storage/catalogs-remote.ts` (Catálogos Externos) y activos del propio sitio (`alphatab-runtime.ts`, `score-soundfonts.ts`, `guitar-sampler.ts`) | Cumple `GEMINI.md` §4.1 |
| Sueltos | `0` binarios, claves o grabaciones versionados | Las grabaciones del usuario quedan ignoradas en `.gitignore` |

### Cobertura de líneas (`npm run coverage` frente a `vite.config.ts`)

| Área | Medido | Conteo | Umbral |
| :--- | :--- | :--- | :--- |
| Global (`lines` / `statements` / `branches` / `functions`) | `85.22%` / `83.5%` / `75.11%` / `79.8%` | `14270 / 16743` | — |
| `src/core/` | `94.03%` | `7771 / 8264` | `90` |
| `src/storage/` | `83.31%` | `724 / 869` | `70` |
| `src/audio/` | `88.98%` | `1155 / 1298` | `50` |
| `src/shell` + `src/navigation/` | `89.05%` | `561 / 630` | — |
| `src/{components,sections}/` | `71.38%` | `4042 / 5663` | `40` |

## Cómo se verificó

- Checklist de `GEMINI.md` §5, más `bench`, `audit`, `outdated`, comparación del afinador y las corridas de GitHub Actions.
- **Barridos automáticos temporales (no versionados)** contra tablas de teoría escritas aparte, sin usar las de la app:
  - `14 517` cifrados que puede armar el constructor, más los cifrados habituales de Real Book escritos a mano;
  - tonalidad, cadencias, modos, transposición e improvisación: `5 785` casos;
  - posiciones de escala (`26 603` casos) y sus uniones (`22 393`), en todas las afinaciones y sistemas: `0` diferencias;
  - geometría de las seis claves y sus armaduras, a mano;
  - ida y vuelta de `800` partituras al azar (7 claves, 15 armaduras, 6 compases, tresillos, quintillos y ligaduras) por `.gp`, MusicXML y alphaTex, y de los `26` ejemplos de fábrica también por `.mid`.
- **Datos:** se restauró un backup viejo sobre una biblioteca más nueva.
- **Pantallas:** las `11` vistas en `360×640`, `412×915` y `1440×900`, buscando desbordes, textos cortados, controles chicos, errores de consola y pedidos a otros servidores, y mirando las capturas de celular.
- **Revisión anterior:** solo seguía abierto `Q5`.

**Lo que está bien:** el afinador, las escalas y sus posiciones enlazadas, las tonalidades, las cadencias, las sugerencias para improvisar, el entrenamiento de oído (revisión de código), los tiempos y alturas de MusicXML en todas las claves, la exportación MIDI, la privacidad y los invariantes de audio. En ninguna de las tres pantallas hubo desbordes.

---

## 1. Teoría musical

### T12 · `CM7` se lee como Do **menor** séptima

- **Prioridad:** Alta · **Confirmado**
- **✓ Resuelto el 24/12/2026.** Prueba: `chord-parser.test.ts`.
- **Archivos:** `src/core/music/chord-parser.ts:261` (`matchExactCatalogQuality`) y `:270` (`BASE_PREFIX_RULES`)
- **Evidencia:** `CM7` → `C E♭ G B♭`; también `CM` → menor, `CM9` → `m9`, `CM13` → `m13` y `CM7(♯11)` → menor con ♯11. La comparación pasa todo a minúsculas y la regla de `m7` (con `/i`) está antes que la de `M7`. Afecta Tonalidad, Progresiones, acordes del Editor, acompañamiento y el MusicXML (`minor-seventh`). `Cmaj7`, `CMaj7` y `CΔ7` se leen bien.
- **Propuesta:** la `M` sola es mayor y la `m` sola, menor; `MAJ`, `MIN` y `Maj` siguen sin distinguir mayúsculas.
- **Spec sugerida:** no hace falta (contradice la Spec 045).

### T13 · Al transponer a tonalidades con `C♭`, la app escribe `B`

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto el 24/12/2026.** Cada acorde se transpone por su grado, también las formas con capo. Prueba: todas las plantillas × 12 tonalidades × 13 transposiciones conservan sus grados (`progressions.test.ts`).
- **Archivos:** `src/core/music/capo.ts:27` (`FLAT_ROOTS`), `src/core/music/progressions.ts`
- **Evidencia:** en G♭ mayor el IV sale `B` con el grado `♯III`, y en E♭ menor el ♭VI sale `B` con `♯V`: `72` casos entre todas las plantillas. La misma plantilla elegida directamente en esa tonalidad escribe bien `C♭`.
- **Propuesta:** al transponer una progresión con tonalidad conocida, escribir cada raíz por su grado en la tonalidad nueva.
- **Spec sugerida:** no hace falta (contradice la Spec 036).

### T14 · Cifrados que la app escribe o que son comunes, y no entiende

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto en lo inequívoco el 24/12/2026:** los `14 517` acordes del constructor se vuelven a leer con las mismas notas, y se reconocen `CmM7`, `Cma7` y `Cmi7`. **Lo dudoso, resuelto con el usuario el mismo día:** se leen `Cm(b6)` (C E♭ G A♭) y `Cmaj11` (C E G B D F), y `D°7`, `F°7` y `A♭°7` cuentan en C menor como el vii°7 desde otra de sus notas. `C2`, `C4` y `C7+` siguen sin leerse a propósito: significan cosas distintas según quién los escriba (en Brasil, `C7+` es séptima **mayor**).
- **Archivos:** `src/core/music/chord-parser.ts:270`
- **Evidencia:**
  - `612` de los `14 517` acordes que arma el constructor no se pueden volver a leer. Son dos causas: `sus2(…)` y `7sus2(…)` (la regla de `sus4?` corre antes) y `m7(♭5,…)` (la regla de `m7♭5` corta el paréntesis).
  - No se reconocen `CmM7`, `Cma7`, `Cmi7`, `C2`, `C4`, `C7+`, `Cm(b6)` ni `Cmaj11`.
  - `C7(b5,#5)` pierde el `♭5` sin avisar.
  - `D°7`, `F°7` y `A♭°7` en Do menor se marcan fuera de la tonalidad, aunque son inversiones del vii°7 (`B°7`, que sí se reconocía: esta línea lo incluía por error).
- **Propuesta:** corregir el orden de las reglas, con una prueba que arme y relea todos los acordes del constructor, y sumar los alias inequívocos. `Cm(b6)`, `Cmaj11` y las inversiones del vii°7 son decisiones de teoría: consultar.
- **Spec sugerida:** no hace falta para lo primero; nota en la Spec 045.

---

## 2. Técnico

### Q10 · Restaurar un backup borra lo más nuevo, sin avisar

- **Prioridad:** Alta · **Confirmado**
- **✓ Resuelto el 24/12/2026.** Restaurar suma: no borra nada del dispositivo y, si una partitura cambió en los dos lados, queda la más nueva y el aviso lo dice. Pruebas: `backup.test.ts` y, con el guardado real del navegador, `persistencia.spec.ts`.
- **Archivos:** `src/storage/backup.ts:106–120`
- **Evidencia:** sobre una biblioteca con un setlist, un bucle guardado, historial y un tema corregido, restaurar un backup anterior dejó `0` setlists, `0` bucles, `0` historial y el tema con su versión vieja. Las progresiones, las afinaciones propias y el registro de práctica sí se suman sin pisar.
- **Propuesta:** sumar en vez de reemplazar: conservar lo que solo está en el dispositivo, unir favoritos, setlists, bucles e historial, y si una partitura cambió en los dos lados, quedarse con la más nueva. Validar el manifiesto y mostrar los errores en castellano.
- **Spec sugerida:** no hace falta para no perder datos (es el criterio de las Specs 019, 036 y 037); nota en la Spec 009.

### X8 · Al importar un `.gp` con piano se pierde la mano izquierda

- **Prioridad:** Alta · **Confirmado**
- **✓ Resuelto el 24/12/2026.** Al arreglarlo apareció una segunda causa: las dos manos se unían por orden y no por tiempo, así que con ritmos distintos se perdían o se corrían notas también en MusicXML. Ahora cada mano queda en su voz (`staff-lines.ts`). Prueba: `instruments-roundtrip.test.ts`. **Una partitura con piano importada antes hay que volver a importarla.**
- **Archivos:** `src/core/tabs/bridge/from-alphatab.ts:112–135`, `src/core/tabs/bridge/mappings.ts:405`
- **Evidencia:** en `17` de las `18` pistas de acompañamiento de los ejemplos de fábrica, el `.gp` guarda todas las notas pero al reimportarlo solo quedan las de la clave de Sol (por ejemplo, `35` notas → `7`) y la pista pasa a figurar como «guitarra de 6 cuerdas». alphaTab inventa una afinación para los pentagramas sin tablatura y la app la toma como real, así que descarta el segundo pentagrama. Le pasa a cualquier archivo de Guitar Pro con piano que traiga el usuario. No hay aviso.
- **Propuesta:** ignorar la afinación cuando el pentagrama no muestra tablatura y leer siempre todos los pentagramas de la pista.
- **Spec sugerida:** no hace falta (contradice las Specs 008 y 020).

### X9 · MusicXML: el instrumento se pierde y el bajo queda una octava mal ubicado

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto el 24/12/2026.** Prueba: los `26` ejemplos vuelven con el mismo instrumento, clave y cuerdas por `.gp`, MusicXML y `.mid`.
- **Archivos:** `src/core/tabs/exporters/musicxml-exporter.ts:44`, `src/core/tabs/exporters/musicxml-parts.ts:264–269`, `src/core/tabs/bridge/mappings.ts:416`
- **Evidencia:** las `22` pistas de guitarra y las `4` de bajo de fábrica vuelven como «teclado», así que el filtro por instrumento no las encuentra: el archivo tiene `<midi-instrument>` sin el `<score-instrument>` que exige el formato. El bajo con cuerdas se escribe en clave de Fa sin la octava baja (la guitarra sí la lleva), y en otros programas aparece muy por debajo del pentagrama.
- **Propuesta:** escribir `<score-instrument>`, marcar la octava en el bajo como en la guitarra y, al importar, dar prioridad a las cuerdas de la pista para reconocer el instrumento.
- **Spec sugerida:** no hace falta; actualizar la tabla de claves de la Spec 046.

### X7 · MusicXML: la séptima de `7sus4` y similares se exporta como disminuida

- **Prioridad:** Media · **Confirmado** contra la especificación de MusicXML 4.0 (W3C)
- **✓ Resuelto el 24/12/2026.** Prueba: `lead-sheet-regression.test.ts`.
- **Archivos:** `src/core/tabs/exporters/musicxml-harmony.ts:54`, `:207`
- **Evidencia:** `C7sus4` escribe la 7.ª agregada con `<degree-alter>-1</degree-alter>`. Para un grado agregado, el formato toma como base la séptima **menor**: el valor correcto es `0`. Pasa en `7sus4`, `9sus4`, `13sus4`, `7sus2` y `11`.
- **Propuesta:** usar la séptima menor como base solo en los grados agregados.

### X10 · La armadura solo aparecía en el primer pentagrama

- **Prioridad:** Media · **Confirmado** (encontrado al arreglar `X8`)
- **✓ Resuelto el 24/12/2026.** Prueba: todos los pentagramas con alturas de los `26` ejemplos llevan su armadura (`instruments-roundtrip.test.ts`).
- **Archivos:** `src/core/tabs/bridge/to-alphatab.ts`
- **Evidencia:** en Práctica, el acompañamiento de «Menor Melódica en C» se veía sin los `3` bemoles; lo mismo en el bajo, la segunda pista y la mano izquierda del piano. `masterBar.keySignature` de alphaTab solo escribe en el primer pentagrama de la primera pista. Las alturas eran correctas y las alteraciones se dibujaban nota por nota.

### Q11 · El backup no incluye todo lo que promete

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto el 24/12/2026.** También viajan los ajustes (decisión del usuario): al restaurar, la app pregunta si usarlos y nunca los cambia sola (`preferences-backup.test.ts` y `persistencia.spec.ts`). El backup lleva revisiones, sincronización con audio y catálogos, y los backups viejos se siguen abriendo. Borrar una partitura limpia lo que dependía de ella.
- **Archivos:** `src/storage/backup.ts:60–95`, `src/storage/library.ts:265`
- **Evidencia:** la Spec 009 promete «fuentes configuradas y preferencias». No se guardan los catálogos conectados, las preferencias, las revisiones del Editor ni la sincronización con audio (Beat-Mapper). Además, borrar una partitura deja guardados sus bucles, revisiones y sincronización.
- **Propuesta:** sumar revisiones, sincronización y catálogos, compatible con los backups viejos, y limpiar al borrar. Si además se llevan las preferencias (tempo, A4, modo del afinador), restaurar cambiaría los ajustes del equipo: consultar.

### Q12 · Pruebas que faltan

- **Prioridad:** Media
- **✓ Resuelto en lo principal el 24/12/2026:** pruebas nuevas de backup, setlists, pistas del Editor, atajos de Práctica y Afinación guiada; umbrales subidos a `93` / `83` / `87` / `70`. **Siguen flojos** `CatalogsManager.tsx`, `TabsSection.tsx` y los controles del Editor, cubiertos sobre todo por Playwright.
- **Evidencia (líneas cubiertas):** guardado en el navegador `kv-backend.ts` `45%`, `TabsSection.tsx` `42%`, `usePracticeControls.ts` `41%`, `CatalogsManager.tsx` `41%`, `PracticeDrawers.tsx` `41%`, `EditorToolbar.tsx` `36%`, `useEditorNoteInput.ts` `35%`, `EditorSidePanel.tsx` `14%`, `SetlistsPanel.tsx` `47%`, `structure-commands.ts` `65%`; el cartel de Afinación guiada, `0%`. El guardado real se prueba solo con favoritos en Playwright, y ninguna prueba restaura un backup desde la pantalla. El umbral de las pantallas (`40%`) está muy por debajo de lo medido (`71%`): podría caer sin que nadie lo note.
- **No cuentan como falta:** `pitch-worklet.ts` (`0%`) y el dibujo de la aguja no se pueden medir ahí; los cubren Playwright y la comparación con grabaciones.
- **Propuesta:** pruebas de guardado sobre una base real, de los controles de Práctica y del Editor y de la Afinación guiada; subir los umbrales cerca de lo medido.

### Q13 · Pruebas que sobran o tardan de más

- **Prioridad:** Baja
- **✓ Resuelto el 24/12/2026.** La prueba mide alto y ancho de todos los controles, en todas las vistas.
- **Evidencia:** la suite de Playwright suma `1655 s` de trabajo. Lo más caro es la «prueba del mono» (`245 s`), que hace los mismos recorridos en celular y escritorio. No se encontraron pruebas repetidas que convenga borrar: los recorridos parecidos corren en navegadores distintos a propósito. En cambio, la prueba «las áreas táctiles miden al menos 44 × 44 px» solo mira el alto, y solo de algunos botones (ver **`U5`**).
- **Propuesta:** no borrar ninguna y corregir la de las áreas táctiles.

### P4 · «Dos octavas» en bajo de 4 cuerdas hace toda la segunda octava en una sola cuerda

- **Prioridad:** Baja · **Duda de digitación**
- **✓ Cerrado sin cambios el 24/12/2026** (el usuario la encontró cómoda y delegó la decisión): la primera octava usa la digitación cerrada habitual, y repartir la segunda ahorraría un corrimiento de mano (de `3` a `2`) a cambio de estirar más los dedos en los trastes graves. Repartida ya está en «3 notas por cuerda».
- **Archivos:** `src/core/tabs/fingering/two-octaves.ts:67`
- **Evidencia:** empezando en la cuerda A, C mayor va del traste `0` al `17` en la cuerda G. Las notas son correctas y la escala no entra de otra forma sin correr la mano, pero se podría repartir el corrimiento entre cuerdas. En guitarra el corrimiento máximo es de `7`–`8` trastes.

### Q5 · Release `v0.1.0` y publicación (revisión anterior)

- **Prioridad:** Alta para publicar · **Abierto:** depende del usuario (pruebas en el teléfono, clave de firma y *Secrets*, [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md) §4 y §5).

---

## 3. UI/UX

### U5 · Botones más chicos que el mínimo táctil del proyecto en celular

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto el 24/12/2026.** Ningún control mide menos de `44×44` en `412×915` ni en `360×640`, salvo el ancho de los trastes.
- **Archivos:** `src/index.css:1935` (`.step-btn`), `:1974`; `src/components/chords/ChordIdentifier.tsx:384`; `e2e/accesibilidad.spec.ts:46`
- **Evidencia (`412×915`, mínimo `44×44`):** en el Metrónomo, `±1`, `±5`, Tap y los de «Pulsos» miden `36×38`; «Cerrar ayuda» en Identificar, `25×28`; «Cambiar tempo», `30` de alto; en el Editor, los trastes de un dígito miden `23` de ancho y las alteraciones, `36`; en Práctica, «◀» mide `23` y «▶|», `29`; la estrella de favorito, `25`.
- **Propuesta:** llevar el alto y el ancho a `44`, y que la prueba mida las dos cosas en todos los botones. En el mástil de Identificar el ancho lo fija el traste (`40`): se deja.

### U6 · Palabras técnicas a la vista

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto el 24/12/2026.**
- **Archivos:** `src/sections/TabsSection.tsx:61–67`, `src/components/tabs/library/ImportPanel.tsx:105`, `src/components/tabs/TabsLibrary.tsx:355`, `src/components/tabs/gym/ScaleGymControls.tsx:102`, `src/components/tabs/ScoreEditor.tsx:331`
- **Evidencia:** «Biblioteca BYOT (IndexedDB)», «Generador determinístico (PPQ = 960)», «Métrica exacta», «Catálogos Externos JSON y Enlaces Seguros (Spec 011)» y «Modo Edición estilo Guitar Pro (Spec 013)» no le dicen nada a quien toca.
- **Propuesta:** textos simples: «Tu biblioteca y 26 ejemplos», «Compases completos», «Catálogos de partituras».

### U7 · «Borrar» elimina una partitura propia al primer toque

- **Prioridad:** Media · **Confirmado**
- **✓ Resuelto el 24/12/2026** con el OK del usuario: partituras, setlists, catálogos, progresiones y versiones guardadas piden confirmar ([`ConfirmDialog.tsx`](./src/components/ConfirmDialog.tsx); el foco arranca en «Cancelar»).
- **Archivos:** `src/components/tabs/library/LibraryList.tsx:241`, `src/components/tabs/library/SetlistsPanel.tsx:137`, `src/components/tabs/CatalogsManager.tsx:410`
- **Evidencia:** el botón está al lado de «Practicar» y borra sin preguntar ni poder deshacer; lo mismo con los setlists y los catálogos. Las afinaciones propias sí piden confirmar (las progresiones y las versiones tampoco lo hacían).
- **Propuesta:** la misma confirmación que ya usan las afinaciones propias.

---

## 4. Documentación y proceso

### D7 · Datos viejos

- **Prioridad:** Baja · **Resuelto en esta misma revisión** · `docs/pendientes-manuales.md` decía que Capacitor instalado era `8.6.3` (es `9.0.0`) y hablaba de las Specs `001–032` (van `049`).

### D8 · Un enlace con la ruta de la computadora del usuario

- **Prioridad:** Baja · **Resuelto en esta misma revisión** · `docs/specs/012-herramientas-practica-integradas.md:44` enlazaba a `file:///home/…`: no funcionaba para nadie más y mostraba el nombre de usuario.

---

## Ideas de funcionalidades (cada una necesita spec aprobada)

- **F12 · Que la app escuche mientras practicás escalas:** usar el detector del afinador para marcar en el mástil la nota que suena y si va bien. Es la que más aprovecha lo que ya funciona. **Hecha el 24/12/2026:** [Spec 050](./docs/specs/050-la-app-te-escucha-practicar-escalas.md).
- **F13 · Notas en el mástil:** ejercicio para aprender dónde está cada nota. Spec 053 en borrador desde el 30/12/2026.
- **F14 · Responder el oído con la guitarra:** en vez de tocar un botón, tocar la nota. Spec 054 en borrador desde el 30/12/2026.

---

## Qué queda abierto

1. **`Q12`:** más pruebas unitarias del Editor y de los catálogos (Spec 052 en borrador desde el 30/12/2026).
2. **`Q5`:** la publicación queda para más adelante (decisión del usuario del 24/12/2026).

---

## Último ID usado por prefijo

| Prefijo | Área | Último ID usado | Abiertos actualmente |
| :--- | :--- | :--- | :--- |
| `T` | Teoría musical | `T14` | *(ninguno)* |
| `P` | Posiciones y diapasón | `P4` | *(ninguno)* |
| `M` | Metrónomo y ritmo | `M2` | *(ninguno)* |
| `X` | Exportación, importación, seguridad y bundle | `X10` | *(ninguno)* |
| `Q` | Calidad de código, pruebas, datos y publicación | `Q13` | `Q5`, `Q12` |
| `F` | Funcionalidades, catálogo y biblioteca | `F14` | `F13`, `F14` |
| `I` | Identificador (revisión 1) | `I1` | *(ninguno)* |
| `U` | Interfaz, UX y accesibilidad | `U7` | *(ninguno)* |
| `D` | Documentación, Fastlane e higiene | `D8` | *(ninguno)* |
