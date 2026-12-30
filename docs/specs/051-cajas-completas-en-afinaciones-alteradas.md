# Spec 051 — Cajas sin Notas Salteadas en Afinaciones Alteradas

- **ID:** `051`
- **Estado:** `Implementado` (aprobado por el usuario e implementado el 27/12/2026; probada por el usuario el 30/12/2026) <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-27`
- **Áreas afectadas:** Gimnasio de Escalas (`src/core/tabs/fingering/caged.ts`); la interfaz no cambia
- **Depende de:** [Spec 010](./010-generador-escalas-modos-arpegios.md) y [Spec 015](./015-diapason-completo-y-posiciones.md) (cajas y posiciones)
- **Origen:** revisión de errores del 27/12/2026. Pedido del usuario: *«Buscá bugs y avisame si hay cosas por reparar.»* Como cambia digitaciones, lleva spec. Aprobación: *«No pueden haber notas faltantes, así que arreglalo.»*

---

## 1. Problema / Motivación

En Drop D y otras afinaciones alteradas, las «Cajas / Posición fija» **se saltean notas de la escala**. Ejemplo, C mayor en Drop D, posición 1: suena `D E F A B C…`, sin el `G`.

**Causa:** cada caja abarca 5 trastes iguales en todas las cuerdas. Alcanza cuando las cuerdas vecinas están a 5 semitonos, como en la afinación estándar. En Drop D, de la 6.ª a la 5.ª hay 7, y entre las dos quedan hasta 2 semitonos sin tocar.

**Medido el 27/12/2026** (todas las escalas y arpegios, 12 tónicas, mástil de `22` trastes en guitarra y `20` en bajo):

| Afinaciones | Cajas con notas salteadas |
|---|---|
| 17 estándar y transportadas | `0` de `65 609` |
| 17 alteradas (Drop, abiertas, DADGAD) | `57 270` de `67 837` (`84 %`) |

En las 17 alteradas falta una sola nota en `42 377` cajas y dos en `14 162`. «3 notas por cuerda» y «2 Octavas» no tienen el problema.

## 2. Propuesta Funcional y UX

**Regla:** las cajas quedan donde están y se agregan las notas que faltan, cada una **en la cuerda donde la mano se estira menos**: más arriba en la cuerda grave o un traste antes en la siguiente.

### 2.1 Cómo quedan

En negrita, lo que se agrega. Las demás cuerdas no cambian.

**D menor pentatónica en Drop D:**

| Posición | 6.ª cuerda | 5.ª cuerda |
|---|---|---|
| 1 | `0 3` **`5`** | `0 3` |
| 2 | `3 5` **`7`** | `3 5` |
| 3 | `5 7` | **`3`** `5 8` |
| 4 | `7 10` **`12`** | `8 10` |
| 5 | `10 12` | **`8`** `10 12` |

**C mayor en Drop D:**

| Posición | 6.ª cuerda | 5.ª cuerda |
|---|---|---|
| 1 | `0 2 3` **`5`** | `0 2 3` |
| 2 | `2 3 5` **`7`** | `2 3 5` |
| 3 | `5 7 9` **`10`** | `5 7 8` |
| 4 | `7 9 10` **`12`** | `7 8 10` |
| 5 | `9 10 12` **`14`** | **`8`** `10 12` |

### 2.2 Qué cambia para quien practica

- Los ejercicios en esas afinaciones suman una o dos notas por caja, y el nombre de la posición muestra los trastes nuevos («trastes 0–5» en lugar de «0–3»).
- **La mano se estira más en una cuerda:** en `34 576` de las `67 719` cajas hay una cuerda que abarca `6` trastes, y en `873` una que abarca `7`. Hoy son `5` como máximo. Es propio de estas afinaciones: esas notas no están más cerca.
- **118 cajas desaparecen** (`0,2 %`): al completarse quedan iguales a otra de la lista.
- **Las afinaciones estándar quedan idénticas**, nota por nota, y también las partituras ya guardadas.
- Vale también para las afinaciones propias.

### 2.3 Celular y escritorio

Los controles, el diagrama y lo que se guarda no cambian.

## 3. Impacto Técnico

- **`src/core/tabs/fingering/caged.ts`:** después de armar la caja, `fillSkippedNotes()` recorre cada par de cuerdas y agrega las notas de la escala que quedaron en el medio. En la posición abierta van siempre a la cuerda grave. Si no entran en el mástil de un lado, van del otro.
- **Alternativas descartadas:**
  - *Agregar siempre en la cuerda grave:* más simple, pero `11 194` cajas tendrían una cuerda de `7` trastes, y se perderían `5 045` posiciones que ya no entran en el mástil.
  - *Copiar la caja estándar y correr dos trastes la cuerda bajada:* es lo que se suele hacer en Drop D, pero en las afinaciones abiertas corre tres cuerdas o más y la caja se desarma, y no sirve para las propias.
  - *No ofrecer cajas en esas afinaciones:* quita algo que casi funciona.
- **Posiciones guardadas:** los números no se corren, salvo donde desapareció una caja repetida. Una posición guardada con la numeración anterior a la [Spec 015](./015-diapason-completo-y-posiciones.md) puede abrir la caja vecina en `2 478` de `85 680` combinaciones medidas, todas en afinaciones alteradas.
- **Red, permisos y dependencias:** ninguno.

## 4. Fuera de Alcance

- Nombres de forma («forma de Am») en afinaciones alteradas.
- Cambiar 3NPS, «2 Octavas», una cuerda o *sweep*.

## 5. Criterios de Aceptación y Tests

- [x] **Regresión:** C mayor en Drop D, posición 1, incluye el `G` (fallaba con el código anterior). Está en `scale-box-completeness.test.ts`, como los tres siguientes.
- [x] **Barrido:** ninguna caja saltea notas de la escala en las 34 afinaciones, todas las escalas y las 12 tónicas; tampoco en afinaciones propias al azar de 4 a 8 cuerdas.
- [x] **Sin cambios en las estándar:** las 17 dan exactamente las mismas cajas que antes (huella de `68 969` cajas, con los trastes que la app le da a cada instrumento).
- [x] **Las dos tablas de §2.1**, nota por nota.
- [x] **Ejemplos de fábrica** sin cambios (los `26`, idénticos).
- [x] **Ejercicios completos:** `11 424` generados en las 17 afinaciones alteradas (una posición, encadenadas y relativas), todos válidos y dentro del mástil.
- [x] **Verificación visual** en `412×915` y `1440×900`.
- [x] **Manual (usuario):** probar una caja en Drop D con la guitarra. **30/12/2026:** *«Probé un poco lo de las cajas y me parece que está bien.»*
- [x] `README.md`, `ROADMAP.md`, índice de specs y este estado al día.
