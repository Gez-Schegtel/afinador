# Spec 044 — Afinador: Aguja Rápida y Estable, «Afinado» Confirmado y Modo Cuerdas

- **ID:** `044`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-12`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/dsp/smoother.ts` (filtro híbrido), `src/core/music/notes.ts` (histéresis de salida y permanencia), `src/core/music/string-detection.ts` (nuevo: cuerda más cercana), `src/core/music/tuner-reading.ts` (nuevo: lectura → nota/cuerda/estado), `src/core/music/guided-tuning.ts`, `src/core/music/a11y-descriptions.ts`
  - Interfaz: `src/sections/TunerSection.tsx`, `src/components/TunerGauge.tsx`, `src/components/TargetNoteControl.tsx`, `src/components/tuner/TunerControlsColumn.tsx`, `src/components/tuner/TunerScreenColumn.tsx`, `src/components/tuner/tuner-storage.ts`, `src/index.css`
  - El detector (`src/core/dsp/mpm.ts`, `src/core/dsp/frontend.ts`, `src/audio/pitch-worklet.ts`) **no cambia**.
- **Depende de:** [Spec 001](./001-modo-manual-y-consola-desktop.md) (modos), [Spec 002](./002-afinaciones.md) (afinaciones), [Spec 012](./012-herramientas-practica-integradas.md) (afinador guiado), [Spec 019](./019-afinaciones-personalizadas.md), [Spec 024](./024-accesibilidad.md), [Spec 042](./042-afinador-sin-desplazamiento-en-celular.md) (pantalla del celular)
- **Origen:** diagnóstico del afinador del 12/12/2026 frente a apps de referencia (GuitarTuna). Decisiones del usuario del 12/12/2026:
  1. Aguja: **honesta** (sin «imán» hacia el centro).
  2. Modo que reconoce la cuerda: **sí, y que sea el de inicio**.
  3. Verde: **entra a ±2,5 cents, sale a ±3,5 y solo tras 0,3 s afinada**.
  4. Afinación guiada: la cuerda se marca **mientras suena** (≈ 0,4 s afinada).

---

## 1. Problema / Motivación

El detector (MPM + QIFFT) ya es muy preciso: error < 0,05 cents en señales armónicas, 0 saltos de octava con la fundamental débil de un micrófono de celular, 0 notas falsas con ruido blanco. Lo que hace sentir peor al afinador es lo que pasa después. Medido con un banco de señales sintéticas que recorre el mismo camino que la app (filtro → MPM → `PitchSmoother`):

1. **La aguja llega tarde.** Tres suavizados en serie: media recortada de 12 cuadros (≈ 255 ms, `smoother.ts`), suavizado exponencial lento de 0,085 para cambios < 18 cents (≈ 250 ms, justo durante el ajuste fino) y la amortiguación del dibujo (≈ 133 ms, `TunerGauge.tsx`).

   | Medición | Aguja hoy | Detector solo |
   | :--- | :---: | :---: |
   | Corregir 10 cents de golpe: tiempo hasta ±1 ct | 771 ms | 131 ms |
   | Corregir 4 cents de golpe: tiempo hasta ±1 ct | 536 ms | 109 ms |
   | Girar la clavija a 20 ct/s: atraso de la lectura | 8,6 ct (428 ms) | 1,7 ct (86 ms) |

   Al girar la clavija, la aguja va medio segundo atrasada y quien afina se pasa de la nota.
2. **No reconoce la cuerda.** El modo Automático es cromático: una 6ª cuerda (E) 60 cents baja aparece como «D♯ +40». Para apuntar a una cuerda hay que elegirla a mano (Manual o Guiado).
3. **El verde no se confirma.** Se enciende cuadro a cuadro al entrar a ±2,5 cents y se mantiene hasta ±4 (permisivo). Además, dentro del verde la aguja se dibuja «imantada» (1,8 cents se ven como 0,6).
4. **El guiado confirma tarde.** La cuerda se marca recién cuando deja de sonar, con la última lectura retenida.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Aguja rápida y estable (filtro híbrido)

El `PitchSmoother` conserva todo lo que ya funciona (histéresis de claridad, descarte del golpe de púa al volver a pulsar, confirmación de 3 cuadros antes de saltar de nota, retención de 650 ms) y cambia solo el suavizado final:

- **Nota quieta (modo calmo):** igual que hoy (media recortada de 12 cuadros + suavizado 0,085 / 0,3). Así el temblor con ruido no empeora.
- **Clavija girando (modo seguimiento):** sobre los últimos 20 cuadros (≈ 430 ms) se ajusta una recta. Si el recorrido de la recta supera `3 ×` el residuo `+ 1,5 cents` (una tendencia sostenida, no un temblor), la aguja sigue la mediana de los últimos 3 cuadros con factor 0,5. Tras 4 cuadros sin tendencia vuelve al modo calmo, que arranca desde las últimas lecturas (sin arrastrar las viejas).
- **Dibujo:** la amortiguación de la aguja baja de 7,5/s a 20/s (≈ 50 ms, solo para que el movimiento sea fluido). Se quita el «imán»: la aguja muestra siempre la desviación real. Con movimiento reducido sigue sin amortiguación.

Valores medidos en el prototipo (secuencias de cents, cuadros de 21,3 ms): ver §5.

### 2.2 «Afinado» confirmado

- **Entrada:** ±2,5 cents (sin cambios). **Salida:** ±3,5 cents (antes ±4,0).
- **Permanencia:** el verde («✓ AFINADO», LED central, anuncio y aviso sonoro) se enciende recién cuando la lectura estuvo **0,3 s seguidos** dentro de ±2,5 cents. Mientras tanto, la pantalla dice **«CASI · MANTENÉ»** con el color del lado en que está (ámbar si está baja, rosa si está alta) y la aguja sigue la desviación real.
- Al cambiar de nota o de cuerda, o al perder la señal, la cuenta vuelve a cero. Mientras se retiene la última lectura (cuerda apagada), el estado no cambia.

### 2.3 Afinación guiada

La cuerda activa se marca como afinada cuando lleva **0,4 s** dentro de ±2,5 cents (0,3 s hasta el verde + 0,1 s en verde) **mientras suena**. Se conserva también lo de hoy: si se apaga estando en verde, se marca.

### 2.4 Modo Cuerdas (nuevo modo de inicio)

- **Tres modos** en «MODO DE AFINACIÓN»: **CUERDAS** · **CROMÁTICO** (el Automático de hoy, con otro nombre) · **MANUAL**.
- **Qué hace:** detecta en todo el rango (25–2000 Hz, igual que Cromático) y elige la **cuerda más cercana** de la afinación elegida (instrumento + afinación, también las personalizadas de la Spec 019), midiendo la distancia en semitonos.
  - **Histéresis entre cuerdas:** para pasar de una cuerda a otra, la nueva tiene que estar al menos **0,5 semitonos** más cerca que la actual. Así no titila cuando una cuerda está a mitad de camino.
  - **Muy lejos de toda cuerda** (más de 6 semitonos, por ejemplo un traste alto): muestra la nota cromática, sin cuerda.
  - Los cents se miden contra la cuerda, con su ortografía (E♭2 en la afinación bajada medio tono). Si está a más de ±55 cents, la escala pasa a ±6 semitonos y el cartel dice «MUY BAJO (−1,4 st) · SUBIR ↑↑», igual que en Manual.
- **Pantalla:** el cartel lleva delante el número de cuerda («6ª · BAJO · SUBIR ↑», «6ª · ✓ AFINADO»). En espera y escuchando: «Tocá una cuerda al aire · Guitarra de 6 · Estándar».
- **Ajustes:** en Cuerdas se ven el selector de afinación, sus notas y (en escritorio) los botones de cuerda. La cuerda reconocida se resalta. Tocar una cuerda la fija: pasa a **Manual** con esa cuerda (como en GuitarTuna). En el celular, la fila de cuerdas de la pantalla principal sigue apareciendo solo en Manual, para que el afinador entre en la pantalla sin desplazar (Spec 042). El resumen del botón «⚙ Ajustes» dice «Cuerdas · Guitarra de 6 · Estándar · A4 440 Hz».
- **Lector de pantalla:** el anuncio agrega la cuerda: «6.ª cuerda, E 2, afinado» / «5.ª cuerda, A 2, 12 cents bajo».
- **Tono de referencia:** sigue solo en Manual.
- **Guiado y Octavación:** sin cambios (siguen usando Manual con la cuerda que corresponde).

### 2.5 Persistencia

- Clave nueva `afinador_mode` (`strings` | `chromatic` | `manual`). Si no existe, se migra desde `afinador_manual_mode`: `1` → Manual; cualquier otro valor o ausencia → **Cuerdas** (decisión 2: el modo de inicio pasa a ser Cuerdas también para quien venía usando el Automático, que era el de inicio). La clave vieja deja de escribirse.

## 3. Impacto Técnico

- **`src/core/dsp/smoother.ts`:** detector de tendencia (regresión lineal sobre una ventana circular preasignada de 20 cuadros) y modo seguimiento. Sin cambios en la interfaz pública (`update()` y `SmoothedPitch`).
- **`src/core/music/notes.ts`:** `IN_TUNE_EXIT_HYSTERESIS_CENTS = 3.5`, `IN_TUNE_DWELL_MS = 300` y campos opcionales `pendingInTune` y `stringNumber` en `ChromaticMatch` (la permanencia se aplica en `TunerReadingResolver`).
- **`src/core/music/string-detection.ts` (nuevo, puro):** `nearestStringIndex()` con histéresis y tope de 6 semitonos.
- **`src/core/music/tuner-reading.ts` (nuevo, puro):** `TunerReadingResolver`, que reúne la histéresis de nota, la de cuerda y la permanencia; saca esa lógica de `TunerSection.tsx` (que está en el tope de 600 líneas) y la deja probada en Node.
- **`src/core/music/guided-tuning.ts`:** `applyGuidedTuneReading(session, match, isHolding, inTuneForMs = 0)`.
- **`src/core/music/a11y-descriptions.ts`:** prefijo de cuerda opcional en el anuncio.
- **Interfaz:** modo de tres valores (`TunerMode`), `TargetNoteControl` con tres botones, resaltado de la cuerda reconocida, cartel con la cuerda, aguja sin imán y con amortiguación de 20/s.
- **Sin dependencias ni permisos nuevos.** Sin pedidos de red. El DSP del worklet no cambia (las invariantes de GEMINI.md §2 siguen intactas).

## 4. Fuera de Alcance

Quedan para una etapa posterior, después de medir en teléfonos reales (resultado del diagnóstico, de menor impacto):

- Ventana de análisis según la cuerda (2048–8192 muestras) para bajar la latencia en las cuerdas agudas.
- Umbral de volumen que se adapte al ruido de fondo de cada micrófono (hoy fijo en `0,0035`).
- Filtro del zumbido de 50/60 Hz para guitarra eléctrica por cable.
- Cambios en el detector MPM + QIFFT.

## 5. Criterios de Aceptación y Tests

- [x] **Filtro (tests de `smoother`, secuencias sintéticas de cents a 46,9 cuadros/s):**
  - [x] corregir 10 cents de golpe: la aguja entra a ±1 ct en ≤ 250 ms (hoy 771 ms); 4 cents: ≤ 250 ms (hoy 536 ms);
  - [x] rampa de 20 ct/s: atraso ≤ 3 ct (hoy 8,6 ct);
  - [x] batido de ±4 ct (8 cuadros): ≤ 0,6 ct (igual que hoy, test existente);
  - [x] ruido blanco de σ = 1 ct: σ mostrado ≤ 0,25; de σ = 3 ct: ≤ 0,55 (hoy 0,19 y 0,45);
  - [x] un salto de octava aislado sigue ignorándose.
- [x] **Camino completo con audio sintético** (filtro + MPM + smoother): la E2 pulsada desde silencio con +8 ct de ataque llega a ±1 ct antes que hoy (0,51–0,58 s); sin saltos de octava en E2/A2/C2/B1 con fundamental débil.
- [x] **Verde:** entra solo tras 0,3 s dentro de ±2,5; sale fuera de ±3,5; «CASI · MANTENÉ» durante la espera; se reinicia al cambiar de nota o perder la señal.
- [x] **Aguja honesta:** sin factor 0,35 en `TunerGauge.tsx`.
- [x] **Guiado:** marca tras 0,4 s afinada mientras suena y también al apagarse en verde.
- [x] **Modo Cuerdas:** cuerda más cercana con histéresis de 0,5 st; E2 a −80 ct se reconoce como 6ª (no D♯); E♭ estándar usa `E♭2`; más de 6 st de toda cuerda → nota cromática; cuerdas repetidas no rompen nada.
- [x] **Interfaz:** tres botones de modo con áreas táctiles de 44 px en el celular; resumen y textos de §2.4; tocar una cuerda en Cuerdas pasa a Manual; en el celular entra sin desplazar en Cuerdas igual que en el Automático de hoy (e2e de la Spec 042).
- [x] **Persistencia:** migración de `afinador_manual_mode` y clave `afinador_mode`.
- [x] **Lector de pantalla:** «6.ª cuerda, E 2, afinado»; región `aria-live` limitada como hoy.
- [x] **E2E:** A2 y E2 simulados se reconocen como 5ª y 6ª cuerda afinadas; Cromático y Manual siguen midiendo; `axe` sin fallas.
- [x] Revisión visual en `412×915` y `1440×900`.

## 6. Notas de Implementación (12/12/2026)

- **Elección del filtro.** Se compararon en secuencias sintéticas un filtro *One Euro*, un filtro α-β (velocidad constante) y el híbrido de §2.1. Los que reaccionan a la velocidad confunden el batido rápido de ±4 cents (test existente) con un giro de clavija y dejan pasar 1–2 cents de temblor; el α-β se pasa del centro (hasta 2 cents) al corregir de golpe. El híbrido iguala el temblor de antes y es el más rápido:

  | Medición (secuencias) | Antes | Ahora |
  | :--- | :---: | :---: |
  | Corregir 10 / 4 cents de golpe → ±1 ct | 771 / 536 ms | 216 / 216 ms |
  | Rampa de 20 ct/s: atraso total | 8,61 ct | 2,55 ct |
  | Batido rápido ±4 ct (8 cuadros) | 0,30 ct | 0,30 ct |
  | Ruido σ 1 / 3 ct: σ mostrado | 0,19 / 0,45 | 0,19 / 0,45 |
  | Batido lento ±2 ct (24 cuadros ≈ 2 Hz) | 0,51 ct | 1,36 ct |

  El único costo es el último: una oscilación lenta y real de la altura se ve más (la aguja la sigue).
- **Camino completo con audio sintético** (filtro + MPM + smoother, 48 kHz): la E2 pulsada desde silencio con +8 cents de ataque queda a ±1 ct a los 0,30 s (guitarra) y 0,32 s (fundamental débil de celular); antes 0,51 y 0,58 s. Escalones reales: 10 ct → 259 ms, 4 ct → 237 ms (antes 771 y 536). Sin cambios en saltos de octava (0 en E2, A2, C2, B1 y E4), ruido blanco (0 notas) ni nota que se apaga (0 saltos).
- **Pruebas de mutación:** con el modo seguimiento apagado fallan los tres tests de velocidad de `smoother.test.ts` (escalón, rampa y pulsación desde silencio).
- **Anuncio del lector de pantalla:** la clave de estado de `stepTunerAnnouncement` incluye ahora «casi afinado» y la cuerda, para que al pasar de Cuerdas a Cromático el anuncio no quede diciendo «5.ª cuerda» (lo encontró el e2e nuevo).
- **Permanencia:** vive en `TunerReadingResolver` (no en `notes.ts`), junto con la histéresis de nota y de cuerda; `TunerSection.tsx` quedó en menos líneas que antes.
- **Celular:** en Cuerdas no se muestra la fila de cuerdas en la pantalla principal (así entra sin desplazar igual que el Automático de antes, `360×600`); los tres botones de modo entran en `360` de ancho con 44 px de alto.
- **Resta la prueba con guitarra real en el teléfono** (`docs/pendientes-manuales.md` §1).
