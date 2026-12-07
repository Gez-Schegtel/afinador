# Spec 038 — Más Instrumentos de Cuerda: Ukelele, Mandolina y Charango

- **ID:** `038`
- **Estado:** `Descartado` <!-- Borrador | Aprobado | En progreso | Implementado -->

> **Descartada por el usuario el 07/12/2026:** «No me interesan nuevos instrumentos.» Se conserva como registro del análisis; no hay prompt de implementación.
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro: `src/core/music/tunings.ts` (instrumentos, familias, afinaciones y trastes), `src/core/music/voicings.ts` (cuerdas reentrantes), `src/core/music/guided-tuning.ts`, `src/core/music/custom-tunings.ts`
  - Interfaz: `src/components/TuningPicker.tsx`, `src/components/TuningEditor.tsx`, `src/components/chords/ChordDictionary.tsx`, `src/components/chords/Fretboard.tsx`, `src/components/chords/ChordDiagram.tsx`, `src/sections/ChordsSection.tsx`
  - Tablaturas (solo en la etapa 3): `src/core/tabs/model.ts` (`TrackFamily`), importadores/exportadores y `to-alphatab.ts`
- **Depende de:** [Spec 002](./002-afinaciones.md) (catálogo de afinaciones), [Spec 003](./003-acordes.md) y [Spec 018](./018-acordes-mastil-horizontal-inversiones-y-orden.md) (diccionario y digitaciones), [Spec 005](./005-identificador-de-acordes.md) (identificador), [Spec 015](./015-diapason-completo-y-posiciones.md) (trastes por instrumento), [Spec 019](./019-afinaciones-personalizadas.md) (afinaciones propias), [Spec 026](./026-afinador-octavacion-y-diagnostico-de-audio.md) (afinador)
- **Origen:** Auditoría del 05/12/2026 ([`AUDITORIA.md`](../../AUDITORIA.md)), idea **F11**.

> **Pedido original:** «Ok, si no hay cosas pendientes, necesito que escribas specs para las nuevas funcionalidades. Si hay cosas por mejorar, mejoralas antes de las specs.» (07/12/2026), sobre las ideas F7–F11 de la auditoría.

---

## 1. Problema / Motivación

La app solo conoce guitarras de 6, 7 y 8 cuerdas y bajos de 4, 5 y 6 (`InstrumentId` y `InstrumentFamily = 'guitar' | 'bass'` en [`tunings.ts`](../../src/core/music/tunings.ts)). El ukelele, la mandolina y el charango son muy comunes, sobre todo en la región (el charango en el folclore andino y del NOA), y se afinan, se digitan y se leen en tablatura igual que la guitarra.

Lo que los hace distintos, y por qué no alcanza con sumar afinaciones al catálogo:

1. **Cuerdas reentrantes.** En el ukelele estándar (`G4 C4 E4 A4`) la 4.ª cuerda es **más aguda** que la 3.ª; en el charango (`G4 C5 E5 A4 E5`), la 2.ª es más grave que la 3.ª. Gran parte del código supone que el orden físico de las cuerdas va de grave a agudo:
   - `voicings.ts`: «Índices de cuerda (0 = la más grave)», «Traste por cuerda, de la más grave a la más aguda» y la regla «nota más grave = fundamental»;
   - los diagramas y el mástil del diccionario, el afinador guiado y las tablaturas ordenan por esa misma suposición.
2. **Órdenes dobles.** La mandolina tiene 4 órdenes de 2 cuerdas al unísono (`G3 D4 A4 E5`) y el charango 5 órdenes, con la 3.ª en octava (`E5`/`E4`). Para digitar y leer tablatura cuenta el **orden**, pero para el afinador cada cuerda del par se afina por separado.
3. **Menos trastes.** `NECK_FRET_OPTIONS` es `[20, 21, 22, 24]`; un ukelele soprano tiene 12–15 y un charango, 15–18 (se confirma con el usuario).
4. **Familia.** `family` decide en **17 archivos** (contados con `grep` el 07/12/2026) cosas como qué acordes se ofrecen (`GUITAR_ONLY` en el diccionario), el registro del sintetizador o la clave de la partitura.

Es la idea de mayor esfuerzo de la auditoría, así que se propone **por etapas**, cada una utilizable por sí sola.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Instrumentos y afinaciones

| Instrumento | Órdenes | Afinaciones de fábrica (del orden 4.º/5.º al 1.º) | Trastes por defecto |
| :--- | :--- | :--- | :--- |
| **Ukelele** (soprano, concierto y tenor) | 4 | Estándar reentrante `G4 C4 E4 A4`; «G grave» `G3 C4 E4 A4`; «Re» `A4 D4 F♯4 B4` | `15` (opciones `12`, `15`, `18`, `19`) |
| **Ukelele barítono** | 4 | `D3 G3 B3 E4` | `19` |
| **Mandolina** | 4 dobles al unísono | `G3 D4 A4 E5` | `20` |
| **Charango** | 5 dobles (3.º en octava) | Estándar `G4 C5 E5 A4 E5` (3.º orden `E5`/`E4`) | `18` |

Los nombres y registros exactos se revisan con el usuario antes de implementar (§6).

### 2.2 Etapa 1 — Afinador y ukelele

- El **selector de instrumento** (`TuningPicker`) suma «Ukelele» y «Ukelele barítono» en un grupo nuevo «Otros instrumentos».
- El **afinador** guía cuerda por cuerda en el orden físico (4.ª → 1.ª) aunque la altura suba y baje, con la cuerda y su nota escritas («4.ª · Sol4»). El modo octavación de Spec 026 sigue funcionando.
- **Afinaciones propias** (Spec 019) para estos instrumentos, con el editor actual.

### 2.3 Etapa 2 — Acordes en ukelele y mandolina

- **Diccionario:** digitaciones para ukelele y mandolina, con las mismas reglas de Spec 003/018, salvo:
  - el **bajo** es la nota **más grave que suena**, no la de la cuerda de índice 0; en el ukelele reentrante, `C` = `0003` tiene el Do4 de la 3.ª cuerda como nota más grave;
  - se aceptan formas de 3 y 4 cuerdas (no hay 5–6);
  - las «formas de Mi/La/Re» (CAGED) no se muestran: son de guitarra.
- **Mástil y diagramas:** las cuerdas siguen el orden físico; cada cuerda reentrante muestra su nota al aire, para que no parezca un error.
- **Identificador:** ya toma como bajo la nota más grave (`identifyChord` ordena por MIDI); solo hay que permitir estos instrumentos.
- **Mandolina:** cada orden se digita como una sola cuerda; los diagramas dibujan 4 líneas.

### 2.4 Etapa 3 — Charango y Tablaturas

- **Charango** en afinador (10 cuerdas, por orden y cuerda: «3.º orden, cuerda aguda · Mi5»), diccionario e identificador. El 3.º orden en octava suena dos alturas; para el diccionario y el identificador cuenta la más grave del par (`E4`).
- **Tablaturas:** pistas de ukelele, mandolina y charango en el editor, la importación (incluida la de MIDI de Spec 031) y las exportaciones, con su afinación.

### 2.5 Celular y escritorio

Mismo diseño que hoy en las dos vistas; los diagramas con 4–5 cuerdas ocupan menos alto. Áreas táctiles de al menos `44 × 44 px` en el mástil del identificador también con menos trastes.

### 2.6 Persistencia

Sin claves nuevas: el instrumento y la afinación se guardan donde ya se guardan (afinador, diccionario, identificador, afinaciones propias y backup). Un valor guardado de un instrumento que no existe en una versión anterior vuelve a «Guitarra de 6 · Estándar», como ya hacen `isInstrumentId` y `findTuning`.

## 3. Impacto Técnico

- **Modelo (`tunings.ts`):** `InstrumentId` suma `ukulele`, `ukulele-baritone`, `mandolin` y `charango`; `InstrumentFamily` suma `'ukulele' | 'mandolin' | 'charango'`; `InstrumentDefinition` suma `courses` (cuerdas por orden y su octava) y `reentrant: boolean`; `NECK_FRET_OPTIONS` por instrumento.
- **Orden físico frente a altura:** `tuningMidis` sigue en orden físico. Las funciones que hoy suponen «índice 0 = más grave» pasan a pedir explícitamente la más grave (`lowestSoundingIndex`, helper nuevo y puro). Antes de programar, la etapa 1 hace un inventario de los `17` archivos que miran `family` y de cada uso de `[0]` sobre cuerdas, y lo anota en esta spec.
- **`voicings.ts`:** la regla del bajo y el puntaje de «fundamental en la cuerda más grave» usan la nota más grave que suena; el tope de cuerdas mínimas depende del instrumento.
- **Techos de líneas:** `commands.ts` (`677`), `musicxml-exporter.ts` (`713`), `scale-generator.ts` (`1557`) y `PracticePlayer.tsx` (`1489`) están en `LEGACY_FILE_LINE_CAPS` con margen `0` y aparecen en la etapa 3: cada cambio ahí reemplaza líneas o extrae código a archivos nuevos; no se suben los techos.
- **Afinador (DSP):** sin cambios en el detector. Las cuerdas al aire nuevas van de `D3` (ukelele barítono) a `E5` (mandolina y charango); `E5` es más aguda que cualquier cuerda al aire de guitarra, así que se verifica con los tests sintéticos del afinador que las 4–10 cuerdas se detectan con la misma tolerancia.
- **Red y dependencias:** ninguna.
- **Alternativa descartada:** cargar el ukelele como «afinación propia» de guitarra de 4 cuerdas. Funciona para el afinador, pero el diccionario daría bajos y formas CAGED equivocados.

## 4. Fuera de Alcance

- Otros instrumentos (banjo de 5 cuerdas con la 5.ª corta, cuatro venezolano, bouzouki, violín y demás de arco).
- Gimnasio de Escalas para estos instrumentos (posiciones y recorrido son de guitarra/bajo).
- Ejercicios de fábrica para los instrumentos nuevos.
- Tablatura de ukelele con notación de cuerdas reentrantes especial.

## 5. Criterios de Aceptación y Tests

- [ ] `tunings.test.ts`: alturas MIDI de cada afinación de §2.1; valores guardados desconocidos vuelven al instrumento por defecto.
- [ ] Afinador (etapa 1): con señales sintéticas de cada cuerda del ukelele estándar, el guiado propone la cuerda correcta en orden físico; regresión del modo octavación.
- [ ] `voicings.test.ts` (etapa 2): en ukelele estándar, `C` incluye `0003`, `Am` `2000`, `F` `2010`, `G` `0232`, y su bajo es la nota más grave que suena; ninguna forma CAGED con nombre; barrido `17 × 45` sin acordes vacíos en ukelele y mandolina (o con la lista de los que no tienen digitación posible, anotada).
- [ ] `chord-identify.test.ts`: `0003` en ukelele → `C`; `2010` → `F`.
- [ ] Barrido de no regresión: guitarras y bajos siguen dando exactamente las mismas digitaciones que antes.
- [ ] E2E por etapa: elegir el instrumento nuevo en el afinador y en el diccionario, en `412×915` y `1440×900`, con auditoría `axe`.
- [ ] Verificación visual en `412×915` y `1440×900`.
- [ ] Prueba manual en [`pendientes-manuales.md`](../pendientes-manuales.md): afinar un ukelele (y, en la etapa 3, un charango) real.
- [ ] `README.md`, `ROADMAP.md`, índice de specs.

## 6. Decisiones a Confirmar con el Usuario

1. ¿Qué instrumentos y en qué orden? Propuesta: etapa 1 y 2 con ukelele y mandolina; charango en la etapa 3.
2. Trastes por defecto y afinaciones de fábrica de la tabla de §2.1 (en especial, el charango estándar y si conviene sumar otras afinaciones regionales).
3. ¿Hace falta la etapa 3 (Tablaturas) o alcanza con afinador y acordes?
