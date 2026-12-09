# Spec 036 — Progresiones para Acompañar: Acordes en Bucle con el Metrónomo

- **ID:** `036`
- **Estado:** `Aprobado` <!-- Borrador | Aprobado | En progreso | Implementado -->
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

- [ ] `progressions.test.ts`: grados → cifrados en mayor y menor (tríadas y séptimas), plantillas en Do y en Mi♭, transposición, formas con capo y patrón de rasgueo (golpes por pulso en `4/4`, `3/4` y `6/8`, con acordes de `½` y `2` compases).
- [ ] `metronome-engine.test.ts`: el oyente recibe cada `ScheduledClick` una sola vez y con el mismo `time` que el clic programado.
- [ ] `progression-player.test.ts` (con `AudioContext` simulado): los golpes se programan en `click.time` del pulso que corresponde y un cambio de lista se aplica desde el compás siguiente.
- [ ] `reference-tone.test.ts` sigue pasando con `schedulePluck` extraído.
- [ ] E2E: `#/acordes/progresiones` carga la plantilla por defecto, «Reproducir» enciende el LED del metrónomo en la navegación y «Detener» lo apaga, en `412×915` y `1440×900`, con auditoría `axe`.
- [ ] Verificación visual en `412×915` y `1440×900`.
- [ ] Prueba manual en [`pendientes-manuales.md`](../pendientes-manuales.md): en un teléfono Android, 5 minutos a `120 BPM` sin desfasaje audible entre clic y acorde, y con pantalla bloqueada si el metrónomo ya lo permite.
- [ ] `README.md`, `ROADMAP.md`, índice de specs.
