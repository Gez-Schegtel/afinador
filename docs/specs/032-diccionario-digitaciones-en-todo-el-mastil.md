# Spec 032 — Diccionario de Acordes: Digitaciones Repartidas por Todo el Mástil

- **ID:** `032`
- **Estado:** `Aprobado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-03`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/music/voicings.ts` (`generateVoicings`)
  - Interfaz: `src/components/chords/ChordDictionary.tsx` (sin cambios de diseño; está en `599/600` líneas)
- **Depende de:** [Spec 003](./003-acordes.md) (diccionario) y [Spec 018](./018-acordes-mastil-horizontal-inversiones-y-orden.md) (orden idiomático y zonas)
- **Origen:** [Auditoría del 03/12/2026](../../AUDITORIA.md), hallazgo **T8** (prioridad Media).

---

## 1. Problema / Motivación

Con la zona **«Todas»**, que es la opción por defecto, el diccionario muestra como mucho `12` digitaciones. El problema está en cómo se eligen ([`voicings.ts`](../../src/core/music/voicings.ts), al final de `generateVoicings`):

1. agrupa las digitaciones por posición (traste más bajo);
2. recorre las posiciones **de menor a mayor**, tomando las 2 mejores de cada una;
3. corta en 12.

Como en los primeros trastes hay muchas formas parciales de 4–5 cuerdas, el cupo se llena antes de llegar a la mitad del mástil.

**Medido por la auditoría** en guitarra de 6 cuerdas con afinación estándar:

- con «Todas» no aparecen las cejillas básicas de posición media, como `8-10-10-9-8-8` en `C` mayor ni `10-12-12-11-10-10` en `D` mayor;
- `generateAllVoicings()` sí las encuentra;
- solo se ven filtrando a mano por zona.

Para quien aprende, «Todas» termina mostrando variantes raras de los primeros trastes en lugar de las formas movibles más usadas.

## 2. Propuesta Funcional y UX (Móvil y PC)

Cuando la zona es **«Todas»**, las `12` digitaciones se reparten por el mástil:

1. **Las formas abiertas reales van primero** (zona «Abiertas»), igual que hoy ([Spec 018](./018-acordes-mastil-horizontal-inversiones-y-orden.md) §2.4).
2. **Cada zona con digitaciones aporta al menos su mejor forma.** Las zonas son «Trastes 1–5», «5–9», «9–12» y «12 y más».
3. **Dentro de cada zona se priorizan las formas completas:**
   - 5–6 cuerdas, con la fundamental (o el bajo elegido) en la cuerda más grave que suena;
   - las formas movibles con nombre (`forma de Mi`, `forma de La`, `forma de Re`…) antes que las parciales.
4. **El cupo restante** se completa por puntaje (`score`), alternando entre zonas para que ninguna acapare el resto.
5. **El orden de presentación** sigue siendo abiertas primero y después de traste más bajo a más alto, para que la lista se lea de izquierda a derecha por el mástil.

Las zonas filtradas («Abiertas», «Trastes 1–5»…) no cambian.

### 2.1 «Mostrar más digitaciones»

Las `12` del reparto se siguen mostrando primero. Si existen más:

- **Botón:** debajo de la lista aparece **«Mostrar más digitaciones»**. Cada toque agrega las 12 siguientes, hasta agotar las que encuentra `generateAllVoicings`, y el botón desaparece cuando no quedan más.
- **Orden de las agregadas:** por zona y puntaje, sin repetir las ya mostradas.
- **Contador:** pasa a «DIGITACIONES (12 de 37)».
- **Valores por defecto:** al cambiar de acorde, de bajo o de zona, se vuelve a las primeras 12.
- **Accesibilidad:** el foco pasa a la primera digitación agregada, y en celular el botón mide al menos `44 × 44 px`.
- Vale también para las zonas filtradas.

## 3. Impacto Técnico

- **Solo cambia la selección final de `generateVoicings`.** La búsqueda (`dfs`), el puntaje y `generateAllVoicings` quedan igual. Se puede extraer a una función pura `selectVoicingsAcrossNeck(found, { maxResults, perPosition })`.
- **Costo de cálculo:** sin cambios relevantes, porque el número de candidatas es el mismo. Se verifica con `VITE_BENCH=1` (`voicings.perf.test.ts`; hoy el peor caso es `4.73 ms`, `Cm11`).
- **`ChordDictionary.tsx` está en `599/600` líneas:** el botón de §2.1 y su estado van en un subcomponente o *hook* nuevo (por ejemplo, `useVoicingPages`), sacando además del componente lo necesario para que no supere 600 líneas.
- **Cálculo:** las digitaciones de «Mostrar más» salen de `generateAllVoicings`, que ya se calcula una vez por acorde.
- **Reglas de §2:** `src/core/music` sigue puro.

## 4. Fuera de Alcance

- Cambiar el puntaje de tocabilidad o el orden dentro de una zona filtrada.
- El identificador de acordes y el gimnasio de escalas.

## 5. Criterios de Aceptación y Tests

- [ ] Regresión de §1 en `voicings.test.ts`, con zona «Todas» en guitarra estándar:
  - `C` mayor incluye `x-3-5-5-5-3` y `8-10-10-9-8-8`;
  - `D` mayor incluye `x-5-7-7-7-5` y `10-12-12-11-10-10`;
  - las formas abiertas siguen primero.
- [ ] Barrido de los `45` tipos × `17` raíces en guitarra estándar: si `generateAllVoicings` tiene alguna forma en una zona, «Todas» incluye al menos una de esa zona, salvo que haya más zonas con formas que lugares en el cupo. Se repite en bajo de 4 cuerdas y en guitarra de 7.
- [ ] Ninguna digitación repetida, máximo `12`, orden de presentación según §2.5.
- [ ] Los tests existentes de orden idiomático del [Spec 018](./018-acordes-mastil-horizontal-inversiones-y-orden.md) siguen pasando. Si alguno cambia, se explica cuál y por qué.
- [ ] `VITE_BENCH=1`: el peor caso medido se anota en §3.
- [ ] Recorrido E2E en **Acordes → Diccionario**: `C` mayor con «Todas» muestra una forma en la zona media; «Mostrar más digitaciones» agrega más sin repetir, el contador se actualiza y al cambiar de acorde vuelve a 12.
- [ ] Actualización de `README.md` (si menciona la selección), `ROADMAP.md`, `AUDITORIA.md` (T8 resuelto) y estado de este spec a `Implementado`.
