# Spec 010 — Gimnasio Procedimental de Escalas, Modos, Arpegios y Ejemplos de Fábrica

- **ID:** `010`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-27`
- **Áreas afectadas:** Música (`src/core/music/scales.ts`, `harmony.ts`), Núcleo Tablaturas (`src/core/tabs/scale-generator.ts`, `factory-examples.ts`), Audio (`src/audio/reference-tone.ts`), UI Móvil/PC (`src/components/tabs/ScaleGym.tsx`, `src/components/tabs/ScaleNeckMap.tsx`), Biblioteca ([Spec 009](./009-reproductor-practica-y-biblioteca-byot.md))
- **Depende de:** [Spec 002](./002-afinaciones.md) (`spelling.ts`, `tunings.ts`), [Spec 003](./003-acordes.md) (`intervals.ts`, `chords.ts`), [Spec 008](./008-motor-tablaturas-y-modelo-canonico.md) (`ScoreDocument`, `PPQ = 960`) y [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (armonía de escalas y progresiones modales)
- **Origen:** traduce íntegro el anexo técnico del generador de escalas y **§2.2 / Fase 2** del informe de producto inicial (ambos retirados el 28/11/2026; su contenido vive en este spec).
- **Cambio posterior:** los ejercicios de guitarra suenan con la eléctrica limpia grabada (programa `27`) en vez del Overdrive (`29`) desde el 22/12/2026 ([Spec 048](./048-sonido-de-guitarra-grabada.md)).

---

## 1. Problema / Motivación

1. Al abrir la app por primera vez, la biblioteca BYOT está vacía si el usuario no trae archivos propios. Incluir canciones comerciales con copyright es inviable legalmente y guardar decenas de binarios pesados infla la PWA y el APK.
2. Muchos músicos necesitan estudiar modos griegos, menor armónica/melódica, escalas simétricas y arpegios en afinaciones alternativas (como *Drop D*, *E♭*, 7 cuerdas o bajo de 4/5 cuerdas) sin depender de tablas rígidas codificadas a mano solo para guitarra estándar.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Flujo y dos puntos de acceso

1. **Ejemplos Curados de Fábrica (26 ítems en la Biblioteca):** disponibles desde el primer segundo, generados al vuelo desde definiciones declarativas (`factory-examples.ts`: `26,4 KB` (`26.396 B`) minificado y `7,0 KB` (`7.003 B`) con gzip medido con el minificador de Vite 8 / Oxc, `+13.957 B` minificados / `+3.321 B` gzip por los 10 ejercicios nuevos de [Spec 020](./020-contenido-de-fabrica-y-notacion.md); cero archivos binarios estáticos) y etiquetados como `Fábrica / Práctica`:
   1. Calentamiento Cromático `1-2-3-4` (un dedo por traste: trastes 1–4 de la 6.ª a la 1.ª cuerda y vuelta 4–1; Púa alterna + Batería, `4/4 · 90 BPM`)
   2. Pentatónica Menor de La (Caja 1 + Backing Rock, `4/4 · 100 BPM`)
   3. Escala de Blues de Mi Menor (Con Bends y Slides, `4/4 · 95 BPM`)
   4. Modo Jónico — Do Mayor (3 Notas por Cuerda, `4/4 · 110 BPM`)
   5. Modo Dórico en Re (Grupos de 3 notas + Vamp Dm7, `4/4 · 105 BPM`)
   6. Modo Frigio en Mi (Patrón por terceras + Drone Em, `4/4 · 110 BPM`)
   7. Modo Lidio en Fa (Ascendente/Descendente + Drone Fmaj7♯11, `4/4 · 100 BPM`)
   8. Modo Mixolidio en Sol (Grupos de 4 notas + Vamp G7, `4/4 · 115 BPM`)
   9. Modo Eólico en La Menor (Legato 3NPS, `4/4 · 120 BPM`)
   10. Modo Locrio en Si (Posición fija + Drone Bm7♭5, `4/4 · 95 BPM`)
   11. Menor Armónica en La (Secuencia neoclásica *Pedal Tone*, `4/4 · 125 BPM`)
   12. Frigio Dominante en Mi (Posición Abierta, `4/4 · 115 BPM`)
   13. Menor Melódica en Do por Terceras (Swing; menor melódica de jazz, igual al subir y al bajar, armadura `-3`, `4/4 · 110 BPM`)
   14. Arpegios de Tríadas Mayor/Menor (*Sweep Picking* 3 y 5 cuerdas desde la fundamental en el traste 12, `4/4 · 100 BPM`)
   15. Progresión de Arpegios Cuatríadas II–V–I (`Dm7 → G7 → Cmaj7`, `1-3-5-7-8-7-5-3` con conducción de voces en trastes `2–8` sin cuerdas al aire, corcheas con *swing* y resolución en Do, `4/4 · 100 BPM`)
   16. **Modo Dórico en Mi para Bajo de 4 Cuerdas (2 Octavas)** (`4/4 · 100 BPM`) — permite probar el filtro *Bajo* desde el día uno.
   17. Blues de 12 Compases en La (`Shuffle Boogie`: `A7–D7–E7` en power chords de dos notas `5.ª–6.ª–♭7.ª–6.ª` con *swing*, `4/4 · 105 BPM`)
   18. **Línea de Bajo Shuffle sobre Blues en La** (`Bajo 4`, línea `1-3-5-6-♭7-6-5-3` + acompañamiento de acordes de la forma, `4/4 · 105 BPM`)
   19. **Bajo: Tónica, Quinta y Octava sobre I–V–vi–IV** (`Bajo 4`, `C – G – Am – F` en negras `1-5-8-5` + batería rock + acompañamiento, `4/4 · 105 BPM`)
   20. **Walking Bass sobre II–V–I en Do** (`Bajo 4`, `Dm7 – G7 – Cmaj7` en negras con *swing* y aproximación cromática al pulso 1 en el tiempo 4 + batería *shuffle* + acompañamiento, `4/4 · 105 BPM`)
   21. Rasgueo Pop: I–V–vi–IV en Sol (`G – D – Em – C` abierto con direcciones `↓ · ↓↑ · ↑↓↑` sobre `1, 2, 2y, 3y, 4, 4y` + batería balada, `4/4 · 92 BPM`)
   22. Galope en Drop D (`Palm Mute`, corchea + 2 semicorcheas sobre `D5` con cortes acentuados en `F5` y `G5` + batería rock, `4/4 · 120 BPM`)
   23. Riff de 7 Cuerdas en Si Estándar (semicorcheas *palm mute* en `Si` grave + `C5`, `D5` y `B5` acentuados + batería rock, `4/4 · 110 BPM`)
   24. Arpegio de Do Mayor en las 5 Formas CAGED (`Do → La → Sol → Mi → Re` en tresillos con cierre en `Do`, `4/4 · 95 BPM`)
   25. Pentatónica Menor de La por Todo el Mástil (`neck-tour` por las 5 cajas en ida y vuelta + acompañamiento `Am7`, `4/4 · 105 BPM`)
   26. Cadencia Andaluza con Frigio Dominante (`Am – G – F` arpegiados en semicorcheas → `E` frigio dominante abierto + acompañamiento con los acordes, `4/4 · 85 BPM`)
2. **Sección «Gimnasio de Escalas y Arpegios» (`#/tablaturas/escalas`):**
   - Selectores de **Categoría**, **Escala/Arpegio**, **Tonalidad**, **Instrumento/Afinación** (`Spec 002`), **Sistema de Digitación**, **Posición** (solo las que existen para esa escala y sistema), **Cuerdas del sweep** (3, 4 o 5), **Patrón melódico**, **Figura rítmica**, **Articulación**, **Tempo (BPM)** y **Acompañamiento opcional**.
   - Vista previa interactiva del diapasón completo (`ScaleNeckMap.tsx`, trastes `0` al tope del instrumento `20/21/22/24` según `Spec 015`): notas coloreadas por función, franjas de posición tocables, conmutador de etiquetas (**Grado** `1, ♭3…` / **Nota** con ortografía de escala / **Intervalo** `T, 3m…`), marcas simples/dobles con números de traste siempre visibles, modo para zurdos compartido con [Spec 012](./012-herramientas-practica-integradas.md), botones `◀ Posición anterior` / `Posición siguiente ▶`, flechas `← / →` en escritorio y opción de **Mástil vertical**. Ficha con fórmula escrita (`1 2 ♭3 4 5 6 ♭7`) y notas reales vía `intervals.ts` y `spelling.ts`, panel de **Armonía de la escala** (acordes por grado con tríadas/cuatríadas y función tonal `T/S/D`, **acordes compatibles** en pentatónicas/blues/hexatónicas, rasgueo con `ReferenceToneEngine` y enlace directo `#/acordes/diccionario?raiz=&tipo=&afinacion=`) y plegable **«Mismas notas que…»** con escalas relativas navegables ([Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md)).
   - Acciones directas: **«Practicar ahora»** (abre un `ScoreDocument` en memoria directo en Modo Práctica con bucle automático opcional), **«Guardar en Mi Biblioteca»** (persiste en `IndexedDB` para Setlists) y **«Abrir en Editor»** (copia editable en Modo Edición).

- **Comportamiento en celular (`< 900px`):** vista vertical con diagrama previo compacto arriba y selectores debajo.
- **Comportamiento en escritorio (`>= 900px`):** consola de configuración a la izquierda y vista previa interactiva del diapasón + ficha teórica a la derecha.
- **Persistencia / Estado:** `localStorage` (`endurend_scale_gym`) guarda última escala/arpegio, tonalidad, instrumento/afinación, sistema, posición, cuerdas del sweep, figura, tempo, acompañamiento (`none` / `pedal` / `progression`, con migración de `modalDrone`), vista de armonía (tríadas/cuatríadas), plegado de relativas, la opción de empezar en la tónica y **«Repetir la nota del giro»** (`repeatTurn`, activada por defecto). Si la posición o el sistema guardados no existen para la escala elegida (p. ej. 3NPS con la cromática), se usa el más cercano. Por defecto: Guitarra 6 · Estándar, La menor pentatónica, Caja Posición 1, `100 BPM`.

### 2.2 Base teórica exacta y algoritmos determinísticos (Cero IA)

1. **Catálogo de Escalas, Modos y Arpegios (`src/core/music/scales.ts`):**
   - **7 Modos Griegos (Diatónica):**
     - Jónico (`[0, 2, 4, 5, 7, 9, 11]` · `1 2 3 4 5 6 7` · caract. `4, 7`)
     - Dórico (`[0, 2, 3, 5, 7, 9, 10]` · `1 2 ♭3 4 5 6 ♭7` · caract. `6`)
     - Frigio (`[0, 1, 3, 5, 7, 8, 10]` · `1 ♭2 ♭3 4 5 ♭6 ♭7` · caract. `♭2`)
     - Lidio (`[0, 2, 4, 6, 7, 9, 11]` · `1 2 3 ♯4 5 6 7` · caract. `♯4`)
     - Mixolidio (`[0, 2, 4, 5, 7, 9, 10]` · `1 2 3 4 5 6 ♭7` · caract. `♭7`)
     - Eólico (`[0, 2, 3, 5, 7, 8, 10]` · `1 2 ♭3 4 5 ♭6 ♭7` · caract. `♭6`)
     - Locrio (`[0, 1, 3, 5, 6, 8, 10]` · `1 ♭2 ♭3 4 ♭5 ♭6 ♭7` · caract. `♭2, ♭5`)
   - **Menor Armónica y modos clave:** Menor Armónica (`[0, 2, 3, 5, 7, 8, 11]`), Frigio Dominante (`[0, 1, 4, 5, 7, 8, 10]`), Lidio ♯2 (`[0, 3, 4, 6, 7, 9, 11]`), Superlocrio 𝄫7 / Alterada Armónica (`[0, 1, 3, 4, 6, 8, 9]`).
   - **Menor Melódica (ascendente) y modos clave:** Menor Melódica (`[0, 2, 3, 5, 7, 9, 11]`), Dórico ♭2 (`[0, 1, 3, 5, 7, 9, 10]`), Lidio Aumentado (`[0, 2, 4, 6, 8, 9, 11]`), Lidio Dominante (`[0, 2, 4, 6, 7, 9, 10]`), Mixolidio ♭6 (`[0, 2, 4, 5, 7, 8, 10]`), Locrio ♮2 (`[0, 2, 3, 5, 6, 8, 10]`), Superlocrio / Alterada (`[0, 1, 3, 4, 6, 8, 10]`).
   - **Pentatónicas, Blues, Exóticas y Simétricas:** Pentatónica Mayor (`[0, 2, 4, 7, 9]`), Pentatónica Menor (`[0, 3, 5, 7, 10]`), Blues Menor (`[0, 3, 5, 6, 7, 10]`), Blues Mayor (`[0, 2, 3, 4, 7, 9]`), Tonos Enteros (`[0, 2, 4, 6, 8, 10]`), Disminuida Tono–Semitono (`[0, 2, 3, 5, 6, 8, 9, 11]`), Disminuida Semitono–Tono (`[0, 1, 3, 4, 6, 7, 9, 10]`), Hirajoshi (`[0, 2, 3, 7, 8]`), Doble Armónica Mayor / Bizantina (`[0, 1, 4, 5, 7, 8, 11]`).
   - **14 Arpegios (Tríadas, Cuatríadas y novenas):** `Maj`, `m`, `aug`, `dim`, `sus2`, `sus4`, `Maj7`, `m7`, `7`, `m7♭5`, `dim7`, `mMaj7`, `Maj7♯5` y `9` (`1 3 5 ♭7 9`, [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md)).
   - *Nota ortográfica:* reutiliza `intervals.ts` / `spelling.ts`; en escalas simétricas/blues de 6 u 8 notas donde se repita una letra genérica (p. ej. `♭3` y `3` en Blues Mayor o `♭5` y `5` en Blues Menor), los grados se etiquetan explícitamente sin exceder doble alteración.
2. **Sistemas de Digitación sobre cualquier `tuningMidis: number[]` (`4–8` cuerdas) y hasta `20 / 21 / 22 / 24` trastes ([Spec 015](./015-diapason-completo-y-posiciones.md)):**
   - **3 Notas por Cuerda (3NPS · 2NPS en pentatónicas):** asigna 3 notas consecutivas por cuerda en escalas de 6 a 8 notas y 2 en las pentatónicas, para cada grado y octava que entre completa en el mástil (ordenadas desde la cejuela y sin repetidas). Cuida una apertura ergonómica (`≤ 6` trastes por cuerda) y nunca reemplaza una forma en silencio por una caja: si no entra, se descarta. No se ofrece en arpegios ni en la cromática.
   - **Cajas / Posición Fija (`CAGED` / `4–5` trastes):** ventana `[minFret, minFret + 4]` con tolerancia de extensión de `1` traste en límites, cubriendo todo el mástil en orden de traste (incluida la repetición una octava arriba) y mostrando el nombre de la forma CAGED (`Do`, `La`, `Sol`, `Mi`, `Re` / `Dom`…`Rem`) en guitarra de 6 cuerdas estándar o estándar transportada. En posición abierta, una nota pisada que la cuerda siguiente da al aire se toca al aire (p. ej. el Si de la 3.ª cuerda pasa a la 2.ª al aire), como en las cajas abiertas habituales.
   - **2 Octavas desde Tónica:** parte de la tónica en la 6.ª o la 5.ª cuerda en cada octava donde entren completas 2 octavas más la tónica final (hasta el último traste del instrumento), ordenadas por traste y sin repetidas ni saltos de cuerda. La cuerda al aire solo es barata con la mano en los primeros trastes y abrir más de 4 trastes en la misma cuerda se penaliza.
   - **Horizontal en Una Sola Cuerda:** trastes `0–20/21/22/24` (según los trastes elegidos) sobre la cuerda elegida.
   - ***Sweep Picking* (Arpegios de 3, 4 y 5 cuerdas):** notas **consecutivas** del arpegio (sin saltear ninguna), 1 por cuerda en cuerdas internas y 2 con ligado (*hammer-on/pull-off*) en la cuerda aguda y, en las formas de 5 cuerdas, también en la grave (p. ej. La menor: `12–15 · 14 · 14 · 13 · 12–17`). Si una nota no entra en la cuerda siguiente sin abrir más de 5 trastes, se toca en la misma cuerda (cuatríadas). Llega hasta el tope de trastes configurado (`22` por defecto en guitarra).
     - **Posiciones = inversiones a lo largo del mástil:** una forma por inversión (desde la fundamental, la 3.ª, la 5.ª…) y octava, ordenadas del traste más grave al más agudo (La menor en 5 cuerdas: desde Do en el traste 3, desde Mi en el 7 y desde La en el 12…). El selector muestra el traste y la nota inicial de cada una. Se descartan las formas con cuerdas al aire (difíciles de apagar al barrer) y las cortadas por el último traste.
     - **Con una escala** (no un arpegio) se barre su arpegio base (`chordDegreeIndices`, p. ej. Jónico → `1-3-5-7`).
     - La opción *Empezar y terminar en la tónica* no aplica: la forma de la inversión elegida es la unidad del ejercicio.
3. **Patrones Melódicos, Rítmica Exacta y Acompañamiento:**
   - **Patrones:** Ascendente+Descendente, Solo Ascendente, Solo Descendente, Por Terceras diatónicas, Grupos de 3 (`(0,1,2), (1,2,3)…`), Grupos de 4 (`(0,1,2,3)…`), *Pedal Tone* (contra la tónica de la octava en curso: al subir, la última tónica por la que se pasó; al bajar, la de arriba; así nunca se salta más de una octava ni de la 6.ª a la 1.ª cuerda), *String Skipping* (cuerdas 6.ª-4.ª, 5.ª-3.ª, 4.ª-2.ª… saltando una, y de vuelta, desde la cuerda de la tónica), *Sweep Picking*, **Recorrido por el mástil** (`neck-tour`: recorre todas las posiciones del sistema de la 1 a la última y de vuelta sin repetir el tramo compartido, de tónica a tónica) y opción **Escala diagonal (3NPS)** (una sola pasada progresiva de graves a agudos cambiando de posición en cada cuerda; [Spec 015](./015-diapason-completo-y-posiciones.md)).
   - **Figuras rítmicas y cierre exacto (`PPQ = 960`):** negras (`1/4`), corcheas (`1/8`), tresillos de corchea (`1/8` en tuplet `3`) y semicorcheas (`1/16`). Si el patrón termina antes de completar el último compás, cierra el compás automáticamente con nota final larga en tónica o silencios exactos para bucle infinito sin cortes rítmicos. Si la secuencia ya termina en la tónica, esa misma nota se alarga (no se repite); si no, se cierra en la tónica más cercana en altura.
   - **Empezar y terminar en la tónica (opción, activada por defecto):** aunque la posición elegida tenga notas más graves que la tónica, el ejercicio arranca en ella. *Ascendente y descendente* recorre igual la posición completa (tónica → nota más aguda → nota más grave → tónica); el resto de los patrones trabaja de tónica a tónica. Desactivada, la posición se recorre desde su nota más grave.
   - **Articulación automática:** Púa alterna, Legato (*H/P* entre notas de la misma cuerda, también entre compases) o *Palm Mute*. En *sweep* (sistema o patrón), la púa es económica: hacia abajo al pasar a una cuerda más aguda, hacia arriba a una más grave, alternada en la misma cuerda.
   - **Armadura y ortografía:** cada ejercicio lleva la armadura que escribe más notas de la escala sin alteraciones (los modos griegos, la de su mayor madre; las escalas menores, pentatónicas y blues, la de su tonalidad: Mi blues → 1 ♯) y cada nota guarda su ortografía (`spelledAccidental`), así el pentagrama escribe Mi♭ en Do menor melódica y no Re♯.
   - **Acompañamiento determinístico opcional (1 clic):** pista de Batería (`Rock 4/4`, `Balada (half-time)` con redoble en el 3, `Shuffle / Swing`, `Clic de Hi-Hat`). Con *Shuffle* y figuras rectas, los compases llevan *swing* escrito (`tripletFeel`: corcheas en tresillo, o semicorcheas si la figura es de semicorcheas) y la batería se escribe recta, así melodía y batería caen juntas; con tresillos reales la batería se escribe en tresillos. Además, un selector de acompañamiento armónico (**Sin acorde** / **Acorde pedal** / **Progresión del modo**, migrando el antiguo `modalDrone`) + Bajo adaptada al modo: en *Acorde pedal* toma todas las notas del tipo (extensiones una octava arriba) y las tensiones características (ej. `Dm7` para Dórico, `Fmaj7♯11` para Lidio, `G7` para Mixolidio, `E7♭9` para Frigio Dominante, `Bm7♭5` para Locrio, `Cmaj7♯5(♯11)` para Lidio Aumentado, `C7♯5♯9` para Alterada, `C7♯11` para Lidio Dominante); en *Progresión del modo* alterna los acordes característicos del modo por compás y resuelve en el acorde de tónica en el último compás (p. ej. `Dm7 – G7` en Dórico, `Bm7♭5 – Em7` en Locrio, `C – G` en Jónico; [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md)), con mezcla independiente y metadatos `scaleContext`.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/music/scales.ts` y `src/core/music/harmony.ts` (puros):** catálogo completo, grados característicos, cálculo ortográfico usando `intervals.ts` y `spelling.ts`, armonización por grado, acordes compatibles, escalas relativas y progresiones modales.
- **`src/core/tabs/scale-generator.ts` y `factory-examples.ts` (puros):** generador de digitaciones, secuencias, cierre matemático de compás en `PPQ = 960`, pistas de acorde pedal / progresión, constructores de galopes/rasgueos/aproximación cromática (`generateCustomExercise`) y generación de los 26 ejemplos de fábrica.
- **UI y Audio:** `src/components/tabs/ScaleGym.tsx`, `src/components/tabs/ScaleNeckMap.tsx` y `src/audio/reference-tone.ts` (rasgueo de acordes respetando `AudioArbitrator`), enlazado desde `#/tablaturas/escalas` y `#/acordes/diccionario?raiz=&tipo=&afinacion=`, con los 26 ejemplos precargados automáticamente al inicializar la Biblioteca ([Spec 009](./009-reproductor-practica-y-biblioteca-byot.md)).

---

## 4. Fuera de Alcance

- Generación probabilística, *licks* improvisados o algoritmos con IA/ML (prohibidos).
- Escalas microtonales (cuartos de tono / *maqam* fuera de 12-TET).

---

## 5. Criterios de Aceptación y Tests

- [x] `scales.test.ts`: verificación de vectores de semitonos, grados característicos y ortografía válida (sin triples alteraciones) en todo el catálogo sobre las 17 raíces.
- [x] `scale-fingering.test.ts`: las notas digitadas corresponden exactamente a las clases de altura de la escala/arpegio; orden MIDI ascendente; apertura ergonómica respetada; pruebas en guitarra de 6/7/8 cuerdas (`Estándar`, `Drop D`, `E♭`) y bajo de 4/5 cuerdas. «2 Octavas» entra completa en las 42 escalas × 12 tónicas × 5 posiciones en guitarra de 6 y 7 cuerdas y bajo de 4 y 5, sin saltear cuerdas ni volver a una cuerda al aire desde el traste 5 o más; 3NPS/2NPS y posiciones de *sweep* (inversiones ordenadas, sin cuerdas al aire).
- [x] `key-signature.test.ts`: armaduras de modos, menores, pentatónicas y blues.
- [x] `scale-generator.test.ts` / `factory-examples.test.ts`: todos los patrones y figuras rítmicas —incluidos los **26 ejemplos curados de fábrica**— producen compases 100% válidos (`validateBarRhythm === 'complete'` en `PPQ = 960`) y `scaleContext` coherente; ortografía (Mi♭) y armadura; *swing* con batería *shuffle*; *pedal tone* sin saltos de más de una octava y *string skipping* de tónica a tónica; púa económica en *sweep* y legato entre compases.
- [x] Verificación visual en móvil (`412×915`) y escritorio (`1440×900`).
- [x] Actualización de `README.md`, `ROADMAP.md` y cambio de estado de este spec a `Implementado`.

---

## 6. Decisiones Tomadas

1. **Generación en memoria en lugar de binarios estáticos:** mantiene el tamaño del *bundle* mínimo (`26,4 KB` minificado y `7,0 KB` con gzip en `factory-examples.ts` para los 26 ejemplos) y garantiza todos los ejemplos disponibles *offline* desde el segundo cero.
2. **Reutilización total de `spelling.ts`, `intervals.ts` y `tunings.ts`:** asegura coherencia teórica absoluta entre Afinador, Diccionario de Acordes y Gimnasio de Escalas en cualquier afinación.
