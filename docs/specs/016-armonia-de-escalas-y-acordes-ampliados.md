# Spec 016 — Armonía de las Escalas: Acordes de Cada Grado, Escalas Relativas, Acompañamientos Correctos y Catálogo de Acordes Ampliado

- **ID:** `016`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Música: `src/core/music/chords.ts`, `scales.ts`, `chord-identify.ts`, `voicings.ts` y nuevo `harmony.ts`
  - Tablaturas: `scale-generator.ts`
  - Navegación: `routes.ts`
  - UI: `ScaleGym.tsx`, `ChordDictionary.tsx`, `index.css`
- **Depende de:**
  - [Spec 003](./003-acordes.md): catálogo de acordes, que este spec amplía.
  - [Spec 005](./005-identificador-de-acordes.md): identificador.
  - [Spec 010](./010-generador-escalas-modos-arpegios.md): gimnasio y acompañamiento.
  - [Spec 012](./012-herramientas-practica-integradas.md): tonos de referencia.
- **Origen:** auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`), puntos T1, T4, T5 y P3, y parte de F3.

> **Pedido original:** «Cuando se elige una escala, me gustaría que diga a qué acorde le corresponde cada grado de dicha escala.»

---

## 1. Problema / Motivación

1. **Saber qué acordes salen de una escala** es lo que permite usarla: armar progresiones, saber sobre qué acorde suena cada modo, improvisar sobre una canción. Hoy el gimnasio muestra la fórmula y las notas, pero no la armonía.
2. **Tres acompañamientos tocan una nota que no está en la escala:**

   | Escala | Acompañamiento | Problema |
   |---|---|---|
   | Lidio aumentado | Cmaj7 | Sol natural contra el Sol♯ de la escala |
   | Alterada | C7 | Sol natural; la alterada no tiene 5.ª justa |
   | Arpegio maj7♯5 | Cmaj7 | Sol natural contra el Sol♯ del arpegio |

3. **Faltan acordes de uso frecuente.** El identificador responde «desconocido» con 7♯9 (el acorde «Hendrix»), 7♭9, 13, m11, 6/9, maj7♯11, add11, 7♯5 y m(add9). Armonizar la menor armónica y la menor melódica también exige maj7♯5 y 7♭5: con el catálogo actual quedan 14 de 133 cuatríadas sin nombre.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Catálogo de acordes ampliado (20 → 45 tipos)

Se agregan **25 tipos** al catálogo del [Spec 003](./003-acordes.md): los 11 que hacen falta para armonizar escalas y para los acordes que hoy el identificador no reconoce, más 14 para que la sección Acordes cubra lo habitual en rock, blues, jazz, funk y metal. Todos se escriben por intervalos, como los actuales, así que la ortografía es automática: C7♯9 = C E G B♭ D♯, no E♭; E7♯9 = E G♯ B D F𝄪.

**Grupo nuevo: «Dominantes alterados».** Reúne los acordes de dominante con 5.ª o 9.ª alteradas y con ♯11. Los demás tipos nuevos van a los grupos existentes. Orden de grupos en el diccionario: Tríadas · Suspendidos y quinta · Sextas · Séptimas · Novenas · Oncenas y trecenas · Dominantes alterados.

| Grupo | Tipo | Símbolo (alternativas) | Fórmula | Semitonos | Nombre (en Do) | Se puede omitir al digitar |
|---|---|---|---|---|---|---|
| Sextas | Sexta novena | `C6/9` (`C69`) | 1 3 5 6 9 | 0 4 7 9 14 | Do sexta novena | 5 |
| Sextas | Menor sexta novena | `Cm6/9` (`Cm69`) | 1 ♭3 5 6 9 | 0 3 7 9 14 | Do menor sexta novena | 5 |
| Séptimas | Séptima mayor con 5.ª aumentada | `Cmaj7♯5` (`C+maj7`, `CΔ7♯5`) | 1 3 ♯5 7 | 0 4 8 11 | Do séptima mayor quinta aumentada | — |
| Séptimas | Séptima con 2.ª suspendida | `C7sus2` | 1 2 5 ♭7 | 0 2 7 10 | Do séptima sus2 | — |
| Novenas | Menor con novena añadida | `Cm(add9)` | 1 ♭3 5 9 | 0 3 7 14 | Do menor con novena añadida | — |
| Novenas | Menor novena con séptima mayor | `Cm(maj9)` (`CmΔ9`) | 1 ♭3 5 7 9 | 0 3 7 11 14 | Do menor novena con séptima mayor | 5 |
| Novenas | Novena con 4.ª suspendida | `C9sus4` (`C11`) | 1 4 5 ♭7 9 | 0 5 7 10 14 | Do novena sus4 | 5 |
| Novenas | Menor séptima novena menor | `Cm7♭9` | 1 ♭3 5 ♭7 ♭9 | 0 3 7 10 13 | Do menor séptima novena menor (acorde del modo frigio) | 5 |
| Oncenas y trecenas | Oncena añadida | `Cadd11` | 1 3 5 11 | 0 4 7 17 | Do con oncena añadida | — |
| Oncenas y trecenas | Menor con oncena añadida | `Cm(add11)` | 1 ♭3 5 11 | 0 3 7 17 | Do menor con oncena añadida | — |
| Oncenas y trecenas | Menor oncena | `Cm11` | 1 ♭3 5 ♭7 9 11 | 0 3 7 10 14 17 | Do menor oncena | 5, 9 |
| Oncenas y trecenas | Séptima mayor con 11.ª aumentada | `Cmaj7♯11` (`CΔ7♯11`) | 1 3 5 7 ♯11 | 0 4 7 11 18 | Do séptima mayor oncena aumentada | 5 |
| Oncenas y trecenas | Trecena (dominante) | `C13` | 1 3 5 ♭7 9 13 | 0 4 7 10 14 21 | Do trecena | 5, 9 |
| Oncenas y trecenas | Séptima mayor trecena | `Cmaj13` (`CΔ13`) | 1 3 5 7 9 13 | 0 4 7 11 14 21 | Do séptima mayor trecena | 5, 9 |
| Oncenas y trecenas | Menor trecena | `Cm13` | 1 ♭3 5 ♭7 9 13 | 0 3 7 10 14 21 | Do menor trecena | 5, 9 |
| Oncenas y trecenas | Trecena con 4.ª suspendida | `C13sus4` | 1 4 5 ♭7 9 13 | 0 5 7 10 14 21 | Do trecena sus4 | 5, 9 |
| Dominantes alterados | Séptima con 5.ª disminuida | `C7♭5` | 1 3 ♭5 ♭7 | 0 4 6 10 | Do séptima quinta disminuida | — |
| Dominantes alterados | Séptima con 5.ª aumentada | `C7♯5` (`C+7`, `Caug7`) | 1 3 ♯5 ♭7 | 0 4 8 10 | Do séptima quinta aumentada | — |
| Dominantes alterados | Séptima novena menor | `C7♭9` | 1 3 5 ♭7 ♭9 | 0 4 7 10 13 | Do séptima novena menor | 5 |
| Dominantes alterados | Séptima novena aumentada | `C7♯9` | 1 3 5 ♭7 ♯9 | 0 4 7 10 15 | Do séptima novena aumentada («acorde Hendrix») | 5 |
| Dominantes alterados | Séptima con 11.ª aumentada | `C7♯11` (`C7(♯11)`) | 1 3 5 ♭7 ♯11 | 0 4 7 10 18 | Do séptima oncena aumentada | 5 |
| Dominantes alterados | Novena con 11.ª aumentada | `C9♯11` | 1 3 5 ♭7 9 ♯11 | 0 4 7 10 14 18 | Do novena oncena aumentada | 5 |
| Dominantes alterados | Trecena novena menor | `C13♭9` | 1 3 5 ♭7 ♭9 13 | 0 4 7 10 13 21 | Do trecena novena menor | 5 |
| Dominantes alterados | Séptima 5.ª aumentada novena aumentada | `C7♯5♯9` (`C7alt`, `C+7♯9`) | 1 3 ♯5 ♭7 ♯9 | 0 4 8 10 15 | Do séptima quinta aumentada novena aumentada | — |
| Dominantes alterados | Séptima 5.ª aumentada novena menor | `C7♯5♭9` (`C+7♭9`) | 1 3 ♯5 ♭7 ♭9 | 0 4 8 10 13 | Do séptima quinta aumentada novena menor | — |

**Cifrado alternativo para un tipo existente:** `Cadd2` se reconoce como `Cadd9`, porque tiene las mismas notas. `C2` no se agrega: es ambiguo.

**Reglas musicales de las extensiones:**

- **Los acordes de 13 no incluyen la 11.ª:** choca con la 3.ª mayor, y en la práctica se omite siempre. En el `m13` no choca, pero se define sin ella porque en guitarra casi nunca se toca; el `13sus4` la tiene como 4.ª.
- **`C9sus4` y `C11`:** en guitarra, el «C11» se toca sin la 3.ª, que choca con la 11.ª. Por eso se trata como el mismo acorde que `C9sus4` (las mismas notas), con `C11` como cifrado alternativo.
- **Omisiones al digitar:** se pueden omitir la 5.ª justa y, en m11 y en los acordes de 13, también la 9.ª. Nunca se omiten:
  - la fundamental;
  - la 3.ª, o la 2.ª o 4.ª en los sus;
  - la 7.ª;
  - la extensión o alteración que da nombre al acorde (♭5, ♯5, ♭9, ♯9, 11, ♯11, 13). Por eso 7♭5, 7♯5 y los 7♯5♯9 / 7♯5♭9 no omiten la 5.ª: está alterada y es parte del nombre.

**El identificador ([Spec 005](./005-identificador-de-acordes.md))** sigue devolviendo todas las lecturas válidas. Con más tipos aparecen más lecturas, así que se ordenan con este criterio:

1. fundamental en el bajo;
2. menos notas omitidas;
3. tipos más simples primero, según el orden del catálogo.

> **Enmienda ([Spec 033](./033-correcciones-de-teoria-identificador-y-escala-alterada.md) §2.1, 08/12/2026):** si la mejor lectura con fundamental en el bajo omite algún grado y hay una tríada completa (mayor, menor, disminuida o aumentada) con otra nota en el bajo, la tríada pasa primero (`x32210` → `Am/C`, después `C6` sin 5.ª). La Spec 033 también reescribe la alterada con siete letras para la armonización de §2.3 y unifica las raíces equivalentes de las disminuidas de §2.4.

Ejemplo: la digitación `0-7-6-7-8-x` (Mi, Si, Re, Sol♯, Sol) se lee primero como `E7♯9`. La ♯9 se escribe `F𝄪`, aunque suena como Sol: el choque de la 3.ª mayor con la ♯9 es la sonoridad «Hendrix».

**Fuera del catálogo, por ser raros en el repertorio de guitarra:** m7♯5, maj7♭5, °(maj7), 9♭5, 11♭9, 13♯11 y los acordes por cuartas. Se pueden agregar más adelante con el mismo mecanismo.

### 2.2 Acompañamientos que respetan la escala

| Escala | Hoy | Nuevo |
|---|---|---|
| Lidio aumentado | `maj7` | `maj7♯5` + tensión `♯11` → Cmaj7♯5(♯11) = C E G♯ B F♯ |
| Alterada | `7` | `7♯5♯9` → C7♯5♯9 = C E G♯ B♭ D♯ (la sonoridad «7alt») |
| Arpegio maj7♯5 | `maj7` | `maj7♯5` |
| Lidio dominante | `7` | `7♯11` → C E G B♭ F♯ |
| Lidio ♯2 | `maj7` | `maj7♯11` → C E G B F♯ |

**Frigio:** se mantiene `m7` sin tensión. El ♭9 sobre un acorde menor es muy disonante para un acompañamiento sostenido; la 2.ª menor ya se escucha en la melodía. El tipo `m7♭9` queda disponible en el diccionario.

**Acordes de 5 y 6 notas en el acompañamiento:** hoy el pad toma como máximo 4 notas del acorde (`slice(0, 4)`), así que con 7♯5♯9 se perdería la ♯9. El pad pasa a tomar **todas** las notas del tipo:

- el bajo en la octava 2;
- las notas hasta la 7.ª en la octava 3;
- las extensiones (9, 11, 13 y sus alteraciones) una octava arriba.

**Regla general, verificada por un test:** toda nota del acompañamiento (bajo, acorde y tensiones) pertenece a la escala.

**Arpegio dominante 9:**

- su 9.ª se etiqueta `9` (hoy dice `2`): `1 3 5 ♭7 9`;
- la categoría «Cuatríadas» pasa a llamarse **«Cuatríadas y novenas»**.

### 2.3 Acordes de cada grado (gimnasio)

En la ficha de la escala, debajo de «Notas escritas», se agrega la tabla **«Acordes de la escala»**.

**Escalas de 7 notas** (modos griegos, menor armónica y sus modos, menor melódica y sus modos, doble armónica):

- Por cada grado, la **tríada** y la **cuatríada** que se forman apilando terceras dentro de la escala: grados d, d+2, d+4 y d+6.
- **Número romano:**
  - Se escribe en mayúscula si la tríada es mayor o aumentada, y en minúscula si es menor o disminuida.
  - Lleva `°` (disminuido), `ø` (semidisminuido) o `+` (aumentado).
  - Lleva el sufijo de la cuatríada: `maj7`, `7`, `(maj7)`.
  - Lleva la alteración del grado respecto de la escala mayor de la misma tónica: Re dórico → `♭III`.
- **Ortografía:** el nombre de cada acorde se construye **desde la nota escrita de la escala**, no con el identificador. Do locrio da `E♭m7`, no `D♯m7`.
- **Función armónica:** solo en las escalas tonales (jónico, eólico, menor armónica y menor melódica): **T** (tónica), **S** (subdominante) o **D** (dominante).
  - Mayor: I, iii y vi son T; ii y IV son S; V y vii° son D.
  - Menor: i y III son T; ii°, iv y VI son S; V y vii° son D.

**Resultados esperados** (fijados por tests):

| Escala | I | II | III | IV | V | VI | VII |
|---|---|---|---|---|---|---|---|
| Do jónico | Imaj7 · Cmaj7 | ii7 · Dm7 | iii7 · Em7 | IVmaj7 · Fmaj7 | V7 · G7 | vi7 · Am7 | viiø7 · Bm7♭5 |
| La eólico | i7 · Am7 | iiø7 · Bm7♭5 | ♭IIImaj7 · Cmaj7 | iv7 · Dm7 | v7 · Em7 | ♭VImaj7 · Fmaj7 | ♭VII7 · G7 |
| La menor armónica | i(maj7) · Am(maj7) | iiø7 · Bm7♭5 | ♭III+maj7 · Cmaj7♯5 | iv7 · Dm7 | V7 · E7 | ♭VImaj7 · Fmaj7 | vii°7 · G♯°7 |
| La menor melódica | i(maj7) · Am(maj7) | ii7 · Bm7 | ♭III+maj7 · Cmaj7♯5 | IV7 · D7 | V7 · E7 | viø7 · F♯m7♭5 | viiø7 · G♯m7♭5 |
| Re dórico | i7 · Dm7 | ii7 · Em7 | ♭IIImaj7 · Fmaj7 | IV7 · G7 | v7 · Am7 | viø7 · Bm7♭5 | ♭VIImaj7 · Cmaj7 |

**Pentatónicas, blues, tonos enteros, disminuidas, hirajoshi y cromática.** Apilar terceras no funciona en escalas que no tienen 7 notas. En su lugar, para cada grado se listan los **acordes compatibles**: los tipos del catálogo con fundamental en ese grado y todas sus notas dentro de la escala.

- Orden de preferencia por grupo: séptimas, sextas, novenas y añadidas, tríadas, suspendidos y quinta. Se muestran hasta 3 por grado.
- Ejemplo, La menor pentatónica (A C D E G):
  - A: `Am7`, `A7sus4`, `Am`;
  - C: `C6`, `C6/9`, `Cadd9`;
  - D: `D7sus4`, `Dsus4`, `Dsus2`;
  - E: ninguno (falta el Si);
  - G: `Gsus4`, `Gsus2`, `G5`.
- Si un grado no tiene acordes compatibles, se muestra «—».
- **Cromática:** la tabla no se muestra.

**Arpegios:** la tabla no se muestra; el arpegio ya es un acorde.

**Interacción:**

- Tocar un acorde de la tabla:
  - lo **hace sonar** (rasgueo sintetizado con el motor de tonos de referencia del [Spec 012](./012-herramientas-practica-integradas.md));
  - ofrece **«Ver en el diccionario»**, que abre `#/acordes/diccionario` con esa fundamental, ese tipo y la afinación del gimnasio.
- El sonido sigue la exclusión mutua con el micrófono (`AudioArbitrator`): si el afinador está escuchando, no suena.
- **Conmutador «Tríadas / Cuatríadas»** para la tabla. Por defecto, cuatríadas.

### 2.4 Escalas relativas

Debajo de la tabla, la línea **«Mismas notas que…»**:

- **Modos griegos:**
  - el modo y su escala mayor madre, por ejemplo «Re dórico = 2.º modo de Do mayor»;
  - la lista de los 7 modos con esas notas, cada uno con su tónica (Do jónico, Re dórico, Mi frigio… Si locrio), que se pueden tocar para cambiar la escala del gimnasio.
- **Menor armónica y menor melódica:** lo mismo, con su propia familia. Ejemplo: «Mi frigio dominante = 5.º modo de La menor armónica».
- **Pentatónicas y blues:** la relativa. Ejemplos: «La menor pentatónica = Do mayor pentatónica»; «La blues menor = Do blues mayor».
- **Simétricas:**
  - «Tonos enteros: 2 escalas distintas en total; esta es la misma desde cualquiera de sus 6 notas»;
  - disminuidas: lo mismo con sus 3 transposiciones.

### 2.5 Acompañamiento con progresión del modo

El selector de acompañamiento del gimnasio pasa de una casilla a tres opciones: **Sin acompañamiento / Acorde pedal (como hoy) / Progresión del modo**.

La progresión alterna dos (o cuatro) acordes, cada uno de un compás, elegidos para que se escuche la nota característica del modo:

| Escala | Progresión (en Do o La) | Por qué |
|---|---|---|
| Jónico | I – IV – V – I (C – F – G – C) | Cadencia que define la tonalidad mayor |
| Dórico | i7 – IV7 (Dm7 – G7) | El IV mayor contiene la 6.ª mayor (Si) |
| Frigio | i – ♭II (Em – F) | El ♭II contiene la 2.ª menor (Fa) |
| Lidio | I – II (F – G) | El II mayor contiene la 4.ª aumentada (Si) |
| Mixolidio | I – ♭VII (G – F) | El ♭VII contiene la 7.ª menor (Fa) |
| Eólico | i – ♭VI – ♭VII (Am – F – G) | El ♭VI contiene la 6.ª menor (Fa) |
| Locrio | iø7 – ♭IImaj7 (Bm7♭5 – Cmaj7) | El ♭II contiene la 2.ª menor |
| Menor armónica | i – iv – V7 (Am – Dm – E7) | El V7 contiene la 7.ª mayor (Sol♯) |
| Menor melódica | i(maj7) – IV7 (Am(maj7) – D7) | El IV7 contiene la 6.ª mayor (Fa♯) |
| Frigio dominante | I – ♭II (E – F) | La cadencia andaluza en su forma mínima |
| Pentatónica / blues menor | i7 – iv7 (Am7 – Dm7) | Base de rock y blues menor |
| Pentatónica / blues mayor | I – IV (C – F) | Base mayor |
| Resto | Acorde pedal | No hay una progresión estándar |

- Los acordes de la progresión se construyen con la armonización de §2.3, así que siempre pertenecen a la escala.
- La progresión se repite hasta cubrir todos los compases del ejercicio y termina en el acorde de la tónica.
- El último compás del ejercicio, con la nota larga de cierre, siempre lleva el acorde de la tónica.

### 2.6 Celular, escritorio y persistencia

- **Celular (`< 900px`):**
  - la tabla de acordes se muestra como lista vertical de 7 filas: grado, romano, acorde y función;
  - «Mismas notas que…» se pliega bajo un desplegable.
- **Escritorio (`>= 900px`):** la tabla de acordes es una grilla de 7 columnas bajo la ficha de la escala.
- **Persistencia:**
  - `endurend_scale_gym` suma `harmonyMode` (`triads` o `sevenths`) y `backing` (`none`, `pedal` o `progression`);
  - la casilla actual «Acorde pedal» se migra a `pedal` o `none`.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/music/chords.ts` (puro):**
  - 25 tipos nuevos (§2.1), el alias `add2` y el grupo «Dominantes alterados»;
  - `omittable` por tipo, para reemplazar la regla actual que solo omite la 5.ª;
  - grupos nuevos «Oncenas y trecenas» y «Dominantes alterados»;
  - alias `add2` en `add9`.
- **`src/core/music/harmony.ts` (nuevo, puro):**
  - `harmonizeScale(root, scale, size: 3 | 4)` → por cada grado: fundamental escrita, tipo, número romano y función;
  - `compatibleChords(root, scale, degree)`;
  - `relativeScales(root, scale)`;
  - `modalProgression(root, scale)`.
  - La ortografía de los acordes sale de `spellScale`.
- **`src/core/music/scales.ts`:**
  - corrige `droneQualityId` y `droneTensions` (§2.2);
  - etiqueta `9` en `arp-9`;
  - renombra la categoría de cuatríadas.
- **`src/core/music/chord-identify.ts`:** orden de lecturas de §2.1.
- **`src/core/music/voicings.ts`:** usa `omittable` del tipo.
- **`src/core/tabs/scale-generator.ts`:**
  - `buildDroneTrackForBars` toma todas las notas del tipo, con las extensiones una octava arriba (§2.2), en lugar de las primeras 4;
  - acompañamiento `progression` con `buildDroneTrackForBars`, que ya admite un acorde por compás.
- **`src/navigation/routes.ts`:** parámetros opcionales en el diccionario, `#/acordes/diccionario?raiz=E♭&tipo=m7&afinacion=…`. Si no vienen, la ruta funciona como hoy.
- **UI:**
  - `ScaleGym.tsx`: tabla, relativas y selector de acompañamiento;
  - `ChordDictionary.tsx`: lee los parámetros de la ruta;
  - rasgueo con `ReferenceToneEngine`, con 30 ms entre cuerdas.
- **Riesgos:**
  - Más tipos de acorde amplían la búsqueda del generador de digitaciones (DFS por ventana de trastes). Los acordes de 5 y 6 notas con omisiones permitidas siguen limitados a 4 dedos y 6 cuerdas. Hay que medir que generar todas las digitaciones de un acorde tarde menos de 50 ms en escritorio (test de referencia).
  - Los archivos `.cho` y los acordes de partituras importadas que usen cifrados nuevos (`7♯9`, `13`) se reconocerán donde antes no.

---

## 4. Fuera de Alcance

- Armonización por cuartas o por clusters.
- Análisis armónico de una canción importada.
- Sustituciones (tritonales, dominantes secundarias) e intercambio modal.
- Acordes de 13.ª en todas sus variantes (m13, maj13, 13♯11): solo se agrega el 13 dominante.
- Progresiones definidas por el usuario.

---

## 5. Criterios de Aceptación y Tests

- [x] `chords.test.ts`:
  - fórmulas, símbolos y ortografía de los 25 tipos nuevos sobre las 17 fundamentales;
  - las dobles alteraciones se muestran con su enarmónico usual, como hoy;
  - nunca hay alteraciones triples.
- [x] `voicings.test.ts`:
  - toda digitación de los tipos nuevos contiene fundamental, 3.ª, 7.ª y la extensión que da nombre al acorde;
  - generar todas las digitaciones de cualquier tipo tarda menos de 50 ms (`voicings.perf.test.ts` con `VITE_BENCH=1`, medido `7.73 ms` máx).
- [x] `chord-identify.test.ts`: con fundamental en el bajo, se identifican como primera lectura:
  - E7♯9 (`0-7-6-7-8-x`), A7♭9, G13, Am11, C6/9, Cmaj7♯11, Cadd11, C7♯5 y Cm(add9);
  - y además Cm6/9, C7sus2, Cm(maj9), C9sus4 (también como «C11»), Em7♭9, Am(add11), Cmaj13, Am13, G13sus4, C7♯11, C9♯11, C13♭9, C7♯5♯9 y C7♯5♭9.
- [x] Acompañamiento de la escala alterada: el pad contiene la ♯9 (no se recorta a 4 notas).
- [x] `harmony.test.ts`:
  - las 5 tablas de §2.3;
  - las 19 escalas de 7 notas × 12 tónicas producen 7 acordes con nombre y sin alteraciones triples;
  - Do locrio da `E♭m7`;
  - acordes compatibles de La menor pentatónica;
  - relativas de Re dórico y Mi frigio dominante;
  - progresiones de §2.5.
- [x] `scales.test.ts`: toda nota del acompañamiento pertenece a la escala, en las 42 escalas × 12 tónicas.
- [x] `scale-generator.test.ts`: el acompañamiento `progression` cubre todos los compases, cada acorde pertenece a la escala y el último compás es el acorde de la tónica.
- [x] Test de componente del gimnasio: la tabla muestra 7 grados en Do jónico, y tocar «Ver en el diccionario» navega con fundamental y tipo.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] Actualización de los Specs [003](./003-acordes.md), [005](./005-identificador-de-acordes.md) y [010](./010-generador-escalas-modos-arpegios.md), de `README.md` («20 calidades» → 45) y de `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

1. **25 tipos de acorde nuevos** (§2.1): los 11 iniciales más 14 para que la sección Acordes sea lo más completa posible, con el grupo nuevo «Dominantes alterados».
2. El frigio se queda sin tensión en el acompañamiento (§2.2).
3. Progresiones de §2.5 tal cual.
4. Cuatríadas por defecto en la tabla de acordes.
