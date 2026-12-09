# Endurend Musical Gadgets — Afinador, Acordes, Metrónomo y Tablaturas

[![Tests](https://github.com/Gez-Schegtel/afinador/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/Gez-Schegtel/afinador/actions/workflows/tests.yml)
[![Deploy PWA to GitHub Pages](https://github.com/Gez-Schegtel/afinador/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/Gez-Schegtel/afinador/actions/workflows/deploy-pages.yml)
[![Build Android APK](https://github.com/Gez-Schegtel/afinador/actions/workflows/build-apk.yml/badge.svg?branch=main)](https://github.com/Gez-Schegtel/afinador/actions/workflows/build-apk.yml)

👉 **[Abrir e instalar la aplicación web (PWA): https://gez-schegtel.github.io/afinador/](https://gez-schegtel.github.io/afinador/)**

Caja de herramientas para **guitarra** y **bajo** con estética de pedal de fuzz y tapa de disco psicodélico: **afinador cromático** con **precisión estroboscópica (`< 0.05 cents`)** y catálogo de afinaciones, **diccionario e identificador de acordes**, **metrónomo** y **motor de tablaturas** ([Specs 008–024, 026–028, 030 y 031](./docs/specs/README.md)). Desarrollado como **Software Libre (`GNU GPL v3`)**.

La identidad visual (logo *Endurend*, gabinete ocre con sol psicodélico, visor violeta y *footswitch* metálico) está descripta en el [Spec 007](./docs/specs/007-identidad-visual-endurend.md). El paquete Android conserva su identificador `org.gezschegtel.afinador` y la PWA su dirección `/afinador/`, así las instalaciones existentes se siguen actualizando.

Funciona como aplicación web progresiva (**PWA**) instalable **100% sin internet** en Android y escritorio, procesando todo el audio localmente en el dispositivo (cero servidores externos, cero telemetría). Se despliega automáticamente en **[GitHub Pages](https://gez-schegtel.github.io/afinador/)** y cuenta con estructura preparada para distribuirse como paquete libre `.apk` en **GitHub Releases** y **F-Droid** mediante **Capacitor**.

---

## 1. Especificaciones Técnicas

| Parámetro | Especificación |
| :--- | :--- |
| **Modos de operación** | **Automático** (detección cromática libre de las 12 notas `C..B`), **Manual** con **«Nota objetivo»** por **Nota + Octava** (`A0–B5`) o por **cuerda de una afinación del catálogo** (restringe el DSP entre `-11.5` y `+5` semitonos alrededor de la nota), **Octavación** (asistente cuerda por cuerda: cuerda al aire o armónico traste 12 → traste 12, lectura estable de 1 s tras descartar 150 ms de ataque, tolerancia `±2 cents` e indicación de silleta) y **Curva de afinación (`4 s`)** en `<canvas>` con resumen ataque → *sustain* ([Spec 026](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md)) |
| **Catálogo de afinaciones (Manual)** | **34 afinaciones** fijas para guitarra de 6, 7 y 8 cuerdas y bajo de 4, 5 y 6 cuerdas (estándar, bajadas de medio tono a dos tonos, *Drop*, abiertas, DADGAD, BEAD y EADGC) más **afinaciones personalizadas** («Mis afinaciones») editables cuerda por cuerda con las 17 grafías (`C..B`, octavas `0–5`, botones `−1 st`/`+1 st`, frecuencia al `A4` vigente, «Partir de…» y validación de rango `F♯0–E5` en guitarra / `F♯0–C4` en bajo con avisos no bloqueantes si queda reentrante o coincide con el catálogo) y las **3 recientes** por instrumento ([Spec 002](./docs/specs/002-afinaciones.md) y [Spec 019](./docs/specs/019-afinaciones-personalizadas.md)). Cada afinación se guarda con nombres escritos (`E♭2`, no `D♯2`) y el visor muestra `♭` cuando corresponde |
| **Metrónomo** | Compás configurable (**numerador `1–32`**, **denominador `2, 4, 8, 16`**), **11 accesos rápidos** (`2/4`, `3/4`, `4/4`, `5/4`, `6/4`, `7/4`, `3/8`, `6/8`, `7/8`, `9/8`, `12/8`) y deducción automática de figura (`𝅗𝅥`, `♩`, `♩.`, `♪`, `♪.`, `𝅘𝅥𝅯`, con opción de contar en corcheas o semicorcheas), agrupaciones automáticas y propias (`3+3+2+3`), **LEDs-botón** con acento por pulso (**fuerte / fuerte suave / normal / silencio**), **subdivisiones** hasta seisillos en compases simples, **4 timbres sintetizados** (`Clásico`, `Madera`, `Cencerro`, `Pitido`) + **volumen `0–100 %`**, ***Tap tempo*** (botón o tecla `T`), **subida progresiva de tempo** (`+1..20 BPM` cada `1..16` compases) y **compases mudos** (`1–8`), `30–300 BPM` y línea de tiempo sin deriva sobre el reloj de audio y *Web Worker* ([Spec 004](./docs/specs/004-metrónomo.md) y [Spec 017](./docs/specs/017-metronomo-configurable.md)) |
| **Diccionario de acordes** | **17 raíces × 45 tipos** (tríadas, sus, quinta, sextas, séptimas, novenas, oncenas/trecenas y dominantes alterados), **inversiones y bajos ajenos (`C/E`, `C/D`)**, ortografía por intervalos (`C°7 = C E♭ G♭ B𝄫`, `E7♯9 = E G♯ B D F𝄪`), **12 digitaciones iniciales repartidas por todo el mástil** con abiertas primero, formas completas/movibles de cada zona y botón **«Mostrar más digitaciones»** de a 12 hasta agotar `generateAllVoicings`, para guitarra de 6, 7 y 8 cuerdas en cualquier afinación (catálogo o propia), **filtro por zona**, **formas movibles** (`CAGED`) y rasgueo **`▶ Escuchar`** ([Spec 003](./docs/specs/003-acordes.md), [Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md), [Spec 018](./docs/specs/018-acordes-mastil-horizontal-inversiones-y-orden.md), [Spec 019](./docs/specs/019-afinaciones-personalizadas.md) y [Spec 032](./docs/specs/032-diccionario-digitaciones-en-todo-el-mastil.md)) |
| **Identificador de acordes** | Marcá una forma sobre el mástil horizontal (cuerda más grave abajo, como en las tablaturas, guitarra de 6, 7 y 8, bajo de 4, 5 y 6, en cualquier afinación del catálogo o propia), con botones visibles **`○ / ×`** fijos junto a la cejuela para cuerdas al aire/mudas, vista **`0–15` o mástil completo**, **modo para zurdos**, navegación con flechas y rasgueo **`▶ Escuchar`**, y obtené **todas las lecturas válidas ordenadas** (p. ej. `Am7` y `C6/A`; una tríada completa invertida va antes que una sexta sin 5ª: `x32210` → `Am/C`, después `C6`), con inversiones (`Am/C`, 1ª inversión), enlace directo al diccionario (`?bajo=`), ortografía de mínimas alteraciones e intervalos para dos notas ([Spec 005](./docs/specs/005-identificador-de-acordes.md), [Spec 018](./docs/specs/018-acordes-mastil-horizontal-inversiones-y-orden.md), [Spec 019](./docs/specs/019-afinaciones-personalizadas.md) y [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md)) |
| **Motor de tablaturas, Biblioteca BYOT y Práctica** | Modelo canónico `ScoreDocument` (`PPQ = 960`), empaquetado local libre de `alphaTab` + `Bravura` + `sonivox.sf2` + `fflate` sin `SharedArrayBuffer`, clave `8vb` (`clefOttava`) en guitarra y gran pentagrama `G2`/`F4` en acompañamiento, biblioteca `IndexedDB` (`.gp*`, `.musicxml`, `.mxl`, `.mid`, `.alphatex`, `.cho`, `.zip`), importación MIDI inteligente con asignación automática de cuerdas/trastes (`<= 4` trastes de apertura, continuidad, tope `24`), afinación embebida (`endurend:tuning=…`) o diálogo «Importar MIDI» con sugerencia e informe de cambios por pista, almacenamiento persistente automático al guardar material propio, estado de cuota en Biblioteca → Backup, recordatorio de backup (`>= 10` propias / `30` días), manejo atómico de cuota llena (`QuotaExceededError` y preaviso `> 80 %` en catálogos), migraciones con copia previa `backup_pre_vN` (borrada tras 3 arranques), setlists/backup portables (incluidas afinaciones propias y progresiones guardadas sin duplicarlas), bucle A–B, *Speed Trainer* (`15%–150%`), transposición `-12..+12 st`, mezclador multipista y actualización PWA protegida con botón «Actualizar ahora» y guardado instantáneo al ocultar la página ([Specs 008](./docs/specs/008-motor-tablaturas-y-modelo-canonico.md), [009](./docs/specs/009-reproductor-practica-y-biblioteca-byot.md), [019](./docs/specs/019-afinaciones-personalizadas.md), [020](./docs/specs/020-contenido-de-fabrica-y-notacion.md), [023](./docs/specs/023-datos-seguros-y-actualizaciones.md) y [031](./docs/specs/031-importacion-midi-con-cuerdas.md)) |
| **Gimnasio de Escalas y Ejemplos de Fábrica** | **42 escalas, modos y arpegios** sobre las 17 raíces y 34 afinaciones más las propias del usuario (mástil completo `0` a `20 / 21 / 22 / 24` trastes), **5 sistemas de digitación** (`3NPS`, `CAGED` con nombres de forma a todo el mástil, 2 octavas, horizontal 1 cuerda y *Sweep Picking*), diapasón interactivo con **franjas de posición tocables** y **tónicas tocables para empezar la escala desde ahí** (cada posición dice desde qué tónica arranca, p. ej. «Posición 4 · trastes 7–11 · desde 5.ª cuerda, traste 7 · forma de Lam», [Spec 029](./docs/specs/029-escalas-empezar-desde-una-tonica.md)), etiquetas **Grado / Nota / Intervalo**, **mástil vertical opcional**, **modo para zurdos**, patrón **Recorrido por el mástil** con opción **Escala diagonal (3NPS)**, opción **Repetir la nota del giro** en terceras/grupos, ficha armónica con **acordes de cada grado** (`T/S/D`) o **acordes compatibles**, **escalas relativas**, rasgueo de acordes y enlace al diccionario, generación determinística en `PPQ = 960` con batería y **Acorde pedal o Progresión del modo**, y **26 ejercicios curados de fábrica** listos sin conexión (escalas, modos, blues 12 compases, líneas de bajo, rasgueo, galope Drop D, 7 cuerdas, CAGED y cadencia andaluza; [Specs 010](./docs/specs/010-generador-escalas-modos-arpegios.md), [015](./docs/specs/015-diapason-completo-y-posiciones.md), [016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md), [019](./docs/specs/019-afinaciones-personalizadas.md) y [020](./docs/specs/020-contenido-de-fabrica-y-notacion.md)) |
| **Catálogos Externos y Filtro por Instrumento** | Esquema `CatalogManifestV1` validado contra HTML/rutas inseguras, conexión HTTPS manual, importación/exportación 100% *offline* vía `.zip`, botón **«Agregar catálogo de ejemplo»** (*Ejemplos Endurend*, generado 100% en memoria sin red), cero peticiones automáticas y filtro persistente de instrumento con selección automática de pista ([Specs 011](./docs/specs/011-catalogos-externos-json.md) y [020](./docs/specs/020-contenido-de-fabrica-y-notacion.md)) |
| **Diapasón en Vivo, ChordPro y Tono de Referencia** | Diapasón/Teclado en tiempo real con coloreado modal por grados, visor `.cho` con **Capo 0–12** y diagramas `ChordDiagram`, **Modo Guiado** de pista sobre el afinador `MPMDetector + QIFFT`, tonos guía Web Audio calibrados al `A4` vigente e impresión vectorial limpia (`@media print` en ChordPro y diálogo PDF en partituras) ([Spec 012](./docs/specs/012-herramientas-practica-integradas.md) y [Spec 030](./docs/specs/030-exportar-partituras-a-pdf.md)) |
| **Modo Edición / Estudio (`Guitar Pro`)** | Edición por teclado (`0–9` en `400 ms`), **Command Bus** reversible (`Undo/Redo` y lotes), semáforo y completado exacto de silencios `PPQ = 960`, `Alt+↑/↓` entre cuerdas, *copy-on-write*, inspector multipista, teclado táctil `0–24`, Web MIDI opcional y autoguardado local ([Spec 013](./docs/specs/013-editor-tablaturas-nucleo.md)) |
| **Edición Avanzada, Exportación y *Beat-Mapper*** | Curvas vectoriales de *Bend/Whammy* (`1/2`, `Full`, `Release`, `Pre-bend`, `Hold`), polifonía `Voz 1 / Voz 2`, paleta GM de batería, editor `ChordPro` dividido, exportación *offline* sin marcas de agua (`.gp`, `MusicXML 4.0` `.musicxml`/`.mxl` con cambios por compás, repeticiones, ligaduras, `<tuplet>`, técnicas, dinámicas, `<harmony>`, letras y `<swing>`, `.alphatex`, `.mid` SMF Tipo 1 fiel con repeticiones/casillas hasta 8 pasadas, ligaduras fundidas, *swing* `2:1`, RPN `±12 st`, velocidades expresivas y CC7/CC10, `.cho` y **PDF vectorial sin recortes** desde Práctica o Estudio), sincronizador manual de audio local (*Tap-Sync* `B` + estiramiento *WSOLA* `15%–150%` sin `SharedArrayBuffer`) y comparador de revisiones `Diff A/B` ([Spec 014](./docs/specs/014-edicion-avanzada-exportacion-y-beat-mapper.md), [Spec 021](./docs/specs/021-exportadores-fieles-y-microfono.md) y [Spec 030](./docs/specs/030-exportar-partituras-a-pdf.md)) |
| **Rango de frecuencias** | **`25 Hz` a `2000 Hz`** — detecta un `A0` (`27.5 Hz`) hasta ~165 cents bajo de tono, así que cubre bajo de 4, 5 y 6 cuerdas (`B0 = 30.87 Hz`, `E1 = 41.20 Hz`, *Drop A*) y guitarra de 6, 7 y 8 cuerdas en todo el diapasón |
| **Precisión algorítmica** | **`< 0.03 cents`** de `A0` a `B6` con señales armónicas sin ruido a 44.1/48 kHz, **`< 0.05 cents`** con el pipeline completo (filtros + decimación) a 44.1, 48, 88.2, 96 y 192 kHz, **`< 0.08 cents`** con fundamental atenuada y error RMS **`< 0.5 cents`** con ruido blanco a ~26 dB de SNR (*verificado por la suite automatizada*). En cuerdas reales, la inarmonicidad hace que el 2º armónico suene apenas agudo: cuando la fundamental es muy débil y se refina sobre él, la lectura puede quedar ~0.3 cents (guitarra) a ~1.5 cents (bajo grave) alta |
| **Sensibilidad de entrada** | Puerta RMS base **`0.0035`** en Automático (claridad mínima `0.72`; para enganchar una nota desde silencio, `0.75`) y **`0.0025`** (claridad `0.58`, rango `-11.5 / +5 st`) en modo Manual para cuerdas suaves o muy flojas |
| **Escala auto-rango (Manual)** | Cambia automáticamente entre **Escala Amplia (`±6 semitonos`)** cuando la cuerda está lejos (`> ±55 ct`) y **Escala Fina (`±50 cents`)** al acercarse (`< ±46 ct`) |
| **Bloqueo `✓ AFINADO` (Schmitt trigger)** | Entrada en **`±2.5 cents`** con histéresis de retención hasta **`±4.0 cents`** (evita parpadeos de color), acompañado de visor estroboscópico continuo con zona muerta fina en `±0.35 cents` |
| **Calibración de referencia (`A4`)** | Ajustable entre **`415.0 Hz` y `466.0 Hz`** en pasos de `0.1` / `0.5` / `1 Hz` (con accesos directos a `430`, `432`, `440`, `442` y `444 Hz`), persistida en `localStorage` |
| **Ventana y tasa de análisis** | Ventana deslizante de **`8192` muestras** (~`170.7 ms` a `48 kHz`) con avance (*hop*) de **`1024` muestras** (~`21.3 ms` = **~46.9 lecturas/segundo**) en hilo dedicado `AudioWorklet`. A 88.2, 96 o 192 kHz la señal se **decima** (×2 o ×4) después del pasa-bajos, así que el análisis siempre corre a 44.1/48 kHz |
| **Precisión numérica interna** | Coma flotante IEEE-754 de **64 bits (`Float64Array`)** desde el filtrado hasta el refinamiento, sin asignaciones grandes en tiempo real. Costo medido de un análisis: **2.35–2.41 ms** (mediana de 7 tandas de 300 cuadros, dos corridas del 07/12/2026) en una PC de escritorio (`npm run bench`) |

---

## 2. Arquitectura del Motor DSP (Precisión + Estabilidad de Pedal)

Los afinadores convencionales suelen emplear una FFT simple o autocorrelación de 32 bits con interpolación parabólica sobre ventanas cortas, lo que provoca saltos de octava, falta de ciclos en graves de bajo (`B0` / `E1`), sesgo en agudos o una aguja nerviosa imposible de clavar en salas reales con micrófono.

Este programa resuelve ambos frentes (máxima precisión e inmunidad acústica) mediante una cadena DSP de 4 etapas (`src/audio/pitch-worklet.ts` y `src/core/dsp/`):

1. **Pre-filtrado Pasa-Banda Butterworth (`24 Hz – 1800 Hz`):**
   * Dos filtros *Biquad* de 2º orden en cascada eliminan golpes graves sub-audibles (mesa/viento) y ruido agudo (soplido/ventiladores/trastes) antes de analizar el período. A tasas de muestreo altas, la señal filtrada se decima a ~44.1/48 kHz (`src/core/dsp/frontend.ts`).
2. **`Float64` FFT-MPM (`McLeod Pitch Method` acelerado por Wiener–Khinchin):**
   * Elimina el *offset* DC y aplica una puerta de ruido **RMS** (`minRms = 0.0035` en Automático; `0.0025` en Manual).
   * Calcula la autocorrelación lineal exacta en $O(N \log N)$ con una **FFT Radix-2 propia** (`src/core/dsp/fft.ts`) sobre `16384` puntos lógicos, empaquetando la señal real en una FFT compleja de `8192` puntos (la mitad del costo), combinada con la recurrencia exacta de energía de McLeod & Wyvill para obtener la **NSDF (*Normalized Square Difference Function*)**. Al basarse solo en la energía periódica, es inmune a ecos y desfases acústicos de sala.
   * En **modo Manual**, restringe la búsqueda de períodos entre **`-11.5` y `+5` semitonos** alrededor de la **Nota objetivo** (con `clarityThreshold = 0.92`), permitiendo afinar cuerdas muy flojas o recién colocadas sin quedarse mudo ni saltar al 2º armónico. En **modo Automático**, extrae el primer *key maximum* que alcanza el `90%` del pico global para evitar saltos de octava.
3. **Refinamiento Espectral de Log-Magnitud QIFFT con Ventana Blackman–Harris de 4 términos:**
   * Opera únicamente sobre la magnitud `|X(ω)|` de las `8192` muestras completas (sin derivadas de fase sensibles a ecos de sala) mediante interpolación cuadrática de 0.25 bin alrededor de la fundamental —o del 2º armónico cuando la fundamental es muy débil—, logrando rechazo lateral **> 92 dB** y precisión **`< 0.03 cents`** (medida en toda la suite). El paso entre fundamental y 2º armónico tiene **histéresis** (entra con la fundamental bajo el 40% del armónico y sale sobre el 50%), así la lectura no salta durante el *sustain*.
4. **Estabilizador y Bloqueo Tipo Pedal (`src/core/dsp/smoother.ts` y `src/core/music/notes.ts`):**
   * **Supresión de ataque (*attack blanking*):** ignora transitorios bruscos al volver a golpear con la púa una nota que todavía suena (`~45 ms`). El primer golpe desde silencio no se suprime, para no demorar la primera lectura: el promedio recortado y el EMA absorben ese ataque en ~0.5 s.
   * **Media recortada intercuartil de 12 cuadros (`~255 ms`):** ordena las últimas lecturas, descarta el 25% superior e inferior de batidos acústicos y promedia el núcleo central, seguido de un EMA de doble velocidad (`0.085` en reposo para clavar la aguja, `0.30` al girar la clavija).
   * **Histéresis *Schmitt trigger*:** sostiene el nombre de la nota hasta `±56 cents` entre semitonos y el estado `✓ AFINADO` entre `±2.5 cents` (entrada) y `±4.0 cents` (salida).

---

## 3. Cómo leer la pantalla del pedal

* **Visor Estroboscópico Superior:** las bandas luminosas se desplazan hacia la **izquierda** cuando la nota está baja (*flat*), hacia la **derecha** cuando está alta (*sharp*), y **se detienen por completo** dentro de **`±0.35 cents`**. Es la referencia más fina para calibrar quintaje/octavación.
* **Arco LED Auto-Rango, Aguja Amortiguada y Flechas (`▶` / `◀`):** en Automático y ajuste fino cubre de `-50` a `+50 cents`, encendiendo el verde esmeralda **`✓ AFINADO`** en **`±2.5 cents`** (retenido hasta `±4.0 cents`). En modo Manual, si la cuerda está a más de `±55 cents`, el arco pasa a **Escala Amplia (`±6 semitonos`)** para seguir el movimiento de la aguja desde lejos hasta volver a `±46 cents`.
* **Selector `MODO DE AFINACIÓN` (`AUTOMÁTICO` / `MANUAL`):** en **Automático** identifica libremente cualquier nota. En **Manual**, elegí **Instrumento** y **Afinación** (con **«Recientes»** arriba y **«Mis afinaciones»** / **«+ Crear afinación…»** para armar afinaciones propias cuerda por cuerda): verás las notas de cada cuerda (de grave a agudo), qué cuerdas cambian respecto de la estándar (p. ej. `6ª: E2 → D2 (−2 st)`) y avisos como **«Sube la tensión»** (Open C, E y A). Tocá el botón de una cuerda para fijarla como objetivo, o elegí libremente **Nota + Octava** (`A0`–`B5`). En ambos casos el DSP se acota entre `-11.5` y `+5` semitonos. El modo, el instrumento, la afinación y la nota objetivo quedan guardados en `localStorage`.
* **Modo Octavación y Curva de afinación (`4 s`) ([Spec 026](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md)):** desde **«Octavación»**, elegí referencia por **cuerda al aire** o **armónico del traste 12** (persistida en `localStorage`) y medí cuerda por cuerda en dos pasos (`1 s` de lectura estable tras descartar `150 ms` de ataque) para obtener la desviación de octava (tolerancia `±2 cents`), la dirección de ajuste de la silleta (*hacia atrás* / *hacia adelante*, recordando aflojar antes) y el resumen de sesión (plegable en móvil). El interruptor **«Curva de afinación»** muestra en `<canvas>` los últimos `4 s` (`±25 cents`, banda esmeralda `±2.5 cents` y marcas ámbar de ataque) junto al resumen **Ataque → sustain** sin asignaciones por cuadro.
* **Secciones (`AFINADOR` / `ACORDES` / `METRÓNOMO` / `TABLATURAS`):** la barra superior cambia de sección. Cada una tiene su dirección (`#/afinador`, `#/acordes/diccionario`, `#/acordes/identificar`, `#/metronomo`, `#/tablaturas`), así que el botón «Atrás» del navegador o de Android vuelve a la anterior. Un coordinador (`AudioArbitrator`) detiene metrónomo o tablaturas al abrir el micrófono del afinador ([Spec 006](./docs/specs/006-navegacion-por-secciones.md) y [Spec 008](./docs/specs/008-motor-tablaturas-y-modelo-canonico.md)).
* **Atajo en escritorio (`PC`):** la barra **Espaciadora** activa o detiene el micrófono en el Afinador (y arranca o para el metrónomo en su sección) sin soltar el instrumento. Después de hacer clic con el mouse en un botón, `Espacio` sigue funcionando como atajo y no repite ese botón. Diseño responsivo en consola de 2 columnas en pantallas `>= 900px` y vertical de 1 columna en móviles.
* **Acordes → Diccionario:** elegí afinación, raíz, tipo y **bajo** (fundamental, inversiones o bajo ajeno como `C/D`). La ficha muestra el cifrado con la inversión (`Am7/C (1ª inversión)`); el nombre completo («A menor séptima, con bajo en C (1ª inversión)») aparece en una leyenda al pasar el puntero, enfocar con `Tab` o tocar el cifrado, y se cierra con `Esc` o tocando fuera ([Spec 039](./docs/specs/039-nombres-de-notas-en-ingles.md)). También muestra la fórmula y las notas escritas. En **«Todas»**, las 12 digitaciones iniciales muestran primero las abiertas reales y reparten el resto por todas las zonas del mástil (`1–5`, `5–9`, `9–12`, `12+`), y podés filtrar por zona o tocar **«Mostrar más digitaciones»** para sumar de a 12 hasta ver todas ([Spec 032](./docs/specs/032-diccionario-digitaciones-en-todo-el-mastil.md)), ver la etiqueta de **forma movible** (`forma de E`, `forma de A`…) y tocar **«▶ Escuchar»** para rasguear el acorde. Los diagramas van de la cejuela hacia el agudo, con `×`/`○`, cejilla, cifrado (`x32010`) y puntos rotulados con el grado o la nota (la raíz en ámbar).
* **Acordes → Identificar:** mástil horizontal (con la cuerda más grave abajo, como en las tablaturas): tocá un traste por cuerda o usá el botón fijo **`○ / ×`** junto a la cejuela para marcar al aire o silenciar (con vista `0–15` o **mástil completo**, **modo zurdo** y flechas en teclado). Podés tocar **«▶ Escuchar»** para oír la forma marcada, y arriba o a la derecha aparece la mejor lectura con sus notas y grados, hasta 3 lecturas alternativas, un botón para abrirla (incluido su bajo) en el diccionario y **«Agregar a la lista»**, que la suma a la pestaña Tonalidad.
* **Acordes → Oído:** entrenamiento auditivo de **intervalos**, **acordes** y **modos** con 4 niveles cada uno (de «3ª mayor / 3ª menor», «mayor / menor» y «jónico / eólico» hasta los 12 intervalos más la octava, 11 tipos de acorde y los 7 modos griegos) o un conjunto **personalizado** de al menos 2 opciones. Los intervalos se tocan ascendentes, descendentes o armónicos; los acordes, rasgueados o arpegiados, y los modos, como escala de una octava seguida del acorde de la tónica, sobre una tónica al azar. **«Escuchar» / «Repetir»**, «Tocar la referencia» (la nota más grave), opciones con ✓ / ✗ (un error toca lo que elegiste), «Mostrar respuesta» con las notas escritas y puntaje de la sesión con racha y resultados por opción. Atajos: `Espacio`, `1`–`9` y `Enter`. Con el afinador escuchando no suena, y si el metrónomo está andando lo pausa para que la pregunta se oiga sola. Las preferencias se guardan en `endurend_ear_training` ([Spec 034](./docs/specs/034-entrenamiento-auditivo.md)).
* **Acordes → Tonalidad:** escribí de 2 a 8 cifrados separados por espacios o comas (`Am F C G`; los que no reconoce quedan marcados con «No reconozco “X”») o sumalos desde Identificar, reordenalos con `←`/`→` y la app ordena las 24 tonalidades mayores y menores por cuántos acordes contienen, si el primer o el último acorde es la tónica, si hay cadencia `V → I` y por armadura más simple. Cada candidata muestra el número romano y la función de cada acorde (en menor, comparados con la mayor como en el Gimnasio: `i ♭VI ♭III ♭VII`; cuentan también `V`, `V7` y `vii°7` de la armónica), marca los acordes «fuera de la tonalidad», abre su relativa y abre el **Gimnasio** ya en esa tónica y escala (`#/tablaturas/escalas?raiz=A&escala=aeolian`). Se ven 3 candidatas en celular y 5 en escritorio, más «Ver más tonalidades»; la lista se guarda en `endurend_key_finder` ([Spec 035](./docs/specs/035-tonalidad-a-partir-de-acordes.md)).
* **Acordes → Tonalidad → Escalas para improvisar:** para la tonalidad elegida (la mejor, o la que marques con «Escalas para improvisar»), **«Toda la progresión»** sugiere la escala de la tonalidad (más la **menor armónica** si aparece su `V7`), la pentatónica con su relativa, el blues con su nota de paso y los modos con tónica en el primer o el último acorde. **«Acorde por acorde»** da una escala principal y hasta 2 alternativas para cada acorde (`G7` → G mixolidio; `E7` en A menor → E frigio dominante o E alterada; un acorde fuera de la tonalidad, la escala del catálogo que lo contiene y comparte más notas con ella). Resalta las notas del acorde con `●`, subraya la **nota a evitar** («Evitá F: choca con la 3.ª de C.»), explica por qué sirve cada escala y tiene **«Abrir en el Gimnasio»** y **«▶ Escuchar la escala»** (sube y baja una octava; no suena mientras el afinador escucha). En celular, un selector entre las dos vistas y 4 escalas más «Ver más escalas»; desde `1100 px`, las dos vistas en columnas. La vista elegida se guarda en `endurend_key_finder` ([Spec 040](./docs/specs/040-escalas-para-improvisar.md)).
* **Acordes → Progresiones:** armá una progresión con los botones por grados (`I ii iii IV V vi vii°`; en menor, `i ii° ♭III iv v V ♭VI ♭VII`, en tríadas o séptimas), escribiendo cifrados (`C G Am F`) o con una plantilla: «Pop (I–V–vi–IV)», «Blues de 12 compases», «ii–V–I», «Andaluza», «Canon» o la progresión del modo que tengas en el Gimnasio. Cada ficha muestra cifrado y grado (`Am · vi`) y dura `½`, `1`, `2` o `4` compases. Al tocarla, se puede mover, quitar o abrir en el diccionario. **«▶ Reproducir»** la toca en bucle sobre **el metrónomo** (su tempo, compás, LED y barra mínima), con rasgueo «Un golpe por compás», «Uno por pulso» o «Abajo–arriba en corcheas» y volumen propio de los acordes. La ficha que suena se resalta, con «Compás 3/8 · Sigue: G». Un cambio en la lista entra en el compás siguiente. **«Transponer»** (`−6..+6`) cambia lo que suena; **«Capo»** (`0..12`) muestra la forma a tocar («con capo 3: Em»). `Espacio` reproduce o detiene. La progresión y hasta 50 guardadas con nombre quedan en `endurend_progression` y viajan en el backup ([Spec 036](./docs/specs/036-progresiones-para-acompanar.md)).
* **Metrónomo:** elegí uno de los **11 accesos rápidos** o cualquier compás (`1–32` sobre `2, 4, 8, 16`), ajustá el tempo con su figura de pulso (`𝅗𝅥`, `♩`, `♩.`, `♪`, `♪.`, `𝅘𝅥𝅯`) o marcándolo con **Tap** (tecla **`T`**), tocá cada **LED-botón** para alternar **fuerte / normal / silencio**, elegí agrupaciones (o escribí una propia como `3+3+2+3`), subdivisión (corcheas, tresillos, semicorcheas o seisillos), sonido (`Clásico`, `Madera`, `Cencerro`, `Pitido`), volumen y herramientas plegables de **subida progresiva** y **compases mudos**. Sigue sonando si pasás a otra sección: un **LED en la pestaña «Metrónomo»** marca el pulso y una **barra mínima** muestra tempo y compás con un botón **«■ Detener»** ([Spec 027](./docs/specs/027-metronomo-visible-fuera-de-su-seccion.md)). **Se detiene al activar el micrófono** del afinador (que captura audio crudo y escucharía los clics) o al reproducir una tablatura, y lo avisa.
* **Exportar partituras a PDF ([Spec 030](./docs/specs/030-exportar-partituras-a-pdf.md)):** en **Tablaturas → Práctica** (botón **«Imprimir / PDF»**) o en **Estudio → Exportar → PDF**, elegí hoja (`A4` o `Carta`), orientación (`Vertical` u `Horizontal`), pistas (`Pista actual`, `Todas` o `Elegir`), notación (`Tablatura`, `Tablatura + pentagrama` o `Pentagrama`), tamaño (`70 %` a `110 %`), encabezado opcional y numeración *«Página N de M»*. Al tocar **«Generar PDF»**, la app maqueta la partitura al ancho exacto del papel sin carga diferida ni pérdida de posición en Práctica, y abre el diálogo nativo del sistema (**«Guardar como PDF»**) tanto en web/PWA (`window.print()`) como en la app instalada Android (`PrintPlugin` nativo). En **Acordes / Capo (`ChordPro`)**, el botón **«Imprimir / PDF»** imprime las cifras y letras limpias sin bordes ni controles.
* **Ajuste `PITCH / CALIBRACIÓN` (`A4`):** cambiar `A4` (por ejemplo a **`430 Hz`**) recalcula instantáneamente las frecuencias objetivo de las 12 notas en todas las octavas (`f = A4 · 2^((midi - 69) / 12)`).

---

## 4. Aspectos Importantes para su Funcionamiento Correcto

### A. Requisito de Contexto Seguro (`HTTPS` o `localhost`)
Por seguridad estándar de los navegadores modernos (Chrome en Android, Firefox, Safari), el acceso al micrófono (`navigator.mediaDevices.getUserMedia`) y el bloqueo de pantalla activa (`Screen Wake Lock`) **solo se habilitan bajo `https://` o `http://localhost`**.
* Si abrís la app por una IP de red local sin cifrar (como `http://192.168.1.x:5173`) en Android, el navegador bloqueará el micrófono.
* **Solución en desarrollo local por USB:** usá el comando `npm run android:usb` (`adb reverse`), que expone `http://localhost:5173` directamente dentro del teléfono Android como origen seguro.
* **Solución al desplegar:** alojándola en **GitHub Pages** o cualquier servidor con HTTPS, o compilándola como `.apk` con Capacitor (`androidScheme: "https"`).

### B. Captura de Audio Crudo y Muestreo Nativo
* La aplicación desactiva explícitamente los filtros telefónicos del sistema (`echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`). Sin esto, el procesador de voz del celular cortaría el *sustain* de la cuerda tras medio segundo.
* El motor lee dinámicamente `AudioContext.sampleRate` (`48000 Hz` en la mayoría de dispositivos Android, `44100 Hz` en algunas interfaces de PC) para evitar cualquier error sistemático de afinación.
* Si el micrófono se desconecta (`ended`) o el sistema interrumpe el contexto de audio y no logra reanudarse con la app visible, el afinador detiene la captura, libera los recursos y muestra un aviso claro para reintentar ([Spec 021](./docs/specs/021-exportadores-fieles-y-microfono.md)).
* Al iniciar la captura, `TunerEngine` inspecciona `MediaStreamTrack.getSettings()`: si el navegador o sistema operativo mantiene activos `echoCancellation`, `noiseSuppression` o `autoGainControl`, muestra un aviso no bloqueante con instrucciones de revisión; en escritorio (`>= 900 px`), el panel **Diagnóstico de entrada** informa frecuencia de muestreo real, factor de decimación, tasa de análisis y estado real de cada filtro ([Spec 026](./docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md)).

### C. Recomendaciones Acústicas para Máxima Precisión (Guitarra y Bajo)
1. **Muteá las cuerdas que no estés afinando:** la vibración por simpatía de cuerdas al aire cercanas puede introducir batidos acústicos reales.
2. **Afiná siempre subiendo hacia la nota:** si te pasaste de agudo, aflojá un poco por debajo de la nota y subí tensando hasta detener el estroboscopio; así el engranaje de la clavija queda trabado sin juego mecánico.
3. **Ataque suave y lectura en el *sustain*:** al golpear fuerte una cuerda con púa, la tensión extra del desplazamiento inicial sube momentáneamente la nota entre `5` y `15 cents` (fenómeno físico real de cualquier cuerda); la nota verdadera de afinación es la que se estabiliza medio segundo después del ataque.
4. **Bajo eléctrico desenchufado vs. amplificado:** un cuerpo sólido desenchufado irradia muy poca energía acústica en `B0 (30.9 Hz)` o `E1 (41.2 Hz)`. Si afinás con el micrófono interno del celular sin amplificador, apoyá o acercá el teléfono al puente/pala o tocá el armónico natural del traste 12; con amplificador o interfaz de audio funciona directo en todo el registro.

### D. Accesibilidad (WCAG 2.2 AA — Spec 024)
* **Contraste y color + forma:** todos los pares texto/fondo de `src/index.css` superan `4,5:1` y los gráficos/bordes/LEDs superan `3,0:1` (verificado por [`src/a11y-contrast.test.ts`](./src/a11y-contrast.test.ts)). Los diagramas de mástil y acordes distinguen cada papel armónico por **forma** además de color (doble anillo en tónica/raíz, cuadrado redondeado en acorde, rombo en característica modal y círculo en escala) con bordes opacos en notas atenuadas.
* **Nombres de notas:** toda la app nombra las notas con las letras `C D E F G A B` (con `♯`, `♭`, `𝄪`, `𝄫` y octava cuando importa: `E2`): afinador, diccionario, identificador, posiciones CAGED del Gimnasio (`4 · Am`, «forma de Am»), relativas («D dórico = 2.º modo de C mayor») y descripciones de afinaciones. Los lectores de pantalla reciben la forma hablada («C sostenido», «B bemol», «E 2») ([Spec 039](./docs/specs/039-nombres-de-notas-en-ingles.md)).
* **Lector de pantalla y avisos sonoros opcionales:** los diagramas SVG (`ChordDiagram`, `ScaleNeckMap` y `LiveFretboard`) exponen descripciones en español cuerda por cuerda (`describeVoicing`, `describeScalePosition` y `describeFretboardState`), los lienzos del afinador llevan `aria-hidden="true"` con una región `aria-live="polite"` limitada como máximo a **1 actualización por segundo** al cambiar nota o estado, y el reproductor de Práctica anuncia únicamente al pausar o saltar de compás. En el Afinador, el interruptor **«Avisos sonoros de afinado»** (desactivado por defecto) emite tonos breves (~`880 Hz` al afinar / ~`440 Hz` al salir de tolerancia) silenciando el micrófono `150 ms` para evitar retroalimentación.
* **Reducir movimiento (`prefers-reduced-motion: reduce`):** desactiva transiciones CSS, ubica la aguja sin amortiguación con barra estática en el estroboscopio y configura `ScrollMode.OffScreen` (salto por sistema) en Práctica.
* **Teclado y áreas táctiles móviles:** botón **«Atajos de teclado»** en todas las secciones, atajo **`F`** para mostrar u ocultar el diapasón/teclado en vivo en Práctica, franjas de posición navegables con teclado, diálogos modales con trampa de foco (`Tab`/`Shift+Tab`), cierre con `Esc` y retorno al disparador, y controles interactivos con tamaño mínimo **44 × 44 px** en pantallas móviles (`< 900 px`).

---

## 5. Instalación, Desarrollo y Pruebas

### Requisitos
* `Node.js >= 22.12` (lo exigen Vite 8, Vitest 5 y `@capacitor/cli` 8; el CI y el `.nvmrc` usan Node 24) y `npm`. Con una versión menor, npm omite el binario nativo de Rolldown y Vite no arranca.
* Opcional para depuración por cable en Android: `adb` (*Android Debug Bridge*).

### Comandos principales

```bash
# Instalar dependencias
npm install

# Ejecutar la suite automatizada completa de tests
npm test -- --run

# Medir cobertura de líneas y verificar umbrales mínimos (90/70/50/40 %)
npm run coverage

# Revisar el código con oxlint (reglas de hooks/React y errores comunes)
npm run lint

# Auditar dependencias de producción (en CI exige 0 vulnerabilidades moderadas o superiores)
npm audit --omit=dev --audit-level=moderate

# Pruebas de extremo a extremo (Playwright): recorridos en Chromium (412×915, 1440×900 y
# /afinador/), Firefox (1440×900) con micrófono simulado, guardas de red/consola,
# «prueba del mono» y auditoría automática axe WCAG 2.2 AA (Spec 028).
# La primera vez: npx playwright install chromium firefox
npm run e2e

# Ver cada paso de los recorridos en la interfaz de Playwright
npm run e2e:ui

# Medir el costo de un análisis del detector (referencia, no bloqueante)
npm run bench

# Iniciar servidor de desarrollo
npm run dev

# Reenviar puerto seguro por USB a un teléfono Android conectado con Depuración USB
npm run android:usb

# Verificar tipos TypeScript y compilar versión de producción PWA offline en dist/
npm run build
```

Para instalarla **sin conexión** en Android: abrí la app en Chrome (`localhost:5173` por USB o tu URL HTTPS), tocá el menú `⋮` → **«Instalar aplicación» / «Agregar a la pantalla principal»**. El *Service Worker* guarda el afinador, los acordes y el metrónomo en la primera visita (`666,80 KiB`, `27` archivos). La sección Tablaturas (motor `alphaTab`, SoundFont y fuente de partituras, unos `5,5 MB`) se guarda la primera vez que la abrís con conexión; desde ahí también funciona sin red.

**Red:** la app no hace pedidos a otros servidores, salvo cuando vos conectás un **Catálogo Externo** por `https://` y tocás «Conectar» o «Descargar» ([Spec 011](./docs/specs/011-catalogos-externos-json.md)). Esas descargas tienen tope (`5 MB` el `catalog.json`, `32 MB` cada partitura) y los `.zip` se rechazan si descomprimidos superan `256 MB`. La variante `offline` para Android (`VITE_OFFLINE_ONLY=1`, destinada a F-Droid) excluye del bundle ese código remoto y omite el permiso `INTERNET` del sistema operativo ([Spec 025](./docs/specs/025-android-y-publicacion.md)).

---

## 6. Despliegue en GitHub Pages y Empaquetado Libre (`.apk` para F-Droid / GitHub Releases)

### A. Publicación Web PWA en GitHub Pages (automática)
El repositorio incluye el flujo [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml):
1. En GitHub, abrí **Settings → Pages** y en **Build and deployment → Source** seleccioná **GitHub Actions**.
2. Cada `push` a `main` ejecuta la suite completa de tests de precisión, compila la PWA ajustando automáticamente `VITE_BASE_PATH=/afinador/` y la publica con **HTTPS** en **[https://gez-schegtel.github.io/afinador/](https://gez-schegtel.github.io/afinador/)**.
3. Desde Android, abrí esa URL en Chrome/Firefox/Brave y seleccioná **«Instalar aplicación»** para tenerla con ícono propio y uso **100% sin conexión** (Tablaturas, después de abrirla una vez con conexión).

### B. Compilación Automática del `.apk` Libre en CI/CD (GitHub Actions + F-Droid)
El proyecto incluye la capa nativa `android/` (libre del plugin propietario `google-services`, sin bloques cifrados `dependenciesInfo`, con respaldo nativo `KeepScreenOnPlugin` solo cuando hay audio activo y dos *flavors* `full` / `offline` en `android/app/build.gradle`) junto con el pipeline [`.github/workflows/build-apk.yml`](./.github/workflows/build-apk.yml):

* **Dos variantes de APK:**
  * **`full` (`afinador-<ver>-full.apk`):** incluye permiso `INTERNET` para conectar **Catálogos Externos** por `https://` bajo demanda del usuario.
  * **`offline` (`afinador-<ver>-offline.apk`, F-Droid):** compilada con `VITE_OFFLINE_ONLY=1` y sin permiso `INTERNET` en el manifiesto (verificado en cada corrida con `aapt dump permissions` y en la suite con [`src/offline-bundle.test.ts`](./src/offline-bundle.test.ts)). Solo importa catálogos por `.zip` local o catálogo de ejemplo en memoria.
* **En cada `push` a `main` (o manualmente desde Actions):** GitHub Actions ejecuta la suite completa, sincroniza Capacitor y compila ambos `.apk` (disponibles en el artefacto `afinador-apks` junto con sus `.sha256`).
* **Metadatos Fastlane y capturas reproducibles:** [`fastlane/metadata/android/`](./fastlane/metadata/android/) contiene título, descripciones, *changelog* `100.txt`, ícono y capturas móviles (`412×915`) en `es-AR` y `en-US`, regenerables sin dependencias externas mediante `npm run build && node scripts/capturas.mjs`.
* **Verificación en teléfono Android real:** seguí el protocolo de 8 pruebas y completá la tabla de resultados en [`docs/verificacion-android.md`](./docs/verificacion-android.md).
* **Publicación automática en GitHub Releases:** al crear y subir una etiqueta de versión:
  ```bash
  git tag v0.1.0
  git push origin v0.1.0
  ```
  el workflow compila los `.apk` `full` y `offline` y crea automáticamente el *Release* público en GitHub adjuntando los cuatro archivos (`*.apk` y `*.apk.sha256`).
* **Checklist para publicar una versión `vX.Y.Z`:**
  1. Actualizar `version` en `package.json` (SemVer) y, en `android/app/build.gradle`, `versionName "X.Y.Z"` y `versionCode` = `X·10000 + Y·100 + Z` (`0.1.0 → 100`, monótona creciente para F-Droid). El test [`src/version.test.ts`](./src/version.test.ts) falla si no coinciden.
  2. Configurar los *Secrets* de firma (ver abajo): **los tags `v*` fallan a propósito sin ellos**, para no publicar un `.apk` con una firma debug irrepetible que impediría actualizar.
  3. Crear y subir el tag (`git tag vX.Y.Z && git push origin vX.Y.Z`).
* **Firma criptográfica propia (obligatoria para versiones publicadas):**
  Si configurás los *Secrets* del repositorio (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`), el CI firmará automáticamente el `.apk` con tu llave privada. Sin ellos, los builds de `main` usan una firma de respaldo para probar el `.apk` de inmediato (cada build tiene una firma distinta, así que no se actualizan entre sí); los tags de versión, en cambio, se detienen con un error.
  Para generar tu propio keystore una sola vez en Linux:
  ```bash
  keytool -genkeypair -v -keystore release.jks -keyalg RSA -keysize 4096 -validity 10000 -alias afinador
  base64 -w 0 release.jks   # Copiar salida en Secret ANDROID_KEYSTORE_BASE64
  ```

---

## 7. Hoja de Ruta y Desarrollo Basado en Especificaciones (Specs)

- **Hoja de ruta y avance del proyecto:** revisá [`ROADMAP.md`](./ROADMAP.md) para ver todo lo completado hasta el momento y los próximos hitos planificados.
- **Especificaciones de nuevas funcionalidades (`Specs`):** cada nueva idea o mejora se diseña primero en [`docs/specs/`](./docs/specs/README.md) usando la plantilla [`docs/specs/000-plantilla.md`](./docs/specs/000-plantilla.md).
- **Reglas de arquitectura y calidad para asistentes IA:** las invariantes de DSP, UI, pruebas y publicación libre están asentadas en [`GEMINI.md`](./GEMINI.md) y enlazadas en [`CLAUDE.md`](./CLAUDE.md).
- **Pendientes manuales y verificaciones en dispositivo:** todas las pruebas con hardware real, lectores de pantalla, claves de firma y pasos de publicación a cargo del mantenedor se centralizan en [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md).

---

## Licencia

Este proyecto es **Software Libre** distribuido bajo los términos de la licencia **GNU General Public License v3.0 o posterior (`GPL-3.0-or-later`)**. Consultá el archivo [LICENSE](./LICENSE) para el texto completo.
