# Spec 044 — Afinador: Aguja Rápida y Estable, «Afinado» Confirmado y Modo Cuerdas

- **ID:** `044`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-12`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/dsp/smoother.ts` (filtro híbrido), `src/core/music/notes.ts` (histéresis de salida y permanencia), `src/core/music/string-detection.ts` (nuevo: cuerda más cercana), `src/core/music/tuner-reading.ts` (nuevo: lectura → nota/cuerda/estado), `src/core/music/guided-tuning.ts`, `src/core/music/a11y-descriptions.ts`
  - Interfaz: `src/sections/TunerSection.tsx`, `src/components/TunerGauge.tsx`, `src/components/TargetNoteControl.tsx`, `src/components/tuner/TunerControlsColumn.tsx`, `src/components/tuner/TunerScreenColumn.tsx`, `src/components/tuner/tuner-storage.ts`, `src/index.css`
  - El detector (`src/core/dsp/mpm.ts`, `src/core/dsp/frontend.ts`, `src/audio/pitch-worklet.ts`) **no cambia** en la versión original; la **enmienda del 12/12/2026 (§7)** suma `src/core/dsp/detection-controller.ts` (nuevo), cambia `mpm.ts`, `smoother.ts`, `pitch-worklet.ts` y `tuner-engine.ts`, y agrega `src/audio/worklet-messages.ts` y `src/components/tuner/engine-config.ts`. La **enmienda del 20/12/2026 (§8)** cambia el refinamiento de `mpm.ts` y la claridad de la cuerda enganchada (`smoother.ts`). La **enmienda del 22/12/2026 (§9)** suma `src/core/dsp/harmonic.ts`, `spectral-peaks.ts` y `dtft.ts` (nuevos) y cambia `mpm.ts` y `detection-controller.ts`. La **enmienda del 24/12/2026 (§10)** amplía el margen de «afinado» en `notes.ts`, sin tocar el detector.
- **Depende de:** [Spec 001](./001-modo-manual-y-consola-desktop.md) (modos), [Spec 002](./002-afinaciones.md) (afinaciones), [Spec 012](./012-herramientas-practica-integradas.md) (afinador guiado), [Spec 019](./019-afinaciones-personalizadas.md), [Spec 024](./024-accesibilidad.md), [Spec 042](./042-afinador-sin-desplazamiento-en-celular.md) (pantalla del celular)
- **Origen:** diagnóstico del afinador del 12/12/2026 frente a apps de referencia (GuitarTuna). Decisiones del usuario del 12/12/2026:
  1. Aguja: **honesta** (sin «imán» hacia el centro).
  2. Modo que reconoce la cuerda: **sí, y que sea el de inicio**.
  3. Verde: **entra a ±2,5 cents, sale a ±3,5 y solo tras 0,3 s afinada** (ampliado a ±4 / ±6 el 24/12/2026, §10).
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

> **Valores vigentes desde el 24/12/2026 (§10):** entra a **±4 cents** y sale a **±6**. El resto de esta sección sigue igual.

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
- ~~Umbral de volumen que se adapte al ruido de fondo de cada micrófono (hoy fijo en `0,0035`).~~ Hecho en la enmienda del 12/12/2026 (§7).
- Filtro del zumbido de 50/60 Hz para guitarra eléctrica por cable (la enmienda del 22/12/2026 solo evita mostrarlo como nota cuando es débil).
- ~~Cambios en el detector MPM + QIFFT.~~ Hechos en las enmiendas (§7, §8 y §9).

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

## 7. Enmienda del 12/12/2026: guitarra eléctrica desenchufada en el celular

**Origen:** prueba del usuario con una eléctrica desenchufada frente al teléfono. «En GuitarTuna funciona; en el nuestro la aguja en un momento se va de golpe hacia adelante y le cuesta reconocer las cuerdas». Se reprodujo con un banco sintético que recorre el camino del worklet: cuerpo macizo que radia poco en graves (∝ f² hasta 400 Hz), pasa-altos del micrófono en 150 Hz, cuerdas inarmónicas, ataque de +8 cents, parciales agudos que se apagan antes, ruido de sala y las cuerdas anteriores sonando, porque nadie las apaga al afinar. Encontró tres causas:

1. **No llegaba al límite de volumen.** Una eléctrica desenchufada llega al micrófono a −50…−66 dBFS (RMS 0,0005–0,003). Con el límite fijo de `0,0035`, el afinador no leía nada; si la púa pegaba fuerte, leía solo el ataque y se cortaba.
2. **Notas fantasma por debajo de la cuerda.** Con la cuerda anterior sonando, sus armónicos coinciden con el doble o el triple del período de la cuerda nueva. La MPM elegía ese período común: un Si3 con el Sol3 sonando se leía como 125,5 Hz y un Mi4 con el Si3 como 164 Hz u 82,5 Hz. El modo Cuerdas lo ponía en otra cuerda a ±200–400 cents y la aguja saltaba al extremo. Es el «se va de golpe».
3. **Mi grave alto.** Con la fundamental débil y la cuerda inarmónica, la MPM promedia parciales estirados y daba un Mi2 unos 11 cents alto. El QIFFT lo corregía, pero su tope de 10 cents descartaba la corrección.

**Cambios.** Las invariantes de GEMINI.md §2 se mantienen: sin asignaciones por cuadro, `sampleRate` dinámico y audio crudo.

- **`DetectionController` (nuevo, `src/core/dsp/`, puro):** elige las opciones del detector en cada cuadro dentro del worklet.
  - **Límite de volumen adaptativo (todos los modos):** sigue el piso de ruido (mínimo de la energía, que sube 1 dB/s) y exige estar ×2,5 (+8 dB) encima, entre `0,0002` (−74 dBFS) y el límite fijo de antes (`0,0035` en Cuerdas y Cromático, `0,0025` en Manual). Nunca es más estricto que antes.
  - **Modo Cuerdas sin cuerda enganchada:** busca solo en el rango de la afinación (±6 semitonos alrededor de sus cuerdas). Usa el control de subarmónicos del detector y acepta claridad `0,6`: con la cuerda anterior sonando, la nueva queda en ~0,70. Estas lecturas solo sirven para reconocer la cuerda; el estabilizador sigue pidiendo su claridad normal.
  - **Cuerda enganchada:** tras 3 lecturas seguidas en la misma cuerda, busca solo entre los puntos medios con sus vecinas (+0,5 st). Detector y estabilizador exigen claridad `0,65`, salvo debajo de 35 Hz: en el Si0 de los bajos de 5 y 6, el micrófono casi no capta los primeros armónicos y con menos claridad pasaban lecturas 1,5 semitonos altas.
  - **Cuándo se suelta la cuerda:**
    - con un golpe de púa (la energía del último salto de 21 ms supera ×1,8 la menor de los 3 anteriores; espera 4 cuadros a que la ventana se renueve);
    - con 3 cuadros sin altura en su rango y con más energía que su última lectura (sonó otra cuerda);
    - con ~340 ms de silencio.

    Si la cuerda se apaga entre otras que siguen sonando, queda enganchada y sin lectura, en vez de leer el acorde que forman las demás.
- **`mpm.ts`:**
  - **Control de subarmónicos opcional (`octaveCheckRatio`, `octaveCheckTargets`):** si τ/2 o τ/3 tienen un *key maximum* ≥ 0,6 × el elegido, sube y repite. Solo se acepta un escalón que quede a ≤ 1 semitono de una cuerda de la afinación; así un La1 de bajo con la fundamental débil no sube a La2. Apagado por defecto: Cromático y Manual no cambian.
  - **Tope del QIFFT:** pasa de 10 a 30 cents.
- **`smoother.ts`:** `update(…, narrowRange)` exige `0,65` cuando el detector buscó alrededor de una cuerda enganchada.
- **Worklet y motor:**
  - mensaje `set-strings` con las frecuencias de las cuerdas (`TunerEngine.setStringFrequencies`, enviado por `applyDetectionConfig` desde `TunerSection`);
  - cada cuadro lleva `narrowRange` en el mismo objeto del resultado.

**Medido con el banco sintético** (48 kHz; −60 dBFS salvo donde se indica):

| Caso | Antes | Ahora |
| :--- | :---: | :---: |
| Eléctrica desenchufada a −60 dBFS: cuadros con lectura | 0 % | 95–100 % |
| 6.ª → 1.ª cada 2,5 s sin apagar (a −40 dBFS para pasar el límite viejo): cuadros en otra cuerda | 315 | 0 |
| 1.ª → 6.ª, igual | 316 | 0 |
| Guitarra de 8, mismas secuencias | 215 / 284 | 0 / 3 (al cambiar a la 8.ª) |
| 6.ª → 1.ª cada 2 s (la anterior más fuerte) | — | 1 (a 0,25 s del golpe) |
| Las otras 5 cuerdas resonando por simpatía a −12 dB | — | 0 (lectura el 96 % del tiempo) |
| Error máximo en la cuerda correcta (guitarra de 6, esas secuencias) | 17,6–18,0 ct | 4,2–5,5 ct |
| Mi2 inarmónico con fundamental débil (B = 1,2·10⁻⁴ / 2·10⁻⁴) | +11,4 / +18,5 ct | +0,43 / +0,77 ct |
| Primera lectura tras cada golpe | — | 20–276 ms |

**Límites que quedan:**

- En bajos, la cuerda anterior se sigue viendo hasta ~0,45 s después de tocar una más grave: es lo que tarda en reconocerla.
- El Si0, el Mi1 y el Fa♯1 de una guitarra de 8 por el micrófono del celular siguen con errores de 30–40 cents, igual que antes; si la fundamental es casi nula, llegan a 176–179 cents. El celular casi no capta esas notas.
- Con zumbido eléctrico de 50/60 Hz, solo posible por cable, la lectura cae al 16 %. Su filtro sigue fuera de alcance.
- Todo se midió con señales sintéticas: resta confirmarlo con la guitarra real (`docs/pendientes-manuales.md` §1).

**Tests:**

- `detection-controller.test.ts`:
  - límite adaptativo;
  - lectura a −60 dBFS, que antes era 0;
  - rango y enganche;
  - las tres formas de soltar la cuerda (y la que no la suelta);
  - salida de Cuerdas;
  - secuencia 6.ª → 1.ª sin apagar: 0 cuadros en otra cuerda, frente a más de 50 con las opciones de antes.
- `mpm.test.ts`:
  - Mi2 inarmónico < 1 cent;
  - Mi4 con el Si3 sonando;
  - destinos del control de subarmónicos;
  - cuerdas solas sin cambios.
- `smoother.test.ts` (`narrowRange`).
- `tuner-engine.test.ts` (`set-strings` al arrancar y `narrowRange`).
- `TunerSection.test.tsx` (las cuerdas llegan al motor; Cromático y Manual las quitan).

**Pruebas de mutación:** fallan los tests correspondientes al apagar el control de subarmónicos, al volver al límite fijo, al volver al tope de 10 cents o al soltar la cuerda cuando se apaga.

## 8. Enmienda del 20/12/2026: grabaciones reales con el celular

**Origen:** el usuario grabó con Telegram, en su celular, cada cuerda al aire de una acústica con cuerdas de metal y de una eléctrica desenchufada: 12 archivos Opus de 48 kHz, de 4 a 14 s. Las grabaciones se pasaron por el mismo camino que la app (filtro, MPM, `DetectionController`, `PitchSmoother` y `TunerReadingResolver`, en modo Cuerdas con guitarra de 6 estándar). Como referencia de afinación se usó un análisis lento de 0,4 s por ventana: se ajustan los parciales 1 a 16 con su inarmonicidad.

**Lo que mostraron:**

1. **La enmienda del 12/12 funciona con audio real.** En las 12 grabaciones, la versión del 12/12 no mostró ninguna vez otra cuerda pasados 0,3 s del golpe (antes, en las acústicas, suena todavía la cuerda grabada en el archivo anterior). La de antes leía notas fantasma: un Mi3 en la 6.ª de la acústica y un Sol1 al final de la 4.ª de la eléctrica. Al bajar el volumen a niveles realistas (las grabaciones traen la ganancia automática de Telegram), la versión anterior al 12/12 no leía 5 de las 6 cuerdas de la eléctrica; la del 12/12 las leía igual.
2. **Con la eléctrica, la aguja temblaba y se congelaba.**
   - En su pico, cada golpe queda solo 12–24 dB por encima del ruido de la sala, que ocupa 120–400 Hz. Por el micrófono, los armónicos 4 a 8 son los más fuertes. En la 5.ª cuerda, la fundamental llega 20 dB por debajo del 4.º armónico y el 2º, 7 dB. En la 6.ª, la fundamental queda apenas 4 dB sobre el ruido.
   - El refinamiento QIFFT trabajaba justo sobre la fundamental o el 2º armónico. En 5 de las 6 cuerdas, la lectura saltaba de 4 a 21 cents entre cuadros consecutivos (mediana). En la 2.ª cuerda, la aguja pasó por +3, +9 y −2 cents en un mismo golpe y por −7 en el siguiente; la referencia daba −6.
   - Mientras la nota se apaga y todavía se oye, la claridad baja a 0,5–0,65. Con el mínimo de 0,65 de la cuerda enganchada, la aguja quedaba retenida y se apagaba: había lectura en vivo solo el 51 % del tiempo que sonaba la nota.
3. **Con la acústica funcionaba bien.** Hay lectura todo el tiempo que suena la nota y quedaba a 1,6 cents de la referencia (mediana).

**Cambios.** Las invariantes de GEMINI.md §2 se mantienen: sin asignaciones por cuadro, con buffers preasignados.

- **`mpm.ts`: refinamiento sobre varios armónicos.**
  - Reemplaza el QIFFT sobre la fundamental o el 2º armónico (con histéresis).
  - Mide los armónicos 1 a 8 en la posición que predice la MPM.
  - Refina con QIFFT cada armónico que esté a 12 dB o menos del más fuerte. Son dos pasos: el segundo vuelve a centrar la parábola en el pico. Se descarta el armónico si la corrección pasa de 30 cents.
  - Combina f_k/k con peso potencia × k².
  - **Inarmonicidad aprendida:** en cada cuadro con al menos 4 armónicos ajusta f_k/k = f0·(1 + B·k²/2). B va entre 0 y 4·10⁻⁴ y se promedia entre cuadros con factor 0,15, porque es una constante de la cuerda. Se olvida si la altura se mueve más de 1 semitono o con `reset()`. Así los armónicos altos no dan una f0 aguda.
- **`smoother.ts`:** `NARROW_RANGE_MIN_CLARITY` baja de 0,65 a 0,5. Solo vale con la cuerda enganchada, cuando el detector busca entre los puntos medios con las cuerdas vecinas. Debajo de 35 Hz sigue la claridad normal.

**Medido con las 12 grabaciones.** La referencia del Mi2 de la eléctrica no es confiable: salta entre −2 y +14 cents y su inarmonicidad da negativa. Por eso queda fuera de las columnas de error.

| Caso | 12/12 | Ahora |
| :--- | :---: | :---: |
| Eléctrica: salto entre cuadros consecutivos (mediana; La2 · Si3 · Re3 · Mi2 · Mi4 · Sol3) | 11,0 · 7,1 · 3,7 · 20,9 · 0,5 · 4,6 ct | 0,6 · 0,5 · 0,4 · 1,5 · 0,4 · 0,4 ct |
| Eléctrica: aguja frente a la referencia (mediana / p90, sin el Mi2) | 2,8 / 9,9 ct | 1,0 / 3,3 ct |
| Eléctrica: tiempo con lectura en vivo mientras suena la nota | 51 % | 69 % |
| Acústica: aguja frente a la referencia (mediana / p90) | 1,6 / 6,5 ct | 1,2 / 2,9 ct |
| Cuadros en vivo en otra cuerda pasados 0,3 s del golpe (antes del 12/12: 67) | 0 | 0 |
| 4 s de ruido de la sala después de cada nota: lecturas falsas | 0 | 0 |

Lo que ve el usuario en la eléctrica: antes la 2.ª cuerda aparecía a +2,7, +9,2, −2 y −7,4 cents, con saltos de −20 a +12. Ahora queda en −7,2 y −6,7, con una variación de −8 a −6. La 4.ª pasa de +8,6 (−9…+19) y +3,7 a −0,7 y −1,5.

**Con señales sintéticas:**

- **Perfil de armónicos de la 5.ª eléctrica con ruido de 120–400 Hz:** el error por cuadro baja de 5,1 cents de mediana (máximo 19,5) a 0,25 (máximo 0,74).
- **Inarmonicidad con la fundamental débil:** el error pasa de 0,34 a 0,00 cents en guitarra (B = 1·10⁻⁴) y de 1,38 a 0,01 en el Mi1 y el Si0 de un bajo (B = 4·10⁻⁴). Ya desde el primer cuadro.

**Costo:** `npm run bench` da 1,25–1,36 ms por cuadro (cuatro corridas), frente a 0,95–1,13 ms del refinamiento anterior (dos corridas), en la misma PC el 20/12/2026. El cuadro dura 21,3 ms.

**Límites:**

- Las grabaciones pasaron por Opus a 43 kbit/s y por la ganancia automática de Telegram; la app recibe el audio sin procesar.
- En la eléctrica, el 31 % del tiempo con nota sigue sin lectura en vivo (aguja retenida o apagada): son los finales de cada nota, con la guitarra casi al nivel del ruido.
- Se descartó restar el espectro del ruido antes de la autocorrelación: con estas grabaciones la claridad subía apenas 0,05.
- Resta la prueba en el teléfono con la app (`docs/pendientes-manuales.md` §1).

**Tests:**

- `mpm.test.ts`:
  - perfil medido con ruido de sala: mediana < 0,5 cents y máximo < 1,5;
  - inarmonicidad aprendida en 12 cuadros (< 0,6 cents) y olvidada al pasar a otra cuerda (< 0,3).
- `smoother.test.ts`: con la cuerda enganchada, la aguja sigue en vivo con la claridad que miden las grabaciones mientras la nota se apaga.

**Pruebas de mutación:**

- Al volver al refinamiento anterior falla el test del perfil medido.
- Con la claridad en 0,65 falla el del estabilizador.
- Sin la corrección de inarmonicidad fallan 4 tests.

Las grabaciones no se suben al repositorio: quedan en la computadora del usuario.

## 9. Enmienda del 22/12/2026: reconocimiento por armónicos

**Origen:** el usuario probó la versión del 20/12 («sigue funcionando muy mal») y mandó un video de 95 s de la pantalla del celular, con el sonido del micrófono, mientras tocaba las seis cuerdas de la eléctrica desenchufada. Se leyó la pantalla cuadro a cuadro y se pasó el sonido del video por el código del repositorio: las fallas aparecieron en los mismos segundos.

**Lo que mostró:**

1. **La app estaba en Cromático.** El celular recordaba ese modo, y las mejoras de §7 y §8 valían casi solo para Cuerdas. En pantalla había lectura el 54 % del tiempo; el Sol3 aparecía como Sol5, Sol4 o Sol2 y el Si3 como Si2. En Cuerdas también fallaba.
2. **La causa es el método, no un ajuste.** El ruido de la sala y del manejo del celular, debajo de unos 400 Hz, tapa los primeros armónicos y domina la autocorrelación, que mira toda la señal junta. Los armónicos desde unos 500 Hz sobresalen entre 20 y 35 dB del ruido de su propia zona: la nota está, pero la MPM no la ve.
3. **El límite de volumen también tapaba notas.** Con un ruido parejo, tocar una cuerda casi no cambia la energía total. Con el mismo video 10 veces más bajo, el límite bloqueaba la mitad de los cuadros.

**Cambios.** Las invariantes de GEMINI.md §2 se mantienen: módulos puros, solo magnitudes, buffers preasignados.

- **`spectral-peaks.ts` (nuevo):** espectro de 8192 muestras suavizado entre cuadros, línea de base local (percentil 40 de los ±20 bins cercanos) y picos que la superan en 7 dB o más.
- **`harmonic.ts` (nuevo):**
  - **Candidatas:** cada uno de los 10 picos destacados, dividido por 1 a 12. El puntaje es la parte de los picos que la candidata explica, menos los armónicos que deberían verse y faltan. Así pierden la octava de arriba y la de abajo.
  - **Evidencia mínima:** 3 armónicos, y más debajo de 70 Hz.
  - **Dos cuerdas a la vez:** gana la más fuerte, y no la nota grave que comparten.
  - **Seguimiento:** una nota ya reconocida necesita menos evidencia mientras se apaga.
  - **Altura:** ajuste ponderado de hasta 10 armónicos (del 1 al 16) con la inarmonicidad de la cuerda (B hasta 6·10⁻⁴). Las entorchadas muestran parciales dobles algo más graves, por eso los armónicos altos pesan menos.
- **`dtft.ts` (nuevo):** medición fina de cada pico, que antes estaba dentro de `mpm.ts`.
- **`mpm.ts`:** primero prueba el reconocimiento por armónicos, en los tres modos. Si no alcanza la evidencia (tonos puros, extremos muy graves o muy agudos), sigue la MPM de antes.
- **`detection-controller.ts`:** el reconocimiento por armónicos busca siempre en toda la afinación, aunque haya una cuerda enganchada, y trabaja desde `HARMONIC_MIN_RMS` (`3·10⁻⁵`, unos −90 dBFS). Por debajo del límite de volumen de antes se ignora lo que quede a 10 cents o menos de 50, 60, 100 o 120 Hz (zumbido eléctrico).

**Medido con el sonido del video.** Porcentaje del tiempo con la cuerda sonando en que la aguja está en vivo y en la nota correcta. La referencia es un análisis lento de 0,34 s por ventana.

| Cuerda | Cromático 20/12 | Cromático ahora | Cuerdas 20/12 | Cuerdas ahora |
| :--- | :---: | :---: | :---: | :---: |
| 1.ª Mi4 | 73 % | 100 % | 83 % | 100 % |
| 2.ª Si3 | 8 % | 97 % | 17 % | 97 % |
| 3.ª Sol3 | 21 % | 99 % | 38 % | 99 % |
| 4.ª Re3 | 29 % | 99 % | 49 % | 99 % |
| 5.ª La2 | 42 % | 99 % | 73 % | 99 % |
| 6.ª Mi2 | 30 % | 96 % | 49 % | 96 % |

Tiempo mostrando otra nota: hasta 29 % antes (3.ª en Cromático) y hasta 1 % ahora.

**Otras mediciones:**

| Caso | 20/12 | Ahora |
| :--- | :---: | :---: |
| 12 grabaciones de §8, Cromático: lectura en vivo correcta (acústica · eléctrica) | 97,7 · 46,2 % | 100 · 98,1 % |
| 12 grabaciones de §8, Cuerdas: lectura en vivo correcta (acústica · eléctrica) | 100 · 77,6 % | 100 · 98,1 % |
| Las 6 grabaciones de la eléctrica encimadas, sin apagar las cuerdas (subiendo · bajando), Cromático | 31 · 33 % | 92 · 90 % |
| Lo mismo en Cuerdas | 57 · 49 % | 92 · 90 % |
| Atraso de la aguja girando la clavija a 20 ct/s (señal sintética) | 2,2 ct | 2,6 ct |
| Lecturas falsas en 8 min de ruido blanco, rosa y marrón (2 volúmenes, 2 modos) | 0 | 0 |

El video da los mismos resultados con el volumen entre 1 y 1/100 del original, y entre 97 y 100 % en las cuerdas 1.ª a 5.ª (96 % en la 6.ª) con 1/300. La lectura por cuadro queda a 0,2–0,6 cents de la referencia en las cuerdas 1.ª a 5.ª y a 1,4 en la 6.ª (mediana).

**Costo:** con los cuadros del video, 1,03–1,41 ms por cuadro, contra 1,06–1,17 de la versión del 20/12. `npm run bench` usa un tono de dos armónicos, el peor caso porque se ejecutan los dos métodos: 1,80–2,17 ms (dos corridas en la misma PC, el 22/12/2026). El cuadro dura 21,3 ms.

**Límites:**

- Cuando una nota casi se apagó puede verse un instante otra: en una grabación de la 6.ª, 0,3 s como si fuera la 2.ª (su 3.er armónico).
- Una cuerda que vibra sola por simpatía se puede leer cuando no suena otra más fuerte.
- Al cambiar de cuerda sin apagar la anterior, la nueva puede tardar hasta 0,7 s.
- El video se grabó con la grabadora de pantalla, que puede no usar el mismo nivel ni el mismo micrófono que el navegador.
- Falta repetir la prueba en el teléfono (`docs/pendientes-manuales.md` §1).

**Tests:** `harmonic.test.ts` (nuevo) reproduce lo medido con señales sintéticas:

- las seis cuerdas con un retumbe 12 dB más fuerte, en Cromático y en Cuerdas;
- micrófono 30 dB más bajo, zumbido eléctrico débil y bajo sin fundamental;
- cambio de cuerda con la anterior sonando, nota que se corta y ruido sin nota;
- octavas, inarmonicidad, rango y `reset()`.

En `mpm.test.ts` y `detection-controller.test.ts` se actualizaron las comparaciones con «lo que se leía antes», porque el detector nuevo ya acierta sin el control de subarmónicos.

**Pruebas de mutación:** 13 cambios a propósito (sin armónicos, límite de volumen viejo, sin castigo por faltantes, línea de base global, etc.); los tests detectan los 13.

El video y las grabaciones no se suben al repositorio.

## 10. Enmienda del 24/12/2026: margen de «afinado» más amplio

**Origen:** el usuario probó la versión del 22/12 en el celular junto a su pedal VOX StompLab: «ahora puedo decir que funciona bien», pero «cuando mi pedal me decía que la nota estaba bien, en la aplicación a veces me decía que faltaba o que se pasó un poco». Pidió márgenes más amplios sin empeorar nada de lo que funciona.

**Lo que mostró la medición** (las 12 grabaciones de §8, 15 golpes, por el mismo camino que la app):

- **La altura de una cuerda se mueve sola mientras suena.** La 6.ª de la acústica arranca 3,3 cents arriba de su centro y termina 3,2 abajo en 11,5 s, sin que nadie toque la clavija. Con la salida en ±3,5, una cuerda bien afinada no podía quedarse en verde.
- **Tiempo en verde de una cuerda que otro afinador da por buena**, según cuánto difiera del centro (desde 0,6 s después del golpe), y porcentaje de golpes en que el verde se pierde:

| Margen (entra / sale) | a ±1 ct | a ±2 ct | a ±3 ct | a ±5 ct | a ±8 ct |
| :--- | :---: | :---: | :---: | :---: | :---: |
| ±2,5 / ±3,5 (antes) | 88 % · 30 % | 75 % · 47 % | 25 % · 60 % | 1 % · 10 % | 0 % · 3 % |
| **±4 / ±6 (ahora)** | 94 % · 7 % | 94 % · 7 % | 92 % · 17 % | 14 % · 33 % | 1 % · 7 % |
| ±5 / ±7 (descartado) | 97 % · 3 % | 97 % · 3 % | 94 % · 7 % | 77 % · 33 % | 1 % · 7 % |

**Cambio:** `IN_TUNE_TOLERANCE_CENTS` pasa de 2,5 a **4** e `IN_TUNE_EXIT_HYSTERESIS_CENTS` de 3,5 a **6**. Se eligió el punto en que las cuerdas buenas se quedan en verde y las desafinadas no: ±5 / ±7 suma 3 puntos en las buenas y acepta la mayor parte del tiempo una cuerda corrida 5 cents.

**Lo que no cambia:**

- El detector, el estabilizador y el motor de audio (`src/core/dsp/`, `src/audio/`).
- La permanencia de 0,3 s, la aguja, el número de cents y el estroboscopio, que siguen mostrando la desviación real y sirven de referencia a quien quiera afinar más fino.
- La Octavación, con su margen propio de ±2 cents.

La Afinación guiada, los avisos sonoros, el lector de pantalla y la banda verde de la curva usan el mismo margen que el cartel.

**Comparación antes y después** con las 12 grabaciones (en Cuerdas, Cromático y Manual) y el video de §9 (en Cuerdas y Cromático), `23 745` cuadros en total: nota, cuerda y cents idénticos en todos, y ningún cuadro que antes estaba en verde deja de estarlo. En el video, los cuadros en verde pasan de `2224` a `4262` de `8706`.

**Tests:**

- `tuner-reading.test.ts`: la deriva medida en la 6.ª cuerda a 0, ±1 y ±2 cents llega al verde y no lo pierde; a ±8, ±10 y +15 cents ninguna cuerda se da por afinada; al girar la clavija el verde se apaga a los 6 cents; la Octavación conserva ±2.
- `notes.test.ts`: valores exactos y bordes (3,9 / 4,1 y 5,9 / 6,1).
- `e2e/afinador-margen.spec.ts`: un Mi2 a +3,5 cents queda en verde firme y muestra «+3.5 ct».

**Pruebas de mutación:** con los márgenes viejos fallan 7 tests y con ±8 / ±10 fallan 5.

**Límite:** no se encontró publicado el margen del afinador del StompLab, así que no se copió: el valor sale de las mediciones.

**Punto de retorno (24/12/2026):** el usuario confirmó en el teléfono que esta versión funciona bien. Quedó marcada con la etiqueta `checkpoint-afinador-2026-12-24`, y `npm run afinador:comparar` compara cualquier cambio posterior con ella usando las grabaciones reales ([`GEMINI.md`](../../GEMINI.md) §2.6).
