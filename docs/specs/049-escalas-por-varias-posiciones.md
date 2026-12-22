# Spec 049 — Gimnasio de Escalas: Varias Posiciones a la Vez y Relativas Enlazadas por Todo el Mástil

- **ID:** `049`
- **Estado:** `Aprobado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-22`
- **Áreas afectadas:**
  - Tablaturas (`src/core/tabs/scale-generator.ts`, `scale-exercise-options.ts` y un módulo nuevo)
  - UI (`ScaleGym.tsx`, `gym/ScaleGymControls.tsx`, `gym/useScaleGymState.ts`, `ScaleNeckMap.tsx`, `index.css`)
- **Depende de:** [Spec 015](./015-diapason-completo-y-posiciones.md) (posiciones y «Recorrido por el mástil»), [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (escalas relativas) y [Spec 029](./029-escalas-empezar-desde-una-tonica.md). Conviene implementarla después de la [Spec 048](./048-sonido-de-guitarra-grabada.md): las dos tocan `scale-generator.ts`.
- **Origen:** pedido del usuario del 22/12/2026.

> **Pedido original:** «En la parte de escalas hay varias posiciones y está bien, pero me gustaría que me deje selecionar varias posiciones al mismo tiempo. Así puedo extender la práctica a varios lugares del diapasión e incluso me gustaría poder tocar las escalas por todo el diapasón. Esos ejercicios donde se van enganchando los relativos mayores y menores a través de todo el diapasón me parecen los más indicados para aprener una escala.»

---

## 1. Problema / Motivación

1. **Se practica una posición o todas, sin término medio.** El selector «Posición» admite una sola.
2. **Tocar por todo el mástil ya se puede, pero no se encuentra.** Es la última opción de «Patrón melódico» («Recorrido por el mástil»), en la otra punta del formulario. En A menor pentatónica (CAGED, `22` trastes) son `195` notas: `59 s` a `100 BPM` en corcheas, mucho para empezar.
3. **El diagrama no acompaña:** durante el recorrido resalta una sola posición.
4. **No hay ningún ejercicio que enlace las relativas.** El panel de armonía informa que A menor y C mayor comparten notas, pero nada lo hace tocar.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Elegir posiciones

Un selector de tres opciones reemplaza al actual «Posición»:

| Opción | Qué hace |
|---|---|
| **Una** | Como hoy: lista desplegable, flechas y tónicas tocables |
| **Varias** | Un botón por posición (`1`, `2`, `3`…) que se marca y desmarca; siempre queda al menos una |
| **Todo el mástil** | Todas las posiciones |

- En **Varias**, tocar una franja del diagrama también la marca o desmarca.
- Al pasar de «Una» a «Varias», arranca con la posición actual y la siguiente.
- El diagrama resalta **todas** las posiciones elegidas.
- Se pueden elegir posiciones salteadas; entre ellas hay un salto de mano mayor.
- «Horizontal en 1 cuerda» conserva su selector de cuerda.

### 2.2 Cómo se unen

Con más de una posición aparece «Cómo unirlas»:

| Opción | Qué se toca |
|---|---|
| **Encadenadas** | Sube por una posición y baja por la siguiente, sin cortar; después vuelve. Es el recorrido actual |
| **Una tras otra** | El patrón melódico elegido (terceras, grupos de 4…) completo en cada posición, en orden |
| **Relativas enlazadas** | Cada posición sube y vuelve a su tónica, **alternando la menor y la mayor relativa** al avanzar |
| **Diagonal (3NPS)** | Solo con «Todo el mástil»: cambia de posición en cada cuerda. Ahora también baja; hoy solo sube |

«Patrón melódico» se muestra solo con «Una» y «Una tras otra». «Recorrido por el mástil» sale de esa lista, porque pasa a ser «Todo el mástil» + «Encadenadas».

### 2.3 Relativas enlazadas

Ejemplo en A menor pentatónica, posiciones `3` a `6`:

| Posición | Trastes | Suena como | Empieza y termina en |
|---|---|---|---|
| 3 | 5–8 | **Am** | A · 6.ª cuerda, traste 5 |
| 4 | 7–10 | **C** | C · 6.ª cuerda, traste 8 |
| 5 | 9–13 | **Am** | A · 5.ª cuerda, traste 12 |
| 6 | 12–15 | **C** | C · 5.ª cuerda, traste 15 |

- Son las mismas notas: cambia la nota donde descansa la frase. Cada posición empieza en un compás nuevo y cierra con la tónica larga.
- La partitura rotula cada tramo («Pos. 4 · C mayor») y, con acompañamiento, el acorde cambia con el tramo (`Am` / `C`).
- El diagrama distingue las dos tónicas por color **y por forma**, con su leyenda.
- Empieza por la escala elegida: en A menor, por A; en C mayor, por C.
- Disponible donde existe el par mayor–menor con las mismas notas: pentatónicas, blues, y mayor y menor naturales. En el resto no se ofrece.

### 2.4 Celular, escritorio y accesibilidad

- **Celular (`< 900px`):** los botones de posición van en varias filas, de `44 × 44 px` como mínimo.
- **Escritorio (`>= 900px`):** los mismos controles en la columna izquierda. Las flechas `←` y `→` cambian de posición solo en «Una».
- Botones con `aria-pressed` y nombre completo («Posición 4, trastes 7 a 10, elegida»), usables con teclado ([Spec 024](./024-accesibilidad.md)).
- Debajo del diagrama se informa la **duración** además de las notas: «80 notas · 0:29 a 100 BPM».

### 2.5 Persistencia / Estado

`endurend_scale_gym` suma `scope`, `selectedPositions` y `join`. Quien tenía guardado «Recorrido por el mástil» pasa a «Todo el mástil» + «Encadenadas» (o «Diagonal»). Si cambia la escala, la afinación o los trastes, se descartan las posiciones que ya no existen.

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/tabs/scale-multi-position.ts` (nuevo, puro):** arma los tramos de cada unión. «Encadenadas» reutiliza `buildNeckTourSegments` con las posiciones elegidas; la relativa sale de `relativeScales` (`harmony.ts`).
- **`generateScaleExercise`:** acepta `positions`, `join` y tramos con rótulo y acorde. `pattern: 'neck-tour'` sigue siendo válido en el generador, así los ejercicios de fábrica conservan sus notas.
- **UI:** el campo de posiciones va en un componente nuevo; `useScaleGymState.ts` (`431` líneas) y `ScaleGymControls.tsx` (`460`) tienen que seguir debajo de `600`.
- Sin cambios en el DSP, sin dependencias ni pedidos de red.

**Verificado con un prototipo (22/12/2026, guitarra estándar, 12 tónicas, CAGED y 3NPS, pentatónicas y naturales):**

- **Encadenadas:** en `55 641` selecciones de dos o más posiciones nunca se repite una casilla seguida; con posiciones vecinas (`3300` selecciones) ningún salto supera las `5` semitonos. Con salteadas, el peor fue de `19`.
- **Relativas:** en `839` posiciones, todas tienen la tónica que les toca y la alternancia menor–mayor no se rompe nunca. El salto entre una posición y la siguiente es de `9` semitonos como máximo.

## 4. Fuera de Alcance

- Relativas en modos (D dórico ↔ A eólico) y en escalas sin par mayor–menor.
- Elegir a mano el orden de las posiciones o la tónica de cada una.
- Combinar varias escalas en un ejercicio.

## 5. Criterios de Aceptación y Tests

- [ ] Tests de los tramos: una, varias y todas; vecinas y salteadas; las cuatro uniones; guitarra y bajo.
- [ ] Relativas: la tabla de §2.3 exacta, alternancia en 12 tónicas, rótulos, acordes por compás y no disponible en A menor armónica.
- [ ] Regresión: con las posiciones `3`, `4` y `5` elegidas, el ejercicio no usa ninguna casilla fuera de ellas; los ejercicios de fábrica conservan sus notas.
- [ ] Migración del estado guardado con «Recorrido por el mástil» y con la diagonal.
- [ ] E2E en `412×915` y `1440×900`: elegir varias desde los botones y desde el diagrama, «Practicar ahora» y volver con la selección intacta; `axe` sin violaciones.
- [ ] Verificación visual en `412×915` y `1440×900`.
- [ ] Prueba manual con guitarra, anotada en [`docs/pendientes-manuales.md`](../pendientes-manuales.md).
- [ ] `README.md`, `ROADMAP.md`, notas en las Specs 015 y 029 e índice de specs.
