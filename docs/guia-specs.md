# Guía para Escribir Specs y sus Prompts de Implementación

Complementa [`GEMINI.md`](../GEMINI.md) §1 y la [plantilla](./specs/000-plantilla.md). Resume cómo venimos escribiendo specs, para que alcance con pedir «escribí un spec para X».

---

## 1. Antes de escribir

1. **Leé el contexto:**
   - [`ROADMAP.md`](../ROADMAP.md) y el [índice de specs](./specs/README.md);
   - las specs relacionadas;
   - [`AUDITORIA.md`](../AUDITORIA.md), por si el pedido ya figura como hallazgo.
2. **Reproducí y medí el problema** antes de proponer una solución. Por ejemplo, el [Spec 030](./specs/030-exportar-partituras-a-pdf.md) midió que el PDF salía con 2 de 7 compases.
   - Usá scripts y capturas en el *scratchpad*, nunca en el repositorio.
   - Para levantar la app: `npx vite preview --outDir dist-e2e/root --port <libre>`. No uses los puertos `4173` ni `4174`, que son de `npm run e2e` y otro agente puede estar usándolos.
   - Anotá en §1 los valores medidos y la fecha.
3. **Mirá el código real:**
   - nombres visibles en la interfaz (botones, secciones, opciones), citados entre «»;
   - archivos que habría que tocar;
   - helpers que ya existen y se pueden reutilizar.
4. **Mirá el margen de líneas.** Ningún archivo de `src/` puede pasar las `600` líneas ([`src/file-size.test.ts`](../src/file-size.test.ts)). Compará con `wc -l` los que haya que tocar: si alguno no tiene margen, la spec tiene que prever llevar la lógica a archivos nuevos; no se agregan excepciones.
5. **Distinguí lo verificado de lo supuesto.** Lo que no se puede comprobar en esta máquina (teléfono Android, lector de pantalla, hardware) se escribe como «se espera…» y se deja como prueba manual en §5.

## 2. Contenido (sobre la plantilla `000`)

- **Encabezado:**
  - ID con el siguiente número libre;
  - `Estado: Borrador`;
  - fecha;
  - áreas afectadas, con rutas;
  - **Depende de**;
  - **Origen**;
  - el **pedido original del usuario citado textual**.
- **§1 Problema:** qué pasa hoy, con las mediciones y las causas encontradas en el código.
- **§2 Propuesta:**
  - comportamiento en celular (`< 900px`) y en escritorio (`>= 900px`) por separado;
  - áreas táctiles de 44 × 44 px y accesibilidad según el [Spec 024](./specs/024-accesibilidad.md) (diálogos con trampa de foco, `Esc` y retorno del foco);
  - qué se guarda y dónde (clave de `localStorage` o IndexedDB).
- **§3 Impacto técnico:**
  - archivos nuevos y modificados;
  - pureza de `src/core/` y cero asignaciones por cuadro;
  - red (`GEMINI.md` §4.1) y dependencias (§4.4);
  - por qué se descartan las alternativas obvias.
- **§4 Fuera de alcance:** lo que no se hace en esta iteración, para no inflar la spec.
- **§5 Criterios verificables:**
  - tests unitarios;
  - recorrido E2E ([Spec 028](./specs/028-pruebas-de-extremo-a-extremo.md));
  - **una regresión que reproduzca el problema de §1**;
  - verificación visual en `412×915` y `1440×900`;
  - pruebas manuales, que se anotan en [`pendientes-manuales.md`](./pendientes-manuales.md);
  - documentación a actualizar.
- **Redacción:**
  - español rioplatense con voseo;
  - valores exactos o «se mide al implementar»; nunca inventar cifras (tiempos, tamaños, cantidades).

## 3. Estados e índice

- **Flujo de estados:** `Borrador` → `Aprobado` (solo con el OK del usuario) → `En progreso` → `Implementado`.
- Cada spec nueva suma su fila en el [índice](./specs/README.md), con el origen y una nota breve.
- Una spec que el usuario pospone queda en `Borrador`, figura en el backlog de `ROADMAP.md` y en [`pendientes-manuales.md`](./pendientes-manuales.md) §6 (decisiones del mantenedor).

## 4. Prompt de implementación

Cuando el usuario aprueba una spec (o pide los prompts antes, en cuyo caso el prompt frena si la spec sigue en `Borrador`), se agrega su prompt en [`prompts-implementacion.md`](./prompts-implementacion.md). Los prompts ya completados se borran del archivo (quedan en git):

1. **Tabla de prompts pendientes** (`#`, etapa, estado `☐`), si no está: una fila por prompt, que se borra junto con él cuando la etapa queda commiteada. La numeración sigue; el último usado es el `37`.
2. **Sección `## N · Spec NNN: título`.** Antes del bloque de código, una línea en cursiva que diga cuándo pegarlo:
   - **Paralelismo:** qué prompts no pueden correr al mismo tiempo porque tocan los mismos archivos (`e2e/`, `playwright.config.ts`, `index.css`, `ROADMAP.md`…);
   - si al final queda una prueba manual a cargo del usuario.
3. **Cuerpo del prompt:**
   - pasar la spec a `En progreso`, sin cambiar las decisiones de §2 y §3;
   - **reproducir primero el problema con un test que falle** sobre el código actual;
   - orden sugerido de pasos;
   - cuidados concretos: techos de líneas, qué medir y anotar, qué no tocar;
   - pendientes manuales a registrar;
   - cierre: estado de la spec, `README.md`, `ROADMAP.md` e índice.
4. **Al final, el bloque `— Flujo común —`**. Si el archivo no tiene prompts de donde copiarlo, está en git: `git show b4b002c^:docs/prompts-implementacion.md`.

Si la spec no entra en una sesión, dividila en etapas («etapa 1 de 2»), cada una con su commit.

## 5. Trabajo concurrente

Puede haber otro agente trabajando en el mismo árbol:

- antes de editar, mirá `git status` y `git log`;
- en archivos compartidos, hacé reemplazos puntuales, nunca reescrituras completas;
- no commitees un árbol con cambios ajenos mezclados sin preguntar.
