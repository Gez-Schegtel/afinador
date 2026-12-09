# Spec 040 — Escalas para Improvisar sobre una Progresión de Acordes

- **ID:** `040`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-08`
- **Áreas afectadas:**
  - Núcleo puro nuevo: `src/core/music/improv-scales.ts` (sobre `key-finder.ts` de la Spec 035)
  - Interfaz: sección nueva «Escalas para improvisar» en la pestaña «Tonalidad» de Acordes (`src/components/chords/KeyFinderPanel.tsx` → `ImprovScalesList.tsx` nuevo)
  - Rutas: reutiliza `?raiz=` y `?escala=` del Gimnasio (Spec 035 §3)
- **Depende de:** [Spec 035](./035-tonalidad-a-partir-de-acordes.md) (lista de acordes, `findKeys`, `findModes`, apertura del Gimnasio), [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) (`harmonizeScale`, `relativeScales`), [Spec 010](./010-generador-escalas-modos-arpegios.md) (catálogo de escalas), [Spec 033](./033-correcciones-de-teoria-identificador-y-escala-alterada.md) (ortografía de la alterada) y [Spec 039](./039-nombres-de-notas-en-ingles.md) (nombres en cifrado inglés)
- **Origen:** pedido del usuario del 08/12/2026.

> **Pedido original:** «Estaría bueno tener un apartado que me permita escribir acordes y me diga en qué tonalidad está y qué escalas puedo utilizar para improvisar un solo arriba de dicha armonía.» (08/12/2026). Aprobada el mismo día: «Dale, en una pestaña aparte que diga identificar me gusta.»

---

## 1. Problema / Motivación

La Spec 035 (aprobada, sin implementar) ya responde **«¿en qué tonalidad estoy?»**: se escriben acordes (`Am F C G`) y aparecen las tonalidades candidatas con el número romano de cada acorde. Para improvisar solo ofrece una línea, «Para improvisar también sirve…», con los **modos** que contienen todos los acordes y empiezan en el primero.

Eso deja afuera lo que más se usa al tocar un solo:

- **las pentatónicas y el blues** de la tonalidad, que suelen ser lo primero que se prueba;
- **la menor armónica** cuando aparece el `V7` (`E7` en La menor): la 035 la usa para encontrar la tonalidad, pero no la sugiere como escala;
- **las escalas acorde por acorde**, para quien quiere seguir los cambios (G7 → Sol mixolidio; E7 en La menor → Mi frigio dominante);
- **qué notas evitar o resaltar**: la escala de la tonalidad «sirve», pero conviene saber qué nota choca sobre cada acorde.

Todas las escalas que hacen falta ya están en el catálogo (`SCALES_CATALOG`), con ortografía y armonización: falta elegirlas y explicarlas.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Dónde vive

En la pestaña **«Tonalidad»** de Acordes (la de la Spec 035, ver la decisión D1), debajo de la lista de tonalidades candidatas, una sección **«Escalas para improvisar»** que corresponde a la **tonalidad elegida** (por defecto la 1.ª candidata; tocar otra candidata cambia la sección). Reemplaza a la línea «Para improvisar también sirve…» de Spec 035 §2.3, que pasa a ser parte de esta sección (enmienda).

> **Decisión D1 (usuario, 08/12/2026): pestaña propia.** La lista de acordes, las tonalidades y estas escalas viven en una pestaña aparte de Acordes, **«Tonalidad»** (`#/acordes/tonalidad`), y no debajo de «Identificar», que queda como está salvo el botón «Agregar a la lista» de la Spec 035 (suma el acorde a la lista de esta pestaña). Esto enmienda Spec 035 §2.1. Hay que medir el ancho de la barra «Herramientas de acordes» en `412 px` con la pestaña nueva.

### 2.2 Dos vistas: «Toda la progresión» y «Acorde por acorde»

Un selector de dos opciones (botones con `aria-pressed`):

**a) Toda la progresión** (por defecto): escalas que sirven sobre **todos** los acordes, en este orden:

1. **Escala de la tonalidad:** jónico (mayor) o eólico (menor). Si la lista tiene el `V`/`V7` de la armónica en menor, se suma **menor armónica** con la nota «para el `E7`».
2. **Pentatónica:** menor pentatónica de la tónica en menor; mayor pentatónica en mayor. Debajo, su relativa («La menor pentatónica = Do mayor pentatónica»), reutilizando `relativeScales`.
3. **Blues:** blues menor en menor y blues mayor en mayor, marcada «con nota de paso (♭5)» porque esa nota está fuera de la tonalidad.
4. **Modos** (lo que hoy hace la línea de la 035): los modos que contienen todos los acordes y cuya tónica es el primer o el último acorde (`Dm7 G7` → Re dórico; `C B♭ F C` → Do mixolidio).

Cada fila muestra: nombre, tónica, sus notas escritas y una frase corta de **por qué sirve** (ver §2.3). Botones: **«Abrir en el Gimnasio»** (abre `#/tablaturas/escalas?raiz=…&escala=…`) y **«Escuchar la escala»** (sube y baja una octava con `ReferenceToneEngine`).

**b) Acorde por acorde:** una fila por acorde de la lista, en orden, con **una escala principal** y hasta **dos alternativas**:

| Acorde en la tonalidad | Escala principal | Alternativas |
| :--- | :--- | :--- |
| Diatónico (`Am F C G` en La menor) | el modo de la escala de la tonalidad que empieza en su fundamental (`Am` → La eólico, `F` → Fa lidio, `C` → Do jónico, `G` → Sol mixolidio) | pentatónica de la tonalidad |
| `V7` de la armónica (`E7` en La menor) | Mi frigio dominante (5.º modo de la armónica) | Mi alterada |
| Fuera de la tonalidad (`D7` en Do mayor) | la escala del catálogo con fundamental en el acorde que contiene sus notas y comparte más notas con la tonalidad (`D7` → Re mixolidio) | otras del catálogo que lo contienen |

En las dos vistas se resaltan las **notas del acorde** y se marca la **nota a evitar** sobre el acorde (la que está a un semitono arriba de una nota del acorde y no es tensión de su cifrado: la 4.ª sobre un acorde mayor jónico, la ♭6 sobre el eólico…), con la leyenda «choca con la 3.ª de C».

### 2.3 Cómo se explica cada sugerencia

Frases fijas, generadas en el núcleo, sin texto libre:

- «Contiene las notas de los 4 acordes.»
- «Es la escala de La menor sin la 2.ª y la 6.ª: no tiene notas que choquen.» (pentatónica)
- «Suma la ♭5 de paso: queda fuera de la tonalidad, usala de paso.» (blues)
- «El `E7` tiene Sol♯, que no está en La eólico: sobre ese acorde usá la armónica.»
- «Modo con tónica en el primer acorde (`Dm7`).»

### 2.4 Celular y escritorio

- **Celular (`< 900px`):** dentro de la pestaña, la sección va debajo de las candidatas, con las filas en una columna; botones y selectores de al menos `44 × 44 px`. Se muestran las 4 primeras escalas de «Toda la progresión» y «Ver más escalas».
- **Escritorio (`>= 900px`):** en dos columnas («Toda la progresión» a la izquierda, «Acorde por acorde» a la derecha) cuando el ancho alcanza; si no, el selector de §2.2.
- **Accesibilidad:** al cambiar la tonalidad elegida se anuncia en `aria-live="polite"` «Escalas para improvisar en La menor: La eólico, La menor pentatónica…»; la nota a evitar se indica con texto y forma (subrayado), no solo con color.

### 2.5 Persistencia

Se suma a la clave de la Spec 035 (`endurend_key_finder`) la vista elegida (`progression` | `per-chord`). Por defecto: `progression`.

## 3. Impacto Técnico

- **`src/core/music/improv-scales.ts` (nuevo, puro):**
  - `scalesForProgression(key: KeyCandidate, chords): ImprovSuggestion[]` con el orden de §2.2 a), reutilizando `findModes` de la 035;
  - `scalesForChord(key, chord): ImprovSuggestion[]` con la tabla de §2.2 b), recorriendo `SCALES_CATALOG` (sin arpegios ni cromática) y `harmonizeScale` para reconocer los modos;
  - `avoidNotes(scale, root, chord)` para §2.2;
  - cada `ImprovSuggestion` trae `scaleId`, `root` (`PitchName`), `reasonId` y parámetros (no texto armado en React).
- **Interfaz:** `ImprovScalesList.tsx` nuevo, montado por `KeyFinderPanel.tsx`; «Escuchar la escala» usa `ReferenceToneEngine` y respeta el árbitro de audio (con el afinador activo no suena y se avisa, como en la Spec 034).
- **Rendimiento:** a lo sumo 8 acordes × 40 escalas × 12 raíces; sin costo apreciable. No corre en el hilo de audio.
- **Red y dependencias:** ninguna.
- **Alternativa descartada:** sugerir **todas** las escalas del catálogo que contienen los acordes: con 2 o 3 acordes salen más de 15 y la lista deja de ayudar. Se limita a las familias de §2.2 y a 3 escalas por acorde.

## 4. Fuera de Alcance

- Explicar dominantes secundarios, préstamos modales o sustitutos tritonales (igual que Spec 035 §4): sus acordes reciben escala en «Acorde por acorde», pero sin nombre de función.
- Generar un ejercicio o una pista de acompañamiento con la progresión (eso es la [Spec 036](./036-progresiones-para-acompanar.md)); como mucho, un enlace a esa pantalla si ya existe.
- Escalas fuera del catálogo (bebop, húngara menor…).
- Improvisación sobre modulaciones.

## 5. Criterios de Aceptación y Tests

- [x] `improv-scales.test.ts`:
  - `Am F C G` (La menor) → «Toda la progresión»: `La eólico`, `La menor pentatónica`, `La blues menor`; «Acorde por acorde»: `Am → La eólico`, `F → Fa lidio`, `C → Do jónico`, `G → Sol mixolidio`;
  - `Am Dm E7 Am` → suma `La menor armónica` («para el E7») y `E7 → Mi frigio dominante`, alternativa `Mi alterada`;
  - `Dm7 G7 Cmaj7` (Do mayor) → `Do jónico`, `Do mayor pentatónica`, modo `Re dórico`; `G7 → Sol mixolidio`;
  - `C B♭ F C` → `Do mixolidio` entre los modos;
  - `C D7 G` en Sol mayor/Do mayor → `D7` con `Re mixolidio`;
  - nota a evitar: `Fa` sobre `C` en Do jónico, `Fa` sobre `Am` en La eólico.
- [x] Test de componente: cambiar de candidata actualiza la sección; selector de vista con `aria-pressed`; «Abrir en el Gimnasio» lleva `?raiz=&escala=`; anuncio en `aria-live`.
- [x] E2E: escribir `Am Dm E7 Am`, ver `La menor armónica` en la lista y abrir el Gimnasio en Mi frigio dominante desde la fila del `E7`, en `412×915` y `1440×900`, con auditoría `axe`.
- [x] Verificación visual en `412×915` y `1440×900`; medir y anotar el ancho de la barra «Herramientas de acordes» en `412 px` con la pestaña «Tonalidad».
- [x] Enmienda en Spec 035 §2.3 (la línea de modos pasa a esta sección), `README.md`, `ROADMAP.md` e índice de specs.

## 6. Notas de Implementación (08/12/2026)

- **Nombres en cifrado inglés** ([Spec 039](./039-nombres-de-notas-en-ingles.md)): `A eólico`, `A menor pentatónica`, `E frigio dominante`, `E alterada` (los ejemplos de §2 y §5 con «La menor» / «Mi frigio dominante» son anteriores).
- **Tonalidad elegida:** cada candidata tiene el botón «Escalas para improvisar» (`aria-pressed`, nombre accesible «Escalas para improvisar en A menor»). Al tocarlo, la sección cambia y el foco pasa a su título. Si la lista de acordes cambia y la elegida ya no está, vuelve a la mejor.
- **Pentatónica (§2.3):** la frase dice «sin semitonos, choca mucho menos» en lugar de «no tiene notas que choquen». La pentatónica puede chocar sobre algún acorde (C sobre el `G` en A menor es la 4.ª), y la lista de notas a evitar lo muestra.
- **Blues:** en mayor, la nota de paso es la `♭3` (E♭ en C blues mayor), no la `♭5`.
- **Modos:** primero los que tienen tónica en el primer acorde y después los del último. No se repite la escala de la tonalidad (A eólico en A menor).
- **Notas a evitar (`avoidNotes`):** es una nota de la escala un semitono arriba de una nota del acorde (o de su bajo) que no está en el cifrado. Sobre un dominante (3.ª mayor y 7.ª menor), la `♭9` y la `♭13` cuentan como tensiones disponibles: en E frigio dominante sobre `E7` solo choca A. En «Toda la progresión», cada escala lista sus choques por acorde («Evitá F: choca con la 5.ª de Am.»). En «Acorde por acorde», las notas del acorde llevan `●` y negrita, y la nota a evitar va subrayada con línea ondulada y con texto oculto «(a evitar)», además de la frase.
- **Acorde por acorde:**
  - el `vii°7` de la armónica (`G♯°7` en A menor) recibe el 7.º modo de la armónica (`superlocrio 𝄫7`) y la disminuida tono–semitono de alternativa;
  - fuera de la tonalidad, a igual cantidad de notas compartidas, va primero la escala sin dobles alteraciones y después el orden del catálogo;
  - la alterada sobre `E7` no tiene la 5.ª justa (B): se ofrece como alternativa de tensión, como pide §2.2.
- **«Escuchar la escala»:** usa `ReferenceToneEngine.playSequence` (nuevo, comparte el árbitro con `playChord`). La escala sube y baja una octava, con la tónica entre A3 y G♯4 y 280 ms por nota. Si el afinador está escuchando, no suena y avisa «El afinador está escuchando: pausalo para escuchar la escala.».
- **Diseño:**
  - celular: selector de vista y 4 escalas de la progresión más «Ver más escalas»;
  - desde `900 px`: la sección ocupa el ancho de las dos columnas de la pestaña y muestra todas las escalas;
  - desde `1100 px`: «Toda la progresión» y «Acorde por acorde» en dos columnas, sin selector.
- **Barra «Herramientas de acordes» medida:** en `412×915`, 3 pestañas de 123 px en una barra de 384 px, sin cortes. En `1440×900`, de 403 px cada una.
- **Pendiente detectado (fuera de alcance; resuelto por la [Spec 041](./041-ortografia-disminuidas-y-empate-de-tonalidades.md) el 09/12/2026):** las disminuidas del catálogo se escriben con doble sostenido en algunas raíces (`G♯ disminuida tono–semitono: … E♯ F𝄪`), igual que en el Gimnasio. Con `Ebm Abm Bb7`, la Spec 035 elige `D♯ menor` por su desempate (a 6 alteraciones gana el sostenido) y las escalas salen con esa ortografía (`C𝄪` en la armónica).

