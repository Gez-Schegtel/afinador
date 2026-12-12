# Spec 041 — Ortografía: Escalas Disminuidas sin Dobles Alteraciones y Empate de Tonalidades Enarmónicas

- **ID:** `041`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-09`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/music/scales.ts` (`spellScale`, descripción de las disminuidas), `src/core/music/spelling.ts` y `src/core/music/key-finder.ts` (`simplestKeyTonic`, `findKeys`)
  - Interfaz: botón «i» con popup (`src/components/InfoTip.tsx`, nuevo) en `KeyFinderPanel.tsx`, `ImprovScalesList.tsx`, `ScaleGymPreview.tsx` y `ProgressionBuilder.tsx`
  - Núcleo de Progresiones: `src/core/music/progressions.ts` (`modalTemplate`)
  - Títulos de los ejercicios de fábrica (`src/core/tabs/factory-examples.ts`), arreglo directo sin spec pedido el mismo día
  - Lo que usa esas funciones: Gimnasio de Escalas, «Escalas para improvisar» ([Spec 040](./040-escalas-para-improvisar.md)), «Tonalidad» ([Spec 035](./035-tonalidad-a-partir-de-acordes.md)) y «Progresiones» ([Spec 036](./036-progresiones-para-acompanar.md))
- **Depende de:** [Spec 010](./010-generador-escalas-modos-arpegios.md), [Spec 033](./033-correcciones-de-teoria-identificador-y-escala-alterada.md) (regla de la alterada), [Spec 035](./035-tonalidad-a-partir-de-acordes.md) §6 (desempate), [Spec 039](./039-nombres-de-notas-en-ingles.md)
- **Origen:** pendiente detectado en la Spec 040 §6 y registrado en `ROADMAP.md`. Decisiones del usuario del 09/12/2026: «Sin 𝄪 ni 𝄫» en las disminuidas; en el empate, lo más correcto en teoría, con un mensaje que explique la situación («para estandarizar podemos dejar un mensaje… explicando la situación»), en forma de popup en cada caso donde corresponda («Podría ser un popup para esos casos en específico… controlá con sumo cuidado todos los casos»).

---

## 1. Problema / Motivación

1. **Disminuidas con dobles alteraciones.** Las dos escalas disminuidas tienen 8 notas para 7 letras. Escritas con la fórmula estricta (`1 2 ♭3 4 ♭5 ♭6 6 7` y `1 ♭2 ♯2 3 ♯4 5 6 ♭7`), en varias tónicas aparecen notas como `F𝄪`, que en la guitarra cuesta leer:
   - Semitono–tono en E: `E F F𝄪 G♯ A♯ B C♯ D` (el `F𝄪` es un G).
   - Tono–semitono en G♯ (sugerida sobre el `G♯°7` de A menor): `G♯ A♯ B C♯ D E E♯ F𝄪`.
   - Tono–semitono en G♭: `G♭ A♭ B𝄫 C♭ D𝄫 E𝄫 E♭ F`.
   - Semitono–tono en D♯: `D♯ E E𝄪 F𝄪 G𝄪 A♯ B♯ C♯`.
2. **Empate D♯/E♭ menor.** D♯ menor y E♭ menor llevan 6 alteraciones cada una (lo mismo F♯ y G♭ mayor). Hoy el empate lo gana el sostenido, así que `Ebm Abm Bb7` da «D♯ menor», y las escalas sugeridas salen con sostenidos (`C𝄪` en la armónica), aunque el usuario escribió todo con bemoles.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Escalas disminuidas (tono–semitono y semitono–tono)

- Se escriben primero con la fórmula de siempre. Si alguna nota sale con `𝄪` o `𝄫`, **esa nota** pasa a su nombre más simple:
  - **tecla blanca:** la natural (`F𝄪 → G`, `B𝄫 → A`, `D𝄫 → C`, `E𝄫 → D`);
  - **tecla negra:** con la misma alteración que la tónica, o con sostenido si la tónica es natural (`E𝄪 → F♯` en D♯).
- Las notas con una sola alteración se mantienen como hoy, aunque sean `E♯`, `B♯`, `C♭` o `F♭`.
- Cuando la fórmula no da dobles, la escala queda igual que hoy (`C D♭ D♯ E F♯ G A B♭` en semitono–tono sobre C).
- Ejemplos resultantes:
  - semitono–tono en E: `E F G G♯ A♯ B C♯ D`;
  - tono–semitono en G♯: `G♯ A♯ B C♯ D E E♯ G`;
  - tono–semitono en G♭: `G♭ A♭ A C♭ C D E♭ F`.
- El cambio se ve en todos los lugares donde aparecen estas escalas: Gimnasio (nombres de notas en el diapasón y en la partitura generada) y «Escalas para improvisar». Las alturas que suenan no cambian.

### 2.2 Empate de tonalidades: según cómo están escritos los acordes

En teoría, D♯ menor y E♭ menor (6 sostenidos o 6 bemoles), y F♯ mayor y G♭ mayor, son igual de válidas: lo que decide es la ortografía de la música.

- **Tonalidad:** en el empate gana el nombre en cuya escala aparecen escritos tal cual más raíces y bajos de los acordes (`Ebm Abm Bb7` → «E♭ menor»; `D#m G#m A#7` → «D♯ menor»; `B E` → «F♯ mayor», porque F♯ mayor tiene B y G♭ mayor lo escribiría C♭). Si eso no decide, gana el bemol. Contar solo sostenidos y bemoles no alcanzaba: `B E` no tiene alteraciones y aun así pide F♯ mayor.
- La relativa sale de la misma escala (E♭ menor → G♭ mayor; D♯ menor → F♯ mayor). Las funciones de los acordes y las escalas para improvisar siguen el nombre elegido (en E♭ menor, la armónica sale en bemoles, sin `C𝄪`).
- **Progresiones (tónica, plantillas y transposición):** no hay acordes escritos para comparar, así que en el empate gana el bemol: «G♭ mayor», «E♭ menor».
- **Plantilla «Modo del Gimnasio» (Progresiones):** la raíz se elige solo entre las del diccionario (antes podía dar `E♯ locrio`, `C♭ lidio` o `E♯7`) y en el empate gana el bemol (`A♭ dórico` y no `G♯ dórico`).
- Los nombres que el usuario elige explícitamente (raíz del diccionario, tónica del Gimnasio) no cambian.

#### Popup «i» en cada caso donde corresponde

Un botón «i» junto al nombre abre una explicación corta. Se abre al tocarlo o con `Enter`/`Espacio`, y se cierra con `Esc` (el foco queda en el botón) o al tocar fuera. El lector de pantalla lo lee al abrirse (región `status`). El área táctil es de `44 × 44 px` en celular, y el popup se corre para no salirse de la pantalla. Aparece en estos casos:

| Dónde | Cuándo | Texto |
| :--- | :--- | :--- |
| **Tonalidad**, título de cada candidata | tonalidad empatada (F♯/G♭ mayor, D♯/E♭ menor) | «E♭ menor también se escribe D♯ menor: es la misma tonalidad con 6 bemoles en vez de 6 sostenidos, y suena igual. Se usa E♭ menor porque coincide con cómo escribiste los acordes.» (o «…no definen la escritura, así que se usa la de bemoles.») |
| **Tonalidad**, título de «Escalas para improvisar en …» | la tonalidad elegida está empatada | el mismo |
| **Progresiones**, línea «Tonalidad: G♭ mayor» bajo los selectores | la tónica elegida está empatada | «…Cuando no hay acordes escritos que la definan, la app usa la escritura con bemoles.» |
| **Progresiones**, «Suena en …» al transponer | la tonalidad que suena está empatada | el mismo |
| **Progresiones**, junto a «Plantilla» con «Modo del Gimnasio» elegido | el modo está empatado (`A♭ dórico` ↔ `G♯ dórico`) | «A♭ Dórico también se escribe G♯ Dórico: es la misma escala…» |
| **Gimnasio**, descripción de la escala | escala disminuida (tono–semitono o semitono–tono) | §2.2.1 |
| **Escalas para improvisar**, título de cada escala sugerida, principal o alternativa | escala disminuida | §2.2.1 |

No lleva popup el Diccionario de acordes ni la tónica que el usuario elige en el Gimnasio: ahí el nombre lo elige el usuario entre los dos.

### 2.2.1 Mensaje en las escalas disminuidas

«Esta escala tiene 8 notas y solo hay 7 letras, así que una letra se repite. Para que se lea fácil se evitan los dobles sostenidos y bemoles: por ejemplo, se escribe G en vez de F𝄪. Los grados (♯2, ♭5…) no cambian; solo el nombre de la nota.»

### 2.3 Celular, escritorio y persistencia

Sin cambios de datos guardados. La única interfaz nueva son los botones «i» de §2.2, sin desplazamiento horizontal en `412×915`.

## 3. Impacto Técnico

- **`spellScale` (`scales.ts`):** para `diminished-wh` y `diminished-hw`, después de la escritura por intervalos se reemplaza cada nota con doble alteración según §2.1. Se suma una función pura `simplifyDoubleAccidental(note, preferFlats)` en `spelling.ts`, con su test.
- **`key-finder.ts`:** `simplestKeyTonic(pc, mode)` elige bemoles en el empate. `findKeys` elige la escritura por coincidencia de nombres (§2.2), y cada `KeyCandidate` suma `enharmonic: { alternative, alternativeName, basis } | null`. Textos puros: `enharmonicSpellingNote`, `keyEnharmonicNote` y `appKeyEnharmonicNote`.
- **`scales.ts`:** `enharmonicScaleAlternative(root, scale)` detecta el empate de cualquier escala; `DIMINISHED_SCALE_IDS` y `DIMINISHED_SPELLING_NOTE`.
- **`progressions.ts`:** `simplestScaleRoot` busca solo entre `DICTIONARY_ROOTS`, con bemol en el empate; `modalTemplateEnharmonicNote` da el texto del popup.
- `src/core/music` sigue 100% puro. Sin dependencias nuevas.

## 4. Fuera de Alcance

- Los **acordes** con dobles alteraciones del diccionario (`C°7 = C E♭ G♭ B𝄫`, `D♯ = D♯ F𝄪 A♯`): son la ortografía teórica correcta y el diccionario ya ofrece la raíz enarmónica (`E♭`).
- Otras escalas del catálogo. Si se detectan dobles alteraciones en otras escalas, se anotan como pendiente.
- Cambiar la regla de la escala alterada de la Spec 033.

## 5. Criterios de Aceptación y Tests

- [x] `spelling.test.ts`: `simplifyDoubleAccidental` en teclas blancas y negras, con y sin preferencia por bemoles.
- [x] `scales.test.ts`: ninguna de las dos disminuidas tiene `𝄪` ni `𝄫` en las 17 tónicas del diccionario; los ejemplos de §2.1; las alturas (clases de altura) no cambian.
- [x] `key-finder.test.ts`: `Ebm Abm Bb7` da «E♭ menor» y `D#m G#m A#7` da «D♯ menor», ambas con el nombre alternativo; sin alteraciones que decidan gana el bemol; las escalas para improvisar de `Ebm Abm Bb7` salen en bemoles.
- [x] Test de componente: el mensaje de §2.2 aparece solo en tonalidades empatadas; E2E `axe` de Tonalidad con una tonalidad empatada.
- [x] Tests de Progresiones al día con la tónica G♭ en el empate.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] Spec 035 §6 y Spec 040 §6 con la nota de la enmienda; `README.md` si menciona el desempate; `ROADMAP.md` (cerrar el pendiente) e índice de specs.

## 6. Notas de Implementación (09/12/2026)

- **Tests:** `src/core/music/enharmonic-spelling.test.ts` (núcleo; reemplaza las entradas de `spelling`/`scales`/`key-finder` de §5), `KeyFinderPanel.test.tsx`, `ProgressionsPanel.test.tsx` y `e2e/ortografia.spec.ts` (popup abierto en Tonalidad, Gimnasio y Progresiones, con `axe`, sin desplazamiento horizontal y con el popup dentro de la pantalla en los tres navegadores). Ningún test anterior fijaba el sostenido en el empate.
- **Por qué coincidencia de nombres y no conteo de alteraciones:** con `B E` (sin alteraciones) el conteo daba G♭ mayor, que escribiría la B como C♭. Comparar los nombres escritos con la escala respeta la escritura en todos los casos probados.
- **Plantilla del Gimnasio en Progresiones:** antes podía devolver raíces fuera del diccionario (`E♯ locrio`, `C♭ lidio`, `E♯7`). Además, el selector «Tónica» ahora muestra el nombre guardado (si la plantilla dejó `A♭`, el selector dice `A♭` y no `G♯`).
- **Pendientes detectados (fuera de alcance, §4):**
  - Otras escalas con dobles alteraciones en tónicas poco usuales (`D♯ mayor` con `F𝄪` y `C𝄪`, la alterada en `F`, la ultralocria y el arpegio `°7` con `𝄫7`): es la escritura teórica correcta y el usuario elige esa tónica.
  - La blues menor de E♭ escribe la ♭5 como `B𝄫`.
  - Sobre `Bb7` en E♭ menor, «Escalas para improvisar» sugiere «A♯ alterada» por la regla de la Spec 033 (cambiar de raíz si la alterada sale con dobles).
  - **Resueltos el 12/12/2026 por la [Spec 043](./043-dobles-alteraciones-con-aviso.md):** se mantiene `B𝄫` con un aviso «i» en toda escala con dobles alteraciones, y sobre `Bb7` se sugiere «B♭ alterada».
