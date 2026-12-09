# Spec 034 — Entrenamiento Auditivo: Reconocer Intervalos, Acordes y Modos de Oído

- **ID:** `034`
- **Estado:** `En progreso` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro nuevo: `src/core/music/ear-training.ts` (generación de preguntas y corrección)
  - Audio: `src/audio/reference-tone.ts` (`ReferenceToneEngine`, se agrega `playSequence`)
  - Interfaz: pestaña nueva **«Oído»** en Acordes (`src/sections/ChordsSection.tsx`, `src/navigation/routes.ts`) y componentes nuevos en `src/components/ear/`
- **Depende de:** [Spec 003](./003-acordes.md) (catálogo de acordes), [Spec 010](./010-generador-escalas-modos-arpegios.md) y [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (escalas y modos), [Spec 012](./012-herramientas-practica-integradas.md) (tonos de referencia), [Spec 024](./024-accesibilidad.md)
- **Origen:** Auditoría del 05/12/2026 ([`AUDITORIA.md`](../../AUDITORIA.md)), idea **F7**.

> **Pedido original:** «Ok, si no hay cosas pendientes, necesito que escribas specs para las nuevas funcionalidades. Si hay cosas por mejorar, mejoralas antes de las specs.» (07/12/2026), sobre las ideas F7–F11 de la auditoría.

---

## 1. Problema / Motivación

La app enseña a **tocar** (Tablaturas, Gimnasio de Escalas), a **nombrar** (Diccionario, «Identificar») y a **afinar**, pero no a **oír**: no hay ninguna forma de practicar el reconocimiento de intervalos, acordes o modos, que es la base para sacar temas de oído y para improvisar.

Lo necesario ya existe y funciona sin red:

- `ReferenceToneEngine` ([`reference-tone.ts`](../../src/audio/reference-tone.ts)) toca una nota (`play`) o un acorde rasgueado (`playChord`, con `strumMs` y `durationSec`) con un timbre de cuerda pulsada, respetando el árbitro de audio (no suena con el afinador activo);
- `intervalName` ([`chord-identify.ts`](../../src/core/music/chord-identify.ts)) da los nombres en español de los 12 intervalos;
- el catálogo de acordes (`CHORD_QUALITIES`, 45 tipos), `chordStrumMidis` ([`harmony.ts`](../../src/core/music/harmony.ts)) para repartir un acorde en registro de guitarra, y `spellScale` / `findScale` ([`scales.ts`](../../src/core/music/scales.ts)) para los modos.

Falta el ejercicio: elegir qué sonar, preguntar, corregir y llevar la cuenta.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Dónde vive

Pestaña nueva **«Oído»** en la barra «Herramientas de acordes» de Acordes (`#/acordes/oido`), después de «Identificar».

### 2.2 Ejercicios y niveles

Un selector **«Ejercicio»** con tres tipos, cada uno con niveles predefinidos:

| Ejercicio | Nivel 1 | Nivel 2 | Nivel 3 | Nivel 4 |
| :--- | :--- | :--- | :--- | :--- |
| **Intervalos** | 3.ª mayor / 3.ª menor | + 4.ª justa, 5.ª justa, octava | + 2.as y 6.as | los 12 + octava (con tritono y 7.as) |
| **Acordes** | mayor / menor | + disminuido, aumentado | + `maj7`, `7`, `m7` | + `m7♭5`, `°7`, `sus2`, `sus4` |
| **Modos** | jónico / eólico | + dórico, mixolidio | + lidio, frigio | los 7 modos griegos + locrio |

- **Personalizado:** además de los niveles, «Elegir opciones» abre una lista de casillas para armar el conjunto (mínimo 2).
- **Forma de tocar (intervalos):** «Ascendente», «Descendente» o «Armónico» (las dos juntas); «Ascendente» por defecto.
- **Forma de tocar (acordes):** rasgueado (`strumMs` 30, como el Diccionario) o arpegiado.
- **Modos:** se toca la escala ascendente desde la tónica, una octava, y después el acorde de la tónica. La tónica es al azar entre las 12 clases de altura, en registro medio de guitarra.

### 2.3 Una pregunta

1. **«Escuchar»** toca la pregunta. **«Repetir»** la vuelve a tocar las veces que haga falta. **«Tocar la referencia»** (solo intervalos y acordes) toca la nota más grave sola.
2. Aparecen las opciones del conjunto como botones (`3ª menor`, `3ª mayor`…). Al tocar una:
   - **acierto:** se marca en verde con ✓, se muestra la respuesta con sus notas escritas (p. ej. «3ª mayor · Do–Mi») y se habilita «Siguiente»;
   - **error:** se marca en rojo con ✗ y se toca **lo que se eligió** para comparar; se puede volver a intentar. La pregunta cuenta como fallada.
3. **«Mostrar respuesta»** revela la correcta y la cuenta como fallada.

Codificación por forma además de color (✓/✗), como pide Spec 024.

### 2.4 Puntaje de la sesión

- Contador «Aciertos: 7 de 10» y racha actual.
- Por cada opción, aciertos y errores de la sesión, para ver qué se confunde (p. ej. «3ª mayor: 4/6»).
- **No hay historial entre sesiones** en esta spec (queda para el registro de práctica de [Spec 037](./037-registro-de-practica-local.md)).

### 2.5 Celular y escritorio

- **Celular (`< 900px`):** columna única: selector de ejercicio y nivel arriba, «Escuchar»/«Repetir» grandes, y las opciones en una grilla de 2 columnas. Cada botón mide al menos `44 × 44 px`.
- **Escritorio (`>= 900px`):** dos columnas: a la izquierda ejercicio, nivel y puntaje; a la derecha la pregunta y las opciones (grilla de 3–4 columnas).
- **Teclado:** `Espacio` = «Escuchar/Repetir», `1`–`9` eligen la opción N, `Enter` = «Siguiente». Los atajos no se activan con el foco en un campo de texto.
- **Lector de pantalla:** región `aria-live="polite"` con «Correcto: 3ª mayor» / «Incorrecto, elegiste 3ª menor».

### 2.6 Persistencia

En `localStorage`, clave `endurend_ear_training`: ejercicio, nivel, opciones personalizadas y forma de tocar. Por defecto: Intervalos, nivel 1, ascendente. El puntaje no se guarda.

## 3. Impacto Técnico

- **`src/core/music/ear-training.ts` (nuevo, puro):**
  - `EAR_LEVELS`: los conjuntos de §2.2;
  - `createQuestion(exercise, options, rng)`: elige respuesta y raíz con una función `rng` inyectada (en tests, una semilla fija; en la app, `Math.random`) y devuelve las alturas MIDI a tocar, las notas escritas (`transpose`, `spellChord`, `spellScale`) y el orden de reproducción;
  - `checkAnswer(question, choiceId)` y la suma del puntaje.
- **`ReferenceToneEngine.playSequence(midis, a4Hz, { noteMs, durationSec })`:** toca notas una tras otra programadas sobre `AudioContext.currentTime` (no con `setTimeout` por nota), para escalas y arpegios. Intervalos armónicos y acordes rasgueados usan `playChord` ya existente.
- **Calibración:** usa `loadConfiguredA4Hz()` como el Diccionario.
- **Árbitro de audio:** el canal `tone` ya cede ante el afinador; con el afinador activo, «Escuchar» muestra «Detené el afinador para escuchar».
- **Archivos de interfaz:** `src/components/ear/EarTrainer.tsx` y subcomponentes, cada uno por debajo del tope general de [`src/file-size.test.ts`](../../src/file-size.test.ts). `ChordsSection.tsx` (126 líneas) suma la pestaña; `ChordsTab` suma `'ear'`.
- **Ancho de la barra de pestañas:** con 3 pestañas debería entrar en `412 px`; se mide al implementar junto con [Spec 036](./036-progresiones-para-acompanar.md), que suma una 4.ª. Si no entran, la barra pasa a desplazamiento horizontal.
- **Red y dependencias:** ninguna.

## 4. Fuera de Alcance

- Dictado melódico, ritmos o reconocimiento con el micrófono (cantar o tocar la respuesta).
- Historial y estadísticas entre sesiones (ver Spec 037).
- Progresiones armónicas de oído.
- Otros timbres además del de cuerda pulsada del motor de tonos.

## 5. Criterios de Aceptación y Tests

- [x] `ear-training.test.ts`: con semilla fija, cada nivel produce solo respuestas de su conjunto; los intervalos ascendentes, descendentes y armónicos tocan las alturas correctas; los modos tocan la escala de `spellScale` y su acorde de tónica; `checkAnswer` y el puntaje.
- [x] `reference-tone.test.ts`: `playSequence` programa cada nota en `currentTime + i × noteMs` y se cancela con `stop()`.
- [x] Test de componente: elegir una opción incorrecta toca la elegida, la marca con ✗ y anuncia el resultado en la región `aria-live`; los atajos `Espacio`, `1`–`9` y `Enter`.
- [x] E2E: `#/acordes/oido` carga sin errores de consola, responde una pregunta en `412×915` y `1440×900` y pasa la auditoría `axe`.
- [x] Verificación visual en `412×915` y `1440×900`.
- [ ] Prueba manual en [`pendientes-manuales.md`](../pendientes-manuales.md): en un teléfono Android, «Escuchar» suena sin cortes y sin solaparse con el metrónomo.
- [x] `README.md` (función nueva), `ROADMAP.md` e índice de specs.

## 6. Notas de Implementación (08/12/2026)

- **Estado:** queda `En progreso` hasta la prueba manual en un teléfono Android (§5, [`pendientes-manuales.md`](../pendientes-manuales.md)).
- **Pestañas:** el orden es Diccionario · Identificar · **Oído** · Tonalidad. En `412×915` la barra «Herramientas de acordes» mide 382 px: 4 pestañas de 91–94 px, cada una con al menos su texto (`minmax(max-content, 1fr)`, 4 px de margen y espaciado de letras de 0,02em en celular). El texto más largo, «DICCIONARIO», ocupa 85,8 px. En `1440×900`, 301 px cada una. Si no entran (otra tipografía o la 5.ª pestaña de la [Spec 036](./036-progresiones-para-acompanar.md)), la barra se desplaza a lo ancho sin cortar texto y la pestaña activa se centra a la vista (§3). La primera versión, con 4 columnas iguales, cortaba «DICCIONARIO» por 1 px en la CI.
- **Audio:** `ReferenceToneEngine.playTimeline(events)` toca una línea de tiempo de notas (`midi`, `atSec`, `durationSec`), toda programada sobre `AudioContext.currentTime`, y `stop()` la cancela entera. El núcleo puro arma esa línea de tiempo para las tres formas de preguntar, así que también los intervalos armónicos y los acordes rasgueados pasan por `playTimeline` y no por `playChord`. El volumen baja con la cantidad de notas que suenan juntas. `playSequence` (Spec 040) comparte la misma programación.
- **Registro:**
  - intervalos y modos: la tónica va de C3 a B3 (MIDI 48–59);
  - acordes: en posición cerrada desde la fundamental, así se oye mejor el tipo que con una digitación de guitarra;
  - modos: la escala sube una octava (0,34 s por nota) y, tras una pausa de 0,35 s, suena rasgueada la tríada de la tónica (`harmonizeScale`: Dm en D dórico, B° en B locrio).
- **Ortografía:** para cada raíz se elige el nombre del diccionario con menos alteraciones en la respuesta (`D♭–F` y no `C♯–E♯`). Solo `B+` (`F𝄪`) y algunas `°7` (`B𝄫`) necesitan doble alteración, y es la escritura correcta.
- **Opciones:** el tritono se escribe como 4.ª aumentada (`C–F♯`). Las de acordes usan su nombre y su cifrado («Dominante (7)», «Semidisminuido (m7♭5)»).
- **Preguntas:** no se repite la misma respuesta sobre la misma raíz dos veces seguidas. Cambiar de ejercicio, nivel, opciones o forma de tocar descarta la pregunta en curso, pero el puntaje se mantiene: se lleva por ejercicio y opción y no se guarda (§2.4).
- **Corrección:** después de un error se puede reintentar, pero la pregunta ya cuenta como fallada. Al resolverla, las opciones quedan `aria-disabled` y el foco pasa a «Siguiente».
- **Teclado:**
  - `Espacio` usa el atajo global de la app (`useSpaceShortcut`, no actúa con el foco en un control);
  - `1`–`9` y `Enter` (`useEarShortcuts`) no actúan en campos de texto, selectores ni diálogos, y `Enter` sobre un botón o enlace conserva su activación normal;
  - el diálogo «Atajos de teclado» suma el grupo «Entrenamiento Auditivo».
- **«Personalizado»:** es una opción más del selector «Nivel» y muestra las casillas «Elegir opciones (mínimo 2)». La última casilla marcada que dejaría menos de 2 opciones queda deshabilitada.
- **Metrónomo (decisión del usuario, 09/12/2026):** el metrónomo sigue sonando al cambiar de sección y el árbitro deja sonar juntos el tono y el metrónomo en toda la app. Por eso la pestaña «Oído» pausa el metrónomo al tocar una pregunta (`AudioArbitrator.stopChannel('metronome')`, nuevo) y avisa «Pausé el metrónomo para que se oiga la pregunta.». En el Diccionario, Identificar, el Gimnasio y Tonalidad, el tono y el metrónomo siguen pudiendo sonar juntos.

