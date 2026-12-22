# Spec 015 — Diapasón Completo y Posiciones de Escala a lo Largo de Todo el Mástil

- **ID:** `015`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Música (`src/core/music/tunings.ts`: trastes por instrumento)
  - Tablaturas (`src/core/tabs/scale-fingering.ts`, `scale-generator.ts`, `factory-examples.ts`)
  - UI (`ScaleGym.tsx`, nuevo `ScaleNeckMap.tsx`, `index.css`)
- **Depende de:** [Spec 002](./002-afinaciones.md) (afinaciones) y [Spec 010](./010-generador-escalas-modos-arpegios.md) (gimnasio de escalas, al que modifica)
- **Origen:** auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`), puntos P1, P2 y T2.

> **Pedidos originales:**
> - «Me gustaría que para las escalas estén todas las posiciones. Lo veo muy limitadas a la primera parte del mástil de la guitarra.»
> - «Cuando se busca una escala, lo que me gustaría ver es el diapasón completo de la guitarra. Así, puedo saber cómo moverme por todo el diapasón en la guitarra con esa escala.»

---

## 1. Problema / Motivación

Saber una escala en la guitarra es poder tocarla en cualquier zona del mástil y pasar de una posición a la siguiente. Hoy el gimnasio no lo permite. Medido en guitarra de 6 cuerdas estándar:

1. **Las posiciones no pasan del traste 15:**
   - las 5 cajas cubren una sola octava y nunca se ofrece la repetición una octava arriba;
   - ejemplo: Mi menor pentatónica tiene 0–3, 2–5, 4–8, 7–10 y 9–12, pero no la caja de los trastes 12–15.
2. **Las posiciones no van en orden por el mástil.** En La pentatónica, la posición 1 está en el traste 5, pero la 4 aparece en 0–3 y la 5 en 2–5 («se dan vuelta» al llegar al traste 15).
3. **Un 17,5 % de las posiciones 3NPS no son 3NPS** (280 de 1596 en escalas de 7 notas). Cuando la forma no entra antes del traste 15, el código la reemplaza en silencio por una caja en la cejuela. Ejemplo: La jónico 3NPS posición 4 muestra los trastes 0–4.
4. **«2 Octavas» repite posiciones:** hay 4 puntos de partida posibles para 5 posiciones (en Mi, la 2 y la 3 son iguales).
5. **El diagrama muestra solo los trastes 0–15.** No se ve cómo se conectan las posiciones entre sí, que es lo que permite moverse por todo el mástil.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Trastes del instrumento

Cada instrumento tiene una cantidad de trastes por defecto, que el usuario puede cambiar en el gimnasio entre **20, 21, 22 y 24**:

| Instrumento | Trastes por defecto |
|---|---|
| Guitarras | 22 |
| Bajo de 4 | 20 |
| Bajos de 5 y 6 | 24 |

Todas las posiciones, el diagrama y los ejercicios generados usan ese tope. El tope fijo de 15 desaparece.

### 2.2 Posiciones a lo largo de todo el mástil

Las posiciones se **numeran en orden de traste**, desde la cejuela hasta el último traste. Incluyen la repetición una octava arriba cuando entra completa.

**Cajas:** la ventana de cada caja se calcula como hoy, pero se repite cada 12 trastes mientras entre en el mástil. Se descartan las cajas que no entran completas. Ejemplo, La menor pentatónica en guitarra de 22 trastes:

| Posición | Trastes | Forma |
|---|---|---|
| 1 | 0–3 | Lam |
| 2 | 2–5 | Solm |
| 3 | 5–8 | Mim (la «caja 1» clásica) |
| 4 | 7–10 | Rem |
| 5 | 9–13 | Dom |
| 6 | 12–15 | Lam |
| 7 | 14–17 | Solm |
| 8 | 17–20 | Mim |

(Los números exactos de trastes los fijan los tests).

**3NPS / 2NPS:**

- Hay una posición por cada grado de la escala y por cada octava que entre.
- Si una forma no entra, **no se reemplaza por otra de otro sistema**: se descarta.
- Toda posición ofrecida tiene exactamente 3 (o 2) notas por cuerda.

**2 Octavas:**

- Se ofrecen solo los puntos de partida reales: la tónica en la 6.ª o la 5.ª cuerda, en cada octava donde las dos octavas entren completas.
- Van ordenados por traste y sin repetidos.

**Sweep:** ya funciona así desde la auditoría anterior (inversiones ordenadas por traste). Solo cambia el tope de trastes.

**Una cuerda:** sin cambios, salvo el tope de trastes.

### 2.3 Nombre de cada posición

En el selector y sobre el diagrama, cada posición muestra su zona:

- con nombre CAGED: «Posición 3 · trastes 5–8 · forma de Re»;
- sin nombre CAGED: «Posición 3 · trastes 5–8».

**Nombre CAGED.** Solo aplica a guitarra de 6 cuerdas en afinación estándar o estándar transportada (E♭, D, C♯ y C estándar), en cajas de escalas y arpegios que tengan 3.ª mayor o 3.ª menor.

- La forma es la del acorde abierto de la tónica que contiene la caja: Do, La, Sol, Mi o Re. En menores se nombra «forma de Lam, Mim…».
- Subiendo por el mástil, las formas se suceden en el orden fijo **Do → La → Sol → Mi → Re → Do…**. Por ejemplo, Do mayor:

  | Forma | Trastes |
  |---|---|
  | Do | 0–3 |
  | La | 3–7 |
  | Sol | 5–9 |
  | Mi | 7–10 |
  | Re | 10–14 |
  | Do (repetición) | 12–15 |

  En La menor: Lam (0–3), Solm (2–5), Mim (5–8), Rem (7–10) y Dom (9–13).

- La forma de cada caja se determina por la cuerda donde cae la tónica más grave dentro de la ventana y por su lugar en la ventana. Por ejemplo, la forma de Mi tiene la tónica en la 6.ª cuerda bajo el índice; la de La, en la 5.ª cuerda bajo el índice. Los tests fijan las 5 formas en Do mayor y La menor.

En afinaciones Drop, Open u otras, en 3NPS, en «2 Octavas» y en bajo, no se muestra nombre CAGED, solo la zona.

> **Actualización ([Spec 029](./029-escalas-empezar-desde-una-tonica.md), 05/12/2026):** en CAGED, 3NPS y «2 Octavas» el nombre suma la tónica de partida antes de la forma («Posición 4 · trastes 7–11 · desde 5.ª cuerda, traste 7 · forma de Lam»), y las tónicas del diapasón completo se pueden tocar para elegir la posición que empieza en ellas. La numeración y las ventanas de este spec no cambian.

### 2.4 Diagrama: diapasón completo

El diagrama del gimnasio pasa a mostrar **el mástil entero**, desde el traste 0 hasta el último del instrumento:

1. **Todas las notas de la escala**, coloreadas por función como hoy: tónica, notas del acorde base, notas características y resto de la escala.
2. **Franjas de posición:** cada posición del sistema elegido se dibuja como una franja tenue con su número. Así se ve dónde termina una posición y empieza la siguiente, y qué notas comparten dos posiciones vecinas.
   - Las posiciones se superponen (comparten trastes). Por eso las franjas se dibujan como contornos y la posición elegida, rellena.
3. **Elegir una posición tocando su franja** equivale a elegirla en el selector.
4. **Posición elegida:** sus notas se ven opacas, con su número de digitación si corresponde. El resto del mástil se ve atenuado, como hoy.
5. **Etiqueta de cada nota** (conmutador):
   - **Grado** (`1`, `♭3`, `5`…), como hoy;
   - **Nota** (`La`, `Do`, `Mi`…), con la ortografía de la escala (`spellScale`);
   - **Intervalo** (`T`, `3m`, `4J`, `5J`, `7m`…).
6. **Marcas del mástil:** puntos en los trastes 3, 5, 7, 9, 15, 17, 19 y 21, y doble punto en el 12 y el 24.
7. **Modo para zurdos:** reutiliza la preferencia de [Spec 012](./012-herramientas-practica-integradas.md).

**Celular (`< 900px`):**

- El mástil completo no entra a lo ancho. Se muestra en una franja con desplazamiento horizontal que se centra sola en la posición elegida (ya implementado) y con el número de traste siempre visible.
- Botones «◀ Posición anterior» y «Posición siguiente ▶» bajo el diagrama, para recorrer el mástil sin abrir el selector.
- Opción «Mástil vertical»: el diapasón rota 90°, con la cejuela arriba y las cuerdas como columnas, y se recorre con desplazamiento vertical, que en el teléfono resulta más natural.

**Escritorio (`>= 900px`):**

- El mástil completo se ve sin desplazamiento: 23 trastes de 34 px entran en la columna derecha a partir de 1100 px de ancho; por debajo, desplazamiento horizontal.
- Las flechas `←` y `→` del teclado cambian de posición cuando el foco está en el diagrama.

### 2.5 Recorrer el mástil como ejercicio

> **Reemplazado por la [Spec 049](./049-escalas-por-varias-posiciones.md) (22/12/2026):** dejó de ser un patrón melódico. Ahora se elige **«Todo el mástil»** (o varias posiciones) y **«Encadenadas»** o **«Diagonal (3NPS)»**. Lo guardado con el patrón anterior se convierte solo.

Se agrega el patrón melódico **«Recorrido por el mástil»**: toca la escala ascendente en la posición 1, sigue en la 2, y así hasta la última; después baja por todas.

- En cada cambio, la secuencia continúa desde la nota en común más cercana, sin repetir el tramo compartido.
- Opción **«Escala diagonal (3NPS)»**: una sola pasada de la cejuela a la última posición, cambiando de posición en cada cuerda. Es la forma clásica de cruzar el mástil.

Ambos se generan con las mismas reglas de ritmo, cierre en la tónica y acompañamiento del Spec 010.

### 2.6 Persistencia / Estado

`endurend_scale_gym` (`localStorage`) suma:

- `neckFrets`: trastes del instrumento;
- `labelMode`: `degree`, `note` o `interval`; por defecto `degree`;
- `verticalNeck`: mástil vertical en celular; por defecto `false`.

La posición guardada se reinterpreta con la nueva numeración: se elige la posición cuyo rango de trastes contiene el traste inicial de la que estaba guardada. Si no hay ninguna, la posición 1.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/music/tunings.ts` (puro):** `defaultFretCount(instrumentId)` según §2.1.
- **`src/core/tabs/scale-fingering.ts` (puro):**
  - nueva función `listScalePositions(req)` que devuelve todas las posiciones del sistema elegido, ordenadas por traste, cada una con sus notas y metadatos (`{ index, minFret, maxFret, shapeName?, notes }`);
  - `computeScaleFingering` pasa a ser `listScalePositions(...)[position - 1]`;
  - se elimina el reemplazo de 3NPS por cajas;
  - cálculo del nombre CAGED (§2.3).
- **`src/core/tabs/scale-generator.ts`:** nuevo patrón `neck-tour` y opción diagonal (§2.5).
- **`src/core/tabs/factory-examples.ts`:** los 16 ejercicios **conservan exactamente sus notas**. Donde usan un número de posición, se reemplaza por una elección explícita por rango de trastes (por ejemplo, «la caja que empieza en el traste 5»), y un test compara las notas antes y después del cambio.
- **UI:**
  - nuevo `src/components/tabs/ScaleNeckMap.tsx`, que se extrae del SVG hoy embebido en `ScaleGym.tsx` y comparte la geometría de `LiveFretboard.tsx`: zurdos y marcas;
  - selectores nuevos en `ScaleGym.tsx`;
  - estilos en `index.css`, con las adaptaciones de escritorio dentro de `@media (min-width: 900px)`.
- **Rendimiento:** con 24 trastes y 8 cuerdas hay como máximo 200 casillas: SVG estático, sin costo relevante. Las posiciones se calculan con `useMemo` por escala, tónica, afinación y sistema.
- Sin cambios en el DSP ni en el audio.

---

## 4. Fuera de Alcance

- Digitación de la mano izquierda nota por nota (qué dedo usa cada nota).
- Sistemas de posiciones de otros métodos (Berklee de 7 posiciones fijas, sistema de 4 notas por cuerda).
- Nombres CAGED fuera de la afinación estándar o estándar transportada.
- Animaciones al cambiar de posición.

---

## 5. Criterios de Aceptación y Tests

- [x] `scale-fingering.test.ts`. Para las 42 escalas × 12 tónicas × guitarras de 6/7/8, bajos de 4/5/6 y Drop D:
  - posiciones ordenadas por traste mínimo y sin repetidas;
  - ninguna posición pasa del último traste del instrumento;
  - toda posición 3NPS tiene 3 notas por cuerda (2 en pentatónicas);
  - en «2 Octavas», toda posición tiene las dos octavas completas y no hay dos iguales;
  - en guitarra de 22 trastes existe al menos una posición que empieza en el traste 12 o más (por ejemplo, Mi menor pentatónica 12–15).
- [x] Nombres CAGED de Do mayor y La menor en sus 5 formas (§2.3).
- [x] Los 16 ejercicios de fábrica generan exactamente las mismas notas que antes del cambio.
- [x] El patrón «Recorrido por el mástil» empieza y termina en la tónica, recorre todas las posiciones en orden y genera compases válidos en `PPQ = 960`.
- [x] Migración: una posición guardada con la numeración vieja se traduce a la que contiene su traste inicial.
- [x] Verificación visual en `412×915` y `1440×900`:
  - diapasón completo;
  - franjas;
  - conmutador de etiquetas;
  - mástil vertical;
  - modo para zurdos;
  - sin desplazamiento horizontal de la página.
- [x] Actualización de [Spec 010](./010-generador-escalas-modos-arpegios.md) (sistemas de digitación), `README.md`, `ROADMAP.md` y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. **Trastes por defecto:** 22 en guitarra, 20 en bajo de 4 y 24 en bajos de 5 y 6, configurables.
2. **Nombres CAGED** solo en afinación estándar (incluidas las transportadas).
3. **Mástil vertical en celular** como opción, con la vista horizontal por defecto.
