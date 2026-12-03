# Spec 029 — Gimnasio de Escalas: Elegir Desde Qué Tónica Empieza la Escala

- **ID:** `029`
- **Estado:** `Borrador` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-03`
- **Áreas afectadas:**
  - Tablaturas (`src/core/tabs/scale-fingering.ts`)
  - UI (`ScaleGym.tsx`, `ScaleNeckMap.tsx`, `index.css`)
- **Depende de:** [Spec 010](./010-generador-escalas-modos-arpegios.md) (gimnasio de escalas) y [Spec 015](./015-diapason-completo-y-posiciones.md) (posiciones a lo largo de todo el mástil)
- **Origen:** pedido del usuario del 03/12/2026.

> **Pedido original:** «¿Existe la opción de mover de dónde empieza la escala? O sea, la escala de blues se toca desde la cuerda al aire, por ejemplo, pero ponele que la quiero empezar desde el traste 12 o desde el traste 7 de la quinta cuerda.»

---

## 1. Problema / Motivación

**La función ya existe**, desde el [Spec 015](./015-diapason-completo-y-posiciones.md): en *Tablaturas → Escalas*, el selector **«Posición»** recorre todo el mástil, y la opción «Empezar y terminar en la tónica» (activada por defecto) hace que el ejercicio arranque en la tónica más grave de la posición. Medido para Mi blues menor en guitarra estándar de 22 trastes:

| Lo que se quiere | Dónde está hoy |
|---|---|
| Empezar en el traste 12 | Sistema «Caja / Posición fija (CAGED)», **Posición 6 · trastes 12–15 · forma de Mim** (tónica en la 6.ª cuerda, traste 12) |
| Empezar en el traste 7 de la 5.ª cuerda | Sistema «Caja / Posición fija (CAGED)», **Posición 4 · trastes 7–11 · forma de Lam**; o sistema «2 Octavas desde tónica», **Posición 2 · trastes 5–12**, que empieza exactamente en esa nota |

El problema es que **no se encuentra**:

1. Los nombres de las posiciones dicen en qué trastes están, pero no **dónde está la tónica**, que es como piensa quien toca: «la escala desde el traste 7 de la 5.ª cuerda».
2. Para encontrarla hay que probar posición por posición.
3. El diapasón completo muestra todas las tónicas, pero tocarlas no hace nada: solo se pueden tocar las franjas de posición.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 La tónica de partida en el nombre de cada posición

Cada posición suma la tónica desde la que arranca el ejercicio (la más grave de la posición):

- «Posición 4 · trastes 7–11 · desde 5.ª cuerda, traste 7 · forma de Lam»;
- «Posición 6 · trastes 12–15 · desde 6.ª cuerda, traste 12 · forma de Mim»;
- «Posición 1 · trastes 0–3 · desde 6.ª cuerda al aire · forma de Mim».

Aplica a los sistemas «Caja / Posición fija (CAGED)», «3 Notas por Cuerda» y «2 Octavas desde tónica». En «Horizontal en 1 cuerda» y «Sweep Picking» no cambia nada: ahí la cuerda o la inversión ya definen el comienzo.

Las cuerdas se numeran como en el resto de la app: la 1.ª es la más aguda.

### 2.2 Tocar una tónica en el diapasón

En el diapasón completo del gimnasio:

1. **Tocar una tónica** elige la posición que empieza en esa nota (la que la tiene como tónica más grave).
2. Si ninguna posición del sistema actual empieza en esa tónica (por ejemplo, una tónica en la 1.ª cuerda), se elige la posición de número más bajo que la contiene, y un aviso breve explica: «Ninguna posición empieza en esta nota; se eligió la Posición N, que la incluye».
3. Tocar cualquier otro lugar de una franja sigue eligiendo la posición, como hoy.
4. Las tónicas son navegables con el teclado (`Tab` y `Enter`) y su nombre accesible dice «Tónica Mi, 5.ª cuerda, traste 7. Empezar desde aquí».
5. En celular, cada tónica tiene un área táctil de al menos `44 × 44 px` ([Spec 024](./024-accesibilidad.md)), aunque el círculo dibujado sea más chico.

Un texto de ayuda debajo del selector de posición lo explica: «También podés tocar una tónica del mástil para empezar desde ahí».

### 2.3 Nombre del ejercicio generado

El título de la tablatura generada suma la tónica de partida:

- hoy: «Caja / Posición fija (CAGED) · Pos. 4 · Estándar»;
- con este spec: «Caja / Posición fija (CAGED) · Pos. 4 (desde 5.ª cuerda, traste 7) · Estándar».

### 2.4 Celular y escritorio

- **Celular (`< 900px`):** si el nombre completo no entra en el selector a `412 px` de ancho, la forma CAGED pasa a la leyenda del diagrama y el selector muestra «Posición 4 · trastes 7–11 · desde 5.ª cuerda, traste 7».
- **Escritorio (`>= 900px`):** el nombre completo en el selector.

### 2.5 Persistencia / Estado

Sin estado nuevo: la tónica de partida se deriva de la posición elegida, que ya se guarda en `endurend_scale_gym`.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/tabs/scale-fingering.ts` (puro):**
  - `ScalePosition` suma `startRoot?: { stringIndex: number; fret: number }`, la tónica más grave de la posición (la misma que usa `applyMelodicPattern` con `fromRoot`);
  - el `label` incluye la tónica de partida (§2.1);
  - nueva función `findPositionStartingAt(positions, stringIndex, fret)` con la regla de §2.2: primero la posición cuya `startRoot` coincide; si no hay, la de menor número que contiene esa nota; si tampoco, `undefined`.
- **`ScaleNeckMap.tsx`:** las tónicas pasan a ser botones (`role="button"`, `tabIndex`, `onKeyDown`) que llaman a `findPositionStartingAt` y luego a `onSelectPosition`. Se reutiliza el patrón accesible de `LiveFretboard.tsx` (celda transparente clicable).
- **`ScaleGym.tsx`:** texto de ayuda, aviso de §2.2 y título de §2.3.
- **Ejercicios de fábrica:** no cambian sus notas (usan rangos de trastes explícitos desde el Spec 015). Si algún test fija el texto de un `label`, se actualiza.
- **Rendimiento:** a lo sumo 200 casillas en el diapasón; `startRoot` se calcula dentro del `useMemo` de posiciones existente.
- Sin cambios en el DSP ni en el audio.

---

## 4. Fuera de Alcance

- **Mover una tablatura ya escrita a otra zona del mástil** (por ejemplo, un ejercicio de fábrica que está en cuerdas al aire). Es una transformación del editor y merece su propio spec.
- **Empezar la escala en un grado que no sea la tónica** (por ejemplo, desde la 5.ª): se cubre parcialmente desactivando «Empezar y terminar en la tónica».
- **Elegir una tónica fuera de las posiciones del sistema** y generar una forma nueva a medida desde esa nota.
- Cambios en la numeración o en las ventanas de las posiciones del Spec 015.

---

## 5. Criterios de Aceptación y Tests

- [ ] `scale-fingering.test.ts`:
  - toda posición de los sistemas CAGED, 3NPS y «2 Octavas desde tónica» con alguna tónica tiene `startRoot` igual a la primera tónica que usa `applyMelodicPattern(…, fromRoot = true)`;
  - Mi blues menor, guitarra estándar, 22 trastes: la posición que empieza en 6.ª cuerda traste 12 es la Posición 6 de CAGED, y la que empieza en 5.ª cuerda traste 7 es la Posición 4 de CAGED y la Posición 2 de «2 Octavas desde tónica»;
  - `findPositionStartingAt` aplica la regla de §2.2 (coincidencia exacta, luego la posición que la contiene, luego `undefined`);
  - se cumple en guitarras de 6/7/8, bajos de 4/5/6 y Drop D (las cuerdas se numeran desde la más aguda).
- [ ] `ScaleNeckMap.test.tsx`: tocar una tónica (clic y `Enter`) llama a `onSelectPosition` con la posición correcta; las tónicas tienen nombre accesible.
- [ ] `ScaleGym.test.tsx`: el título del ejercicio generado incluye la tónica de partida.
- [ ] Verificación visual en móvil (`412×915`) y escritorio (`1440×900`): selector legible y tónicas tocables, también en modo zurdo y mástil vertical.
- [ ] Actualización de `README.md`, `ROADMAP.md` y cambio de estado de este spec a `Implementado`.
