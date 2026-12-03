# Spec 018 — Sección Acordes: Mástil Horizontal en el Identificador, Cuerdas al Aire Visibles, Orden de Digitaciones e Inversiones

- **ID:** `018`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Música: `src/core/music/voicings.ts`
  - UI: `src/components/chords/Fretboard.tsx`, `ChordIdentifier.tsx`, `ChordDictionary.tsx`, `ChordDiagram.tsx`, `src/components/tabs/fretboard-geometry.ts`, `index.css`
  - Audio: rasgueo con `src/audio/reference-tone.ts`
- **Depende de:** [Spec 003](./003-acordes.md) (diccionario), [Spec 005](./005-identificador-de-acordes.md) (identificador), [Spec 012](./012-herramientas-practica-integradas.md) (tonos de referencia) y [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (catálogo ampliado y enlaces al diccionario)
- **Origen:** auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`), puntos T3 y F2.

> **Pedido original:** «En la parte de identificar los acordes, me parece mejor que la guitarra aparezca de forma horizontal. Se me hace que es más fácil así ingresar las notas en el mástil para armar los acordes. También debería notarse mejor que se pueden escribir notas al aire. Así como está no parece que se puedan ingresar notas al aire porque no parece un "botón" o no parece un lugar clickeable.»

---

## 1. Problema / Motivación

1. **El mástil del identificador es vertical** (cuerdas en columnas y trastes en filas). Al armar un acorde, el guitarrista piensa el mástil como lo ve al tocar: horizontal, con las cuerdas como filas. El formato vertical obliga a traducir mentalmente la forma.
2. **La cuerda al aire no parece tocable.** La fila «○» se ve como un encabezado: no tiene borde ni fondo de botón. Por eso no se descubre que se puede marcar una cuerda al aire ni silenciar una cuerda.
3. **El diccionario muestra primero formas poco idiomáticas.** Ordena «posición abierta primero» y luego por puntaje, así que acordes con cejilla aparecen con formas raras con cuerdas al aire:
   - F `10321x` antes que `133211`;
   - Bm `x20402` antes que `x24432`;
   - F♯m `20422x` antes que `244222`;
   - B♭ `x10331` antes que `x13331`.
4. **El diccionario solo ofrece acordes con la fundamental en el bajo.** No hay inversiones ni acordes con bajo (C/E, G/B, D/F♯), que son muy comunes en canciones.
5. **No se puede escuchar un acorde** ni filtrar por zona del mástil, y no se indica qué formas son movibles («forma de Mi», «forma de La»).

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Identificador: mástil horizontal

El mástil del identificador pasa a ser **horizontal**, como el diapasón en vivo del [Spec 012](./012-herramientas-practica-integradas.md) y el del gimnasio:

- **Disposición:**
  - cuerdas en filas, con la **más grave abajo** (`high-top`): la 1.ª cuerda arriba y la 6.ª abajo, igual que las tablaturas, el diapasón en vivo ([Spec 012](./012-herramientas-practica-integradas.md)) y el gimnasio de escalas ([Spec 015](./015-diapason-completo-y-posiciones.md)) *(actualizado el 03/12/2026)*;
  - el número y el nombre de cada cuerda quedan siempre visibles junto a su botón de estado, manteniendo la coherencia visual en toda la app;
  - trastes en columnas, con la cejuela a la izquierda (a la derecha en modo para zurdos);
  - número de traste debajo y marcas en los trastes 3, 5, 7, 9, 12 (doble), 15, 17, 19, 21 y 24.
- **Trastes visibles:** 0 a 15, como hoy, con la opción **«Ver mástil completo»** para llegar al traste del instrumento ([Spec 015](./015-diapason-completo-y-posiciones.md)).
- **Cada casilla es un botón,** como hoy. Una nota por cuerda: tocar otro traste de la misma cuerda la reemplaza y tocar el marcado lo borra.
- **Nota marcada:** círculo relleno con el nombre de la nota, o el grado si ya hay lectura.

### 2.2 Cuerda al aire y cuerda muda: controles visibles

A la izquierda de la cejuela, **cada cuerda tiene un botón de estado** con forma de botón (borde, fondo y área táctil mínima de 44 × 44 px) y su nombre de cuerda (`Mi`, `La`…). Rota entre:

| Estado | Se ve | Significado |
|---|---|---|
| **○ Al aire** | círculo hueco resaltado y nota escrita | la cuerda suena sin pisar |
| **× Muda** | cruz sobre fondo atenuado | la cuerda no suena |

- Si la cuerda tiene un traste marcado, el botón muestra el número de traste (por ejemplo `3`). Tocarlo la deja muda.
- La primera vez que se abre el identificador aparece, una sola vez, una ayuda breve junto a los botones: «Tocá ○ para la cuerda al aire o × para silenciarla». Se guarda que ya se vio (`afinador_chords_identify_hint`).
- La columna del traste 0 sobre el mástil deja de existir como fila aparte: la cuerda al aire se marca solo con este botón, así no hay dos formas distintas de hacer lo mismo.

### 2.3 Identificador en celular y escritorio

- **Celular (`< 900px`):**
  - el resultado va arriba, fijo, como hoy;
  - debajo, el mástil horizontal con desplazamiento horizontal: la cejuela y los botones de estado quedan **fijos a la izquierda** y se desplazan los trastes;
  - casillas de al menos 40 px de ancho por 36 px de alto para tocar con precisión.
  - Con 7 u 8 cuerdas, las filas se reducen hasta 32 px, manteniendo los 44 px del botón de estado.
- **Escritorio (`>= 900px`):** el mástil ocupa el ancho de su columna, con los trastes 0–15 sin desplazamiento; el resultado queda a la derecha.
- **Teclado (accesibilidad):** las flechas mueven el foco entre casillas (`↑`/`↓` cambia de cuerda; `←`/`→` cambia de traste), y `Espacio`/`Enter` marca.

### 2.4 Diccionario: orden de digitaciones

Se reemplaza «abierta primero» por estas reglas:

1. **Forma abierta real:** tiene al menos una cuerda al aire, todos sus trastes pisados están entre el 1 y el 3, y no apaga cuerdas agudas por encima de una cuerda que suena. Estas formas van primero, ordenadas por puntaje.
2. **El resto** se ordena por posición en el mástil (traste más bajo) y, dentro de cada posición, por puntaje. Esto incluye las formas con cuerdas al aire que no cumplen la regla 1, como `10321x`, que dejan de encabezar la lista.
3. **Al puntaje actual se suma una penalización** por cuerdas agudas apagadas cuando la fundamental no está en la cuerda más grave que suena.

**Resultado esperado:** en guitarra estándar, la primera digitación de cada acorde es la habitual. Los tests fijan esta lista:

| Acorde | Primera digitación |
|---|---|
| C | `x32010` |
| G | `320003` |
| D | `xx0232` |
| A | `x02220` |
| E | `022100` |
| Am | `x02210` |
| Em | `022000` |
| Dm | `xx0231` |
| F | `133211` |
| Bm | `x24432` |
| F♯m | `244222` |
| B♭ | `x13331` |
| B7 | `x21202` |
| C7 | `x32310` |
| G7 | `320001` |

### 2.5 Diccionario: inversiones y acordes con bajo

- **Selector «Bajo»** junto al tipo de acorde:
  - Fundamental (por defecto);
  - 3.ª (1.ª inversión);
  - 5.ª (2.ª inversión);
  - 7.ª (3.ª inversión, solo en cuatríadas);
  - cualquier otra nota (acorde con bajo ajeno: C/D, Am/G…). Esta opción abre un selector de nota.
- **Las digitaciones** se generan con esa nota como la más grave que suena, con las mismas reglas de dedos y apertura. Las notas omitibles de la 5.ª y de las extensiones siguen el [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md).
- **Símbolo y nombre:** `C/E` → «Do mayor con bajo en Mi (1.ª inversión)», con la misma redacción que el identificador ([Spec 005](./005-identificador-de-acordes.md)).
- **Enlace desde el identificador:** el enlace «Ver en el diccionario» pasa la nota del bajo cuando la lectura es una inversión.

### 2.6 Diccionario: forma movible, zona y escucha

- **Etiqueta de forma movible** en formas con cejilla o sin cuerdas al aire, en guitarra de 6 cuerdas estándar: «forma de Mi», «forma de La», «forma de Re», «forma de Do» o «forma de Sol». Se calcula por la cuerda de la fundamental y la figura relativa, con la misma convención CAGED del [Spec 015](./015-diapason-completo-y-posiciones.md).
- **Filtro de zona:** Todas · Abiertas · Trastes 1–5 · 5–9 · 9–12 · 12 y más.
- **Botón «Escuchar»** en cada diagrama y en la ficha del identificador:
  - rasguea las notas de grave a aguda, con 30 ms entre cuerdas, usando el sintetizador de cuerda pulsada del [Spec 012](./012-herramientas-practica-integradas.md);
  - respeta la exclusión mutua con el micrófono (`AudioArbitrator`): si el afinador está escuchando, no suena.

### 2.7 Persistencia / Estado

- `afinador_chords_dictionary` suma `bass` (`root`, `third`, `fifth`, `seventh` o una nota) y `zone`.
- `afinador_chords_identify` sin cambios; se agrega `afinador_chords_identify_hint`.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/music/voicings.ts` (puro):**
  - opción `bass` (clase de altura obligatoria como nota más grave);
  - nuevo criterio de orden (§2.4);
  - `movableShapeName(voicing, tuning)`.
- **`src/components/chords/Fretboard.tsx`:**
  - se rehace en horizontal y reutiliza la geometría de `LiveFretboard.tsx` y de `ScaleNeckMap.tsx` ([Spec 015](./015-diapason-completo-y-posiciones.md));
  - la geometría compartida acepta el orden de cuerdas como parámetro (`stringOrder: 'high-top' | 'low-top'`); el identificador usa `high-top` *(actualizado el 03/12/2026)*;
  - cada casilla sigue siendo un `<button>` con `aria-pressed` y etiqueta («Cuerda 5, traste 3: Do»);
  - el botón de estado de cuerda lleva `aria-label` («Cuerda 6: al aire»).
- **`ChordIdentifier.tsx`, `ChordDictionary.tsx` y `ChordDiagram.tsx`:**
  - selector de bajo, filtro de zona y botón «Escuchar»;
  - la ruta del diccionario acepta los parámetros del [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md), más `bajo`.
- **CSS:** columnas fijas a la izquierda con `position: sticky`, y estilos de escritorio dentro de `@media (min-width: 900px)`.
- **Sin cambios** en el DSP del afinador.

---

## 4. Fuera de Alcance

- Identificar acordes desde el micrófono (reconocimiento polifónico).
- Más de una nota por cuerda en el identificador.
- Diagramas de acordes para teclado.
- Digitación de la mano izquierda (qué dedo pisa cada nota) en el identificador.

---

## 5. Criterios de Aceptación y Tests

- [x] `voicings.test.ts`:
  - la tabla de §2.4 (primera digitación en guitarra estándar);
  - con bajo en la 3.ª, toda digitación de C/E tiene Mi como nota más grave;
  - G/B incluye `x2003x` o `x20033`, y D/F♯ incluye `2x0232`;
  - el nombre de forma movible es «forma de Mi» para `133211` y «forma de La» para `x13331`.
- [x] Test de componente del identificador (`ChordIdentifier.test.tsx`, `fretboard-geometry.test.ts`):
  - la 1.ª cuerda (la más aguda) es la primera fila y la 6.ª (la más grave) es la última (`high-top`);
  - el botón de estado rota al aire ↔ muda y desaparece la columna del traste 0;
  - marcar un traste y tocar el botón deja la cuerda muda;
  - ayuda única persistida en `afinador_chords_identify_hint`;
  - «Ver mástil completo» por instrumento, modo zurdo persistido y flechas del teclado mueven el foco.
- [x] Verificación visual en `412×915` y `1440×900` (identificador horizontal y diccionario):
  - mástil horizontal con cejuela y botones fijos al desplazar;
  - los botones ○/× se ven como botones;
  - modo para zurdos;
  - guitarras de 7 y 8 cuerdas;
  - bajo de 4 cuerdas;
  - diccionario con orden idiomático (`133211`), selector de bajo (`C/E`, `C/D`), forma movible, filtro de zona y «▶ Escuchar».
- [x] Exclusión mutua de «Escuchar» con el afinador activo (`AudioArbitrator` verificado por tests en `ChordDictionary.test.tsx`, `ChordIdentifier.test.tsx` y `reference-tone.test.ts`).
- [x] Actualización de [Spec 003](./003-acordes.md) y [Spec 005](./005-identificador-de-acordes.md), `README.md` y `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. **Cuerda grave arriba** en el mástil horizontal del identificador, como se ve la guitarra al tocar. El gimnasio y el diapasón en vivo siguen con la aguda arriba, como la tablatura. *(Cambio del 03/12/2026: a pedido del usuario, el identificador pasa a **cuerda más grave abajo (`high-top`)** igual que las tablaturas, el diapasón en vivo y el gimnasio).*
2. La cuerda al aire y la muda se marcan solo con el botón de estado; desaparece la fila «○» sobre el mástil.
3. Trastes 0–15 visibles por defecto, con opción de mástil completo.
4. Lista de primeras digitaciones de §2.4.
