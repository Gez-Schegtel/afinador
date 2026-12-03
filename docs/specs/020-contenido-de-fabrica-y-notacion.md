# Spec 020 — Ejercicios de Fábrica Nuevos y Corregidos, Notación y Catálogo de Ejemplo

- **ID:** `020`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Tablaturas: `src/core/tabs/factory-examples.ts`, `scale-generator.ts`, `alphatab-bridge.ts`
  - Música: `src/core/music/key-signature.ts`
  - UI: `CatalogsManager.tsx`
- **Depende de:**
  - [Spec 008](./008-motor-tablaturas-y-modelo-canonico.md): modelo, ortografía y *swing*.
  - [Spec 010](./010-generador-escalas-modos-arpegios.md): ejercicios de fábrica.
  - [Spec 011](./011-catalogos-externos-json.md): catálogos.
  - [Spec 015](./015-diapason-completo-y-posiciones.md): posiciones por todo el mástil.
  - [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md): armonización y acordes nuevos.
- **Origen:** auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`), puntos T5 (notación), T6, T7, F4 y F5.

---

## 1. Problema / Motivación

1. **Dos títulos prometen más de lo que hay:**
   - el 12, «Frigio Dominante en Mi (Estudio Flamenco / Metal)», es una escala ascendente y descendente de 2 compases;
   - el 13, «Menor Melódica en Do (Estudio Jazz Corcheas)», es una escala por terceras.
2. **El II–V–I (15) salta 10 semitonos** de Dm7 a G7 (Fa3 → Sol2) y usa cuerdas al aire, aunque promete «la misma zona del mástil».
3. **Poco contenido para practicar música real:**
   - hay un solo ejercicio de bajo de 16;
   - no hay blues de 12 compases, ritmo (rasgueo, *palm mute*, galope), riffs en afinaciones Drop o de 7 cuerdas, progresiones comunes ni recorridos por el mástil.
4. **Notación:**
   - **Cromático descendente:** se escribe con sostenidos (G♯ G F♯…). Al bajar, la convención es con bemoles (A♭ G G♭…).
   - **Menor melódica:** se escribe con la armadura de su mayor paralela más un bemol accidental (Do menor melódica con armadura de Do mayor y Mi♭). La convención es la armadura de la tonalidad menor: 3♭, con La♮ y Si♮.
   - **Clave de la guitarra:** falta el «8» bajo la clave de Sol, que indica que suena una octava más grave.
   - **Pista de acompañamiento:** usa clave de Sol para notas que bajan hasta Do2, con muchas líneas adicionales.
5. **Catálogos:** no hay ningún catálogo para probar la función sin armar uno propio.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Ejercicios existentes: correcciones

Los IDs no cambian, para conservar favoritos, progreso, bucles guardados y setlists.

| # | Cambio |
|---|---|
| 12 | Se renombra **«Frigio Dominante en Mi (Posición Abierta)»**. El estudio flamenco real pasa a ser el ejercicio 26 (§2.2). |
| 13 | Se renombra **«Menor Melódica en Do por Terceras (Swing)»**. |
| 15 | **Conducción de voces:** cada arpegio empieza en la nota de su acorde más cercana a la última nota del anterior, sin cuerdas al aire, entre los trastes 2 y 8. Se mantiene el dibujo de subida y bajada (1-3-5-7-8-7-5-3, pero desde la nota de partida) y el final en Do. |

**Opción nueva en el gimnasio: «Repetir la nota del giro».** En terceras y en grupos de 3 y de 4, la nota más aguda se repite al empezar a bajar, como hoy y como en los métodos. Con esta opción desactivada, la bajada empieza en la nota siguiente. Por defecto, activada.

### 2.2 Ejercicios nuevos (17 a 26)

Todos se generan al vuelo, como los actuales ([Spec 010 §2.1](./010-generador-escalas-modos-arpegios.md)), con sus compases validados en `PPQ = 960`.

| # | Título | Instrumento | Contenido musical | Ritmo y acompañamiento |
|---|---|---|---|---|
| 17 | Blues de 12 Compases en La (Shuffle Boogie) | Guitarra 6 · Estándar | Forma: `A7 A7 A7 A7 · D7 D7 A7 A7 · E7 D7 A7 E7`. Patrón *boogie* 5.ª–6.ª–♭7.ª–6.ª sobre la cuerda del bajo de cada acorde (La en la 5.ª, Re en la 4.ª, Mi en la 6.ª), en *power chords* de dos notas | Corcheas con *swing* (`triplet-8th`) y batería *shuffle* |
| 18 | Línea de Bajo Shuffle sobre Blues en La | Bajo 4 · Estándar | Misma forma que el 17. Línea 1-3-5-6-♭7-6-5-3 de cada acorde (La: A C♯ E F♯ G F♯ E C♯) | Corcheas con *swing* y batería *shuffle*; acompañamiento con los acordes de la forma |
| 19 | Bajo: Tónica, Quinta y Octava sobre I–V–vi–IV | Bajo 4 · Estándar | `C – G – Am – F`, un compás cada uno. Patrón de negras 1-5-8-5 | Negras; batería rock; acompañamiento con los acordes |
| 20 | Walking Bass sobre II–V–I en Do | Bajo 4 · Estándar | `Dm7 – G7 – Cmaj7`. Negras con notas del acorde; la última de cada compás es una aproximación cromática a la fundamental siguiente: `D F A A♭ · G B D D♭ · C E G B · C` | Negras con *swing*; batería *shuffle*; acompañamiento con los acordes |
| 21 | Rasgueo Pop: I–V–vi–IV en Sol | Guitarra 6 · Estándar | `G – D – Em – C` en digitación abierta, tomada del diccionario. Patrón de rasgueo por compás: ↓ · ↓↑ · ↑↓↑ (1, 2, 2y, 3y, 4, 4y), escrito como acordes con dirección de púa | Corcheas; batería balada |
| 22 | Galope en Drop D (Palm Mute) | Guitarra 6 · Drop D | `D5` (0-0-0 en las tres cuerdas graves) con galope (corchea + dos semicorcheas) y *palm mute*, cortado por `F5` (3-3-3) y `G5` (5-5-5) acentuados | Batería rock |
| 23 | Riff de 7 Cuerdas en Si Estándar | Guitarra 7 · Estándar | Semicorcheas con *palm mute* sobre la 7.ª al aire (Si), cortadas por `C5` y `D5` en la 7.ª y 6.ª cuerdas, acentuados | Batería rock |
| 24 | Arpegio de Do Mayor en las 5 Formas CAGED | Guitarra 6 · Estándar | Tríada de Do subiendo y bajando en cada forma, en el orden del mástil (Do → La → Sol → Mi → Re), un compás por forma, con cierre en Do | Tresillos; clic de hi-hat. Requiere el Spec 015 |
| 25 | Pentatónica Menor de La por Todo el Mástil | Guitarra 6 · Estándar | Patrón «Recorrido por el mástil» del [Spec 015 §2.5](./015-diapason-completo-y-posiciones.md): las 5 cajas en orden y de vuelta | Corcheas; batería rock; acompañamiento Am7 |
| 26 | Cadencia Andaluza con Frigio Dominante | Guitarra 6 · Estándar | `Am – G – F – E`: arpegio de cada acorde en un compás; en el último, el frigio dominante de Mi en posición abierta (E F G♯ A B C D E), con cierre en Mi | Semicorcheas; batería balada; acompañamiento con los acordes |

**Reglas musicales que verifican los tests en todos los ejercicios, nuevos y existentes:**

- cada nota pertenece al acorde, a la escala del compás o es una **aproximación cromática marcada** (solo en el 20);
- la apertura de la mano no pasa de 5 trastes por compás, salvo en los cambios de posición;
- los ejercicios melódicos empiezan y terminan en la tónica; los de progresión, en el acorde de tónica;
- el acompañamiento de cada compás coincide con el acorde de la forma.

### 2.3 Notación

1. **Escala cromática:**
   - subiendo, con sostenidos; bajando, con bemoles;
   - la tónica y las notas naturales no cambian;
   - aplica al ejercicio 01 y al gimnasio.
2. **Armadura de la menor melódica:** la de su tonalidad menor (Do menor melódica: 3♭, con La♮ y Si♮ como alteraciones accidentales). Los modos de la menor melódica (lidio dominante, alterada…) siguen la regla actual: la armadura que deja menos alteraciones.
3. **Clave de Sol con «8» abajo** (`clefOttava`) en pistas de guitarra. El bajo sigue en clave de Fa sin indicación, como es costumbre.
4. **Pista de acompañamiento en dos pentagramas** (clave de Sol arriba y de Fa abajo, como el piano): las notas por debajo del Do central van al de abajo.

### 2.4 Catálogo de ejemplo

En **Catálogos**, el botón **«Agregar catálogo de ejemplo»** genera en memoria, sin red, un catálogo «Ejemplos Endurend» con los ejercicios de fábrica, usando el mismo formato `CatalogManifestV1` que se exporta ([Spec 011](./011-catalogos-externos-json.md)). Sirve para conocer la función: activar o desactivar, filtrar por instrumento y descargar para usar sin conexión. Se puede borrar como cualquier catálogo.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/tabs/factory-examples.ts`:**
  - 10 constructores nuevos y cambios en el 12, 13 y 15;
  - los acordes de las progresiones se escriben con la armonización del [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md) y sus digitaciones salen de `voicings.ts`.
- **`src/core/tabs/scale-generator.ts`:**
  - beats con varias notas (rasgueos y *power chords*) con dirección de púa;
  - galope (corchea + 2 semicorcheas);
  - aproximaciones cromáticas;
  - opción «Repetir la nota del giro»;
  - ortografía de la cromática según el sentido.
- **`src/core/music/key-signature.ts`:** regla de la menor melódica (§2.3.2).
- **`src/core/tabs/alphatab-bridge.ts`:**
  - `clefOttava` en las pistas de guitarra;
  - la pista de acompañamiento se arma con dos pentagramas (`staves`) y reparte las notas por altura.
  - La exportación MusicXML y GP mantiene ambos pentagramas.
- **`CatalogsManager.tsx`:** botón del catálogo de ejemplo, con `catalog-export.ts` en memoria.
- **Tamaño:** se midió el módulo `factory-examples.ts` con el minificador de Vite 8 / Oxc (antes `12.439 B` minificado / `3.682 B` gzip para 16 ejercicios; después `26.396 B` minificado / `7.003 B` gzip para los 26 ejercicios: `+13.957 B` minificados / `+1,36 KB` y `+3.321 B` gzip / `+0,32 KB` por cada ejercicio nuevo), anotado en el [Spec 010](./010-generador-escalas-modos-arpegios.md).

---

## 4. Fuera de Alcance

- Canciones con copyright o transcripciones de temas reales.
- Ejercicios con audio grabado.
- Lecciones con texto explicativo paso a paso (solo título, subtítulo y etiquetas, como hoy).
- Ejercicios para teclado.

---

## 5. Criterios de Aceptación y Tests

- [x] `scale-generator.test.ts` / `factory-examples.test.ts`:
  - los 26 ejercicios generan compases válidos y se convierten a alphaTab;
  - las reglas musicales de §2.2 se cumplen en todos;
  - los IDs 01 a 16 no cambian;
  - el 15 no tiene cuerdas al aire ni saltos de más de una 6.ª entre arpegios;
  - el 20 tiene exactamente una aproximación cromática por compás.
- [x] `key-signature.test.ts`: Do menor melódica → −3; La lidio dominante sigue la regla actual.
- [x] Cromática: subiendo, el ejercicio 01 usa sostenidos; bajando, bemoles.
- [x] Puente: las pistas de guitarra tienen `clefOttava` de 8vb; la de acompañamiento tiene 2 pentagramas.
- [x] Catálogo de ejemplo: se agrega sin pedidos de red y pasa `validateCatalogManifest`.
- [x] Verificación visual en `412×915` y `1440×900` de los ejercicios 17, 21, 22, 24 y 26 en el reproductor (partitura y tablatura) y del catálogo de ejemplo en `CatalogsManager`.
- [x] Actualización de [Spec 010](./010-generador-escalas-modos-arpegios.md) (lista de ejercicios), `README.md` («16 ejercicios» → 26) y `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. La lista de ejercicios nuevos de §2.2, tal cual.
2. Armadura de la tonalidad menor para la menor melódica.
3. «Repetir la nota del giro» activado por defecto.
4. Pista de acompañamiento en dos pentagramas.
