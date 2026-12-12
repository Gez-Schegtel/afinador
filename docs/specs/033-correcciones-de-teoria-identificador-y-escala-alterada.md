# Spec 033 — Correcciones de Teoría: Tríadas Invertidas en el Identificador y Ortografía de la Escala Alterada

- **ID:** `033`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/music/chord-identify.ts` (orden de lecturas), `src/core/music/scales.ts` (fórmula de `altered` y `spellScale`), `src/core/music/harmony.ts` (`harmonizeScale`, `relativeScales`)
  - Interfaz: sin cambios de diseño; cambian los textos que ya muestran «Identificar» y el panel «Acordes de la escala» del Gimnasio de Escalas
- **Depende de:** [Spec 005](./005-identificador-de-acordes.md) §5 y [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) §2.1 (orden de lecturas) y §2.3–§2.4 (armonización y relativas). Esta spec **enmienda** esas reglas.
- **Origen:** Auditoría del 05/12/2026 ([`AUDITORIA.md`](../../AUDITORIA.md)), hallazgos **T9** y **T10** (prioridad Alta) y **T11** (Baja).

> **Pedido original:** «Ok, si no hay cosas pendientes, necesito que escribas specs para las nuevas funcionalidades. Si hay cosas por mejorar, mejoralas antes de las specs.» (07/12/2026). Las correcciones de teoría cambian reglas escritas de Spec 005/016, así que van por spec (`GEMINI.md` §1.2).

---

## 1. Problema / Motivación

### 1.1 T9 · Am/C se nombra «C6 sin 5»

El identificador ordena las lecturas con este criterio ([`chord-identify.ts`](../../src/core/music/chord-identify.ts), `readings.sort`): 1) fundamental en el bajo, 2) menos grados omitidos, 3) tipo más simple, 4) orden del catálogo. Como la regla 1 va primero, una tríada menor o disminuida en 1.ª inversión pierde contra un acorde de sexta **al que le falta la 5.ª**:

- `x32210` (`C E A C E`) → 1.ª lectura `C6` (sin 5.ª), 2.ª `Am/C`. El test [`chord-identify.test.ts`](../../src/core/music/chord-identify.test.ts) fija hoy ese orden;
- `F A D` → `F6 sin 5` antes que `Dm/F`; `E♭ G♭ C` → `E♭m6 sin 5` antes que `C°/E♭`.

**Medido el 07/12/2026** con un barrido temporal (no versionado) sobre las `11357` digitaciones distintas que genera `generateAllVoicings` en guitarra de 6 cuerdas estándar (17 raíces × 45 tipos):

| Regla probada | Digitaciones cuya 1.ª lectura cambia | Qué cambia |
| :--- | :--- | :--- |
| «Menos omitidas» antes que «raíz en el bajo» (propuesta de la auditoría) | `2264` | Incluye cambios malos: `C7sus4` sin 5.ª (`C F B♭`) pasaría a `B♭sus2/C` (`254` casos), `C6/9` sin 5.ª a `D7sus2/C` (`328`), `Cm11` sin 5.ª ni 9.ª a `F7sus4/C` (`353`)… |
| **Solo tríadas completas** (§2.1) | **`428`** | `X6 sin 5 → Xm/X` (`294`) y `Xm6 sin 5 → X°/X` (`134`): exactamente los casos de la auditoría |

Por eso la regla simple se descarta y se propone la acotada.

### 1.2 T10 · La escala alterada repite letras

`altered` usa la fórmula de jazz `1 b2 #2 3 b5 #5 b7` ([`scales.ts`](../../src/core/music/scales.ts)). `scaleDef` deriva de esa misma fórmula **la ortografía y las etiquetas** (`degreeLabels`), y `harmonizeScale` apila terceras «una nota sí, una no» sobre las notas escritas. Resultado en Do: `C D♭ D♯ E G♭ G♯ B♭` (dos Re, dos Sol, sin Fa ni La), y el panel «Acordes de la escala» muestra `iø7 = Cm7♭5 [C D♯ G♭ B♭]`, `IV+maj7 = Emaj7♯5` (Mi no es un IV) o, desde La♯, `B𝄪m7 [B𝄪 E G♯ B]`.

**Medido el 07/12/2026** escribiendo la escala como 7.º modo de la menor melódica (`1 ♭2 ♭3 ♭4 ♭5 ♭6 ♭7`) con el `spellScale` actual:

- **Raíces sin dobles alteraciones (`11` de `17`):** `C`, `C♯`, `D`, `D♯`, `E`, `F♯`, `G`, `G♯`, `A`, `A♯`, `B`. Ejemplo en Do: `C D♭ E♭ F♭ G♭ A♭ B♭` → `iø7 Cm7♭5 · ♭ii(maj7) D♭m(maj7) · ♭iii7 E♭m7 · ♭IV+maj7 F♭maj7♯5 · ♭V7 G♭7 · ♭VI7 A♭7 · ♭viiø7 B♭m7♭5`.
- **Raíces con 𝄫 (`6`):** `D♭` (`D♭ E𝄫 F♭ G𝄫 A𝄫 B𝄫 C♭`), `E♭`, `F` (una sola: `B𝄫`), `G♭`, `A♭` y `B♭`. Salvo `F`, todas tienen una raíz enarmónica del diccionario sin dobles (`C♯`, `D♯`, `F♯`, `G♯`, `A♯`).

### 1.3 T11 · Detalles de ortografía

- **Doble armónica de Do, grado iii:** notas `[E G B D♭]` con cifrado `Em6`. `Em6` se escribe `E G B C♯`; con `D♭` es una cuatríada «menor con 7.ª disminuida».
- **Disminuidas simétricas:** la semitono-tono lista sus raíces equivalentes como `Do, Re♯, Fa♯, La` y la tono-semitono como `Do, Mi♭, Sol♭, La`: el mismo grupo con dos ortografías.

## 2. Propuesta Funcional y UX (Móvil y PC)

Sin cambios de diseño ni de controles: cambian nombres y notas que la app ya muestra. Vale igual en celular (`< 900px`) y escritorio (`>= 900px`). No se guarda nada nuevo.

### 2.1 Orden de lecturas del identificador (enmienda de Spec 016 §2.1 y Spec 005 §5)

Se agrega **una excepción** antes del criterio 1:

> Si la mejor lectura con fundamental en el bajo **omite algún grado**, y existe una lectura **completa** que es una **tríada** (mayor, menor, disminuida o aumentada) con otra nota en el bajo, la tríada invertida pasa primero. La lectura con fundamental en el bajo sigue en la lista, en 2.º lugar.

El resto del orden no cambia. Ejemplos que fija el test:

| Notas | Hoy | Con esta spec |
| :--- | :--- | :--- |
| `x32210` (`C E A C E`) | `C6` (sin 5.ª), `Am/C` | **`Am/C`**, `C6` (sin 5.ª) |
| `F A D` | `F6 sin 5`, `Dm/F` | **`Dm/F`**, `F6 sin 5` |
| `E♭ G♭ C` | `E♭m6 sin 5`, `C°/E♭` | **`C°/E♭`**, `E♭m6 sin 5` |
| `C E G A` | `C6`, `Am7/C` | sin cambios (las dos completas) |
| `x02010` | `Am7`, `C6/A` | sin cambios |
| `C F B♭` (`C7sus4` sin 5.ª) | `C7sus4` | sin cambios (`B♭sus2` no es tríada terciana) |
| `C E B♭` (`C7` sin 5.ª) | `C7` | sin cambios (no hay tríada completa) |

El botón «Ver X en el diccionario» abre la nueva 1.ª lectura, con `?bajo=` como ya hace con cualquier inversión.

### 2.2 Escala alterada con siete letras

- **Notas escritas:** `1 ♭2 ♭3 ♭4 ♭5 ♭6 ♭7` (7.º modo de la menor melódica). En Do: `C D♭ E♭ F♭ G♭ A♭ B♭`.
- **Etiquetas de grado que ve quien toca** («Etiqueta de notas: Intervalo», ficha de la escala y grados característicos): se mantienen las de jazz, `1 ♭9 ♯9 3 ♭5 ♯5 ♭7`, porque así se piensa la escala sobre un dominante. Para eso la definición separa la **fórmula de ortografía** de las **etiquetas visibles** (§3).
- **Ficha de la escala:** debajo de «Notas escritas» se agrega una línea «Sobre el dominante: ♭9 = D♭, ♯9 = E♭ (suena como D♯), 3 = F♭ (suena como E)…», para que se vea por qué cambian los nombres.
- **Armonización** (panel «Acordes de la escala»): sale de las notas escritas, con números romanos relativos a la tónica: `iø7 · ♭ii(maj7) · ♭iii7 · ♭IV+maj7 · ♭V7 · ♭VI7 · ♭viiø7`. En Do: `Cm7♭5 [C E♭ G♭ B♭]`, `D♭m(maj7)`, `E♭m7`, `F♭maj7♯5`, `G♭7`, `A♭7`, `B♭m7♭5`.
- **Acorde pedal y acompañamiento:** siguen siendo `7♯5♯9` sobre la tónica; sus notas se escriben como acorde del diccionario (`C E G♯ B♭ D♯`), no con la ortografía de la escala, igual que hoy.
- **Raíces con dobles alteraciones:** cuando la escala escrita tiene alguna 𝄫/𝄪 y existe una raíz enarmónica del diccionario que la escribe **sin** dobles, se usa esa (`D♭` → `C♯`, `E♭` → `D♯`, `G♭` → `F♯`, `A♭` → `G♯`, `B♭` → `A♯`), con el aviso que ya muestra la regla de triples alteraciones. `F` se queda con su única `B𝄫`. **Esta extensión vale solo para `altered`**: aplicarla a todas las escalas cambiaría la tónica que eligió quien toca en otras (p. ej. `D♭` menor armónica) y se deja fuera (§4).
  - **Enmienda (12/12/2026, [Spec 043](./043-dobles-alteraciones-con-aviso.md)):** esta extensión se retiró por decisión del usuario. La alterada se escribe sobre la raíz recibida (`B♭ C♭ D♭ E𝄫 F♭ G♭ A♭`), con un aviso «i» para las dobles alteraciones. Donde la app elige el nombre (tónica `A♯ / B♭` del Gimnasio) sigue ganando el de menos alteraciones, así que ahí la alterada sigue saliendo en `A♯`.

### 2.3 T11

- **Cuatríada `m(𝄫7)` de la doble armónica:** el cifrado sigue siendo `Em6` (convención práctica) y la lista de notas muestra la enarmonía: `E G B D♭ (= C♯)`. Lo mismo en cualquier acorde de `harmonizeScale` cuya nota escrita no coincida con la del cifrado.
- **Raíces equivalentes de las disminuidas simétricas:** una sola ortografía, la de menos alteraciones respecto de la raíz elegida. En Do, las dos escalas muestran `Do, Mi♭, Sol♭, La`.

## 3. Impacto Técnico

- **`chord-identify.ts`:** después del `sort` actual, un paso puro que aplica la excepción de §2.1 (busca la primera lectura con `inversion !== null`, `omittedDegrees.length === 0` y `quality.id` en `maj | min | dim | aug`, y la sube al 1.er lugar si la 1.ª omite grados). Sin cambios en el cálculo de lecturas.
- **`scales.ts`:**
  - `scaleDef` acepta un parámetro opcional `displayFormula`; si falta, las etiquetas visibles son las de `formula` (todas las demás escalas quedan igual). `ScaleDefinition` suma `displayDegreeLabels` y los componentes que muestran etiquetas (`FretboardNoteDot`, `ScaleGymPreview`, `LiveFretboard`, `fretboard-map.ts`, `caged.ts`, `scale-generator.ts`) pasan a leer ese campo. `degreeLabels` queda como ortografía. Hay que revisar cada uso de `degreeLabels` con `grep` y decidir cuál corresponde: el riesgo es mostrar `♭4` en el diapasón.
  - `altered`: `formula` `1 b2 b3 b4 b5 b6 b7`, `displayFormula` `1 b2 #2 3 b5 #5 b7`; `characteristic` y `chordDegreeIndices` siguen apuntando a los mismos grados.
  - `spellScale`: regla de dobles alteraciones solo para `altered` (§2.2).
  - **`scale-generator.ts` está en `LEGACY_FILE_LINE_CAPS` con margen `0` (`1557`):** si necesita leer `displayDegreeLabels`, el cambio debe reemplazar líneas o extraer código a un archivo nuevo; no se sube el techo.
- **`harmony.ts`:** `harmonizeScale` ya toma el prefijo del número romano de `degreeLabels` (ortografía), así que con la fórmula nueva sale `♭ii`, `♭iii`…; se agrega el texto enarmónico de §2.3 y la ortografía única de `relativeScales` para las simétricas.
- **Pureza y rendimiento:** todo en `src/core/music/`, sin DOM ni asignaciones por cuadro de audio. El identificador no corre en tiempo real de audio.
- **Red y dependencias:** ninguna.
- **Alternativas descartadas:**
  - poner «menos omitidas» antes que «raíz en el bajo» para todos los tipos: cambia `2264` digitaciones y empeora formas comunes (§1.1);
  - escribir la alterada con `E` natural en lugar de `F♭` (`C D♭ E♭ E G♭ A♭ B♭`), como en muchos métodos de jazz: repite la letra E y vuelve a romper el apilado por terceras.

## 4. Fuera de Alcance

- Extender la regla de dobles alteraciones (§2.2) a todas las escalas.
- Revisar las demás convenciones de cifrado del catálogo (`m(maj7)`, `°7(𝄫3)`…).
- Cambios en el diccionario de acordes o en las digitaciones.

## 5. Criterios de Aceptación y Tests

- [x] **Regresión de §1.1:** `chord-identify.test.ts` falla primero con `x32210` → `Am/C` y pasa con el cambio; se actualiza el test actual que fija `C6` y se suman los 7 casos de la tabla de §2.1.
- [x] Barrido en Vitest sobre `generateAllVoicings` (guitarra 6 estándar): cambian como mucho las 1.as lecturas de tipo `X6 sin 5` / `Xm6 sin 5` (se mide y anota el número; el 07/12/2026 eran `428`).
- [x] **Regresión de §1.2:** en las `17` raíces, la alterada escrita tiene 7 letras distintas; en `C`, `harmonizeScale(…, 4)` da exactamente los 7 cifrados y notas de §2.2; en `A♯`, ningún acorde tiene una nota con la misma letra que otra.
- [x] Las etiquetas visibles de la alterada siguen siendo `1 ♭9 ♯9 3 ♭5 ♯5 ♭7` en el diapasón del Gimnasio (test de componente) y las demás escalas no cambian ni sus notas ni sus etiquetas (barrido sobre todo el catálogo comparado con el estado actual).
- [x] T11: test de `Em6` con `D♭ (= C♯)` y de las raíces equivalentes `Do, Mi♭, Sol♭, La` en las dos disminuidas.
- [x] E2E ([Spec 028](./028-pruebas-de-extremo-a-extremo.md)): en «Identificar», marcar `x32210` muestra `Am/C` como mejor lectura; en el Gimnasio, la alterada de Do muestra `Cm7♭5` como `iø7`.
- [x] Verificación visual en `412×915` y `1440×900` de la ficha de la alterada y del panel de armonía.
- [x] Actualizar Spec 005 §5 y Spec 016 §2.1 con una nota que remita a esta spec, `README.md` si menciona el orden de lecturas, `ROADMAP.md`, el índice de specs y `AUDITORIA.md` (T9–T11 resueltos).

## 6. Notas de Implementación (08/12/2026)

- **Identificador:** `promoteCompleteInvertedTriad` en [`chord-identify.ts`](../../src/core/music/chord-identify.ts), aplicado después del `sort`. Barrido en [`chord-identify.test.ts`](../../src/core/music/chord-identify.test.ts): sobre `20591` digitaciones de `generateAllVoicings` (17 × 45) hay `11357` conjuntos distintos de notas MIDI (`14671` formas distintas por trastes); cambian su 1.ª lectura **`428`** conjuntos (`624` formas), todos `X6`/`Xm6` sin 5.ª → `Xm/X`/`X°/X`. El número coincide con la medición del 07/12/2026, que contaba conjuntos de notas.
- **Etiquetas visibles de la alterada:** antes de esta spec la app ya mostraba `1 ♭2 ♯2 3 ♭5 ♯5 ♭7` (no `♭9 ♯9`), y §2.2 pide que **se mantengan**: `displayFormula` es `1 b2 #2 3 b5 #5 b7`, igual que la fórmula anterior. Por eso la línea de la ficha dice «Sobre el dominante: ♭2 = D♭, ♯2 = E♭ (suena como D♯), 3 = F♭ (suena como E), ♭5 = G♭, ♯5 = A♭ (suena como G♯), ♭7 = B♭». Si se quisiera la notación `♭9 ♯9`, es un cambio aparte.
- **Usos de `degreeLabels` revisados:** pasan a `displayDegreeLabels` el diapasón (`fretboard-map.ts`), la calidad CAGED (`caged.ts`, para que la alterada siga tomándose como «mayor»), la ficha, las etiquetas de sweep (`useScaleGymState.ts`), las filas de acordes compatibles, el subtítulo y `scaleContext` de los ejercicios generados (`scale-generator.ts`, reemplazos en la misma línea: sigue en `1557`). Siguen con la ortografía `spellScale`, el prefijo del número romano y la columna de grado del panel «Acordes de la escala» (`♭2 · ♭ii(maj7)`, coherente con el romano).
- **Raíces equivalentes de las disminuidas:** las dos usan la ortografía de la tono–semitono (`1 ♭3 ♭5 6`), cambiando cada nota por una raíz del diccionario con menos alteraciones si la hay.
- **Tamaño:** `harmony.ts` pasaba el límite de `600` líneas; la clasificación en números romanos se movió a [`harmony-roman.ts`](../../src/core/music/harmony-roman.ts).
