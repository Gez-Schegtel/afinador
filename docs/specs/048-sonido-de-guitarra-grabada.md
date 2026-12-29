# Spec 048 — Sonido de Guitarra Real: Eléctrica Limpia Grabada en «Escuchar» y en los Ejercicios

- **ID:** `048`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-22`
- **Áreas afectadas:**
  - Audio (`src/audio/pluck-synth.ts`, `reference-tone.ts`, `progression-player.ts`, `alphatab-runtime.ts` y un módulo nuevo)
  - Tablaturas (`src/core/tabs/scale-generator.ts`, `custom-exercise.ts`, `src/components/tabs/usePracticeAlphaTab.ts`, `editor/useEditorPreview.ts`)
  - PWA y APK (un archivo de sonido nuevo en `public/`)
- **Depende de:** [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md) (SoundFont propio), [Spec 012](./012-herramientas-practica-integradas.md) (tonos sintetizados), [Spec 034](./034-entrenamiento-auditivo.md), [Spec 036](./036-progresiones-para-acompanar.md) y [Spec 040](./040-escalas-para-improvisar.md)
- **Origen:** pedido del usuario del 22/12/2026 y elección de oído entre cinco opciones.

> **Pedido original:** «¿Se puede mejorar el sonido? No me gusta ese sonido sintético de las escalas. Se me hace muy feo» · **Elección:** «La limpia suena mejor.»

---

## 1. Problema / Motivación

La app tiene dos motores de sonido y ninguno suena a guitarra real:

1. **«Escuchar»** (`schedulePluck`): cuatro osciladores (fundamental triangular y armónicos 2, 3 y 4) con un pasabajos. Suena a pitido.
2. **Ejercicios del Gimnasio** (alphaTab): el banco `sonivox.sf2` con el programa `29` (Overdrive), fijo en `scale-generator.ts` y `custom-exercise.ts`.

## 2. Propuesta Funcional y UX (Móvil y PC)

Una misma guitarra eléctrica limpia, grabada nota por nota, en los dos lugares. Sin controles nuevos: cambia lo que se oye, igual en celular y en escritorio.

| Dónde | Hoy | Con este spec |
|---|---|---|
| Escalas de Tonalidad, Diccionario, Identificador, acordes del Gimnasio, Oído y Progresiones | Osciladores | Guitarra grabada |
| Nota al escribir en el editor, en pistas de guitarra | Osciladores | Guitarra grabada |
| Ejercicios del Gimnasio y de fábrica, en guitarra | Overdrive (`29`) | Guitarra grabada (`27`) |
| Partituras que ya piden «27 · Guitarra Eléctrica Clean» | Sonivox `27` | Guitarra grabada |
| Tono de referencia del afinador | Osciladores | **Igual:** tiene que ser exacto, y una cuerda grabada varía unos cents mientras suena |
| Bajo (ejercicios, diccionario y editor) | Sonivox `34` / osciladores | **Igual:** la nota más grave grabada es C2 y el bajo baja hasta B0 |
| Acompañamiento (pad, piano y batería) | Sonivox | Igual |

- **SoundFont propio ([Spec 009](./009-reproductor-practica-y-biblioteca-byot.md)):** si hay uno cargado, manda el del usuario y la guitarra grabada no se agrega.
- **Ejercicios ya guardados en la Biblioteca:** no se modifican; conservan el instrumento con el que se guardaron, que se puede cambiar en el inspector de pista.
- **Si el archivo no carga o el navegador no lo decodifica:** «Escuchar» usa el sonido actual y los ejercicios, el programa `27` de Sonivox. Nunca queda en silencio.
- **Persistencia / Estado:** nada nuevo.

## 3. Impacto Técnico (DSP / Audio / UI)

- **Archivo:** `public/sonidos/guitarra-limpia.sf3`, derivado de *EGuitarFSBS-clean bridge small* de [FreePats](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html) (`2026-08-07`, **CC0 1.0**, apto para GPL y F-Droid), con su aviso de licencia al lado. Se genera con un script versionado en `scripts/`: recorta el silencio inicial, corrige la afinación de cada muestra (venían corridas entre `−9` y `+4` cents) y comprime en Vorbis.
- **Tamaño:** `402 KB`, con `6 s` en las graves (hasta C4) y `4 s` en las agudas. Con `4 s` parejos eran `329 KB`, pero una redonda grave a `40 BPM` se corta. La descarga inicial de la PWA pasa de `822 KB` a `1233 KB` sin comprimir.
- **«Escuchar»:** módulo nuevo que lee el `.sf3` (lector puro y testeable en Node), decodifica las `13` muestras una sola vez y toca cada nota con `AudioBufferSourceNode`, transpuesta desde la muestra más cercana y calibrada al `A4` configurado. La carga empieza al abrir la sección, no al tocar el botón.
- **Ejercicios:** el mismo archivo se agrega al banco con `loadSoundFont(bytes, true)`. alphaTab usa el último banco que define un programa, así que reemplaza solo el `27`. «Reproducir» se habilita recién con el banco completo.
- **Volumen:** el script iguala todas las muestras entre sí; en la misma nota (G3), la guitarra grabada suena igual que el programa `29` de antes (`−22 / −24 / −26 dB` a `0,1 / 0,5 / 1 s`), así que no tapa el metrónomo ni el acompañamiento.
- **Offline:** el archivo entra en el *precache* de la PWA y en el APK. Sin pedidos externos.

**Verificado con un prototipo (22/12/2026, motor real de alphaTab en Node):**

- `13` notas entre E2 y D6 a menos de `±2 cents`;
- el programa `29` no cambia ni una muestra al agregar el banco;
- Chromium y Firefox decodifican las `13` muestras. **Safari no se pudo probar en esta máquina.**
- alphaTab ignora el banco **sin avisar** si el bloque de audio tiene largo impar: el script lo completa a par y un test lo controla.

**Alternativas descartadas:** guitarra jazz y española (el usuario eligió la limpia), cuerda simulada por cálculo, y el programa `27` de Sonivox.

## 4. Fuera de Alcance

- Selector de sonidos o varias guitarras.
- Bajo grabado: queda para otra spec si se encuentra uno libre y liviano.
- Cambiar el acompañamiento, la batería o el tono de referencia del afinador.

## 5. Criterios de Aceptación y Tests

- [x] Tests del lector `.sf3`: `13` muestras, licencia presente, bloque de audio de largo par, tamaño `<= 450 KB` y afinación de cada nota a `±3 cents`.
- [x] Test de regresión: el banco agregado suena en el programa `27` y deja igual el `29`.
- [x] Tests de «Escuchar»: usa la muestra más cercana, respeta `A4 = 432`, vuelve a los osciladores si falla la carga; bajo y afinador siguen con osciladores.
- [x] Los ejercicios de guitarra salen con `27` y los de bajo con `34`; las notas de los ejercicios de fábrica no cambian.
- [x] Con SoundFont propio cargado, no se agrega la guitarra grabada; al quitarlo, vuelve.
- [x] E2E: «Escuchar» suena sin conexión tras la primera visita; sin pedidos externos ni activos rotos en `/endurend-guitar-toolkit/`.
- [x] Prueba manual en el teléfono, anotada (la hace el usuario) en [`docs/pendientes-manuales.md`](../pendientes-manuales.md).
- [x] `README.md`, `ROADMAP.md`, notas en las Specs 010 y 012 e índice de specs.

## 6. Notas de Implementación (22/12/2026)

- **Archivos:** `scripts/generar-guitarra.mjs` (genera el banco; necesita `ffmpeg` y el `.sf2` original, que no se versiona), `src/audio/sf3-bank.ts` (lector puro), `src/audio/guitar-sampler.ts` («Escuchar») y `src/audio/score-soundfonts.ts` (partituras).
- **Error que ya existía, corregido acá:** al abrir una partitura, el SoundFont propio del usuario no llegaba a sonar. Se cargaba antes de que alphaTab creara el sintetizador y después alphaTab cargaba Sonivox por su cuenta. Ahora la app carga los bancos, una sola vez y en orden, con el primer `midiLoad`.
- **SoundFont propio dañado:** se avisa y la partitura vuelve al sonido de la app, en vez de quedar muda. El botón para quitarlo pasó de «Usar sonivox.sf2» a «Usar el sonido de la app».
- **Escalas en «Escuchar»:** una cuerda grabada no se apaga sola tan rápido como la síntesis, así que cada nota se corta al llegar la siguiente y la última queda sonando `1 s`.
- **Primer toque:** la guitarra tarda unos `90 ms` en quedar lista (escritorio) y se carga al abrir la sección. Si a los `1,5 s` no está, suena la síntesis.
- **Pruebas en navegador:** `e2e/sonido.spec.ts` mide la señal que sale en Chromium y Firefox, con y sin conexión.
