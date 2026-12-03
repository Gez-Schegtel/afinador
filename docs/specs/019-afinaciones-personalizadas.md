# Spec 019 — Afinaciones Personalizadas y Recientes

- **ID:** `019`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Música: `src/core/music/tunings.ts` y nuevo `custom-tunings.ts`
  - UI: `src/components/TuningPicker.tsx`, nuevo `TuningEditor.tsx`, `index.css`
  - Persistencia: `localStorage`
- **Depende de:** [Spec 002](./002-afinaciones.md) (catálogo de afinaciones y ortografía)
- **Origen:** auditoría del 28/11/2026 (ver `git show 4a35c85:AUDITORIA.md`), puntos F1 y F6.

---

## 1. Problema / Motivación

Hay 34 afinaciones fijas. Muchos músicos usan otras:

- variantes abiertas: Open C6, Open Gm, CGCGCE;
- Nashville (octavas agudas);
- bajadas de afinación propias de bandas (Drop A♯ en 7 cuerdas, B estándar en 6 cuerdas);
- bajos con cuerdas altas (EADGC ya existe; falta ADGC).

Hoy no se pueden usar en el afinador, el diccionario, el identificador, el gimnasio ni el editor. Además, quien alterna entre dos o tres afinaciones tiene que buscarlas cada vez en la lista completa.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Crear y editar

En el `TuningPicker` (que aparece en todas las secciones), la lista de afinaciones del instrumento suma, al final, **«+ Crear afinación…»**. Abre un editor con:

- **Nombre** (obligatorio, hasta 40 caracteres): por ejemplo «Open C6 (Led Zeppelin)».
- **Instrumento:** el elegido. La cantidad de cuerdas sale del instrumento (4 a 8).
- **Una fila por cuerda**, de la más grave a la más aguda, con:
  - **Nota**, con las 17 grafías del diccionario (C, C♯, D♭… B);
  - **Octava**, de 0 a 5;
  - botones `−1 st` / `+1 st` que cambian la nota un semitono, eligiendo la grafía (♯ o ♭) del sentido del cambio;
  - la frecuencia resultante con la calibración de A4 vigente (`Mi2 · 82,41 Hz`).
- **«Partir de…»:** copia una afinación existente para modificarla.
- **Guardar / Cancelar / Borrar** (Borrar pide confirmación).

### 2.2 Validación (con base en el instrumento)

Las alturas permitidas son de B0 a E5 en guitarra y de B0 a C4 en bajo, con un margen de una 4.ª más grave para afinaciones muy bajas. Fuera de ese rango, se avisa «Esa cuerda quedaría muy floja/tensa» y no se guarda.

**Avisos que no impiden guardar:**

- **Cuerdas no ordenadas de grave a aguda:** por ejemplo Nashville o afinaciones reentrantes. Aviso: «La 3.ª cuerda es más aguda que la 2.ª: los ejercicios de escalas pueden quedar raros».
- **Afinación igual a una del catálogo:** se informa cuál es («Esta afinación ya existe: Open G»).

### 2.3 Uso en toda la app

- Las afinaciones propias aparecen en el grupo **«Mis afinaciones»** del selector, en cualquier sección.
- **Afinador:** guía cuerda por cuerda con la nota escrita, como las del catálogo.
- **Diccionario, identificador y gimnasio:** se calculan igual que con cualquier afinación; todo deriva de las notas.
- **Las partituras** guardan la afinación escrita en el documento (`ScoreTrack.tuning`), así que **borrar una afinación propia no rompe ninguna partitura**.
- **Exportar e importar:** las afinaciones propias se incluyen en el backup completo de la biblioteca ([Spec 009](./009-reproductor-practica-y-biblioteca-byot.md)). Al importar, si ya existe una con el mismo nombre y las mismas notas, no se duplica.

### 2.4 Recientes

El selector muestra arriba **«Recientes»** con las últimas 3 afinaciones usadas de ese instrumento, del catálogo o propias.

### 2.5 Celular, escritorio y persistencia

- **Celular (`< 900px`):** el editor ocupa la pantalla completa, con una fila por cuerda y los botones `−1 st` y `+1 st` grandes (44 px).
- **Escritorio (`>= 900px`):** el editor es un panel modal de 480 px de ancho.
- **Persistencia:**
  - `afinador_custom_tunings`: lista de `{ id: 'custom-<id>', instrument, name, notes: ['C2', 'G2', …] }`, guardada con la ortografía escrita;
  - `afinador_recent_tunings`: últimas 3 por instrumento.
- **Datos inválidos guardados:** una entrada corrupta se ignora y se avisa una vez.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/music/custom-tunings.ts` (puro):**
  - `validateCustomTuning`;
  - `parseCustomTunings`, que convierte lo guardado en `TuningDefinition` con `group: 'custom'`;
  - `findEquivalentTuning`, que detecta si la afinación ya existe en el catálogo.
- **`src/core/music/tunings.ts`:**
  - `TuningGroup` suma `'custom'`;
  - `findTuning` y `resolveTuningSelection` reciben la lista de propias, inyectada por quien las llame, para que el núcleo siga puro y sin `localStorage`.
- **UI:**
  - `TuningPicker.tsx` agrega los grupos «Recientes» y «Mis afinaciones» y la opción «Crear»;
  - nuevo `TuningEditor.tsx`;
  - un *hook* `useCustomTunings()` lee y escribe `localStorage` y notifica a todas las secciones abiertas.
- **Afinador:** sin cambios en el DSP; la nota objetivo de cada cuerda ya sale de la ortografía (Spec 001 y 002).

---

## 4. Fuera de Alcance

- Afinaciones microtonales o temperamentos no iguales (por ejemplo, afinar en entonación justa).
- Compensación de cents por cuerda (*sweetened tunings*).
- Instrumentos nuevos (ukelele, mandolina, banjo).
- Compartir afinaciones por enlace.

---

## 5. Criterios de Aceptación y Tests

- [x] `custom-tunings.test.ts`:
  - validación de rango por instrumento;
  - aviso de cuerdas no ordenadas;
  - detección de equivalencia con el catálogo (Open G escrita a mano → «ya existe: Open G»);
  - una entrada corrupta se ignora sin romper el resto.
- [x] Una afinación propia (Open C6: C2 A2 C3 G3 C4 E4) funciona en:
  - el afinador (notas objetivo correctas);
  - el diccionario (C6 al aire `000000`);
  - el identificador;
  - el gimnasio.
- [x] Borrar una afinación propia no altera una partitura que la usaba.
- [x] El backup completo exporta e importa las afinaciones propias sin duplicarlas.
- [x] Verificación visual del editor en `412×915` y `1440×900`.
- [x] Actualización de [Spec 002](./002-afinaciones.md), `README.md` y `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Rangos de §2.2.
2. Tres afinaciones recientes por instrumento.
3. Las afinaciones propias entran en el backup de la biblioteca.
