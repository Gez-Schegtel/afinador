# Spec 043 — Dobles Alteraciones con Aviso y Alterada sobre la Raíz Escrita

- **ID:** `043`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-12`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/music/scales.ts` (`spellScaleStrict`, texto nuevo del aviso), `src/core/music/spelling.ts` (si hace falta un ayudante)
  - Interfaz: `src/components/chords/ImprovScalesList.tsx` («Escalas para improvisar»), `src/components/tabs/gym/ScaleGymPreview.tsx` (Gimnasio); reutiliza `src/components/InfoTip.tsx`
- **Depende de:** [Spec 033](./033-correcciones-de-teoria-identificador-y-escala-alterada.md) §2.2 (regla de la alterada, que esta spec retira), [Spec 040](./040-escalas-para-improvisar.md), [Spec 041](./041-ortografia-disminuidas-y-empate-de-tonalidades.md) (botón «i» y pendientes de §6)
- **Origen:** pendientes de la Spec 041 §6 registrados en `ROADMAP.md`. Decisiones del usuario del 12/12/2026:
  1. Blues menor de E♭: dejar `B𝄫` **con aviso** (opciones: `A`, `B𝄫` sin más, `B𝄫` con aviso).
  2. Alcance del aviso: **en todas las escalas** que se muestren con `𝄫` o `𝄪` (opciones: todas, solo las blues, solo la blues menor de E♭).
  3. Sobre `Bb7` en E♭ menor: **«B♭ alterada» con aviso**, respetando cómo se escribió el acorde (opciones: con aviso, sin aviso, dejar «A♯ alterada»).
  4. Mismo criterio en toda la app: **respetar el nombre elegido** («Sí, respetar la tónica»).

---

## 1. Problema / Motivación

1. **Dobles alteraciones sin explicación.** Escribir cada grado con su propia letra hace que algunas escalas, en algunas tónicas, lleven `𝄫` o `𝄪`. Ejemplos medidos sobre las `17` raíces del diccionario:
   - blues menor: D♭ (`A𝄫`), E♭ (`B𝄫`), G♭ (`B𝄫`, `D𝄫`), A♭ (`E𝄫`);
   - blues mayor: D♯ (`F𝄪`), G♭ (`B𝄫`), A♯ (`C𝄪`, `F𝄪`);
   - pentatónica mayor en D♯ y A♯, pentatónica menor en G♭, y otras ~30 escalas y arpegios del catálogo en alguna tónica poco usual.

   Es la escritura teórica correcta, pero quien toca guitarra o bajo no siempre sabe que `B𝄫` es un `A`. Las disminuidas ya no tienen este problema ([Spec 041](./041-ortografia-disminuidas-y-empate-de-tonalidades.md) §2.1).
2. **La alterada cambia de nombre.** La [Spec 033](./033-correcciones-de-teoria-identificador-y-escala-alterada.md) §2.2 hace que la alterada, si con su raíz sale con dobles, use la raíz enarmónica sin dobles (`D♭ → C♯`, `E♭ → D♯`, `G♭ → F♯`, `A♭ → G♯`, `B♭ → A♯`). Por eso, sobre `Bb7` en E♭ menor, «Escalas para improvisar» sugiere «A♯ alterada»: el nombre no coincide con el acorde que escribió quien toca.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Se respeta el nombre elegido

- Se retira la regla de la Spec 033 §2.2 solo para la alterada: la alterada se escribe como cualquier otra escala, sobre la raíz que llega. Sobre `Bb7` en E♭ menor: «B♭ alterada» = `B♭ C♭ D♭ E𝄫 F♭ G♭ A♭`.
- Se mantiene la regla general de **triples** alteraciones (si una raíz daría `𝄫𝄫`/`𝄪♯`, se usa la enarmónica): no la tocó ninguna decisión.
- **Dónde el nombre lo eligió quien toca** (acordes escritos en Tonalidad, Progresiones y el V de la tonalidad en «Escalas para improvisar»): se respeta tal cual.
- **Dónde se elige solo la tecla** (tónica `A♯ / B♭` del Gimnasio): la app sigue usando el nombre que escribe la escala con menos alteraciones, igual que hoy y para todas las escalas (por eso dice «B♭ mayor» y no «A♯ mayor»). En la alterada, ese nombre ya es `A♯`; esta spec no lo cambia.
- Las alturas que suenan no cambian en ningún caso.

### 2.2 Aviso «i» en toda escala con dobles alteraciones

Cuando una escala se muestra con alguna nota `𝄫` o `𝄪`, junto a su nombre aparece el botón «i» de la Spec 041 (`InfoTip`, mismo comportamiento: tocar, `Enter`/`Espacio`, `Esc`, tocar fuera, región `status`, `44 × 44 px` en celular, sin salirse de la pantalla). Lugares:

| Dónde | Cuándo |
| :--- | :--- |
| **Escalas para improvisar** (Tonalidad y Progresiones), título de cada escala sugerida, principal o alternativa | la escala escrita tiene `𝄫` o `𝄪` |
| **Gimnasio**, descripción de la escala | la escala escrita tiene `𝄫` o `𝄪` (p. ej. alterada en F: `B𝄫`) |

Texto (función pura, una o varias notas, en el orden de la escala):

- Una nota: «Esta escala lleva B𝄫, que suena como A. Se escribe así para que cada nota de la escala use su propia letra; en el instrumento se toca igual que A.»
- Varias: «Esta escala lleva B𝄫 (suena como A) y D𝄫 (suena como C). Se escriben así para que cada nota de la escala use su propia letra; en el instrumento se tocan igual.»

El nombre equivalente sigue la regla de la Spec 041 §2.1: tecla blanca → natural (`B𝄫 → A`, `F𝄪 → G`); tecla negra → bemol si era `𝄫` (`C𝄫 → B♭`) y sostenido si era `𝄪` (`E𝄪 → F♯`). Nombre accesible del botón: «Cómo se escribe la {nombre de la escala}».

Si una escala ya muestra la «i» del empate de tonalidades (Spec 041), los dos textos van en el mismo popup, uno tras otro; no se agrega un segundo botón.

### 2.3 Celular, escritorio y persistencia

Sin datos guardados nuevos. La única interfaz nueva son los botones «i» de §2.2, sin desplazamiento horizontal en `412×915`.

## 3. Impacto Técnico

- **`scales.ts`:** quitar de `spellScaleStrict` el bloque `scale.id === 'altered' && hasDoubleAccidental(direct)` (Spec 033 §2.2) y actualizar el comentario de `spellScale`. Exportar `hasDoubleAccidental` (o una variante pública) y sumar `doubleAccidentalNote(notes): string | null` con el texto de §2.2.
- **`spelling.ts`:** reutilizar `simplifyDoubleAccidental(note, preferFlats)` con `preferFlats = (nota con 𝄫)`.
- **Componentes:** `ImprovScalesList.tsx` y `ScaleGymPreview.tsx` muestran `InfoTip` con `doubleAccidentalNote(...)` cuando no es `null`; si ya hay `InfoTip` del empate, se unen los textos.
- **Efectos a revisar al quitar la regla:** todo `spellScale` con raíz explícita de la alterada (`improv-scales.ts`, `harmony.ts` en escalas relativas y del modo padre, `progressions.ts`, `key-finder.ts`). Las tónicas que elige la app por menor cantidad de alteraciones (Gimnasio, plantillas de Progresiones) no cambian, porque la raíz sin dobles sigue ganando.
- `src/core/music` sigue 100% puro. Sin dependencias nuevas.

## 4. Fuera de Alcance

- Cambiar la escritura de cualquier escala (se mantiene la ortografía teórica; solo se agrega el aviso).
- Acordes con dobles alteraciones en el Diccionario (ya ofrece la raíz enarmónica).
- Dejar elegir `A♯` o `B♭` por separado en el Gimnasio.

## 5. Criterios de Aceptación y Tests

- [x] `scales.test.ts`: la alterada sobre `B♭`, `D♭`, `E♭`, `G♭` y `A♭` se escribe con esa raíz (`B♭ C♭ D♭ E𝄫 F♭ G♭ A♭`); las alturas no cambian; la regla de triples alteraciones sigue igual (barrido del catálogo: ninguna escala con `𝄫𝄫`/`𝄪♯`). Actualizar los tests de la Spec 033 §2.2 que fijaban `C♯`, `D♯`, `F♯`, `G♯` y `A♯`.
- [x] `doubleAccidentalNote`: `null` sin dobles; una nota (blues menor de E♭); varias (blues menor de G♭); tecla negra (`C𝄫 → B♭`) y doble sostenido (`F𝄪 → G`).
- [x] `improv-scales.test.ts`: `Ebm Abm Bb7` sugiere «B♭ alterada» sobre `Bb7`.
- [x] Barrido: en las `17` raíces, el aviso aparece si y solo si la escala escrita tiene `𝄫` o `𝄪`.
- [x] Tests de componente: la «i» aparece en «Escalas para improvisar» para la blues de E♭ menor y para «B♭ alterada», con el texto de §2.2; en el Gimnasio, para la alterada en F; no aparece en escalas sin dobles. Unión con el texto del empate cuando corresponden los dos.
- [x] E2E ([Spec 028](./028-pruebas-de-extremo-a-extremo.md)): popup abierto con `axe`, dentro de la pantalla y sin desplazamiento horizontal en `412×915` y `1440×900`.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] Spec 033 §2.2 y Spec 041 §6 con la nota de esta enmienda; `README.md` si describe la regla de la alterada; `ROADMAP.md` (cerrar el pendiente) e índice de specs.

## 6. Notas de Implementación (12/12/2026)

- **Ortografía:** se comparó `spellScale` en todo el catálogo y las `17` raíces antes y después: solo cambiaron las alteradas de `D♭`, `E♭`, `G♭`, `A♭` y `B♭`, con las mismas alturas. Ningún otro test cambió (Tonalidad, Progresiones, armonía y Gimnasio siguen igual).
- **Nombre accesible del botón:** en «Escalas para improvisar» es «Cómo se escribe {nombre}» («Cómo se escribe E♭ blues menor») y en el Gimnasio «Cómo se escribe la {nombre}», igual que el «i» de las disminuidas de la Spec 041 en cada lugar.
- **Unión con el empate (§2.2):** no hizo falta. El «i» del empate va en el título de la tonalidad y el de la escritura en el título de cada escala; las disminuidas ya no tienen dobles, así que nunca coinciden los dos textos en una misma escala.
- **Arreglo de accesibilidad encontrado por la prueba con `axe`:** los acordes de cada grado del Gimnasio («Acordes de la escala», escalas de 7 notas) eran botones con `role="listitem"` y `aria-pressed`, combinación no permitida (`aria-allowed-attr`). Ahora son botones de un grupo con nombre (`role="group"`, «Acordes de cada grado»), sin cambio visual.
- **Tests:** `scales.test.ts` (alterada sobre la raíz recibida y `doubleAccidentalNote`, con barrido del catálogo), `improv-scales.test.ts`, `KeyFinderPanel.test.tsx`, `ScaleGym.test.tsx` y `e2e/ortografia.spec.ts` (popups con `axe`, dentro de la pantalla y sin desplazamiento horizontal).
