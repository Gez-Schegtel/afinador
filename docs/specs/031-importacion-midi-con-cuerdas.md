# Spec 031 — Importación MIDI: Asignar Cuerda y Traste a Cada Nota

- **ID:** `031`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-03`
- **Áreas afectadas:**
  - Núcleo puro: nuevo `src/core/tabs/bridge/midi-fretting.ts`; `src/core/tabs/bridge/import-formats.ts` (`parseMidiBytesToDocument`); `src/core/tabs/exporters/midi-exporter.ts` (afinación dentro del archivo)
  - Biblioteca: `src/storage/library.ts`, `src/components/tabs/library/ImportPanel.tsx` y nuevo `MidiImportDialog.tsx` (afinación por pista e informe de cambios)
- **Depende de:** [Spec 008](./008-motor-tablaturas-y-modelo-canonico.md) (modelo canónico), [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md) (importación) y [Spec 021](./021-exportadores-fieles-y-microfono.md) (exportador MIDI)
- **Origen:** Auditoría del 03/12/2026 (ver `git show 066e68b:AUDITORIA.md`), hallazgo **X6** (prioridad Alta).

---

## 1. Problema / Motivación

Al importar un `.mid`, el importador ([`import-formats.ts`](../../src/core/tabs/bridge/import-formats.ts), dentro de `parseMidiBytesToDocument`) arma cada nota así:

- `stringIndex: 0`, es decir, siempre la cuerda más grave;
- `fret = midi − altura de la cuerda grave`, recortado entre `0` y `24`.

**Medido por la auditoría** al importar el MIDI que exporta la propia app del ejercicio de fábrica #21:

- las `132` notas quedaron en la cuerda `0`;
- `25` tiempos tienen varias notas a la vez sobre esa misma cuerda, algo imposible de tocar, y la tablatura muestra números encimados;
- `13` notas superaban el traste 24 y se recortaron a 24, así que **suenan con otra altura** que la del archivo.

Además:

- las notas más graves que la cuerda al aire se recortan al traste `0` y también cambian de altura;
- **la afinación no se respeta:** toda pista se importa con la estándar (guitarra `E A D G B E`, bajo `E A D G`). Un archivo MIDI estándar no guarda la afinación, solo las alturas, y nuestro exportador ([`midi-exporter.ts`](../../src/core/tabs/exporters/midi-exporter.ts)) tampoco la escribe. Una partitura en Drop D o de 7 cuerdas exportada y vuelta a importar pierde su afinación.

**Pedido del usuario (03/12/2026):** «las afinaciones se tienen que respetar en la importación» y «hay que avisar todo lo que se haya cambiado».

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Afinación de cada pista

La afinación se decide antes de ubicar las notas, en este orden:

1. **MIDI exportado por esta app:** el exportador agrega a cada pista de guitarra o bajo:
   - el nombre de la pista (evento `FF 03`);
   - un evento de texto (`FF 01`) con la afinación, por ejemplo `endurend:tuning=D2 A2 D3 G3 B3 E4`.

   Al importar, si el archivo trae ese texto, se usa esa afinación exacta y no se pregunta nada. Los demás programas ignoran los eventos de texto, así que el archivo sigue siendo compatible.
2. **MIDI de otra fuente:** se abre el diálogo **«Importar MIDI»** con una fila por pista de guitarra o bajo:
   - nombre de la pista y cantidad de notas;
   - **nota más grave y más aguda** de la pista;
   - selector de afinación: el catálogo de 34 afinaciones (6, 7 y 8 cuerdas; bajo de 4, 5 y 6) más las propias del usuario ([Spec 019](./019-afinaciones-personalizadas.md)).

   **Sugerencia automática:** se preselecciona la afinación más común que cubre la nota más grave. Por ejemplo, si la más grave es `D2`, se sugiere Drop D en lugar de la estándar; si es `B1`, la de 7 cuerdas. Al lado se muestra «Sugerida: la nota más grave es D2».

   Botones: **«Importar»** y **«Cancelar»**. El diálogo cumple el [Spec 024](./024-accesibilidad.md): trampa de foco, `Esc` y retorno del foco. En celular ocupa la pantalla completa.
3. **Importación por lotes o `.zip`:** no se abre un diálogo por archivo. Se usa la afinación del archivo si la trae o, si no, la sugerida, y queda anotada en el informe de §2.3.

### 2.2 Asignación de cuerda y traste

Con la afinación elegida, las notas se ubican en el mástil:

1. **Notas simultáneas en cuerdas distintas.** Para cada tiempo se prueban las combinaciones posibles: cada nota en una cuerda donde quepa entre el traste `0` y el tope. Se elige la de menor costo:
   - **apertura de la mano:** la distancia entre el traste más bajo y el más alto pisados (sin contar cuerdas al aire) no supera `4` trastes, salvo que no haya otra opción;
   - **continuidad:** la mano se mueve lo menos posible respecto del tiempo anterior;
   - **comodidad:** a igualdad de lo anterior, se prefieren trastes bajos y cuerdas al aire.
2. **Tope de trastes:** `24` en guitarra y `24` en bajo. No se toma de un mástil en particular.
3. **Notas fuera de registro:** una nota más grave que la cuerda más grave, o más aguda que la más aguda en el traste tope, **se mueve de octava** hasta entrar en el registro. Es el único caso en que cambia la altura, y se informa siempre (§2.3).

   Con la afinación correcta (§2.1) esto casi no pasa. Puede pasar con archivos pensados para otro instrumento: una línea de piano importada como guitarra, un bajo de 5 cuerdas leído como de 4, o un solo que sube más allá del traste 24.
4. **Más notas simultáneas que cuerdas:** se conservan la más grave y las más agudas hasta completar las cuerdas; las demás se omiten y se informa.
5. **Percusión y teclado:** sin cambios.

### 2.3 Informe de todo lo que cambió

Al terminar, la Biblioteca muestra un informe que no bloquea, en una región `aria-live="polite"`, **por pista**, con todo lo que difiere del archivo original:

| Cambio | Ejemplo |
|---|---|
| Afinación usada y de dónde salió | «Guitarra: Drop D (sugerida por la nota más grave, D2)» o «(la traía el archivo)» |
| Notas movidas de octava | «13 notas se movieron de octava para entrar en el mástil (compases 4, 7 y 9)» |
| Notas omitidas | «2 notas omitidas: había más notas simultáneas que cuerdas (compás 12)» |
| Duraciones redondeadas | «18 notas con duración redondeada a la figura más cercana» (lo hace la cuantización actual, `quantizeTicksToBeat`) |
| Pistas no importadas como tablatura | «Piano: importada como teclado (sin tablatura)» |

- Cada línea indica los compases afectados, como máximo 5 y después «y N más».
- Si no cambió nada, se muestra solo «Importado sin cambios».
- En lotes, una línea por archivo con ajustes; se puede desplegar para ver el detalle.

### 2.4 Persistencia

Ninguna nueva: el documento importado se guarda como hoy.

## 3. Impacto Técnico

- **`midi-fretting.ts` (puro, sin DOM):**
  - `suggestTuning(lowestMidi, family, catalog)`: la afinación más común que cubre la nota más grave;
  - `assignFrets(notesByBeat, tuningMidis, { maxFret })`: devuelve, para cada nota, `{ stringIndex, fret }` y un informe `{ octaveShifted, dropped }` con los compases afectados.
  - La búsqueda por tiempo es exhaustiva: como mucho 6–8 notas sobre 4–8 cuerdas, así que no hace falta heurística más compleja.
  - El estado entre tiempos es solo la posición de la mano.
- **`import-formats.ts`:**
  - `parseMidiBytesToDocument` usa `assignFrets`;
  - `midi` siempre queda igual al de la nota que suena;
  - se expone el informe, por ejemplo con `parseScoreBytesWithReport`, sin romper la firma de `parseScoreBytes`.
- **`midi-exporter.ts`:** escribe el nombre de cada pista y el texto `endurend:tuning=…` en las pistas de guitarra y bajo. `import-formats.ts` lo lee; si el texto está mal formado, se ignora y se cae al diálogo.
- **Informe de cuantización:** `quantizeTicksToBeat` no cambia; solo se cuenta cuántas notas quedaron con una duración distinta a la del archivo.
- **`MidiImportDialog.tsx`, `library.ts` e `ImportPanel.tsx`:** el diálogo de §2.1 y el informe de §2.3. La importación de MIDI pasa a ser en dos pasos: primero se leen las pistas y después se importa con las afinaciones elegidas.
- **Margen de líneas:** `import-formats.ts` tiene `364` líneas y no figura en `LEGACY_FILE_LINE_CAPS`. La lógica nueva va en el módulo nuevo.

## 4. Fuera de Alcance

- Cambiar la familia detectada de una pista (por ejemplo, importar como guitarra una pista que el MIDI marca como piano).
- Cejilla: no se deduce del MIDI.
- Detectar técnicas (bends, ligados, slides) a partir del MIDI.
- Cambiar la cuantización rítmica actual (`quantizeTicksToBeat`).
- Importación de `.gp` y MusicXML, que ya traen cuerda y traste.

## 5. Criterios de Aceptación y Tests

- [x] `suggestTuning`: `D2` → Drop D; `B1` en guitarra → 7 cuerdas; `B0` en bajo → 5 cuerdas; sin notas debajo de `E2` → estándar.
- [x] Ida y vuelta con afinación: exportar en Drop D y en 7 cuerdas, volver a importar y obtener la misma afinación sin diálogo.
- [x] `midi-fretting.test.ts`:
  - acordes de 3 a 6 notas en cuerdas distintas y con apertura `<= 4`;
  - continuidad en una escala ascendente: no salta de cuerda sin necesidad;
  - nota más grave que la cuerda más grave y nota más aguda que la más aguda en el traste 24: se mueven de octava y se informan;
  - 7 notas simultáneas en 6 cuerdas: se omite 1 y se informa;
  - bajo de 4 cuerdas.
- [x] Regresión de §1 con ida y vuelta: exportar a MIDI el ejercicio #21 y volver a importarlo. Resultado esperado:
  - `0` tiempos con dos notas en la misma cuerda;
  - `midi` de cada nota igual al original, salvo las movidas de octava;
  - ninguna nota en un traste mayor a 24.
- [x] Ida y vuelta de los 26 ejercicios de fábrica sin colisiones de cuerda.
- [x] Informe: cada tipo de cambio de §2.3 aparece cuando ocurre, con sus compases, y «Importado sin cambios» cuando no hubo ninguno.
- [x] `MidiImportDialog.test.tsx`: sugerencia preseleccionada, cambio de afinación, `Esc` y cancelar.
- [x] Recorrido E2E en `412×915` y `1440×900`: importar un `.mid` sin afinación, elegir una en el diálogo, ver el informe y abrir la partitura en Práctica sin errores.
- [x] Actualización de `README.md`, `ROADMAP.md`, `AUDITORIA.md` (X6 resuelto) y estado de este spec a `Implementado`.
