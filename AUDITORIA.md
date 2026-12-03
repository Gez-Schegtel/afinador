# Auditoría — 28/11/2026 (segunda revisión completa)

Revisión hecha después de los commits `3a0bcd8`, `8a77854`, `974c2e9` y `c6f7642`, que resolvieron la auditoría anterior.

**Estado general:**

- `npm run lint` sin avisos y `tsc` limpio.
- 156 tests pasan; uno está omitido a propósito (el benchmark, que solo corre con `VITE_BENCH`).
- La CI de GitHub (tests, Pages y APK) está en verde.
- Ninguna sección se desborda horizontalmente en 412 ni en 1440 px, y no hay botones sin nombre accesible.

**Cómo se verificó:**

- Se volcaron y revisaron a mano, elemento por elemento:
  - las 42 escalas: intervalos, grados, ortografía, notas características, acorde de acompañamiento y arpegio base;
  - los 20 tipos de acorde;
  - las 34 afinaciones;
  - los 9 compases;
  - los 16 ejercicios de fábrica, nota por nota.
- Además se corrieron barridos automáticos:
  - todas las posiciones de todas las escalas en 12 tónicas;
  - armonización de las 19 escalas de 7 notas;
  - 19 acordes comunes pasados por el identificador;
  - digitaciones del diccionario.

Prioridad: **Alta** = el usuario recibe algo incorrecto o muy limitado. **Media** = funciona, pero falta o confunde. **Baja** = detalle.

---

## 1. Teoría musical

### Lo que está bien (verificado)

- **Escalas:** las 42 tienen intervalos, fórmulas y ortografía correctos.
  - Modos griegos, menor armónica y sus modos (frigio dominante, lidio ♯2, superlocrio 𝄫7), menor melódica y sus 7 modos, pentatónicas, blues, tonos enteros, disminuidas, hirajoshi, doble armónica y los 14 arpegios.
  - El arpegio base de cada escala es correcto, por ejemplo la pentatónica menor da 1-♭3-5-♭7.
- **Acordes:** los 20 tipos tienen bien la fórmula, el cifrado (°, +, m7♭5/ø7, °7 con 𝄫7, m(maj7)…) y el nombre en español.
  - Las digitaciones abiertas clásicas aparecen primero: C `x32010`, G `320003`, D `xx0232`, A, E, Am, Em, Dm y todos los 7.ª.
  - El identificador nombra bien las inversiones y los acordes sin 5.ª (C/E, Dm7 sin 5, Bm7♭5 = Dm6/B…).
- **Afinaciones:** las 34 tienen las notas y octavas correctas (Drop, Open, DADGAD, 7 y 8 cuerdas, bajo de 4, 5 y 6, BEAD).
- **Metrónomo:** los compases simples usan la negra como pulso, los compuestos la negra con puntillo y 3 corcheas, y los irregulares la corchea con agrupaciones 2+3, 3+2, 2+2+3, 2+3+2 y 3+2+2.
- **Ejercicios de fábrica:** los 16 tienen todas las notas dentro de su escala o arpegio, digitaciones que se pueden tocar, acompañamiento acorde al modo y armadura correcta.
  - Ejemplos de armadura: Mi blues con 1♯, Mi dórico en bajo con 2♯ y Do menor melódica escrita con Mi♭.
  - El pedal tone y las tríadas por sweep son correctos.
- **Notación:** la guitarra está en clave de Sol y el bajo en clave de Fa, ambos escritos una octava arriba de lo que suenan, como es la convención.

### Errores y mejoras

**T1. El acorde de acompañamiento choca con la escala en 3 casos (Alta) — [RESUELTO en Spec 016]**
`scales.ts`, `droneQualityId`, `scale-generator.ts` (`buildDroneTrackForBars`):
- Lidio aumentado usa `maj7#5` + `#11`, Alterada usa `7#5#9`, Arpegio `maj7♯5` usa `maj7#5`, Lidio dominante usa `7#11` y Lidio `♯2` usa `maj7#11`.
- `buildDroneTrackForBars` toma todas las notas del tipo (con extensiones una octava arriba) sin recortar a 4 notas.
- Verificado por tests en `scales.test.ts` y `scale-generator.test.ts` (42 escalas × 12/17 raíces).

**T2. Un 17,5 % de las posiciones 3NPS no son 3NPS (Alta) — [RESUELTO en Spec 015]**
`scale-fingering.ts` (`listNpsPositions`): usa el tope real de trastes del instrumento (`20 / 21 / 22 / 24`), descarta las formas que no entran en lugar de sustituirlas por cajas en la cejuela y no ofrece 3NPS en arpegios ni cromática. Verificado en `scale-fingering.test.ts` (42 escalas × 12 tónicas × 7 instrumentos).

**T3. El diccionario sugiere primero formas raras con cuerdas al aire (Media) — [RESUELTO en Spec 018]**
`voicings.ts`: solo cuentan como posición `0` (abiertas reales) las formas con cuerdas al aire cuyos trastes pisados quedan en `1–3` y no apagan cuerdas agudas (sin cejilla partida sobre 3+ cuerdas en posición fundamental); el resto pasa a su traste inicial y se penalizan cuerdas agudas apagadas. Verificado en `voicings.test.ts` sobre las 15 primeras digitaciones de §2.4 (`F → 133211`, `Bm → x24432`, `F♯m → 244222`, `B♭ → x13331`, etc.).

**T4. Faltan acordes de uso frecuente (Media) — [RESUELTO en Spec 016]**
`chords.ts`, `voicings.ts`, `chord-identify.ts`: catálogo ampliado de 20 a 45 tipos (+25 tipos en 7 grupos, incluidos `Oncenas y trecenas` y `Dominantes alterados`), alias `add2` en `add9`, `omittable` por tipo (5.ª y, en `m11`/`13`, 9.ª) y orden de lecturas actualizado (fundamental en el bajo primero).

**T5. Otros detalles de teoría (Baja) — [RESUELTO en Specs 016, 017 y 020]**

- ~~**Arpegio dominante 9:** su 9.ª está etiquetada como «2» (`1 2 3 5 ♭7`); debería decir `1 3 5 ♭7 9`. Además, tiene 5 notas pero figura en la categoría «Cuatríadas».~~ **[RESUELTO en Spec 016]** (`arp-9` etiquetado `1 3 5 ♭7 9` y categoría «Arpegios de Cuatríadas y novenas»).
- ~~**Cromático descendente:** se escribe con sostenidos (G♯ G F♯…). Lo convencional al bajar es usar bemoles (A♭ G G♭…).~~ **[RESUELTO en Spec 020]** (ortografía direccional en ejercicio 01 y Gimnasio, conservando tónica y naturales).
- ~~**Armadura de la menor melódica:** Do menor melódica se escribe con armadura de Do mayor y un Mi♭ accidental. Las dos opciones son válidas, pero la convención académica es la armadura de Do menor (3♭) con La y Si naturales. Se podría preferir la tonalidad propia en escalas menores.~~ **[RESUELTO en Spec 020]** (`keySignatureForScale` usa la armadura de la menor paralela en `melodic-minor`, manteniendo la regla previa en sus modos).
- ~~**Tensiones opcionales del acompañamiento:** `♯11` en lidio dominante y en lidio `♯2`; `♭9` en frigio (descartado por disonante).~~ **[RESUELTO en Spec 016]** (`7#11` en lidio dominante, `maj7#11` en lidio `♯2` y frigio se mantiene `m7`).
- ~~**Agrupaciones de 5/4 y 6/4:** 5/4 suele marcarse 3+2 o 2+3 («Take Five»). Hoy los compases de negra no admiten agrupación (ver M1).~~ **[RESUELTO en Spec 017]** (agrupaciones configurables para compases simples y compuestos en `meters.ts`).

**T6. Notación (Baja) — [RESUELTO en Spec 020]**

- ~~Falta el «8» debajo de la clave de Sol de la guitarra (`clefOttava`).~~ **[RESUELTO en Spec 020]** (`Ottavia._8vb` con `displayTranspositionPitch = 0` y `<clef-octave-change>-1</clef-octave-change>` en MusicXML).
- ~~La pista de acompañamiento usa clave de Sol para notas que bajan hasta Do2: muchas líneas adicionales. Conviene clave de Fa o un sistema de dos pentagramas.~~ **[RESUELTO en Spec 020]** (sistema de 2 pentagramas `G2` `>= 60` / `F4` `< 60` en el puente alphaTab y exportaciones GP/MusicXML).

**T7. Ejercicios de fábrica: contenido (Baja) — [RESUELTO en Spec 020]**

- ~~**Títulos que prometen de más:** el 12 («Estudio Flamenco / Metal») y el 13 («Estudio Jazz») son una escala ascendente y descendente y una escala por terceras.~~ **[RESUELTO en Spec 020]** (renombrados el 12 y el 13; estudio andaluz real incorporado como ejercicio 26).
- ~~**Nota repetida en el giro:** en las secuencias (05 grupos de 3, 06 terceras, 08 grupos de 4, 13 terceras) la nota más aguda se repite al empezar a bajar (Re5–Re5, Mi4–Mi4). Es habitual en métodos, pero se puede ofrecer el giro sin repetir.~~ **[RESUELTO en Spec 020]** (casilla «Repetir la nota del giro» activada por defecto).
- ~~**II–V–I (15):** el arpegio de G7 arranca en Sol2 después de un Fa3 (salto de 10 semitonos hacia abajo) y usa la 4.ª y la 3.ª al aire. Con conducción de voces (G7 desde el Si o el Re más cercano) sería más musical y más fiel a «la misma zona del mástil».~~ **[RESUELTO en Spec 020]** (conducción de voces en trastes `2–8` sin cuerdas al aire).
- ~~**Poco contenido para bajo:** hay un solo ejercicio de bajo de 16 (ver F4).~~ **[RESUELTO en Spec 020]** (3 ejercicios nuevos de bajo en 18, 19 y 20: total 4 de 26).

---

## 2. Diapasón, posiciones y armonización

### P1. Las posiciones se limitan a la primera parte del mástil (Alta) — [RESUELTO en Spec 015]

`tunings.ts` (`defaultFretCount`: 22 guitarra, 20 bajo de 4, 24 bajos de 5/6; configurable `20/21/22/24`), `scale-fingering.ts` (`listScalePositions`, `migrateLegacyPosition`) y `ScaleGym.tsx`:

- **Cajas (CAGED), 3NPS y 2 Octavas:** recorren todo el mástil ordenadas desde la cejuela y sin duplicados, incluyendo la octava alta cuando entra completa (p. ej. Mi menor pentatónica `12–15`, La jónico 3NPS con traste 10).
- **Nombres CAGED:** el selector muestra `Posición N · trastes a–b · forma de X` en guitarra de 6 cuerdas estándar o estándar transportada, y `Posición N · trastes a–b` en el resto.
- **Preservación y migración:** los 16 ejercicios de fábrica conservan exactamente sus notas (`factory-examples.test.ts`) y la posición guardada sin `neckFrets` se migra a la posición correspondiente. Verificado en `scale-fingering.test.ts` sobre 42 escalas × 12 tónicas × 7 instrumentos.

### P2. Diapasón completo al elegir una escala (Alta, pedido) — [RESUELTO en Spec 015]

Implementado en [`ScaleNeckMap.tsx`](./src/components/tabs/ScaleNeckMap.tsx), [`fretboard-geometry.ts`](./src/components/tabs/fretboard-geometry.ts), [`intervals.ts`](./src/core/music/intervals.ts), [`scale-generator.ts`](./src/core/tabs/scale-generator.ts) y [`ScaleGym.tsx`](./src/components/tabs/ScaleGym.tsx):

- **Vista «Diapasón completo»:** muestra siempre del traste `0` al tope del instrumento (`20 / 21 / 22 / 24`), con todas las notas de la escala coloreadas por función y la posición elegida opaca.
- **Franjas de posición tocables:** cada posición se dibuja como franja contorneada en carriles numerados sin solapamiento (la activa rellena), tocable/clicable para seleccionar la posición directamente, más botones `◀ Posición anterior` / `Posición siguiente ▶` y navegación por teclado `← / →`.
- **Modos de etiqueta y vistas:** conmutador **Grado / Nota / Intervalo**, marcas simples (`3, 5, 7, 9, 15, 17, 19, 21`) y dobles (`12, 24`) con números siempre visibles, **Mástil vertical** opcional (cejuela arriba y cabecera fija de cuerdas) y modo para **Zurdos** compartido con [Spec 012](./docs/specs/012-herramientas-practica-integradas.md).
- **Modo «Recorrido por el mástil» y «Escala diagonal (3NPS)»:** patrón `neck-tour` que conecta todas las posiciones de ida y vuelta sin repetir el tramo compartido y opción `diagonal3nps` en una sola pasada de graves a agudos cambiando en cada cuerda, válidos en `PPQ = 960` y resaltados sobre el diapasón.

### P3. Acorde de cada grado de la escala (Media, pedido) — [RESUELTO en Spec 016]

Implementado en [`src/core/music/harmony.ts`](./src/core/music/harmony.ts), [`ScaleGym.tsx`](./src/components/tabs/ScaleGym.tsx), [`reference-tone.ts`](./src/audio/reference-tone.ts) y [`routes.ts`](./src/navigation/routes.ts):

- **Escalas de 7 notas (19 escalas × 12 tónicas):** tabla «Acordes de la escala» con grado romano, tríada o cuatríada (conmutables) y función tonal (`T / S / D` en los 7 modos diatónicos), construida con la ortografía de `spellScale` (p. ej. Do locrio → `E♭m7`, Do alterada → `D♭m(maj7)`).
- **Pentatónicas, blues y hexatónicas:** panel «Acordes compatibles» con acordes cuyos tonos están contenidos en la escala (p. ej. La menor pentatónica: `Am`, `Am7`, `C`, `C6`, `Asus4`, `Dsus2`, `Em7`, `G6`, con `—` en funciones no compatibles).
- **Simétricas (disminuidas T–S y S–T):** acorde sobre sus 4 centros simétricos. Arpegios: sin sección de armonía.
- **Escucha y enlace al diccionario:** cada acorde se rasguea con `ReferenceToneEngine.playChord()` respetando `AudioArbitrator`, y «Ver en el diccionario» navega a `#/acordes/diccionario?raiz=&tipo=&afinacion=`.
- **Escalas relativas («Mismas notas que…»):** enlaces tocables a los modos que comparten el mismo conjunto de notas (cerrado por defecto en móvil y abierto en escritorio). Verificado en `harmony.test.ts` y `ScaleGym.test.tsx`.

---

## 3. Metrónomo

### M1. Metrónomo configurable en vez de compases fijos (Media, pedido) — [RESUELTO en Spec 017]

`meters.ts`, `MetronomeContext.tsx`, `MetronomeSection.tsx`, `BeatLedGrid.tsx`: compás configurable (`1–32` sobre `2, 4, 8, 16`), 11 accesos rápidos (`2/4..12/8`), deducción automática de figura (`𝅗𝅥 / ♩ / ♩. / ♪ / ♪. / 𝅘𝅥𝅯` + opción `countSmallUnit`), agrupaciones automáticas en `{2, 3}` y `{2, 3, 4}` más entrada propia (`3+3+2+3`), LEDs-botón con rotación **fuerte / normal / silencio** + nivel `group` en dos filas desde `> 8` pulsos, subdivisiones en simples hasta seisillos y migración sin pérdida de los 9 compases v1 verificada en `meters.test.ts` (incluida deriva en `7/4` y `11/8`).

### M2. Otras mejoras del metrónomo (Media/Baja) — [RESUELTO en Spec 017]

- **Tap tempo** en `meters.ts` (`recordTap`: últimos 4 intervalos, reinicio tras `2 s`, botón y tecla `T`).
- **Volumen (`0–100 %`) y 4 sonidos sintetizados** (`Clásico`, `Madera` con buffer preasignado, `Cencerro` y `Pitido`) en `metronome-engine.ts`.
- **Subida progresiva de tempo** (`trainer`) y **compases mudos** (`gap` manteniendo eventos visuales) en `MetronomeTimeline` y `MetronomePracticeTools.tsx`.
- **Carrera al iniciar corregida:** máquina de estados `'idle' | 'starting' | 'running'` + `startPromise` compartido en `metronome-engine.ts` y `runningRef` en `MetronomeContext.tsx` (verificado en `metronome-engine.test.ts` y doble toque en Chromium con `1` solo `AudioContext`).

---

## 4. Técnico

**X1. Exportador MIDI con pérdidas (Media) — [RESUELTO en Spec 021]**
`practice-state.ts` (`playbackOrder`, tope 8 pasadas) y `exporters/midi-exporter.ts`:

- ~~Las notas ligadas (`tieDestination`) se vuelven a atacar en vez de prolongarse.~~ Prolonga el *note-off* de la nota de origen (`pendingTies`).
- ~~No aplica el *swing* (`tripletFeel`), así que los ejercicios 13 y 15 se exportan rectos.~~ Pares 2:1 / puntillo / *scottish* equivalente a `alphaTab` dejando intactos los tresillos reales.
- ~~No desarrolla repeticiones ni casillas: una canción con «×2» suena una sola vez.~~ Recorre `playbackOrder` con repeticiones, casillas 1.ª/2.ª y D.C./D.S. al Fine/Coda.
- ~~Los bends de más de un tono se recortan (no fija el rango de *pitch bend*).~~ Emite RPN 0 en `±12` semitonos y escala los bends a ese rango.
- ~~La velocidad es fija por pista: ignora dinámicas, acentos y notas fantasma.~~ Calcula por nota dinámica (`ppp=30`..`fff=120`), acento (`+15`), fantasma (`−40`) y muerta (`25`, `1/32`).
- ~~No escribe el volumen ni el paneo de la pista (CC7 y CC10).~~ Emite CC7 y CC10 en `tick 0`.

**X2. Exportador MusicXML con pérdidas (Media) — [RESUELTO en Spec 021]**
`exporters/musicxml-exporter.ts`: elevado a MusicXML `4.0` con `<attributes>` en cada cambio de armadura o compás, `<direction><sound tempo>`, `<tie>`/`<tied>`, `<barline><repeat>`/`<ending>`, `<tuplet>`, técnicas (`<hammer-on>`, `<pull-off>`, `<slide>`, `<bend>` + `<release>`, `<palm-mute>` + `<play>`, `<harmonic>`, `<staccato>`, `<accent>`, `<fingering>`), `<dynamics>`, `<harmony>`, `<lyric>` y `<sound><swing>`, verificado *round-trip* con `alphaTab`.

**X3. Micrófono desconectado (Baja) — [RESUELTO en Spec 021; resta prueba manual Android]**
`tuner-engine.ts`: escucha `ended` en las pistas de `MediaStream` y `statechange` (`suspended`/`interrupted`/`closed`) en `AudioContext`; con app visible intenta un `resume()` y si falla o la pista terminó, detiene el motor, quita los listeners, libera recursos y emite `MIC_LOST_MESSAGE` vía `onError`. Verificado con motor simulado en `tuner-engine.test.ts`; falta la prueba manual en dispositivo Android.

**X4. Pendientes de la auditoría anterior [RESUELTO en Specs 022 y 023; queda alphaTab ×3 para Spec 025]**

- ~~`ScoreEditor.tsx` (1546 líneas), `alphatab-bridge.ts` (~1360), `tabs-db.ts` (1223) y `TabsLibrary.tsx` (944) siguen sin dividir.~~ **[RESUELTO en Spec 022]** (divididos con reexportaciones intactas por debajo de 600 líneas: `ScoreEditor.tsx` en 527 + `editor/*` y `core/tabs/editor-shortcuts.ts`; `alphatab-bridge.ts` en 10 + `bridge/*`; `tabs-db.ts` en 258 + `storage/{kv-backend,library,setlists,backup,catalogs,revisions}.ts`; `TabsLibrary.tsx` en 428 + `library/*`; verificado en CI por `src/file-size.test.ts` con topes explícitos *ratchet* para las 11 excepciones preexistentes fuera de §2.1).
- ~~`history.ts` (deshacer/rehacer del editor) no tiene tests propios.~~ **[RESUELTO en Spec 022]** (`history.test.ts` cubre límite de 150 pasos, reinicio de *redo*, batch vacío e ida/vuelta profunda; `100 %` de cobertura).
- ~~oxlint tiene desactivados 12 avisos de estilo del React Compiler (9 `set-state-in-effect` y 3 `refs`).~~ **[RESUELTO en Spec 022]** (`react/set-state-in-effect` y `react/refs` activadas como `error`; `0 warnings and 0 errors` en `201` archivos sin excepciones nuevas).
- alphaTab se empaqueta 3 veces (~4 MB). Ya no entra en el precache, pero se descarga al abrir Tablaturas.
- ~~`npm audit`: 4 vulnerabilidades moderadas en `minimatch`, que el plugin de PWA usa solo al compilar. La corrección automática obliga a bajar el plugin a una versión vieja; hay que esperar una actualización.~~ **[RESUELTO en Spec 023]** (política formalizada en `GEMINI.md` §4.4, `npm audit --omit=dev --audit-level=moderate` activo en `.github/workflows/tests.yml` con `0` vulnerabilidades en producción y avisos solo de compilación documentados en `ROADMAP.md`).

---

## 5. Funcionalidades y contenido

**F1. Afinaciones personalizadas (Media) — [RESUELTO en Spec 019].** Editor [`TuningEditor.tsx`](./src/components/TuningEditor.tsx) conectado desde [`TuningPicker.tsx`](./src/components/TuningPicker.tsx) con núcleo puro [`custom-tunings.ts`](./src/core/music/custom-tunings.ts) y hook único [`useCustomTunings.ts`](./src/shell/useCustomTunings.ts): creación, edición y borrado con confirmación, «Partir de…», las 17 grafías, octavas `0–5`, `−1 st`/`+1 st`, frecuencia con `A4`, validación por instrumento (`F♯0–E5` guitarra / `F♯0–C4` bajo), avisos no bloqueantes si queda reentrante o ya existe en el catálogo, disponibilidad inmediata en afinador, diccionario, identificador, gimnasio, inspector y estudio, e inclusión sin duplicados en el backup completo (`tabs-db.ts`, verificado con Open C6 `C2 A2 C3 G3 C4 E4`).

**F2. Diccionario de acordes (Media) — [RESUELTO en Spec 018]:**

- ~~Inversiones y acordes con bajo (C/E, G/B, D/F♯).~~ Selector **Bajo** (`Fundamental`, `3.ª`, `5.ª`, `7.ª` y `Otra nota…`), `options.bass` en `voicings.ts` y parámetro `?bajo=` enlazado desde el identificador.
- ~~Filtro por zona del mástil.~~ Chips **Todas · Abiertas · Trastes 1–5 · 5–9 · 9–12 · 12 y más** (`VoicingZone`).
- ~~Formas «movibles» marcadas (forma de Mi, forma de La).~~ `movableShapeName` (CAGED de Do, La, Sol, Mi y Re sin cuerdas al aire en guitarra 6 estándar).
- ~~Botón para escuchar el acorde.~~ Rasgueo `▶ Escuchar` con `ReferenceToneEngine` respetando `AudioArbitrator` (tanto en Diccionario como en Identificar).

**F3. Gimnasio (Media) — [RESUELTO en Specs 015 y 016]:**

- ~~P1, P2 y P3.~~ **P1, P2** en [Spec 015](./docs/specs/015-diapason-completo-y-posiciones.md) y **P3** en [Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md).
- ~~Mostrar el nombre CAGED de cada caja.~~ Implementado en [Spec 015](./docs/specs/015-diapason-completo-y-posiciones.md).
- ~~Progresiones de acompañamiento por modo en vez de un solo acorde pedal: dórico i–IV, mixolidio I–♭VII, frigio i–♭II, lidio I–II.~~ Selector **Sin acorde / Acorde pedal / Progresión del modo** en `scale-generator.ts` y `ScaleGym.tsx` ([Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md)).
- ~~Modos relativos~~ («Mismas notas que…» navegables en [Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md)) y etiquetas **Grado / Nota / Intervalo** en el diapasón ([Spec 015](./docs/specs/015-diapason-completo-y-posiciones.md); nuevos estudios de fábrica en [Spec 020](./docs/specs/020-contenido-de-fabrica-y-notacion.md)).

**F4. Más ejercicios de fábrica (Media) — [RESUELTO en Spec 020]:**

- ~~**Bajo:** líneas de tónica-quinta, walking bass sobre II–V–I, octavas.~~ Ejercicios 18 (*shuffle blues* 12 compases), 19 (tónica-quinta-octava `I–V–vi–IV`) y 20 (*walking bass* con aproximaciones cromáticas marcadas).
- ~~**Ritmo:** rasgueos y palm mute en corcheas y semicorcheas, un shuffle de blues de 12 compases (que hoy no existe, aunque está la escala de blues).~~ Ejercicios 17 (blues *shuffle boogie* 12 compases), 21 (rasgueo pop `I–V–vi–IV`) y 22 (galope Drop D *palm mute*).
- ~~**7 cuerdas / Drop:** riffs en Drop D o 7 cuerdas.~~ Ejercicios 22 (Drop D) y 23 (guitarra 7 cuerdas en Si estándar).
- ~~**Arpegios:** arpegios CAGED de un acorde a lo largo del mástil.~~ Ejercicio 24 (tríada de Do en las 5 formas CAGED) y ejercicio 25 (recorrido pentatónico en La).
- ~~**Progresiones:** I–IV–V, I–V–vi–IV.~~ Cubierto en los ejercicios 17, 18, 19, 21 y 26 (cadencia andaluza `Am–G–F–E`).

**F5. Catálogo de ejemplo (Baja) — [RESUELTO en Spec 020].** Botón **«Agregar catálogo de ejemplo»** en `CatalogsManager.tsx` usando `buildExampleCatalogPackage` (`CatalogManifestV1`, *Ejemplos Endurend*, 26 temas generados 100 % en memoria sin red).

**F6. Afinador (Baja) — [RESUELTO en Specs 019 y 026]:**

- ~~Guardar las afinaciones usadas recientemente.~~ **[RESUELTO en Spec 019]** (`afinador_recent_tunings`, últimas 3 por instrumento — catálogo o propias — mostradas arriba en `TuningPicker.tsx`).
- ~~Avisar cuando el navegador no respeta los filtros de voz pedidos (`track.getSettings()`).~~ **[RESUELTO en Spec 026]** (`inspectAudioDiagnostics` en `tuner-engine.ts`, aviso no bloqueante `.voice-filter-warning` y panel `AudioDiagnosticsPanel.tsx` en escritorio).
- ~~Un modo «octavación», ya anotado en el ROADMAP.~~ **[RESUELTO en Spec 026]** (Modo **Octavación** en `intonation.ts`, `useIntonationSession.ts` e `IntonationPanel.tsx`, más **Curva de afinación (`4 s`)** en `StabilityGraph.tsx`; resta prueba manual con guitarra real).

---

## 6. Pedido posterior: identificador de acordes

**I1. Mástil del identificador (Media, pedido) — [RESUELTO en Spec 018]**

Implementado en [`Fretboard.tsx`](./src/components/chords/Fretboard.tsx), [`fretboard-geometry.ts`](./src/components/tabs/fretboard-geometry.ts), [`ChordIdentifier.tsx`](./src/components/chords/ChordIdentifier.tsx) y `index.css`:

- Mástil horizontal con la **cuerda más grave arriba** (`low-top`), reutilizando `fretboard-geometry.ts`, número y nombre en español de cada cuerda siempre visibles, marcas hasta el traste 24, opción **«Ver mástil completo»**, **modo para zurdos** y navegación accesible con flechas del teclado.
- Columna fija junto a la cejuela con botón de estado `○` / `×` / traste por cuerda (`>= 44 px`), ayuda única guardada en `afinador_chords_identify_hint` y eliminación de la vieja fila `0`. Verificado en `ChordIdentifier.test.tsx` y en Chromium (`412×915` y `1440×900`, guitarras 6/7/8, bajo 4 y zurdos).

---

## 7. Revisión técnica complementaria

Hallazgos de una segunda pasada por el código, después de escribir las specs 015–021.

**Q1. La biblioteca puede borrarse sin aviso (Alta antes de publicar; hoy no hay datos de usuarios en riesgo) — [RESUELTO en Spec 023].**

- Implementado en [`storage-persistence.ts`](./src/storage/storage-persistence.ts), [`kv-backend.ts`](./src/storage/kv-backend.ts), [`StorageStatusBar.tsx`](./src/components/tabs/library/StorageStatusBar.tsx) y [`CatalogsManager.tsx`](./src/components/tabs/CatalogsManager.tsx): pedido automático de `navigator.storage.persist()` en el primer guardado propio (una vez por sesión si se rechaza; informativo en APK nativo), estado y cuota en Biblioteca → Backup, recordatorio descartable por 30 días desde `10` partituras propias, captura atómica de `QuotaExceededError` con el título y preaviso antes de descargar catálogos `> 80 %` del espacio disponible (resta prueba manual en Chrome instalada/no instalada y APK).

**Q2. Sin tests en la interfaz (Media) — [RESUELTO en Spec 022].**

- Cubiertos `history.ts` (`100 %`), los módulos de `src/audio/` (`tab-audio-engine`, `sync-audio-player` + `wsola.worklet`, `reference-tone`, `alphatab-runtime`, alcanzando **`87,78 %`** en `src/audio/`), `src/storage/` (**`73,12 %`**), núcleo (`src/core/`, **`91,43 %`** incluyendo `editor-shortcuts.ts`) e interfaz/secciones (`TunerSection`, `MetronomeSection`, `ChordDictionary`, `ChordIdentifier`, `TabsLibrary`, `ChordProView`, `TabsSection`, `AppShell`, alcanzando **`40,63 %`** en `src/components/` + `src/sections/`).
- Agregado `@vitest/coverage-v8` (`5.1.1`) con `npm run coverage` y umbrales mínimos (`90 / 70 / 50 / 40 %`) en `vite.config.ts`, `.github/workflows/tests.yml` y `GEMINI.md` §5, más el test `src/file-size.test.ts` (`72` archivos activos / `303` tests pasando + `2` benchmarks omitidos; cobertura global `73,17 %`).
- Ver [Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md).

**Q3. La actualización automática puede cortar una edición (Media) — [RESUELTO en Spec 023].**

- Implementado con `registerType: 'prompt'` en [`vite.config.ts`](./vite.config.ts), coordinador [`activity.ts`](./src/shell/activity.ts) (`audio` + `unsaved`, `whenIdle`, `flushPendingWork`), [`pwa-updates.ts`](./src/shell/pwa-updates.ts), banner [`PwaUpdateBanner.tsx`](./src/components/PwaUpdateBanner.tsx) con botón «Actualizar ahora», volcado inmediato del editor al ocultar la página o recargar ([`useEditorAutosave.ts`](./src/components/tabs/editor/useEditorAutosave.ts)) y migraciones versionadas en [`migrations.ts`](./src/storage/migrations.ts) con respaldo previo `backup_pre_vN` limpiado tras 3 arranques exitosos (verificado en `tabs-db.test.ts`, `activity.test.ts`, `ScoreEditor.test.tsx` y Chromium).

**Q4. Accesibilidad sin criterio verificado (Media) — [RESUELTO en Spec 024].**

- Contraste WCAG 2.2 AA (`>= 4,5:1` texto y `>= 3,0:1` bordes/gráficos) verificado automáticamente en `src/a11y-contrast.test.ts`; diagramas distinguidos por forma además de color (`FretboardNoteDot`, `ChordDiagram`) con descripciones puras (`src/core/music/a11y-descriptions.ts`).
- `prefers-reduced-motion: reduce` aplicado en CSS, `TunerGauge.tsx` (aguja instantánea y estroboscopio estático) y `PracticePlayer.tsx` (`ScrollMode.OffScreen`); región `aria-live` del afinador limitada `<= 1/s`, «Avisos sonoros de afinado» optativos (desactivados por defecto), botón «Atajos de teclado» en todas las secciones, diálogos con trampa de foco y áreas móviles `>= 44×44 px` verificadas en `412×915` y `1440×900` (resta prueba manual con TalkBack y NVDA/Orca en [Spec 024](./docs/specs/024-accesibilidad.md) §5).

**Q5. Android sin verificar en un dispositivo (Media — Spec 025 `En progreso`: parte de código lista).**

- **Implementado en Spec 025 (parte de código):**
  - Se quitó `FLAG_KEEP_SCREEN_ON` global de `MainActivity.java` y se agregó `KeepScreenOnPlugin.java` como respaldo nativo desde `wake-lock.ts` y `tab-audio-engine.ts` para mantener la pantalla encendida solo con audio activo.
  - Se crearon los *flavors* `full` y `offline` en `android/app/build.gradle` y manifiestos (`offline` quita `android.permission.INTERNET`), `VITE_OFFLINE_ONLY=1` con exclusión real del `fetch` de catálogos (verificado en `src/offline-bundle.test.ts`) y compilación dual en `.github/workflows/build-apk.yml` con chequeo `aapt`.
  - Se agregaron `scripts/capturas.mjs`, los metadatos completos de Fastlane en `es-AR` y `en-US`, y el protocolo reproducible de 8 pruebas + tabla vacía en `docs/verificacion-android.md`.
- **Pendiente a cargo del usuario:** ejecutar las 8 pruebas reales en teléfono (incluidos costo `p95` del worklet, botón «Atrás» sin/con `@capacitor/app` y metrónomo en segundo plano), generar `release.jks` y cargar los 4 *Secrets* en GitHub, crear/subir el tag `v0.1.0` y abrir la solicitud en `fdroiddata`. Ver [Spec 025](./docs/specs/025-android-y-publicacion.md).

**Q6. Atajo `F` sin implementar (Baja) — [RESUELTO en Spec 024].**

- Agregado `'toggle-fretboard'` para `f`/`F` en `src/core/tabs/practice-shortcuts.ts`, conectado en `PracticePlayer.tsx` (`usePracticeShortcuts.ts`) y documentado en el diálogo «Atajos de teclado». Ver [Spec 024](./docs/specs/024-accesibilidad.md).

---

## Specs escritas

Cada punto quedó en una spec, **aprobadas el 28/11/2026** con las decisiones propuestas. En la 016 el catálogo se amplió a pedido: 25 tipos de acorde nuevos en lugar de 11 (GEMINI §1.2):

| Spec | Cubre |
|---|---|
| [015 — Diapasón completo y posiciones](./docs/specs/015-diapason-completo-y-posiciones.md) | P1, P2, T2 |
| [016 — Armonía de las escalas y acordes ampliados](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md) | T1, T4, T5 (acompañamientos, arpegio de 9.ª), P3, F3 |
| [017 — Metrónomo configurable](./docs/specs/017-metronomo-configurable.md) | M1, M2, T5 (agrupaciones de 5/4 y 6/4) |
| [018 — Acordes: mástil horizontal, orden e inversiones](./docs/specs/018-acordes-mastil-horizontal-inversiones-y-orden.md) | I1, T3, F2 |
| [019 — Afinaciones personalizadas](./docs/specs/019-afinaciones-personalizadas.md) | F1, F6 (recientes) |
| [020 — Contenido de fábrica y notación](./docs/specs/020-contenido-de-fabrica-y-notacion.md) | T5 (cromática, menor melódica), T6, T7, F4, F5 |
| [021 — Exportadores fieles y micrófono](./docs/specs/021-exportadores-fieles-y-microfono.md) | X1, X2, X3 |
| [022 — Calidad del código y tests](./docs/specs/022-calidad-de-codigo-y-tests.md) | X4 (componentes grandes, `history.ts`, avisos de oxlint), Q2 |
| [023 — Datos seguros y actualizaciones](./docs/specs/023-datos-seguros-y-actualizaciones.md) | Q1, Q3, X4 (política para `npm audit`) |
| [024 — Accesibilidad](./docs/specs/024-accesibilidad.md) | Q4, Q6 |
| [025 — Android y publicación](./docs/specs/025-android-y-publicacion.md) | Q5 |
| [026 — Afinador: octavación y diagnóstico](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md) | F6 (aviso de filtros de voz y modo octavación) |

Sin spec propia queda solo el empaquetado triple de alphaTab (X4). Depende de cómo alphaTab separa sus entradas, y se va a medir durante el [Spec 025](./docs/specs/025-android-y-publicacion.md) (costo real en el teléfono) antes de decidir si vale la pena.

## Orden sugerido

1. **Spec 016, parte de los acompañamientos (T1), y Spec 015:** corrigen errores musicales concretos (acompañamientos que chocan, 3NPS que cae en cajas) y cumplen los pedidos del mástil completo y las posiciones.
2. **Spec 016 completo:** acordes de cada grado y catálogo ampliado.
3. **Spec 017:** metrónomo configurable.
4. **Spec 018:** identificador horizontal y diccionario.
5. **Specs 020, 019 y 021**, según prioridad.
6. **Specs 022, 024 y 026:** calidad, accesibilidad y afinador.
7. **Specs 023 y 025, antes de publicar `v0.1.0`:** hoy no hay datos de usuarios que proteger (confirmado el 28/11/2026). La 023 tiene que estar lista antes de que haya gente guardando partituras en la versión publicada.
