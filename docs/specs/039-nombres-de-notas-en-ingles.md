# Spec 039 — Nombres de Notas Uniformes en Cifrado Inglés (C D E F G A B)

- **ID:** `039`
- **Estado:** `En progreso` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/music/spelling.ts` (`LATIN_LETTER_NAMES`, `latinPitchName`), `chords.ts` (`chordNameEs`, `chordNameWithBassEs`), `harmony.ts` (relativas y modos), `notes.ts` (`latinName`), `a11y-descriptions.ts`, `custom-tunings.ts`, `tunings.ts` (descripciones), `src/core/tabs/fingering/caged.ts` (nombres de formas), `src/core/music/voicings.ts` (`movableShapeName`), `src/core/tabs/factory-examples.ts` (subtítulos)
  - Interfaz: `TunerGauge.tsx`, `TargetNoteControl.tsx`, `chords/ChordDictionary.tsx`, `chords/ChordIdentifier.tsx`, `chords/Fretboard.tsx`, `tabs/ScaleNeckMap.tsx`, `tabs/ScaleNeckRootTargets.tsx`, `tabs/gym/ScaleHarmonyPanel.tsx`
- **Depende de:** [Spec 002](./002-afinaciones.md), [Spec 003](./003-acordes.md), [Spec 005](./005-identificador-de-acordes.md), [Spec 010](./010-generador-escalas-modos-arpegios.md), [Spec 015](./015-diapason-completo-y-posiciones.md), [Spec 016](./016-armonia-de-escalas-y-acordes-ampliados.md), [Spec 024](./024-accesibilidad.md) (lector de pantalla), [Spec 029](./029-escalas-empezar-desde-una-tonica.md)
- **Origen:** pedido del usuario del 07/12/2026.

> **Pedido original:** «Fijate que en la parte de tablaturas -> escalas el nombre de las notas está en español. Me parece que lo mejor es estandarizar todos los nombres en inglés para que sea uniforme la nomenclatura. Hacé la spec.»

---

## 1. Problema / Motivación

La app mezcla dos nomenclaturas para la misma nota. En la misma pantalla del Gimnasio de Escalas (captura del usuario del 07/12/2026, mástil de La menor):

- las cuerdas del mástil, la afinación («E2 A2 D3 G3 B3 E4») y el selector de tonalidad están en cifrado inglés;
- las posiciones CAGED dicen «1 · Mim», «4 · Lam», «8 · Dom» y el nombre de la posición «… forma de Lam»;
- con la etiqueta «Nota», el diapasón muestra «Do», «Mi♭»…

**Inventario del 07/12/2026** (`grep` de `latinPitchName` / `LATIN_LETTER_NAMES` y de textos fijos):

| Dónde se ve | Ejemplo hoy | Origen |
| :--- | :--- | :--- |
| Gimnasio: etiqueta «Nota» del diapasón | `Mi♭` | `ScaleNeckMap.tsx` |
| Gimnasio: posiciones CAGED y nombre de la posición | `4 · Lam`, `forma de Lam` | `caged.ts`, `fretboard-map.ts` |
| Gimnasio: tónicas tocables (lector de pantalla) | «Tónica Do, …» | `ScaleNeckRootTargets.tsx` |
| Gimnasio: panel de armonía y relativas | `Do (I)`, «Re dórico = 2.º modo de Do mayor» | `ScaleHarmonyPanel.tsx`, `harmony.ts` |
| Diccionario: raíz y bajo | `C · Do`, `/E · Mi` | `ChordDictionary.tsx` |
| Diccionario e identificador: nombre del acorde | «La menor séptima, con bajo en Do (1ª inversión)» | `chords.ts` |
| Diccionario: digitaciones | «forma de Mi», «forma de La» | `voicings.ts` |
| Identificador: mástil (cuerdas al aire y notas) | «Cuerda 6: al aire (Mi)» | `Fretboard.tsx`, `ChordIdentifier.tsx` |
| Afinador: nota detectada y objetivo | píldora `Mi` junto a `E2`; «OBJETIVO: E2 (Mi)» | `TunerGauge.tsx`, `notes.ts`, `TargetNoteControl.tsx` |
| Afinaciones propias | «Mi2 · 82.41 Hz» | `custom-tunings.ts` |
| Descripciones del catálogo de afinaciones | «Re mayor al aire» (Open D) | `tunings.ts` |
| Ejercicios de fábrica | «La menor / La mayor · 5 y 3 cuerdas» | `factory-examples.ts` |
| Lector de pantalla del afinador y los diagramas | «Mi, afinado» | `a11y-descriptions.ts` |

El cifrado inglés ya es el principal en tablaturas, cifrados de acordes, afinaciones y exportaciones (MusicXML, ChordPro); lo que hay que cambiar son los textos que todavía usan Do–Re–Mi.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Regla

**Toda nota se nombra con las letras `C D E F G A B`**, con `♯`, `♭`, `𝄪`, `𝄫` y, cuando importa la altura, la octava (`E2`). Lo que **no** cambia:

- **El resto de la interfaz sigue en español:** modos, formas y grados se escriben en español detrás de la letra: «forma de Mi» pasa a **«forma de E»**; «Re dórico» pasa a **«D dórico»**.
- **Acordes: solo el cifrado a la vista, con el nombre completo en una leyenda** (decisión del usuario del 07/12/2026, §2.1.1).
- **Formas CAGED en cifrado:** `Mim` → `Em`, `Lam` → `Am`, `Dom` → `Cm`, `Solm` → `Gm`, `Rem` → `Dm` (y `Mi` → `E`, etc. en mayor). Coincide con el nombre «CAGED», que ya está en inglés.
- **Datos del usuario:** títulos de partituras, catálogos y afinaciones propias que el usuario escribió no se tocan.

### 2.1.1 Nombre completo de los acordes en una leyenda

Donde hoy se lee el nombre largo («La menor séptima, con bajo en Do (1ª inversión)»: Diccionario, «Identificar», panel «Acordes de la escala» y relativas del Gimnasio), queda **solo el cifrado** con la inversión si corresponde: **«Am7/C (1ª inversión)»**. El nombre completo, ahora con letras inglesas («A menor séptima, con bajo en C (1ª inversión)»), aparece en una **leyenda** (ventanita flotante):

- **Escritorio:** al posar el puntero sobre el cifrado y al enfocarlo con el teclado (`Tab`). Se cierra al sacar el puntero o el foco, o con `Esc`. Se puede pasar el puntero a la leyenda sin que desaparezca (WCAG 2.2, criterio 1.4.13).
- **Celular (sin puntero):** tocar el cifrado abre la leyenda; tocar fuera o volver a tocar el cifrado la cierra. El área táctil mide al menos `44 × 44 px`.
- **Lector de pantalla:** el cifrado queda asociado a su nombre completo con `aria-describedby`, en forma hablada (§2.3). Así se anuncia sin abrir la leyenda.
- **Un solo componente reutilizable** (`ChordNameTooltip`), no el atributo `title` del navegador: `title` no aparece con el teclado ni en pantallas táctiles.
- **Movimiento reducido:** la leyenda aparece sin animación.

### 2.2 Afinador

- La píldora con el nombre latino junto a la nota grande (`E2` + `Mi`) **se quita**; queda solo `E2`.
- «OBJETIVO: E2 (Mi)» pasa a «OBJETIVO: E2».
- El selector de nota objetivo («C · Do») muestra solo «C».

### 2.3 Lector de pantalla

Los lectores de pantalla en español leen mal los símbolos sueltos («C♯» se oye como «ce» o «ce numeral», según el motor). Las descripciones accesibles (`aria-label`, regiones `aria-live` y `a11y-descriptions.ts`) usan una forma hablada: **«C sostenido»**, **«B bemol»**, **«F doble sostenido»**, **«E 2»**. El texto visible sigue con los símbolos. Que se pronuncie bien se verifica con TalkBack y NVDA/Orca (prueba manual).

### 2.4 Celular y escritorio

Sin cambios de diseño. Los textos nuevos son iguales o más cortos que los de hoy (`Lam` → `Am`, `La menor` → `A menor`); se vuelve a comprobar que el nombre de la posición del Gimnasio no se corte en `412 px`.

### 2.5 Persistencia

No se guarda nada nuevo. Las claves y los valores guardados ya usan letras inglesas (`root: "A"`), así que no hace falta migración. Si quedara algún valor guardado con nombre latino, se lee igual.

## 3. Impacto Técnico

- **`spelling.ts`:** `latinPitchName` y `LATIN_LETTER_NAMES` dejan de usarse en la interfaz. Se agrega `spokenPitchName(pitch, octave?)` (puro) para §2.3. `LATIN_LETTER_NAMES` se elimina si no queda ningún uso (lo decide el `grep` final); si algún import/export lo necesita (p. ej. leer notas latinas de archivos importados), se conserva solo ahí.
- **`chords.ts`:** `chordNameEs` y `chordNameWithBassEs` usan `formatPitchName` para la raíz y el bajo; pasan a alimentar la leyenda de §2.1.1.
- **`src/components/ChordNameTooltip.tsx` (nuevo):** cifrado visible más leyenda con el nombre completo (puntero, foco y toque), con test de componente y estilos en `index.css` para celular y escritorio.
- **`notes.ts`:** el campo `latinName` se elimina junto con la píldora de `TunerGauge.tsx`, o se deja de mostrar; se elige lo que deje menos código muerto.
- **`caged.ts` y `voicings.ts`:** nombres de forma en cifrado (`Em`, `forma de E`).
- **Techos de líneas:** `factory-examples.ts` (`1144`) y `ScaleNeckMap.tsx` (`766`) están en `LEGACY_FILE_LINE_CAPS` con margen `0`: los cambios ahí son reemplazos de texto dentro de la misma línea, sin sumar líneas.
- **Tests:** muchos tests fijan los textos actuales (`'forma de Mi'`, `'La menor, con bajo en Do (1ª inversión)'`, `'Tónica Do'`, e2e del Gimnasio y del afinador). Se actualizan con los textos nuevos; no se borran.
- **Documentación:** `README.md` y las specs que citan textos visibles (p. ej. Spec 029 «forma de Lam», Spec 005 «La menor séptima…») suman una nota que remite a esta spec; los ejemplos históricos no se reescriben.
- **Red y dependencias:** ninguna.
- **Alternativa descartada:** un ajuste «Nombres de notas: C D E / Do Re Mi». Duplica cada texto y cada test y es lo contrario de uniformar; queda como idea si algún usuario lo pide (§4).

## 4. Fuera de Alcance

- Traducir la interfaz al inglés (solo cambian los nombres de notas).
- Un ajuste para volver a Do–Re–Mi.
- Notación alemana (`H`) u otras.
- Cambiar títulos o textos de catálogos externos y partituras del usuario.

## 5. Criterios de Aceptación y Tests

- [x] **Leyenda de acordes (§2.1.1):** test de componente: se abre con puntero, foco y toque; se cierra con `Esc`, al salir y al tocar fuera; `aria-describedby` con el nombre completo hablado. E2E: en el Diccionario se ve `Am7/C` y, al pasar el puntero (escritorio) o tocar (`412×915`), aparece «A menor séptima, con bajo en C (1ª inversión)».
- [x] **Regresión del pedido:** test de componente del Gimnasio que falla hoy: en La menor, las posiciones CAGED se llaman `Em`, `Am`…, el nombre de la posición dice «forma de Am» y la etiqueta «Nota» muestra `E♭`/`C`, nunca `Do`, `Re`, `Mi`, `Fa`, `Sol`, `La` ni `Si` como nota.
- [x] Test que recorre las salidas de texto del núcleo (`chordNameEs`, `chordNameWithBassEs`, relativas de `harmony.ts`, `movableShapeName`, nombres CAGED, descripciones de `tunings.ts`, `custom-tunings.ts`) para las 17 raíces y verifica que no aparece ningún nombre latino de nota.
- [x] `spokenPitchName`: `C♯` → «C sostenido», `B♭` → «B bemol», `F𝄪` → «F doble sostenido», con y sin octava.
- [x] E2E: en `#/tablaturas/escalas`, `#/acordes/diccionario`, `#/acordes/identificar` y `#/afinador`, el texto visible no contiene nombres latinos de notas (lista de palabras completas, para no confundir «La» artículo ni «Si» condicional: se buscan en los elementos de notas, no en toda la página), en `412×915` y `1440×900`.
- [x] Verificación visual en `412×915` y `1440×900`, en especial el selector de posición del Gimnasio y el afinador sin la píldora.
- [ ] Prueba manual en [`pendientes-manuales.md`](../pendientes-manuales.md): con TalkBack y NVDA u Orca, las notas alteradas se leen «C sostenido» / «B bemol».
- [x] `README.md`, `ROADMAP.md`, índice de specs.

## 6. Notas de Implementación (08/12/2026)

- **Núcleo:** `LATIN_LETTER_NAMES` y `latinPitchName` se eliminaron (el `grep` final no encontró ningún uso que hiciera falta conservar). `spokenPitchName(pitch, octave?)` en [`spelling.ts`](../../src/core/music/spelling.ts). `chordNameEs`, `chordInversionLabel` y `chordNameWithBassEs` reciben un `PitchNamer` opcional (por defecto `formatPitchName`; las descripciones accesibles pasan `spokenPitchName`). `ChordReading` suma `spokenNameEs`. `NoteDescriptor.latinName` se eliminó junto con la píldora del afinador.
- **Leyenda:** [`ChordNameTooltip.tsx`](../../src/components/ChordNameTooltip.tsx) en el Diccionario, «Identificar» (mejor lectura y otras lecturas) y el detalle del acorde elegido en «Acordes de la escala». El foco solo la abre si viene del teclado; al tocar, el toque la alterna y queda abierta aunque el botón pierda el foco (Chromium lo desenfoca después del toque), hasta tocar fuera o `Esc`. La burbuja lleva `aria-hidden`: el lector recibe el nombre hablado por `aria-describedby`. Contraste: `--text-primary` sobre `--bg-elevated`, par ya verificado en `a11y-contrast.test.ts`.
- **Otros textos que no estaban en el inventario de §1:** la etiqueta accesible del calibrador («Frecuencia de A 4 en Hz»), la descripción del bajo EADGC («Juego con C agudo en lugar de B grave») y la sección final del ejercicio #24 (`C`, antes `Do`; las secciones «Forma de C…» salen de los nombres CAGED).
- **Ejercicios de fábrica:** se cambiaron los subtítulos (§3) y la sección del #24, no los **títulos** («Escala de Blues de Mi Menor», «Modo Dórico en Re…», 14 en total): quedan para que decida el usuario, porque son títulos de partituras y el prompt pedía no tocarlos. **Actualización 09/12/2026:** por decisión del usuario, los 20 títulos pasaron a cifrado inglés («Escala de Blues de E Menor», «Modo Dórico en D (…)»), con un test que impide volver a Do–Re–Mi.
- **Techos:** `ScaleNeckMap.tsx` bajó de `766` a `765` líneas (techo ajustado a `765`); `factory-examples.ts` sigue en `1144`.
- **Estado:** queda `En progreso` hasta la prueba manual con TalkBack y NVDA/Orca ([`pendientes-manuales.md`](../pendientes-manuales.md) §2).
