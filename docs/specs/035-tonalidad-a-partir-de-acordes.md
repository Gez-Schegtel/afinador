# Spec 035 — «¿En qué Tonalidad Estoy?»: Tonalidades y Funciones a Partir de una Lista de Acordes

- **ID:** `035`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro nuevo: `src/core/music/key-finder.ts`
  - Interfaz: pestaña nueva «Tonalidad» de Acordes (`src/components/chords/KeyFinderPanel.tsx`; «Agregar a la lista» en `ChordIdentifier.tsx`), por la enmienda de §2.1
  - Rutas: parámetros para abrir el Gimnasio de Escalas en una tonalidad (`src/navigation/routes.ts`, `src/components/tabs/gym/useScaleGymState.ts`)
- **Depende de:** [Spec 005](./005-identificador-de-acordes.md) (identificador), [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (`harmonizeScale`, funciones tonales), [Spec 012](./012-herramientas-practica-integradas.md) (`parseChordSymbol` de `capo.ts`), [Spec 010](./010-generador-escalas-modos-arpegios.md) (Gimnasio)
- **Origen:** Auditoría del 05/12/2026 ([`AUDITORIA.md`](../../AUDITORIA.md)), idea **F8**.

> **Pedido original:** «Ok, si no hay cosas pendientes, necesito que escribas specs para las nuevas funcionalidades. Si hay cosas por mejorar, mejoralas antes de las specs.» (07/12/2026), sobre las ideas F7–F11 de la auditoría.

---

## 1. Problema / Motivación

Quien saca un tema tiene una lista de acordes (`Am F C G`) y quiere saber **en qué tonalidad está**, **qué función cumple cada acorde** y **qué escala usar para improvisar**. Hoy la app responde la pregunta inversa: dada una escala, el panel «Acordes de la escala» del Gimnasio muestra sus acordes (`harmonizeScale`, [`harmony.ts`](../../src/core/music/harmony.ts)) con número romano y función (`TONAL_FUNCTIONS`). Para ir de los acordes a la escala hay que probar tonalidades a mano.

Piezas que ya existen y se reutilizan:

- `parseChordSymbol` ([`capo.ts`](../../src/core/music/capo.ts)) ya lee cifrados escritos (`Am`, `F#m7`, `Bb/D`) contra el catálogo de acordes;
- `harmonizeScale(root, scale, 3 | 4)` da los acordes diatónicos con número romano y función;
- `keySignatureForScale` ([`key-signature.ts`](../../src/core/music/key-signature.ts)) da la armadura, que sirve para desempatar;
- «Identificar» ya nombra el acorde que se marca en el mástil.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Dónde vive

Debajo del resultado de **«Identificar»**, un panel plegable **«¿En qué tonalidad estoy?»**. No suma una pestaña: usa los acordes que se identifican ahí mismo.

> **Enmienda ([Spec 040](./040-escalas-para-improvisar.md), decisión del usuario del 08/12/2026):** el panel pasa a una **pestaña propia de Acordes, «Tonalidad»** (`#/acordes/tonalidad`, ruta y `ChordsTab` nuevos), siempre abierta (sin plegar). «Identificar» queda como está y solo suma «Agregar a la lista», que agrega el acorde a la lista de esa pestaña. Lo que dicen §2.4 y §2.5 sobre «plegado» deja de aplicar; la línea «Para improvisar también sirve…» de §2.3 la reemplaza la sección «Escalas para improvisar» de la Spec 040.

### 2.2 Armar la lista (de 2 a 8 acordes)

- **«Agregar a la lista»** junto a la mejor lectura del identificador: suma ese acorde (con su bajo, si es inversión).
- **Campo de texto «Escribí los acordes»:** acepta cifrados separados por espacios o comas (`Am F C G`, `Dm7 G7 Cmaj7`). Cada cifrado que `parseChordSymbol` no reconoce queda marcado en rojo con el aviso «No reconozco “X”» y no se suma.
- La lista se muestra como fichas en orden, cada una con su botón «Quitar X» (`aria-label`) y la opción de reordenar con «←»/«→». «Vaciar lista» la borra entera.

### 2.3 Resultado

Con 2 o más acordes aparece la lista de **tonalidades candidatas**, la mejor primero:

```
La menor (relativa de Do mayor) — contiene los 4 acordes
  Am = i · F = ♭VI · C = ♭III · G = ♭VII
  [Abrir en el Gimnasio]  [Ver relativa: Do mayor]

Do mayor — contiene los 4 acordes
  Am = vi · F = IV · C = I · G = V
  …
```

- **Candidatas:** las 12 tónicas (con la ortografía de la armadura más simple) en **mayor** y **menor**. Para la menor vale el conjunto de la menor natural más los acordes de la armónica (`V`, `V7`, `vii°7`), como en la práctica tonal: `E7` en La menor cuenta como `V7`. *(24/12/2026, auditoría `T14`: el `vii°7` vale escrito desde cualquiera de sus cuatro notas; `D°7` en C menor se muestra «= vii°7 (menor armónica: mismas notas que B°7)».)*
- **Un acorde «pertenece»** si todas sus notas están en la escala de la tonalidad. Si además coincide con un acorde diatónico de `harmonizeScale` (tríada o cuatríada), se muestra su número romano y su función (tónica, subdominante, dominante); si no (p. ej. `Cadd9`), se muestra «diatónico» con el grado de la fundamental.
- **Orden de las candidatas:**
  1. más acordes de la lista contenidos;
  2. el **primer o el último acorde** es el de tónica de la candidata (los temas suelen empezar o terminar en la tónica);
  3. hay una cadencia `V → I` (o `V7 → i`) en la lista;
  4. menos alteraciones en la armadura.
- **Relativas:** una tonalidad mayor y su relativa menor contienen los mismos acordes diatónicos; se muestran como dos candidatas (el criterio 2 decide cuál va primero) y cada una tiene el botón «Ver relativa».
- **Acordes que no entran:** si ninguna candidata contiene todos, se muestran las que contienen más, con el acorde ajeno marcado «fuera de la tonalidad» (préstamo o dominante secundario: no se intenta explicarlo, ver §4).
- **Modos** *(reemplazado por la sección «Escalas para improvisar» de la Spec 040, ver §6)*: debajo de la mejor candidata, una línea **«Para improvisar también sirve…»** con los modos que contienen todos los acordes y cuya tónica es el primer acorde (p. ej. `Dm7 G7` → «Re dórico»).
- **«Abrir en el Gimnasio»** abre `#/tablaturas/escalas?raiz=A&escala=aeolian` con esa tónica y escala ya elegidas.

### 2.4 Celular y escritorio

- **Celular (`< 900px`):** el panel va debajo del resultado del identificador, plegado por defecto; las fichas de acordes y los botones miden al menos `44 × 44 px`. Se muestran las 3 primeras candidatas y «Ver más tonalidades».
- **Escritorio (`>= 900px`):** el panel ocupa el ancho de la columna del resultado; se muestran las 5 primeras candidatas.
- **Accesibilidad:** cambios del resultado anunciados en una región `aria-live="polite"` («Mejor tonalidad: La menor, contiene los 4 acordes»); las fichas se reordenan también con teclado.

### 2.5 Persistencia

La lista y el estado del panel (plegado o abierto) se guardan en `localStorage`, clave `endurend_key_finder`, para no perderla al cambiar de pestaña. Por defecto: lista vacía, panel plegado.

## 3. Impacto Técnico

- **`src/core/music/key-finder.ts` (nuevo, puro):** `findKeys(chords: readonly ParsedChordSymbol[]): KeyCandidate[]`. Para cada una de las 24 candidatas calcula las clases de altura de la escala y los acordes diatónicos con `harmonizeScale` (tríadas y cuatríadas, ya cacheables por tonalidad), clasifica cada acorde de la lista y ordena con los criterios de §2.3. `findModes` para la línea de modos, sobre los 7 modos de `findScale`. Son 24 × 2 armonizaciones como mucho: sin problema de costo.
- **Interfaz:** `KeyFinderPanel.tsx` nuevo; `ChordIdentifier.tsx` (366 líneas) solo suma el botón «Agregar a la lista» y monta el panel.
- **Rutas:** `routes.ts` acepta `?raiz=` y `?escala=` en `#/tablaturas/escalas` (mismo mecanismo que `?bajo=` del diccionario); `useScaleGymState.ts` aplica esos parámetros una vez al montar y los guarda en su clave de siempre (`endurend_scale_gym`).
- **Red y dependencias:** ninguna.
- **Alternativa descartada:** un algoritmo estadístico de detección de tonalidad (perfiles de Krumhansl) sobre las notas: es más «inteligente» pero sus resultados no se pueden explicar con la teoría que ya enseña la app. La regla de §2.3 se justifica acorde por acorde.

## 4. Fuera de Alcance

- Explicar acordes fuera de la tonalidad (dominantes secundarios, préstamos modales, sustitutos tritonales).
- Detectar modulaciones dentro de la lista.
- Tomar los acordes de una partitura de la Biblioteca o de un `.cho`.
- Candidatas en menor melódica o en escalas no diatónicas.

## 5. Criterios de Aceptación y Tests

- [x] `key-finder.test.ts`:
  - `Am F C G` → 1.ª `La menor`, 2.ª `Do mayor`, con `i ♭VI ♭III ♭VII` y `vi IV I V`;
  - `C F G C` → 1.ª `Do mayor` (tónica al principio y al final, cadencia `V → I`);
  - `Dm7 G7 Cmaj7` → 1.ª `Do mayor` (`ii7 V7 Imaj7`) y modos `Re dórico`;
  - `Am Dm E7 Am` → `La menor` con `E7 = V7` (armónica);
  - `C Bb F C` → `Fa mayor` (`V IV I`) y `Re menor` contienen los 3 acordes, pero ninguna tiene a `C` de tónica; la línea de modos muestra `Do mixolidio` (tónica en el primer y el último acorde);
  - `C E7 Am` en `Do mayor` marca `E7` como «fuera de la tonalidad» y `La menor` lo contiene como `V7`;
  - ortografía de tonalidades con la armadura más simple (`Mi♭` y no `Re♯`).
- [x] Test de componente: «Agregar a la lista» desde el identificador, cifrado inválido marcado, reordenar con teclado, anuncio en `aria-live`.
- [x] `routes.test.ts`: `#/tablaturas/escalas?raiz=A&escala=aeolian` se lee y se escribe.
- [x] E2E: escribir `Am F C G`, ver `La menor` primero y abrir el Gimnasio en La eólico, en `412×915` y `1440×900`, con auditoría `axe`.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] `README.md`, `ROADMAP.md` e índice de specs.

## 6. Notas de Implementación (08/12/2026)

- **Nombres:** las tonalidades y modos salen en cifrado inglés por la [Spec 039](./039-nombres-de-notas-en-ingles.md): `A menor`, `C mayor`, `D dórico`, `C mixolidio` (los ejemplos de §2.3 y §5 con «La menor» / «Re dórico» son anteriores).
- **Números romanos en menor (enmienda del 08/12/2026, decisión del usuario):** los grados de la menor se escriben comparados con la mayor, con `♭` (`i ♭VI ♭III ♭VII`), igual que en el Gimnasio, para que el mismo acorde se nombre igual en toda la app. La primera versión implementada usaba la convención clásica sin `♭` (`i VI III VII`). Los acordes de la armónica salen como `V`, `V7` y `vii°7` con la etiqueta «(menor armónica)» y función dominante, lo que además distingue `♭VII` (G en A menor) de `vii°7` (G♯°7).
- **Desempate final** (no lo fija §2.3): a igualdad de los cuatro criterios va la mayor antes que su relativa menor (`C Bb F C` → `F mayor`, después `D menor`). La tónica de cada candidata se escribe con la armadura más simple entre los nombres del diccionario (`E♭ mayor`, `B♭ menor`); en el empate de 6 alteraciones ganaba el nombre con sostenido (`F♯ mayor`, `D♯ menor`). **Enmendado por la [Spec 041](./041-ortografia-disminuidas-y-empate-de-tonalidades.md):** ahora gana el nombre que coincide con los acordes escritos y, si eso no decide, el bemol, con un popup «i» que lo explica.
- **Acordes con barra:** el bajo también tiene que estar en la tonalidad (`C/F♯` entra en `G mayor` y no en `C mayor`).
- **Línea de modos (enmienda de §2.3, Spec 040 implementada el 08/12/2026):** la línea «Para improvisar también sirve: …» ya no está en la tarjeta de la mejor candidata; los modos pasaron a la sección «Escalas para improvisar» de la [Spec 040](./040-escalas-para-improvisar.md), con tónica en el primer **o** el último acorde. `findModes` sigue igual y la usa esa sección. Cada candidata suma el botón «Escalas para improvisar» (`aria-pressed`) para elegir de qué tonalidad se muestran las escalas.
- **Pestaña:** según la enmienda de §2.1, siempre abierta; la persistencia (§2.5) guarda solo la lista (`{ chords: [...] }` en `endurend_key_finder`, conservando otros campos para la Spec 040). «Agregar a la lista» en Identificar escribe en la misma clave y muestra «C agregado a la lista de Tonalidad (n de 8)» con un enlace a la pestaña.
- **Gimnasio:** `?raiz=` acepta `A`, `E♭` o `Eb`; aplica tónica y escala una vez por navegación, vuelve a la Posición 1 y cambia a CAGED si el sistema elegido no sirve para la escala nueva.
- **Barra «Herramientas de acordes» en `412 px`:** 3 pestañas de `123 px` cada una en una barra de `384 px` (medido con Playwright), sin cortar «Diccionario».
- **Celular:** cada ficha de acorde ocupa una fila (tres botones de `44 px` más el cifrado); en escritorio entran varias por fila.
