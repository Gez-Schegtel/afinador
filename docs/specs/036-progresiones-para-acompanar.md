# Spec 036 — Progresiones para Acompañar: Acordes en Bucle con el Metrónomo

- **ID:** `036`
- **Estado:** `En progreso` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro nuevo: `src/core/music/progressions.ts` (modelo, grados ↔ cifrados, transposición, capo y patrones de rasgueo)
  - Audio: `src/audio/metronome-engine.ts` (aviso de cada pulso programado), `src/audio/pluck-synth.ts` (nuevo, síntesis de cuerda pulsada extraída de `reference-tone.ts`), `src/audio/progression-player.ts` (nuevo)
  - Interfaz: pestaña nueva **«Progresiones»** en Acordes (`src/sections/ChordsSection.tsx`, `src/navigation/routes.ts`) y componentes en `src/components/progressions/`
- **Depende de:** [Spec 004](./004-metrónomo.md) y [Spec 017](./017-metronomo-configurable.md) (motor del metrónomo), [Spec 027](./027-metronomo-visible-fuera-de-su-seccion.md) (metrónomo compartido), [Spec 012](./012-herramientas-practica-integradas.md) (capo y transposición), [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (`harmonizeScale`, `chordStrumMidis`, progresiones modales), [Spec 024](./024-accesibilidad.md)
- **Origen:** Auditoría del 05/12/2026 ([`AUDITORIA.md`](../../AUDITORIA.md)), idea **F9**.

> **Pedido original:** «Ok, si no hay cosas pendientes, necesito que escribas specs para las nuevas funcionalidades. Si hay cosas por mejorar, mejoralas antes de las specs.» (07/12/2026), sobre las ideas F7–F11 de la auditoría.

---

## 1. Problema / Motivación

Para practicar rasgueo, cambios de acorde o improvisación sobre una progresión (`I–V–vi–IV`, un blues de 12 compases, `ii–V–I`), hoy hay que escribirla nota por nota en el editor de Tablaturas. Las piezas existen, pero sueltas:

- el **metrónomo** ([`metronome-engine.ts`](../../src/audio/metronome-engine.ts)) programa cada pulso sobre `AudioContext.currentTime` con un *look-ahead* de `0.12 s`, y cada `ScheduledClick` ([`meters.ts`](../../src/core/rhythm/meters.ts)) ya trae `time`, `barIndex`, `pulseIndex` e `isPulseStart`;
- el **motor de tonos** ([`reference-tone.ts`](../../src/audio/reference-tone.ts)) rasguea acordes con timbre de cuerda pulsada, pero en **su propio** `AudioContext` y con `setTimeout`: no se puede sincronizar con el metrónomo;
- `chordStrumMidis`, `harmonizeScale` y `modalProgression` ([`harmony.ts`](../../src/core/music/harmony.ts)) dan las alturas y los grados; `capo.ts` transpone cifrados y calcula las formas con capo.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Dónde vive

Pestaña nueva **«Progresiones»** en Acordes (`#/acordes/progresiones`).

### 2.2 Armar la progresión

- **Tonalidad:** tónica (12, ortografía de la armadura más simple) y modo «Mayor» / «Menor».
- **Por grados:** botones `I ii iii IV V vi vii°` (en menor, `i ii° ♭III iv v/V ♭VI ♭VII`, con la misma nomenclatura comparada con la mayor que el Gimnasio y la pestaña Tonalidad) que agregan el acorde diatónico (`harmonizeScale`, tríada o cuatríada según el selector «Tríadas / Séptimas»).
- **Por cifrados:** campo «Escribí los acordes» (`C G Am F`), leído con `parseChordSymbol`; los no reconocidos quedan marcados y no se suman.
- **Duración de cada acorde:** en compases (`½`, `1`, `2`, `4`), elegible en cada ficha; `1` por defecto.
- **Plantillas:** «Pop (I–V–vi–IV)», «Blues de 12 compases (I7–IV7–V7)», «ii–V–I», «Andaluza (i–♭VII–♭VI–V)», «Canon (I–V–vi–iii–IV–I–IV–V)» y la progresión característica del modo elegido en el Gimnasio (`modalProgression`).
- Cada ficha muestra cifrado y grado (`Am · vi`) y se quita o reordena con botones (`aria-label` «Quitar Am», «Mover Am a la izquierda»).

### 2.3 Reproducción

- **«Reproducir» / «Detener»** usa **el metrónomo compartido** (mismo tempo, compás y sonido que la sección Metrónomo, y el LED de la navegación de Spec 027): la progresión suena en bucle sobre sus pulsos.
- **Rasgueo:** «Un golpe por compás», «Uno por pulso» o «Abajo–arriba en corcheas». Cada golpe usa las alturas de `chordStrumMidis` (registro de guitarra) con un rasgueo de `30 ms` hacia abajo (ascendente) o hacia arriba (descendente).
- **Volúmenes:** «Volumen de los acordes» independiente del volumen del metrónomo; con el metrónomo en `0` se escuchan solo los acordes.
- **Seguimiento:** la ficha que suena se resalta y la siguiente queda marcada «Sigue: G». Un contador muestra «Compás 3/8».
- **Cambiar la lista mientras suena** se aplica desde el compás siguiente.

### 2.4 Transposición y capo

- **«Transponer»** `−6..+6` semitonos: mueve la tonalidad y todos los cifrados (`transposeChordSymbol`).
- **«Capo»** `0..12`: muestra, debajo de cada ficha, la forma a tocar («con capo 3: Em») con `computeShapeChordForCapo`, como en Tablaturas; lo que suena no cambia.
- Cada ficha tiene «Ver en el diccionario» (mismo enlace que el panel de armonía del Gimnasio).

### 2.5 Celular y escritorio

- **Celular (`< 900px`):** columna única: tonalidad y botones de grados arriba, fichas en una grilla de 4 columnas (un compás por ficha) y la barra de reproducción fija abajo, como la barra mínima del metrónomo. Áreas táctiles de al menos `44 × 44 px`.
- **Escritorio (`>= 900px`):** a la izquierda armado (tonalidad, grados, plantillas, cifrados) y a la derecha las fichas en una grilla de 4 compases por fila, con la reproducción arriba.
- **Teclado:** `Espacio` = reproducir/detener cuando el foco no está en un campo de texto.
- **Lector de pantalla:** el cambio de acorde **no** se anuncia en cada compás (sería ruido); la región `aria-live` solo anuncia «Reproduciendo» / «Detenido».
- **Movimiento reducido:** el resaltado de la ficha cambia sin animación.

### 2.6 Persistencia

- En `localStorage`, clave `endurend_progression`: la progresión actual (tonalidad, fichas, duraciones, rasgueo, volumen, transposición y capo). Por defecto, «Pop (I–V–vi–IV)» en Do mayor.
- **«Guardar progresión»** con nombre la suma a una lista de progresiones guardadas (misma clave, hasta 50), que se incluye en el backup portátil (`backup.ts`, campo opcional nuevo en el manifiesto, compatible con backups viejos).
- Tempo y compás son los del metrónomo (no se duplican).

## 3. Impacto Técnico

- **Sincronización:** un solo reloj. `MetronomeEngine` suma un oyente opcional `onClickScheduled(click: ScheduledClick, ctx: AudioContext, destination: AudioNode)` que se llama dentro del bucle de programación, una vez por evento, en el mismo *look-ahead*. `progression-player.ts` decide en cada pulso si toca un golpe y lo programa en `click.time` sobre ese mismo contexto. Así no hay deriva entre clic y acorde.
- **`pluck-synth.ts`:** se extrae de `ReferenceToneEngine` la síntesis de cuerda pulsada (`computePluckedStringHarmonics` + envolvente) en una función `schedulePluck(ctx, destination, midi, a4Hz, when, durationSec, gain)`. `ReferenceToneEngine` pasa a usarla (sin cambio audible; su test lo cubre).
- **Tiempo real:** el oyente corre en el hilo principal dentro del programador del metrónomo (no en un `AudioWorklet`), así que no rompe la regla de cero asignaciones de `GEMINI.md` §2.1; igual se preparan las alturas MIDI de cada ficha **al editar la lista**, no en cada pulso. Se mide al implementar que el programador no supere su tic de `25 ms` con 6 notas por golpe.
- **Árbitro de audio:** suena por el canal `metronome`, que ya cede ante el afinador y Tablaturas.
- **`meters.ts` está en `LEGACY_FILE_LINE_CAPS` con margen `0` (`1012`) y `MetronomeSection.tsx` también (`654`):** no se tocan. Toda la lógica nueva va en archivos nuevos; `metronome-engine.ts` (352 líneas, sin techo propio) solo suma el oyente.
- **Núcleo puro:** `progressions.ts` resuelve grados → cifrados, plantillas, transposición, capo y el patrón de rasgueo (qué golpes caen en qué pulso de qué compás), todo testeable en Node.
- **Red y dependencias:** ninguna.
- **Alternativa descartada:** generar un `ScoreDocument` y reproducirlo con alphaTab. Trae el motor de 1,2 MB, no comparte el metrónomo ni su LED y no deja cambiar la lista en vivo.

## 4. Fuera de Alcance

- Bajo y batería de acompañamiento, *voicings* elegidos por el usuario (se usa `chordStrumMidis`).
- Exportar la progresión a Tablaturas, MIDI o `.cho`.
- Progresiones con cambios de compás o de tempo dentro del bucle.
- Rasgueos personalizados por el usuario.

## 5. Criterios de Aceptación y Tests

- [x] `progressions.test.ts`: grados → cifrados en mayor y menor (tríadas y séptimas), plantillas en Do y en Mi♭, transposición, formas con capo y patrón de rasgueo (golpes por pulso en `4/4`, `3/4` y `6/8`, con acordes de `½` y `2` compases).
- [x] `metronome-engine.test.ts`: el oyente recibe cada `ScheduledClick` una sola vez y con el mismo `time` que el clic programado.
- [x] `progression-player.test.ts` (con `AudioContext` simulado): los golpes se programan en `click.time` del pulso que corresponde y un cambio de lista se aplica desde el compás siguiente.
- [x] `reference-tone.test.ts` sigue pasando con `schedulePluck` extraído.
- [x] E2E: `#/acordes/progresiones` carga la plantilla por defecto, «Reproducir» enciende el LED del metrónomo en la navegación y «Detener» lo apaga, en `412×915` y `1440×900`, con auditoría `axe`.
- [x] Verificación visual en `412×915` y `1440×900`.
- [ ] Prueba manual en [`pendientes-manuales.md`](../pendientes-manuales.md): en un teléfono Android, 5 minutos a `120 BPM` sin desfasaje audible entre clic y acorde, y con pantalla bloqueada si el metrónomo ya lo permite.
- [x] `README.md`, `ROADMAP.md`, índice de specs.

## 6. Notas de Implementación (09/12/2026)

- **Estado:** queda `En progreso` hasta la prueba manual en un teléfono Android (§5, [`pendientes-manuales.md`](../pendientes-manuales.md)).
- **Oyente del metrónomo:** `MetronomeEngine.setClickListener(listener)` recibe un objeto con `onClickScheduled(click, ctx, destination, settings)` y `onStop()`.
  - `onClickScheduled` se llama una vez por evento, dentro del mismo tic y la misma ventana de *look-ahead* que el clic, envuelto en `try/catch` para que un error del acompañamiento no frene el metrónomo.
  - Suma un 4.º argumento a lo previsto en §3, la configuración vigente del metrónomo: el reproductor la necesita para saber cuántas corcheas y cuántos tiempos dura cada pulso cuando el compás se cambia desde la sección Metrónomo.
  - El motor quita el oyente al detenerse (y llama a `onStop`), así que un arranque posterior del metrónomo desde su sección no toca acordes.
- **Reproductor (`progressionPlayer`):** es uno solo para toda la app. Una vez en «Reproducir», los acordes siguen sonando al cambiar de pestaña o de sección, hasta que el metrónomo se detiene: «Detener» de la pestaña, la barra mínima, el afinador o una pregunta de «Oído».
  - Si el metrónomo ya estaba andando, los acordes entran en el próximo comienzo de compás.
  - «Detener» apaga también el metrónomo (lo pide el criterio E2E de §5).
  - Suena por una ganancia propia hacia `ctx.destination`, fuera del volumen del metrónomo: con el clic en `0` se oyen solo los acordes.
- **Rasgueo:**
  - «Abajo–arriba en corcheas» alterna a lo largo de todo el compás: en `6/8`, abajo–arriba–abajo | arriba–abajo–arriba.
  - Los golpes hacia arriba suenan al 80 % del volumen.
  - Cada golpe dura hasta el siguiente más `0,15 s` (entre `0,3` y `3 s`).
  - La primera mitad del compás son los primeros ⌈n/2⌉ pulsos (en `3/4`, 2 + 1).
  - «Un golpe por compás» suma un golpe en la segunda mitad cuando ahí cambia el acorde (fichas de ½ compás).
- **Silencios:** los compases mudos del metrónomo («suena N, calla M») también callan los acordes; un pulso marcado en silencio calla solo el clic.
- **Medición del tic (§3):** en Chromium sin pantalla, en la máquina de desarrollo, con `E` mayor en 6 cuerdas, se simularon 30 s de tics de 25 ms con *look-ahead* de 0,12 s. Ya en marcha, ningún tic superó el de 25 ms:

  | Rasgueo | Tic más largo | Mediana de los tics con golpe |
  |---|---|---|
  | Corcheas a 300 BPM | `8,3 ms` | `5,7 ms` |
  | Corcheas a 120 BPM | `7,7 ms` | — |
  | Uno por pulso a 300 BPM | `4,9 ms` | — |

  El primer tic, con el código todavía sin optimizar por el navegador, tardó entre `10` y `24 ms`. Las alturas MIDI de cada ficha se calculan al editar la lista (`strumMidisForSymbol`), no en cada pulso.
- **Alturas:** `chordStrumMidis` ([Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md)) ponía la fundamental de los acordes de C a D♯ en C2–D♯2 (MIDI `36–39`), por debajo de la 6.ª cuerda, aunque su comentario decía E2–D♯3. Ahora queda entre E2 y D♯3 (`40–51`). También afecta a «Escuchar» del panel de armonía del Gimnasio: esos acordes suenan una octava más arriba. En los acordes con barra (`C/E`), el bajo va abajo.
- **Fichas:**
  - Cada ficha ocupa tantas columnas como compases dura (`½` ocupa 1).
  - Tocar una ficha abre debajo el editor con «Duración», `←`, `→`, «Quitar» y «Ver en el diccionario». Así la grilla de 4 columnas conserva áreas de `44 px`.
  - La ficha que suena tiene borde verde grueso y fondo verde, y su nombre accesible suma «sonando», además del color.
- **Transponer:** es un desplazamiento.
  - Las fichas se guardan en la tonalidad escrita; los botones por grados y los cifrados escritos a mano usan lo que suena.
  - Las plantillas se arman sobre la tónica escrita.
  - Al cargar una progresión guardada, «Transponer» vuelve a `0`.
- **Plantilla «Modo del Gimnasio»:** lee la tónica y la escala guardadas por el Gimnasio (`endurend_scale_gym`) con la raíz que menos alteraciones da (`E♭ dórico`, no `D♯ dórico`). No aparece si el Gimnasio nunca se abrió.
- **Por defecto:** «Uno por pulso», volumen de los acordes `70 %`.
- **Tempo:** se muestra de solo lectura (`100 BPM · 4/4`), con un enlace «Cambiar tempo» a la sección Metrónomo.
- **Celular:** la barra de reproducción queda fija abajo (`position: fixed`). Las 5 pestañas de Acordes ya no entran en `412×915`: la barra muestra `382 px` de `425 px` y se desplaza `43 px` para centrar la activa. En `1440×900` las 5 pestañas miden `240 px` cada una.
- **Backup:** el manifiesto suma el campo opcional `progressions`. Al restaurar, las progresiones se suman a las guardadas sin repetir (mismo `id` o mismo contenido) y sin pasar de 50. El aviso dice «N progresiones nuevas». Los backups sin ese campo se restauran igual.

