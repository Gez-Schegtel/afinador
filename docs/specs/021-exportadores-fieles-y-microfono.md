# Spec 021 — Exportación MIDI y MusicXML Fiel a la Partitura y Micrófono Desconectado

- **ID:** `021`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Exportadores: `src/core/tabs/exporters/midi-exporter.ts`, `musicxml-exporter.ts`
  - Audio: `src/audio/tuner-engine.ts`
  - UI: `TunerSection.tsx`
- **Depende de:**
  - [Spec 001](./001-modo-manual-y-consola-desktop.md): afinador.
  - [Spec 008](./008-motor-tablaturas-y-modelo-canonico.md): modelo, ligaduras, *swing* y ortografía.
  - [Spec 014](./014-edicion-avanzada-exportacion-y-beat-mapper.md): exportadores.
- **Origen:** auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`), puntos X1, X2 y X3.

---

## 1. Problema / Motivación

Un archivo exportado tiene que sonar y leerse como la partitura en la app. Hoy pierde información musical.

**Exportador MIDI:**

1. Las notas ligadas se vuelven a atacar en vez de prolongarse.
2. Ignora el *swing* (`tripletFeel`): los ejercicios 13 y 15 se exportan rectos.
3. No desarrolla repeticiones ni casillas: una sección marcada «×2» suena una sola vez.
4. Los bends de más de un tono se recortan, porque no fija el rango de *pitch bend*.
5. La velocidad es fija por pista: ignora dinámicas, acentos y notas fantasma.
6. No escribe el volumen ni el paneo de la pista.

**Exportador MusicXML:**

1. Escribe la armadura, el compás y la clave **solo en el compás 1**: se pierden los cambios a mitad de canción.
2. No escribe ligaduras, repeticiones, casillas, el corchete de los tresillos, técnicas (hammer-on, pull-off, slide, palm mute, bend con soltado), dinámicas, cifrados, letras ni el *swing*.

**Afinador:** si el micrófono se desconecta, el sistema revoca el permiso u otra app lo toma (frecuente en Android), el afinador sigue «encendido» sin recibir datos y sin avisar.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 MIDI

| Elemento | Comportamiento |
|---|---|
| **Ligaduras** | Una nota con `tieDestination` no genera *note-on*: extiende el *note-off* de la nota de origen (misma cuerda y altura). |
| **Swing** | En compases con `tripletFeel`, los pares de corcheas (o semicorcheas) que empiezan en tiempo fuerte se escriben 2:1, con la misma regla que alphaTab (`MidiFileGenerator`). Los tresillos reales no cambian. |
| **Repeticiones y casillas** | La exportación sigue el orden de ejecución. Desarrolla las barras de repetición, las casillas 1.ª/2.ª y D.C./D.S. al Fine o a la Coda, con un máximo de 8 pasadas por repetición. |
| **Bends** | RPN 0 (rango de *pitch bend*) en ±12 semitonos al inicio de cada canal con bends, y valores calculados sobre ese rango. |
| **Velocidad** | Se calcula por nota: dinámica del pulso (`ppp` = 30 … `fff` = 120), +15 con acento, −40 con nota fantasma y nota muerta con velocidad 25 y duración de 1/32. |
| **Volumen y paneo** | CC7 desde `mix.volume` y CC10 desde `mix.pan` al inicio de cada pista. |

### 2.2 MusicXML

| Elemento | Comportamiento |
|---|---|
| **Cambios de compás** | `<attributes>` en cada compás donde cambian la armadura, el compás o la clave, no solo en el primero. |
| **Tempo** | `<direction><sound tempo>` en cada cambio, con su posición dentro del compás. |
| **Ligaduras** | `<tie>` y `<tied>`. |
| **Repeticiones y casillas** | `<barline><repeat>` y `<ending>`. |
| **Tresillos** | `<tuplet>` de inicio y fin en `<notations>`, además del `<time-modification>` que ya se escribe. |
| **Técnicas** | `<hammer-on>`, `<pull-off>`, `<slide>`, `<bend>` con `<release>`, `<palm-mute>`, `<harmonic>`, `<staccato>` y `<accent>`, más digitación (`<fingering>`) si existe. |
| **Dinámicas, cifrados y letras** | `<dynamics>`, `<harmony>` (desde `chordSymbol`) y `<lyric>`. |
| **Swing** | `<sound><swing>` (MusicXML 4.0); el encabezado pasa a `version="4.0"`. |
| **Ortografía** | Se mantiene el `spelledAccidental` de cada nota (ya implementado). |

**Validación:** cada archivo exportado se reimporta con alphaTab y se compara con el documento original: notas, duraciones, ligaduras, repeticiones y armaduras (*round-trip*).

### 2.3 Micrófono desconectado

- El afinador escucha `ended` en la pista del micrófono y `statechange` del `AudioContext` (estados `suspended` e `interrupted` en iOS/Android).
- **Si la pista termina:** el afinador se detiene, libera recursos y muestra «Se perdió el micrófono (desconectado o en uso por otra app). Tocá Encender para reintentar.».
- **Si el contexto queda suspendido** con la app visible: un intento de `resume()`; si falla, el mismo aviso.
- **Sin cambios en el DSP.** No se agregan asignaciones por cuadro.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`midi-exporter.ts` (puro):**
  - recorrido en orden de ejecución, con una función compartida `playbackOrder(masterBars)` en `practice-state.ts` o un módulo nuevo;
  - fusión de ligaduras;
  - *swing*;
  - RPN;
  - velocidades;
  - CC7/CC10.
- **`musicxml-exporter.ts` (puro):** elementos de §2.2.
- **`tuner-engine.ts`:** manejadores de `ended` y `statechange`, que se quitan en `doStop()`.
- **`TunerSection.tsx`:** muestra el aviso, reutilizando el canal `onError`.
- **Riesgo:** al desarrollar repeticiones, los archivos MIDI crecen. Con el tope de 8 pasadas por repetición el tamaño queda acotado.

---

## 4. Fuera de Alcance

- Exportar audio (WAV/MP3).
- Exportar PDF (ya existe la impresión limpia del [Spec 012](./012-herramientas-practica-integradas.md)).
- MusicXML con diseño de página (saltos de sistema y de página).
- Reconexión automática del micrófono sin intervención del usuario.

---

## 5. Criterios de Aceptación y Tests

- [x] `exporters.test.ts` (MIDI):
  - dos negras ligadas producen un solo *note-on* de la duración total;
  - los ejercicios 13 y 15 tienen corcheas 2:1;
  - un compás con «×2» y casillas 1.ª/2.ª suena en el orden correcto;
  - un bend de 1½ tono llega a +3 semitonos;
  - un acento sube la velocidad 15;
  - CC7 y CC10 presentes.
- [x] `exporters.test.ts` (MusicXML):
  - un cambio de 4/4 a 7/8 en el compás 5 queda escrito en el compás 5;
  - `<tie>`, `<repeat>`, `<ending>`, `<tuplet>`, `<hammer-on>` y `<harmony>` presentes;
  - *round-trip* con alphaTab sin pérdida de notas, ligaduras ni repeticiones.
- [x] `tuner-engine.test.ts`: el evento `ended` de la pista detiene el motor, libera recursos y llama a `onError` con el aviso.
- [ ] Prueba manual en Android: con el afinador encendido, abrir otra app que use el micrófono y volver muestra el aviso *(pendiente de verificación manual en dispositivo físico)*.
- [x] Actualización de [Spec 014](./014-edicion-avanzada-exportacion-y-beat-mapper.md), `README.md` y `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Tope de 8 pasadas por repetición en la exportación MIDI.
2. Subir MusicXML a la versión 4.0 por el *swing*. La 3.1 no lo admite; la alternativa es no exportarlo.
