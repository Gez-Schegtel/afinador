# Roadmap — Endurend Musical Gadgets

Registro cronológico de lo construido hasta el momento y próximos hitos planificados para el proyecto. Para proponer o detallar nuevas funcionalidades, revisá [`docs/specs/README.md`](./docs/specs/README.md).

---

## ✅ Hitos Completados

### Fase 1 — Base PWA, Motor DSP 64-bit y Calibración `A4`
- Inicialización del proyecto con **Vite + React 19 + TypeScript + Vitest** y soporte **PWA offline** (`vite-plugin-pwa`).
- Implementación del motor DSP puro (`src/core/dsp/`) con **FFT Radix-2 (`FFT64`)** + **McLeod Pitch Method (`MPMDetector`)** sobre ventana de `8192` muestras ejecutado en hilo dedicado `AudioWorklet`.
- Captura de micrófono en audio crudo (`echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`) leyendo `AudioContext.sampleRate` dinámicamente (`44.1 / 48 kHz`) y bloqueo de pantalla activa (**Screen Wake Lock**).
- Calibración dinámica **`A4 = 415.0–466.0 Hz`** (incluyendo `430`, `432`, `440`, `442`, `444 Hz`, pasos de `0.1 / 0.5 / 1 Hz` y guardado persistente en `localStorage`).
- Publicación como Software Libre bajo licencia **GNU GPL v3 (`GPL-3.0-or-later`)**.

### Fase 2 — Visor Cromático Estilo Pedal y Despliegue Continuo
- Interfaz móvil estilo pedal cromático universal (`27.5–2000 Hz`, cubriendo guitarra y bajo de 4, 5 y 6 cuerdas sin configuración previa) con visor estroboscópico superior, arco de 41 LEDs a 60 FPS e indicador dedicado `♯`.
- Despliegue automático de la PWA en **GitHub Pages** (`https://gez-schegtel.github.io/afinador/`) vía [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml).
- Proyecto nativo Android con **Capacitor** (`android/`, permiso `RECORD_AUDIO`, pantalla siempre encendida y sin dependencias propietarias de Google para compatibilidad con **F-Droid**) y pipeline CI/CD [`.github/workflows/build-apk.yml`](./.github/workflows/build-apk.yml) actualizado a **Node.js 24** para generar `.apk` y `.sha256` en Actions y Releases.

### Fase 3 — Estabilización Acústica Real
- Pre-filtrado pasa-banda **Butterworth de 2º orden (`24–1800 Hz`)** dentro del `AudioWorklet` para rechazar golpes sub-audibles y ruido de ambiente agudo.
- Reemplazo del refinamiento de fase por **interpolación espectral QIFFT de log-magnitud con ventana Blackman–Harris de 4 términos** (`< 0.03 cents` medidos por la suite), inmune a rebotes y ecos de sala.
- Estabilizador **`PitchSmoother`** con supresión de ataque de púa (*attack blanking*), **media recortada intercuartil de 12 cuadros (`~255 ms`)** y EMA de doble velocidad (`0.085` en reposo / `0.30` al girar clavija).
- Histéresis tipo pedal (*Schmitt trigger*): bloqueo **`✓ AFINADO`** en `±2.5 cents` con retención hasta `±4.0 cents` y frontera entre semitonos a `±56 cents`.

### Fase 4 — Modo Manual de Largo Alcance, Consola Desktop y Specs (`Spec 001`)
- Selector **Automático / Manual** con menú **«Nota objetivo»** por **Nota + Octava** (`A0–B5`) y accesos rápidos de 1 clic para Guitarra y Bajo ([`docs/specs/001-modo-manual-y-consola-desktop.md`](./docs/specs/001-modo-manual-y-consola-desktop.md)).
- Ventana DSP asimétrica en modo Manual (**`-11.5` a `+5` semitonos**, `clarityThreshold: 0.92`) para detectar cuerdas muy flojas sin saltos al 2º armónico, acompañada de sensibilidad mejorada en Automático (`minRms: 0.0035`, `minClarity: 0.72`).
- Escala visual auto-rango en el medidor (**`±6 semitonos ↔ ±50 cents`**) con aviso en semitonos cuando estás lejos del tono.
- Consola horizontal en **2 columnas** para pantallas de escritorio (`>= 900px`) con atajo de teclado **`Espacio`**, preservando intacta la vista móvil.
- Workflow de CI [`.github/workflows/tests.yml`](./.github/workflows/tests.yml) (chequeo de tipos + Vitest en cada `push`/PR) e insignias de estado en el `README.md`.
- Adopción formal de flujo por especificaciones (`docs/specs/`) y reglas de desarrollo para agentes (`GEMINI.md` / `CLAUDE.md`).

### Fase 5 — Catálogo de Afinaciones (`Spec 002`)
- Catálogo de **34 afinaciones** para **guitarra de 6, 7 y 8 cuerdas** y **bajo de 4, 5 y 6 cuerdas** (estándar, bajadas, *Drop*, abiertas, DADGAD, BEAD, EADGC), con selector **Instrumento + Afinación**, un botón por cuerda y avisos de tensión ([`docs/specs/002-afinaciones.md`](./docs/specs/002-afinaciones.md)).
- Nuevo modelo de notas con **ortografía enarmónica** (`src/core/music/spelling.ts`): el visor muestra `E♭2` en las afinaciones bajadas (indicador `♭`). Es la base de los specs de acordes.
- Persistencia del modo Automático/Manual, del instrumento y de la afinación (al crearse, el motor recibe la configuración Manual vigente).

### Fase 6 — Navegación por Secciones (`Spec 006`)
- Barra **Afinador · Acordes · Metrónomo** con rutas por *hash* (compatibles con GitHub Pages y Capacitor, y con el botón «Atrás») y carga diferida de las secciones nuevas ([`docs/specs/006-navegacion-por-secciones.md`](./docs/specs/006-navegacion-por-secciones.md)).
- Motor de audio con estados explícitos (`idle → starting → running → stopping`): un doble toque ya no crea dos motores, una falla al arrancar libera micrófono y `AudioContext`, y salir del Afinador siempre apaga el micrófono. Corrige también una carrera del *Wake Lock*.
- Atajo `Espacio` contextual por sección; tras un clic de mouse, el botón pierde el foco y el atajo ya no repite su acción.

### Fase 7 — Metrónomo (`Spec 004`)
- Compases simples, compuestos e irregulares con la figura de pulso correcta en cada caso (`♩`, `♩.`, `♪`), agrupaciones de amalgama, acento opcional y subdivisión ([`docs/specs/004-metrónomo.md`](./docs/specs/004-metrónomo.md)).
- Programación con *look-ahead* sobre el reloj de audio, temporizador en *Web Worker* y línea de tiempo sin deriva (`src/core/rhythm/meters.ts`, verificada con 1000 clics exactos).
- Exclusión mutua con el micrófono del afinador.

### Fase 8 — Diccionario de Acordes (`Spec 003`)
- Motor de intervalos y acordes con ortografía correcta (`src/core/music/intervals.ts`, `chords.ts`): 17 raíces × 20 tipos, 46 combinaciones con dobles alteraciones verificadas ([`docs/specs/003-acordes.md`](./docs/specs/003-acordes.md)).
- Generador de digitaciones (`voicings.ts`) validado en las 340 combinaciones y contra 23 formas de referencia; diagramas SVG accesibles.

### Fase 9 — Identificador de Acordes (`Spec 005`)
- Mástil interactivo para todos los instrumentos y afinaciones del catálogo; motor `chord-identify.ts` que lista todas las lecturas válidas (inversiones, quinta omitida y acordes simétricos) con ortografía de mínimas alteraciones ([`docs/specs/005-identificador-de-acordes.md`](./docs/specs/005-identificador-de-acordes.md)).

### Fase 10 — Identidad Visual *Endurend Musical Gadgets* (`Spec 007`)
- Nuevo nombre visible (*Endurend*, sin cambiar identificadores técnicos), logo en el encabezado, gabinete ocre con sol psicodélico, placas y visor violeta y *footswitch* metálico con LED tipo joya ([`docs/specs/007-identidad-visual-endurend.md`](./docs/specs/007-identidad-visual-endurend.md)).
- Íconos PNG de la PWA (192, 512 y *maskable*), íconos y splash de Android regenerados con la marca (reemplazan el logo por defecto de Capacitor) y paleta en variables CSS con contraste ≥ 4.5:1.

### Fase 11 — Motor Base de Tablaturas, Modelo Canónico y Favicon RGBA (`Spec 008`)
- Corrección de favicon (`32×32` y `64×64`) e íconos estándar/Android en `RGBA` real (`colorType 6`) sin halo ni esquinas negras (`src/icons.test.ts`).
- Modelo canónico puro `ScoreDocument` (`src/core/tabs/model.ts`) con aritmética exacta `PPQ = 960` + racionales irreducibles (`rhythm.ts`), puente bidireccional `alphatab-bridge.ts` y soporte de `.gp`/`.musicxml`/`.mxl`/`.mid`/`.alphatex` ([`docs/specs/008-motor-tablaturas-y-modelo-canonico.md`](./docs/specs/008-motor-tablaturas-y-modelo-canonico.md)).
- Empaquetado local *offline* de `@coderline/alphatab` (`MPL-2.0`), fuente `Bravura` (`OFL-1.1`), `sonivox.sf2` (`Apache-2.0`) y `fflate` (`MIT`) sin `SharedArrayBuffer` ni CDNs, con trabajadores IIFE dedicados cargados bajo demanda (`#/tablaturas/*`).
- Coordinador `AudioArbitrator` (`src/shell/audio-arbitrator.ts`) asegurando exclusión mutua entre micrófono crudo, metrónomo, reproductor de tablaturas y tonos guía.

### Fase 12 — Biblioteca BYOT, Modo Práctica y Gimnasio de Escalas (`Specs 009 y 010`)
- Biblioteca local `IndexedDB` (`src/storage/tabs-db.ts`) con carga automática de **16 ejemplos curados de fábrica**, importación individual/lotes/`.zip`, detección de duplicados SHA-256, favoritos, setlists portables `.zip`, historial reciente y backup total ([`docs/specs/009-reproductor-practica-y-biblioteca-byot.md`](./docs/specs/009-reproductor-practica-y-biblioteca-byot.md)).
- Reproductor Práctica en 3 zonas (`PracticePlayer.tsx`) con cambio de pista sin cortar audio, bucle A–B + bucles guardados, *Speed Trainer* (`15%–150%`), *count-in*, metrónomo, transposición `-12..+12 st`, mezclador multipista, carga de `.sf2` propio y *Screen Wake Lock*.
- Catálogo teórico de 42 escalas/modos/arpegios (`src/core/music/scales.ts`), 5 sistemas de digitación (`3nps`, `caged`, 2 octavas, 1 cuerda y *sweep picking*), generación rítmica exacta `PPQ = 960` con batería/drone modal y consola interactiva `ScaleGym` ([`docs/specs/010-generador-escalas-modos-arpegios.md`](./docs/specs/010-generador-escalas-modos-arpegios.md)).

### Fase 13 — Catálogos Externos Enchufables y Filtros Persistentes (`Spec 011`)
- Validador estricto `CatalogManifestV1` (`src/core/tabs/catalog-manifest.ts`) contra XSS y rutas/esquemas inseguros, importador/exportador portátil `.zip` (`catalog-export.ts`) y gestión manual HTTPS/`offline` sin conexiones automáticas ([`docs/specs/011-catalogos-externos-json.md`](./docs/specs/011-catalogos-externos-json.md)).
- Selector rápido persistente de instrumento con selección automática de pista y filtros secundarios combinados (`library-filters.ts`, `TabsLibrary.tsx`, `CatalogsManager.tsx`).

### Fase 14 — Herramientas de Práctica Integradas y Tonos de Referencia (`Spec 012`)
- Diapasón interactivo en tiempo real (`LiveFretboard.tsx`) con colores por grado modal y teclado virtual (`VirtualKeyboard.tsx`) sincronizados al cursor de audio ([`docs/specs/012-herramientas-practica-integradas.md`](./docs/specs/012-herramientas-practica-integradas.md)).
- Parser/visor `ChordPro` (`chordpro.ts`, `ChordProView.tsx`) con diagramas `< 1 / N >` reutilizando Spec 003 y cálculo de cejilla `Capo 0–12` (`capo.ts`), más hoja de impresión vectorial (`@media print`).
- Puente de **Afinador Guiado por Pista** (`guided-tuning.ts`) conectado al motor `MPMDetector + QIFFT` real sin sobrescribir preferencias de Spec 002, y síntesis Web Audio de **Tonos de Referencia Audibles** (`reference-tone.ts`) arbitrada contra el micrófono.

### Fase 15 — Modo Edición Estilo Guitar Pro (`Spec 013`)
- Arquitectura estricta sobre **Command Bus** reversible (`commands.ts`, `history.ts`) con `Undo/Redo`, `BatchCommand` y protección *copy-on-write* al editar orígenes de fábrica o catálogos ([`docs/specs/013-editor-tablaturas-nucleo.md`](./docs/specs/013-editor-tablaturas-nucleo.md)).
- Cursor en capa propia (`ScoreEditor.tsx`) desacoplado del Worker de render, buffer numérico `400 ms` (`fret-input-buffer.ts`), semáforo rítmico + completado exacto de silencios en `PPQ = 960` (`rest-completion.ts`, `RhythmTrafficLight.tsx`), desplazamiento entre cuerdas conservando MIDI (`Alt+↑/↓`, `string-shift.ts`), inspector multipista (`TrackInspector.tsx`), feedback sonoro y entrada opcional Web MIDI.

### Fase 16 — Edición Avanzada, Exportadores Universales, Beat-Mapper y Revisiones A/B (`Spec 014`)
- Editor vectorial de curvas *Bend/Whammy* (`bend-curve.ts`, `BendEditorModal.tsx`) con presets (`1/2`, `Full`, `Release`, `Pre-bend`, `Hold`), polifonía real `Voz 1 / Voz 2` (`Ctrl/Cmd+1/2`), paleta GM de batería (`DrumPalette.tsx`) y editor dividido de `ChordPro` ([`docs/specs/014-edicion-avanzada-exportacion-y-beat-mapper.md`](./docs/specs/014-edicion-avanzada-exportacion-y-beat-mapper.md)).
- Exportadores puros 100% *offline* sin marcas de agua (`ExportScorePanel.tsx`, `src/core/tabs/exporters/*`) hacia `.gp`, `.musicxml`, `.mxl`, `.alphatex`, `.mid` y `.cho` validados con *round-trip*.
- Sincronizador manual *Beat-Mapper* (`beat-sync.ts`, `BeatMapperView.tsx`) con forma de onda en `<canvas>`, *Tap-Sync* (`B`), interpolación lineal monótona, exportación `.sync.json` y estiramiento temporal *WSOLA* (`15%–150%`) en `AudioWorklet` sin `SharedArrayBuffer` (`wsola.ts`, `wsola.worklet.ts`, `sync-audio-player.ts`).
- Historial de revisiones locales en `IndexedDB` (`ScoreRevisionRecord`) y comparador visual/auditivo `Diff A/B` (`score-diff.ts`, `DiffViewer.tsx`) con restauración reversible en un clic.

### Fase 17 — Auditoría de Tablaturas: ejercicios, notación, PWA y robustez (`Specs 008–011`)
- Gimnasio de escalas: «2 Octavas» completa en bajo y guitarra sin saltos a cuerdas al aire, 3NPS/2NPS con una posición por grado, posiciones de *sweep* = inversiones a lo largo del mástil (con cantidad de cuerdas elegible y púa económica), *pedal tone* y *string skipping* de tónica a tónica, legato entre compases y tónica enarmónica con menos alteraciones (Si♭ mayor, no La♯) ([Spec 010](./docs/specs/010-generador-escalas-modos-arpegios.md)).
- Notación: armadura por escala y ortografía por nota (`spelledAccidental` → `accidentalMode` de alphaTab y MusicXML: Mi♭, no Re♯) y *swing* escrito (`tripletFeel`) para batería *shuffle* con figuras rectas ([Spec 008](./docs/specs/008-motor-tablaturas-y-modelo-canonico.md)).
- PWA: el precache baja de `6145 KiB` a `540 KiB`; Tablaturas se guarda al abrirla por primera vez (`CacheFirst` + `warmTabsOfflineCache`).
- Robustez: topes a todo `.zip` (`256 MB` / `5000` archivos) y a las descargas de catálogos (`5 MB` / `32 MB` / `1 MB`), SHA-256 en JS puro sin `crypto.subtle` ([Spec 011](./docs/specs/011-catalogos-externos-json.md)).
- Calidad: `oxlint` con reglas de hooks de React en el checklist y la CI, paneles del Modo Práctica separados (`PracticeDrawers.tsx`), atajos en un módulo puro (`practice-shortcuts.ts`) y primeros tests de componentes con `happy-dom` (Gimnasio y paneles).

### Fase 18 — Diapasón Completo, Posiciones por Todo el Mástil y Recorrido (`Spec 015`)
- Posiciones reales a lo largo de todo el mástil según el instrumento (`20 / 21 / 22 / 24` trastes configurables, `tunings.ts`), sin reemplazar formas 3NPS por cajas ni duplicar «2 Octavas», con nombres de forma **CAGED** en guitarra estándar y estándar transportada, preservación exacta de los 16 ejercicios de fábrica y migración automática de posiciones guardadas (`scale-fingering.ts`, `factory-examples.test.ts`).
- Mapa interactivo del diapasón completo (`ScaleNeckMap.tsx`): trastes `0` al tope, franjas de posición en carriles tocables, etiquetas **Grado / Nota / Intervalo** (`intervals.ts`, ortografía real), marcas simples/dobles con numeración continua, **Mástil vertical** opcional con cabecera fija de cuerdas, modo **Zurdo** compartido con Spec 012, botones `◀ / ▶` y atajos `← / →`.
- Patrón melódico **«Recorrido por el mástil»** (`neck-tour`, ida y vuelta por todas las posiciones sin repetir tramos compartidos) y opción **«Escala diagonal (3NPS)»** (`diagonal3nps`, en una sola pasada de graves a agudos cambiando progresivamente de traste), ambos validados en `PPQ = 960` ([Spec 015](./docs/specs/015-diapason-completo-y-posiciones.md)).

### Fase 19 — Armonía de las Escalas, Relativas, Progresiones y Catálogo Ampliado (`Spec 016`)
- Catálogo ampliado de **20 a 45 tipos de acorde** en 7 grupos (`chords.ts`), alias `add2`, omisión por tipo (`omittable` para 5ª y 9ª en `m11`, `13`, `maj13`, `m13`, `13sus4` en `voicings.ts`), orden de lecturas actualizado en `chord-identify.ts` y acompañamientos modales completos sin recortar tensiones (`scales.ts`, arpegio `arp-9` etiquetado `1 3 5 ♭7 9`).
- Módulo puro `src/core/music/harmony.ts` (`harmonizeScale`, `compatibleChords`, `relativeScales`, `modalProgression`, `chordStrumMidis`) con ortografía derivada de `spellScale` (Do locrio → `E♭m7`, Do alterada → `D♭m(maj7)`).
- En `ScaleGym.tsx`: panel de **Acordes de la escala** (tríadas/cuatríadas + función tonal `T / S / D` en diatónicas) o **Acordes compatibles**, rasgueo con `ReferenceToneEngine` respetando `AudioArbitrator`, enlace directo `#/acordes/diccionario?raiz=&tipo=&afinacion=`, plegable **«Mismas notas que…»** (escalas relativas navegables) y acompañamiento **Progresión del modo** en `scale-generator.ts` (con migración de `modalDrone` a `backing`, [Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md)).

### Fase 20 — Diccionario e Identificador de Acordes Renovados (`Spec 018`)
- Identificador horizontal en [`Fretboard.tsx`](./src/components/chords/Fretboard.tsx) y [`ChordIdentifier.tsx`](./src/components/chords/ChordIdentifier.tsx) reutilizando [`fretboard-geometry.ts`](./src/components/tabs/fretboard-geometry.ts) (`low-top`, controles fijos `○/×`/traste de `≥ 44 px`, ayuda única `afinador_chords_identify_hint`, opción «Ver mástil completo», modo zurdo, navegación por teclado y botón `▶ Escuchar`).
- Orden idiomático en [`voicings.ts`](./src/core/music/voicings.ts) (formas abiertas reales primero, verificadas las 15 de §2.4), inversiones y acordes con bajo (`options.bass`, selector «Bajo» + enlace `?bajo=`), etiquetas de forma movible (`movableShapeName`), filtro de zona (`Todas · Abiertas · 1–5 · 5–9 · 9–12 · 12+`) y rasgueo `▶ Escuchar` en [`ChordDictionary.tsx`](./src/components/chords/ChordDictionary.tsx) con `ReferenceToneEngine` respetando `AudioArbitrator` ([Spec 018](./docs/specs/018-acordes-mastil-horizontal-inversiones-y-orden.md)).

### Fase 21 — Metrónomo Configurable y Herramientas de Práctica (`Spec 017`)
- Núcleo puro v2 en [`meters.ts`](./src/core/rhythm/meters.ts): compás libre (`1–32` sobre `2, 4, 8, 16`), clasificación automática (`𝅗𝅥 / ♩ / ♩. / ♪ / ♪. / 𝅘𝅥𝅯` + `countSmallUnit`), agrupaciones automáticas en `{2, 3}` y `{2, 3, 4}` y sintaxis propia (`validateCustomGrouping`), nivel de acento `'group'` (fuerte suave), subdivisiones en simples (`eighths`, `triplets`, `sixteenths`, `sextuplets`), subida progresiva (`trainer`), compases mudos (`gap`), *Tap tempo* (`recordTap`), línea de tiempo sin deriva verificada también en `7/4` y `11/8`, y migración `v1 → v2` de `afinador_metronome` sobre los 9 compases previos sin cambio de sonido ([Spec 017](./docs/specs/017-metronomo-configurable.md)).
- Motor de audio [`metronome-engine.ts`](./src/audio/metronome-engine.ts) y consola [`MetronomeSection.tsx`](./src/sections/MetronomeSection.tsx) (`BeatLedGrid.tsx`, `MetronomePracticeTools.tsx`): prevención de carrera al iniciar (`starting` + `runningRef` en `toggle`), volumen maestro `0–100 %`, 4 timbres sintetizados (`Clásico`, `Madera` con buffer preasignado, `Cencerro` dual 545/800 Hz y `Pitido`), **LEDs-botón** `≥ 44 px` (dos filas desde `> 8` pulsos), **11 accesos rápidos**, entrada numérica, atajo **`T`** y paneles de práctica plegables.

### Fase 22 — Ejercicios de Fábrica Ampliados (16 → 26), Notación y Catálogo de Ejemplo (`Spec 020`)
- Correcciones de ejercicios previos (`12`, `13`, conducción de voces `2–8` sin cuerdas al aire en `15`), casilla persistente **«Repetir la nota del giro»** en `ScaleGym.tsx` (`repeatTurn`) y **10 ejercicios nuevos** en [`factory-examples.ts`](./src/core/tabs/factory-examples.ts) + [`scale-generator.ts`](./src/core/tabs/scale-generator.ts) (`generateCustomExercise`, `buildGallopBeatGroup`, `buildPadTrackFromChords`): blues shuffle boogie en La, línea shuffle en bajo, bajo I–V–vi–IV, *walking bass* II–V–I con aproximaciones cromáticas marcadas (`chromaticApproach`), rasgueo pop I–V–vi–IV en Sol abierto, galope Drop D con *palm mute*, riff de 7 cuerdas en Si, arpegio de Do en las 5 formas CAGED, recorrido pentatónico en La por todo el mástil y cadencia andaluza `Am–G–F–E` con frigio dominante.
- Notación: ortografía cromática direccional (`♯` subiendo / `♭` bajando, conservando tónica y naturales), armadura de tonalidad menor paralela en `melodic-minor` (`key-signature.ts`), `clefOttava` `8vb` sin doble transposición en guitarra y acompañamiento en **gran pentagrama** (`G2` / `F4`) en [`alphatab-bridge.ts`](./src/core/tabs/alphatab-bridge.ts) y [`musicxml-exporter.ts`](./src/core/tabs/exporters/musicxml-exporter.ts).
- **Catálogo de ejemplo sin red:** botón **«Agregar catálogo de ejemplo»** en [`CatalogsManager.tsx`](./src/components/tabs/CatalogsManager.tsx) con `buildExampleCatalogPackage` (`Ejemplos Endurend`, 26 temas en memoria validados con `CatalogManifestV1`).

### Fase 23 — Afinaciones Personalizadas y Recientes (`Spec 019`)
- Núcleo puro [`custom-tunings.ts`](./src/core/music/custom-tunings.ts) + [`tunings.ts`](./src/core/music/tunings.ts) (grupo `'custom'` y parámetros inyectados en `tuningsForInstrument`, `findTuning` y `resolveTuningSelection` sin tocar `localStorage`): validación por instrumento (`F♯0–E5` en guitarra, `F♯0–C4` en bajo), avisos no bloqueantes si las cuerdas no van ordenadas o si coincide en alturas con otra afinación del catálogo, desplazamiento `−1 st`/`+1 st` con grafía según sentido, lectura de frecuencia con `A4` vigente, parseo resiliente de entradas corruptas, hasta 3 recientes por instrumento y fusión sin duplicados (`mergeCustomTunings`).
- Único dueño de `localStorage` en [`useCustomTunings.ts`](./src/shell/useCustomTunings.ts) (`afinador_custom_tunings` y `afinador_recent_tunings`, sincronización inmediata entre secciones vía `useSyncExternalStore`) y editor responsivo [`TuningEditor.tsx`](./src/components/TuningEditor.tsx) conectado en [`TuningPicker.tsx`](./src/components/TuningPicker.tsx) (pantalla completa en `< 900px` con botones de `≥ 44 px`, modal `480 px` en escritorio, «Partir de…» y borrado con confirmación) disponible en Afinador, Diccionario, Identificador, Gimnasio, Inspector multipista y Estudio.
- Respaldo completo en [`tabs-db.ts`](./src/storage/tabs-db.ts) y [`TabsLibrary.tsx`](./src/components/tabs/TabsLibrary.tsx) que exporta e importa afinaciones propias sin duplicarlas y mantiene intactas las partituras guardadas cuando se borra una afinación ([Spec 019](./docs/specs/019-afinaciones-personalizadas.md)).

### Fase 24 — Exportadores MIDI / MusicXML 4.0 Fieles y Micrófono Desconectado (`Spec 021`)
- Orden de ejecución compartida `playbackOrder` (repeticiones `×N`, casillas 1.ª/2.ª, `D.C.`/`D.S.` al `Fine`/`Coda`, tope de 8 pasadas por repetición) en [`practice-state.ts`](./src/core/tabs/practice-state.ts).
- Exportador MIDI SMF Tipo 1 fiel en [`midi-exporter.ts`](./src/core/tabs/exporters/midi-exporter.ts): desarrollo en `playbackOrder`, fusión de ligaduras (`tieDestination`), *swing* `2:1` / con puntillo / *scottish* equivalente a `alphaTab` sin alterar tresillos reales, RPN 0 (`±12` semitonos para bends amplios), velocidades por dinámica (`30–120`), acento (`+15`), fantasma (`−40`) y muerta (`25`, `1/32`), más CC7/CC10 iniciales de volumen y paneo.
- Exportador MusicXML `4.0` en [`musicxml-exporter.ts`](./src/core/tabs/exporters/musicxml-exporter.ts): `<attributes>` en cada cambio de armadura o compás, `<sound tempo>` en cada cambio, `<tie>`/`<tied>`, `<barline><repeat>`/`<ending>`, `<tuplet>` + `<time-modification>`, `<hammer-on>`/`<pull-off>`, `<slide>`, `<bend>` + `<release>`, `<palm-mute>` + `<play><mute>palm</mute>`, `<harmonic>`, `<staccato>`, `<accent>`, `<fingering>`, `<dynamics>`, `<harmony>`, `<lyric>` y `<sound><swing>`, validado *round-trip* con `alphaTab`.
- Resiliencia de captura en [`tuner-engine.ts`](./src/audio/tuner-engine.ts): listeners `ended` en pistas de micrófono y `statechange` en `AudioContext` (con intento de `resume()` si la app está visible) removidos al detener manualmente, que liberan recursos y notifican el aviso por `onError` si se pierde el micrófono ([Spec 021](./docs/specs/021-exportadores-fieles-y-microfono.md); resta prueba manual en dispositivo Android).

### Fase 25 — Calidad del Código: División de Módulos Grandes, Cobertura y Lint (`Spec 022`)
- División pura con reexportaciones intactas de los 4 módulos grandes de §2.1 por debajo de 600 líneas ([`src/file-size.test.ts`](./src/file-size.test.ts) en CI con tope de `600` líneas y techos explícitos *ratchet* para las 11 excepciones preexistentes):
  - [`alphatab-bridge.ts`](./src/core/tabs/alphatab-bridge.ts) (`10` líneas) → `src/core/tabs/bridge/{mappings,from-alphatab,to-alphatab,import-formats}.ts` (`449 / 343 / 279 / 364` líneas);
  - [`tabs-db.ts`](./src/storage/tabs-db.ts) (`258`) → `src/storage/{kv-backend,library,setlists,backup,catalogs,revisions}.ts` (`250 / 470 / 102 / 120 / 349 / 74` líneas);
  - [`TabsLibrary.tsx`](./src/components/tabs/TabsLibrary.tsx) (`428`) → `src/components/tabs/library/{BackupPanel,ImportPanel,SetlistsPanel,LibraryList}.tsx` (`87 / 151 / 202 / 262` líneas);
  - [`ScoreEditor.tsx`](./src/components/tabs/ScoreEditor.tsx) (`527`) → mapa puro [`editor-shortcuts.ts`](./src/core/tabs/editor-shortcuts.ts) (`166` + `editor-shortcuts.test.ts`) y `src/components/tabs/editor/{useEditorCaret,useEditorShortcuts,EditorCaretGrid,EditorToolbar,EditorPalette,EditorSidePanel}` (`193 / 255 / 149 / 273 / 445 / 258` líneas).
- Suite ampliada con `history.test.ts` (`100 %`), cobertura completa de audio (`tab-audio-engine`, `sync-audio-player`, `reference-tone`, `alphatab-runtime`), componentes (`TunerSection`, `MetronomeSection`, `ChordDictionary`, `ChordIdentifier`, `TabsLibrary`, `ChordProView`, `TabsSection`) y rutas (`AppShell`): **`72` archivos activos / `303` tests** pasando más `2` benchmarks omitidos.
- Medición continua con `@vitest/coverage-v8` (`npm run coverage` en CI y checklist de [`GEMINI.md`](./GEMINI.md) §5): `src/core/` **`91,43 %`** (`≥ 90 %`), `src/storage/` **`73,12 %`** (`≥ 70 %`), `src/audio/` **`87,78 %`** (`≥ 50 %`), `src/{components,sections}/` **`40,63 %`** (`≥ 40 %`; **`73,17 %`** global).
- Activación de `react/set-state-in-effect` y `react/refs` como `error` en `.oxlintrc.json` con `0 warnings and 0 errors` en `201` archivos ([Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md)).

### Fase 26 — Accesibilidad WCAG 2.2 AA (`Spec 024`)
- Núcleo puro [`a11y-descriptions.ts`](./src/core/music/a11y-descriptions.ts) (`describeVoicing`, `describeScalePosition`, `describeFretboardState`, `stepTunerAnnouncement` con límite ≤ 1/s y `formatPracticeAnnouncement`) más atajo `F` (`toggle-fretboard`) en [`practice-shortcuts.ts`](./src/core/tabs/practice-shortcuts.ts).
- Tokens WCAG 2.2 AA (`>= 4,5:1` texto, `>= 3,0:1` bordes/gráficos verificados por [`src/a11y-contrast.test.ts`](./src/a11y-contrast.test.ts)), áreas táctiles móviles `>= 44×44 px` y reglas `@media (prefers-reduced-motion: reduce)` en [`src/index.css`](./src/index.css), junto con [`usePrefersReducedMotion.ts`](./src/shell/usePrefersReducedMotion.ts) y [`useDialogFocusTrap.ts`](./src/shell/useDialogFocusTrap.ts).
- Afinador accesible en [`TunerSection.tsx`](./src/sections/TunerSection.tsx) y [`TunerGauge.tsx`](./src/components/TunerGauge.tsx): lienzos `aria-hidden="true"`, región `aria-live="polite"` conectada a la telemetría ya limitada, indicador estático sin deriva ni amortiguación cuando «reducir movimiento» está activo, e interruptor **«Avisos sonoros de afinado»** (desactivado por defecto, `~880 / ~440 Hz` en `reference-tone.ts` con ventana de exclusión de `150 ms`).
- Diagramas por forma + color (`FretboardNoteDot.tsx` con doble anillo, cuadrado redondeado, rombo y círculo, más doble anillo en `ChordDiagram.tsx`, descripciones en `ChordDictionary.tsx`, `ChordProView.tsx`, `ScaleNeckMap.tsx` y `LiveFretboard.tsx`, y franjas navegables con `Tab`/`Enter`/`Espacio`).
- Práctica con atajo `F`, `ScrollMode.OffScreen` bajo movimiento reducido y anuncios discretos al pausar/saltar (`PracticePlayer.tsx` + `usePracticeShortcuts.ts`), botón y modal **«Atajos de teclado»** en todas las secciones (`KeyboardShortcutsModal.tsx`), trampa de foco en todos los diálogos (`TuningEditor`, `BendEditorModal`, `ExportScorePanel`, `DiffViewer`, `ImportPanel`) y bloqueo de atajos globales cuando hay un modal abierto ([Spec 024](./docs/specs/024-accesibilidad.md); resta prueba manual con TalkBack y NVDA/Orca de §5).

### Fase 27 — Afinador: Modo Octavación, Monitor de Estabilidad y Diagnóstico (`Spec 026`)
- Núcleo puro [`intonation.ts`](./src/core/music/intonation.ts): desviación de octava (`octaveDeviationCents`), consejo de silleta con tolerancia `±2 cents` (`intonationAdvice`), lectura estable de `1 s` descartando `150 ms` de ataque y atípicos (`stableReading` / `stableReadingFromBuffers`), resumen ataque → *sustain* (`attackSustainSummary`) y buffers circulares preasignados (`PitchFrameRing` y `StabilityRingBuffer`, cero asignaciones por cuadro).
- Diagnóstico real de entrada en [`tuner-engine.ts`](./src/audio/tuner-engine.ts) (`track.getSettings()`, aviso no bloqueante si algún filtro de voz queda activo) y panel de escritorio [`AudioDiagnosticsPanel.tsx`](./src/components/tuner/AudioDiagnosticsPanel.tsx).
- **Modo Octavación** en [`useIntonationSession.ts`](./src/components/tuner/useIntonationSession.ts) e [`IntonationPanel.tsx`](./src/components/tuner/IntonationPanel.tsx) (cuerda al aire por defecto o armónico del traste 12 persistido en `afinador_intonation_reference`, tabla por cuerda plegable en `< 900px`) y **Curva de afinación (`4 s`)** en [`StabilityGraph.tsx`](./src/components/tuner/StabilityGraph.tsx) dibujada en `<canvas>` por `requestAnimationFrame` respetando `prefers-reduced-motion`, con [`TunerSection.tsx`](./src/sections/TunerSection.tsx) modularizado por debajo de `600` líneas (eliminado de `LEGACY_FILE_LINE_CAPS` en [`file-size.test.ts`](./src/file-size.test.ts); [Spec 026](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md), resta prueba manual con guitarra real de §5).

---

## 📋 Próximos Hitos y Backlog

- [ ] **Lanzamiento `v0.1.0` en GitHub Releases con firma propia:** generar `release.jks`, configurar los *Secrets* en GitHub y crear el tag `v0.1.0` para publicar el primer `.apk` oficial firmado.
- [ ] **Verificación en dispositivo Android (APK):** pruebas que el CI y Chromium de escritorio no pueden cubrir:
  - costo real del análisis en el `AudioWorklet` en un teléfono de gama media (con `npm run bench` como referencia de escritorio: ~1.3 ms por cuadro) y, si hubiera cortes, evaluar `latencyHint: 'playback'` (la salida del afinador es silenciosa);
  - botón «Atrás» de Android con las rutas por *hash* (sin el plugin `@capacitor/app`);
  - metrónomo con la pantalla bloqueada o la app en segundo plano;
  - si la WebView soporta la *Screen Wake Lock API*: en ese caso, reemplazar `FLAG_KEEP_SCREEN_ON` (hoy mantiene la pantalla encendida aunque el afinador esté detenido) por el bloqueo que ya usa la web;
  - el permiso `INTERNET` hoy solo lo usan los Catálogos Externos (a pedido del usuario, `GEMINI.md` §4.1): evaluar un *flavor* F-Droid sin ese permiso que deje solo la importación `.zip` de catálogos.
- [ ] **Publicación en F-Droid:** preparar metadatos Fastlane (ícono, capturas y descripción en español/inglés) y abrir solicitud en el repositorio de F-Droid.
- [ ] **Specs 015–026 (de la [auditoría del 28/11/2026](./AUDITORIA.md), aprobadas el 28/11/2026; orden y prompts en [`docs/prompts-implementacion.md`](./docs/prompts-implementacion.md)):**
  - ~~[Spec 015](./docs/specs/015-diapason-completo-y-posiciones.md)~~ — **Implementado** en **Fase 18** (posiciones por todo el mástil, CAGED, diapasón completo y recorrido);
  - ~~[Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md)~~ — **Implementado** en **Fase 19** (catálogo de 20 a 45 tipos, acompañamientos correctos, armonía por grado, acordes compatibles, relativas y progresiones modales);
  - ~~[Spec 017](./docs/specs/017-metronomo-configurable.md)~~ — **Implementado** en **Fase 21** (cualquier compás, acentos por pulso, subdivisiones en simples, timbres/volumen, *tap tempo*, subida progresiva y compases mudos);
  - ~~[Spec 018](./docs/specs/018-acordes-mastil-horizontal-inversiones-y-orden.md)~~ — **Implementado** en **Fase 20** (identificador horizontal con botones `○/×`, orden idiomático, inversiones y bajos en diccionario, forma movible, zona y rasgueo `▶ Escuchar`);
  - ~~[Spec 019](./docs/specs/019-afinaciones-personalizadas.md)~~ — **Implementado** en **Fase 23** (editor cuerda por cuerda, «Mis afinaciones», últimas 3 recientes por instrumento y backup completo sin duplicados);
  - ~~[Spec 020](./docs/specs/020-contenido-de-fabrica-y-notacion.md)~~ — **Implementado** en **Fase 22** (ejercicios 17–26, correcciones 12/13/15, giro opcional, notación cromática/menor melódica/8vb/2 pentagramas y catálogo «Ejemplos Endurend»);
  - ~~[Spec 021](./docs/specs/021-exportadores-fieles-y-microfono.md)~~ — **Implementado** en **Fase 24** (exportadores MIDI/MusicXML 4.0 fieles y detección de micrófono desconectado; resta prueba manual en Android);
  - ~~[Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md)~~ — **Implementado** en **Fase 25** (4 módulos divididos `<= 600` líneas con reexportaciones, `file-size.test.ts`, tests §2.2 + `editor-shortcuts.test.ts`, `npm run coverage` en CI `91,43 / 73,12 / 87,78 / 40,63 %` y `react/set-state-in-effect` + `react/refs` en `oxlint`);
  - [Spec 023](./docs/specs/023-datos-seguros-y-actualizaciones.md) — almacenamiento persistente, cuota, migraciones y actualizaciones que no cortan la edición;
  - ~~[Spec 024](./docs/specs/024-accesibilidad.md)~~ — **Implementado** en **Fase 26** (WCAG 2.2 AA, descripciones de diagramas y 4 formas, `aria-live` ≤ 1/s + avisos sonoros optativos, `prefers-reduced-motion`, áreas táctiles ≥ 44 px, trampa de foco, modal «Atajos de teclado» y atajo `F`; resta prueba manual con TalkBack y NVDA/Orca);
  - [Spec 025](./docs/specs/025-android-y-publicacion.md) — verificación en Android, variante sin internet, F-Droid y `v0.1.0` firmada (agrupa los tres ítems siguientes);
  - ~~[Spec 026](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md)~~ — **Implementado** en **Fase 27** (modo Octavación, curva de afinación de 4 s y diagnóstico de entrada con `track.getSettings()`; resta prueba manual con guitarra real).
- [x] ~~**Spec futuro — Monitor de Estabilidad Temporal (Octavación / Quintaje):**~~ implementado en [Spec 026](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md) (Modo Octavación y Curva de afinación de 4 s).

### Módulo de Tablaturas, Práctica y Composición (Specs 008–014 — Implementados)

Plan secuencial traducido desde el informe de producto inicial y el anexo técnico del generador de escalas (retirados el 28/11/2026, ya implementados en estas specs y disponibles en el historial de git) para implementarse fase por fase manteniendo el núcleo DSP y las reglas de Software Libre / *Zero-AI* / *offline*:

- [x] **[Spec 008](./docs/specs/008-motor-tablaturas-y-modelo-canonico.md) — Motor Base, Activos Estáticos y Modelo Canónico (`PPQ = 960`):** 4ª sección `Tablaturas` con carga diferida, `ScoreDocument`, aritmética racional sin punto flotante, empaquetado local de `alphaTab` + `Bravura` + `sonivox.sf2` + `fflate` (sin `SharedArrayBuffer`) y `AudioArbitrator` central.
- [x] **[Spec 009](./docs/specs/009-reproductor-practica-y-biblioteca-byot.md) — Modo Práctica estilo Songsterr y Biblioteca BYOT (`IndexedDB`):** importación por arrastrar/soltar individual, lotes y `.zip`, Favoritos, Setlists portables, *Backup*, reproducción en 3 zonas, bucles A–B, *Speed Trainer* determinístico y mezclador multipista.
- [x] **[Spec 010](./docs/specs/010-generador-escalas-modos-arpegios.md) — Gimnasio de Escalas, Modos, Arpegios y Ejemplos de Fábrica:** 3NPS, cajas CAGED, 2 octavas, 1 cuerda y *Sweep Picking*, patrones rítmicos exactos, batería/drone opcional y **16 ejemplos curados de fábrica** listos desde el primer arranque.
- [x] **[Spec 011](./docs/specs/011-catalogos-externos-json.md) — Catálogos Externos JSON (`CatalogManifestV1`) y Filtro Persistente de Instrumento:** conexiones manuales bajo demanda (`https://` o `.zip` *offline*, cero tráfico automático en segundo plano), caché local, exportador de catálogo propio y selección automática de pista.
- [x] **[Spec 012](./docs/specs/012-herramientas-practica-integradas.md) — Diapasón/Teclado en Vivo, `ChordPro` + `Capo`, Afinador Guiado con Tonos de Referencia e Impresión Limpia:** enlace directo desde las pistas al afinador de 64 bits (`MPMDetector` + `QIFFT`), coloreado por grados, cejilla matemática e integra el ítem anterior de *Tono de Referencia Audible*.
- [x] **[Spec 013](./docs/specs/013-editor-tablaturas-nucleo.md) — Modo Edición estilo Guitar Pro:** cambio modal `Práctica ↔ Edición` (`E`) con *copy-on-write*, *Command Bus* (`Undo/Redo`), *Caret* en capa propia, buffer de trastes (`400 ms`), semáforo rítmico, completado exacto de silencios, técnicas e inspector multipista.
- [x] **[Spec 014](./docs/specs/014-edicion-avanzada-exportacion-y-beat-mapper.md) — Edición Avanzada, Exportadores Universales, *Beat-Mapper* Manual y Revisiones Diff A/B:** editor de curvas *Bend/Whammy*, `Voz 1/2`, kit de batería, exportadores `.gp`/`.musicxml`/`.mxl`/`.alphatex`/`.mid`/`.cho`, *Tap-Sync* + *WSOLA* sin `SharedArrayBuffer` y comparador A/B de revisiones.
