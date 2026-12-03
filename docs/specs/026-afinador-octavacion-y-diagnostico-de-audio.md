# Spec 026 — Afinador: Modo Octavación, Monitor de Estabilidad y Diagnóstico de la Entrada de Audio

- **ID:** `026`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Música: `src/core/music/notes.ts` y nuevo `intonation.ts`
  - Audio: `src/audio/tuner-engine.ts`
  - UI: `TunerSection.tsx`, nuevo `IntonationPanel.tsx`, `index.css`
- **Depende de:** [Spec 001](./001-modo-manual-y-consola-desktop.md) (modo Manual con nota objetivo), [Spec 002](./002-afinaciones.md) y [Spec 021](./021-exportadores-fieles-y-microfono.md) (micrófono desconectado)
- **Origen:**
  - el ítem de backlog «Spec futuro — Monitor de Estabilidad Temporal (Octavación / Quintaje)» de [`ROADMAP.md`](../../ROADMAP.md);
  - el punto F6 de la auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`).

---

## 1. Problema / Motivación

1. **Calibrar la octavación** (que la nota del traste 12 sea exactamente una octava arriba de la cuerda al aire) es el ajuste más común después de cambiar cuerdas o la altura de acción. Hoy hay que comparar dos lecturas de memoria. El afinador tiene la precisión necesaria (< 0,05 cents), pero no un flujo que guíe la medición y diga hacia dónde mover el puente.
2. **La afinación «cae» del ataque al *sustain*.** Las cuerdas suenan agudas al pulsarlas (por la tensión extra del ataque) y bajan mientras decaen. Ver esa curva ayuda a decidir dónde leer la nota y a detectar cuerdas viejas o cejillas mal cortadas.
3. **Filtros de voz no garantizados.** El afinador pide audio crudo (`echoCancellation`, `noiseSuppression` y `autoGainControl` en `false`, `GEMINI.md` §2.3), pero algunos navegadores y teléfonos no lo respetan. Hoy no se verifica: si el sistema aplica supresión de ruido, el *sustain* se corta y el usuario no sabe por qué la aguja se apaga antes de tiempo.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Modo Octavación

Se accede con un botón **«Octavación»** en el afinador. El flujo es guiado, cuerda por cuerda, usando la afinación elegida.

1. **Paso 1, cuerda al aire:**
   - el modo Manual fija como objetivo la nota al aire de la cuerda;
   - el usuario la afina y la deja sonar;
   - se registra la lectura estable: la mediana de los cuadros con claridad alta durante 1 s, descartando los primeros 150 ms del ataque.
2. **Paso 2, traste 12:**
   - el objetivo pasa a la octava;
   - el usuario pulsa la cuerda en el traste 12 con la presión normal;
   - se registra la lectura estable con el mismo criterio.
3. **Resultado:** la diferencia en cents entre la lectura del traste 12 y la octava exacta de la lectura al aire (no de la nota teórica). Así el resultado no depende de haber afinado perfecto en el paso 1.
   - **Dentro de ±2 cents:** «Octavación correcta».
   - **Más de 2 cents arriba (agudo):** «El traste 12 suena agudo: alargá la cuerda, moviendo la silleta del puente **hacia atrás**, lejos del mástil».
   - **Más de 2 cents abajo (grave):** «El traste 12 suena grave: acortá la cuerda, moviendo la silleta **hacia adelante**, hacia el mástil».
   - En todos los casos se muestra la magnitud («+7 cents») y una recomendación: «Aflojá la cuerda antes de mover la silleta y repetí la medición después».
4. **Opción «Usar armónico del traste 12»** en vez de la cuerda al aire en el paso 1. Es la referencia clásica de los luthiers: el armónico no se desafina al pisar.
5. **Tabla resumen** de todas las cuerdas medidas en la sesión, con su diferencia y una indicación (✓ / ↑ / ↓). Se puede reiniciar cada cuerda.

**Teoría del sentido del ajuste:**

- Si el traste 12 suena **agudo**, la longitud efectiva de la cuerda es corta: la mitad de la cuerda queda antes del traste 12. Se corrige **alargando** la cuerda, es decir, alejando la silleta del mástil.
- Si suena **grave**, se corrige **acortando** la cuerda.

La regla es la misma en guitarra y bajo.

### 2.2 Monitor de estabilidad

Se activa con el conmutador **«Curva de afinación»** del afinador (en el modo normal y en Octavación). Debajo del visor muestra un gráfico de los últimos 4 s:

- **Eje vertical:** cents respecto de la nota detectada, de −25 a +25.
- **Eje horizontal:** tiempo, con la marca del ataque (inicio de la nota).
- **Banda verde** de afinado (±`IN_TUNE_TOLERANCE_CENTS`).
- **Al terminar cada nota** se resume: «Ataque +6 cents → *sustain* +1 cents (caída de 5 cents)».

El gráfico se dibuja en `<canvas>`, leyendo un *buffer* circular en `requestAnimationFrame`, con el mismo esquema desacoplado de React que la aguja (`GEMINI.md` §3.1).

### 2.3 Diagnóstico de la entrada de audio

- Al encender el micrófono se leen los ajustes reales con `track.getSettings()`.
- Si `echoCancellation`, `noiseSuppression` o `autoGainControl` quedaron en `true` aunque se pidieron en `false`, aparece un aviso no bloqueante: «Tu navegador o teléfono está aplicando filtros de voz al micrófono. El *sustain* puede cortarse antes. Probá con otro navegador o desactivá "Mejora de audio" en los ajustes del sistema».
- En el panel de detalles del afinador (escritorio) se muestran:
  - la frecuencia de muestreo (`AudioContext.sampleRate`);
  - el factor de decimación;
  - los ajustes reales del micrófono.

### 2.4 Celular, escritorio y persistencia

- **Celular (`< 900px`):**
  - el modo Octavación reemplaza el panel de afinación por los pasos, con la tabla resumen plegable;
  - la curva de afinación ocupa el ancho completo bajo el visor.
- **Escritorio (`>= 900px`):** los pasos y la tabla van en la columna derecha de la consola del afinador.
- **Persistencia:**
  - `afinador_intonation_reference`: `open` o `harmonic`;
  - `afinador_stability_graph`: el conmutador de la curva.
  - Las mediciones de octavación no se guardan.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/music/intonation.ts` (nuevo, puro):**
  - `stableReading(samples)`: mediana con descarte del ataque y filtro por claridad;
  - `octaveDeviationCents(openHz, fret12Hz)`;
  - `intonationAdvice(cents, toleranceCents)`;
  - `attackSustainSummary(series)`.
- **`tuner-engine.ts`:**
  - expone los ajustes reales del micrófono (`getSettings()`);
  - entrega la serie de lecturas con marca de tiempo a un *buffer* circular preasignado, sin asignaciones por cuadro.
- **UI:** `IntonationPanel.tsx`; gráfico en `<canvas>` dentro de `TunerGauge.tsx` o en un componente hermano.
- **Sin cambios** en el detector MPM/QIFFT ni en sus umbrales. Las histéresis de `notes.ts` se mantienen.

---

## 4. Fuera de Alcance

- **Compensación de octavación por cuerda** en el afinador (afinar «desplazado» para compensar). Requeriría temperamentos no iguales, fuera de alcance según el [Spec 019](./019-afinaciones-personalizadas.md).
- **Medición de la altura de acción o del alivio del mástil:** no son acústicas.
- **Guardar historiales de octavación** por instrumento.

---

## 5. Criterios de Aceptación y Tests

- [x] `intonation.test.ts`:
  - `octaveDeviationCents(82.41, 165.5)` da +7,13 cents (1200 · log₂(165,5 ÷ 164,82));
  - el consejo «hacia atrás» corresponde a desviación positiva y «hacia adelante» a negativa;
  - ±2 cents se informa como correcto;
  - `stableReading` descarta el ataque y valores aislados;
  - el resumen ataque → *sustain* de una serie sintética que cae de +6 a +1 cents.
- [x] Prueba con señal sintética en el pipeline completo (`frontend` + `mpm`): una nota al aire y otra 8 cents aguda en el traste 12 dan «+8 cents · hacia atrás».
- [x] Test del motor: con ajustes simulados que devuelven `noiseSuppression: true`, se emite el aviso.
- [ ] Prueba manual con guitarra real: medir la octavación de las 6 cuerdas, ajustar una y volver a medir.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] Actualización de [Spec 001](./001-modo-manual-y-consola-desktop.md), `README.md`, `ROADMAP.md` (cierra el ítem «Monitor de Estabilidad Temporal») y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Tolerancia de ±2 cents para «octavación correcta».
2. Referencia por defecto: cuerda al aire, con la opción del armónico.
3. Ventana de 4 s en la curva de afinación.
