# Spec 052 — Más Pruebas Automáticas del Editor y los Catálogos

- **ID:** `052`
- **Estado:** `Borrador` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-30`
- **Áreas afectadas:** solo pruebas: `src/components/tabs/`, `src/components/tabs/editor/`, `src/sections/`, `src/storage/` y los umbrales de cobertura de `vite.config.ts`. La app no cambia.
- **Depende de:** [Spec 022](./022-calidad-de-codigo-y-tests.md) (cobertura), [Spec 028](./028-pruebas-de-extremo-a-extremo.md) (recorridos)
- **Origen:** hallazgo `Q12` de la [auditoría](../../AUDITORIA.md). Pedido del usuario del 30/12/2026: *«¿Podés escribir estas specs para agregarlas más adelante?»*, sobre *«Más pruebas automáticas del Editor y de los catálogos.»*

---

## 1. Problema / Motivación

El Editor y los catálogos se prueban sobre todo con recorridos en el navegador. Esos recorridos comprueban el camino principal, pero casi ningún error ni caso raro. Si un cambio rompe, por ejemplo, el aviso de un `.zip` dañado, nadie se entera.

**No hay errores conocidos detrás de esto.** Es una red de seguridad para cambiar esas partes con tranquilidad.

Líneas cubiertas por las pruebas unitarias (`npm run coverage`, 29/12/2026):

| Archivo | Cubierto | Qué hace |
| :--- | :---: | :--- |
| `EditorChordModal.tsx` | `0 %` (0 de 7) | Elegir el acorde de un pulso |
| `EditorStaffTouchBar.tsx` | `11 %` (2 de 18) | Barra táctil del Modo Partitura |
| `EditorSidePanel.tsx` | `14 %` (5 de 36) | Paneles de exportar, sincronizar y versiones |
| `useEditorCaret.ts` | `34 %` (33 de 97) | Mover el cursor, seleccionar y copiar |
| `useEditorNoteInput.ts` | `35 %` (25 de 72) | Escribir notas en el pentagrama y por MIDI |
| `EditorToolbar.tsx` | `36 %` (16 de 45) | Barra superior y «+ Nueva partitura» |
| `editor-prefs.ts` | `40 %` (6 de 15) | Recordar las preferencias del Editor |
| `CatalogsManager.tsx` | `42 %` (59 de 141) | Pantalla de Catálogos |
| `TabsSection.tsx` | `42 %` (57 de 136) | Une Biblioteca, Práctica, Estudio y Catálogos |
| `ScoreEditor.tsx` | `51 %` (58 de 113) | Pantalla del Editor |
| `useEditorHistory.ts` | `59 %` (24 de 41) | Deshacer y rehacer |
| `catalogs-remote.ts` | `70 %` (60 de 86) | Descarga de catálogos |
| **Los 12 juntos** | **`43 %`** (345 de 807) | |

## 2. Propuesta

La persona que usa la app no ve ningún cambio, ni en celular ni en escritorio, y no se guarda nada nuevo. Se agregan pruebas de lo que hoy no comprueba nadie, en dos etapas con un commit cada una.

### 2.1 Etapa 1: Catálogos y Tablaturas

- **Conectar un catálogo:** dirección sin `https://`, servidor que no responde, archivo que no es un catálogo y archivo más grande que el tope. En cada caso, el mensaje correcto, y la lista queda como estaba.
- **Importar `.zip`:** válido, dañado y sin `catalog.json`.
- **Descargar para usar sin conexión:** completo, con un tema que falla en el medio y cancelado por falta de espacio.
- **Borrar:** pide confirmación y «Cancelar» no borra nada.
- **Exportar un catálogo propio:** solo entran los temas elegidos, y el archivo exportado se puede volver a importar.
- **`TabsSection`:** abrir una partitura la lleva a Práctica con la pista correcta; seguir una setlist; guardar un ejercicio temporal; recuperar una versión anterior; retomar desde el último compás.

### 2.2 Etapa 2: Editor

- **Cursor:** se mueve entre pulsos, compases, cuerdas y voces, y no se sale en los bordes. Seleccionar y copiar un rango.
- **Escribir notas:** reemplazar, sumar a un acorde, avanzar solo y avisar cuando la nota no entra en el instrumento.
- **Deshacer y rehacer:** vuelve exactamente al estado anterior; al cambiar de partitura, el historial empieza vacío.
- **Barra táctil, barra superior y paneles:** cada botón hace lo suyo y queda marcado si corresponde. «+ Nueva partitura» crea lo elegido.
- **Acorde del pulso:** aplicar, quitar y cerrar con `Esc`, con el foco de vuelta en su lugar.
- **Preferencias:** se recuerdan, y un valor dañado vuelve al de fábrica.

### 2.3 Si aparece un error

Se arregla en el momento, con su prueba, si contradice lo ya especificado. Si arreglarlo cambia cómo se usa la app, se consulta antes ([`GEMINI.md`](../../GEMINI.md) §1.2). En los dos casos se informa.

## 3. Impacto Técnico

- **Cómo se prueba:** lo que hace la persona (tocar, escribir, ver un mensaje), no los detalles internos. Una prueba que solo ejecuta líneas sin comprobar nada no cuenta.
- **Herramientas:** las que ya están (Vitest, `happy-dom`, biblioteca en memoria como en `TabsSection.test.tsx`). Sin dependencias nuevas y sin red: las descargas se simulan.
- **Código de la app:** no se toca, salvo por §2.3. `ScoreEditor.tsx` tiene `565` de `600` líneas y `EditorPalette.tsx`, `545`.
- **Umbral de las pantallas:** hoy es `70 %` y se mide `73,4 %`. Al terminar se sube a dos o tres puntos por debajo de lo que se mida.
- **Tiempo de las pruebas:** se mide `npm test -- --run` antes y después, y se anota acá.

**Alternativas descartadas:**

- *Más recorridos en el navegador:* tardan mucho más (los `288` actuales, `8,8` minutos el 29/12/2026) y no conviene multiplicarlos por cada mensaje de error.
- *Buscar el `100 %`:* las últimas líneas suelen ser defensas casi imposibles de alcanzar.

## 4. Fuera de Alcance

- Los controles de Práctica (`usePracticeControls.ts`, `PracticeDrawers.tsx` y otros) y el guardado real en el navegador (`kv-backend.ts`), también con poca cobertura.
- Cambios de diseño o de funciones en el Editor y los catálogos.
- El dibujo de la partitura por alphaTab: lo cubren los recorridos.

## 5. Criterios de Aceptación y Tests

- [ ] Todos los casos de §2.1 y §2.2 tienen su prueba.
- [ ] Cada archivo de la tabla de §1 llega al menos al `70 %` de líneas, o se anota acá por qué no.
- [ ] **Las pruebas sirven:** se rompe a propósito el código en al menos un lugar por archivo y alguna prueba falla. Después se deshace.
- [ ] Umbral de `src/{components,sections}` actualizado en `vite.config.ts`.
- [ ] Checklist de [`GEMINI.md`](../../GEMINI.md) §5 completo. Ninguna prueba queda inestable: tres corridas seguidas bien.
- [ ] `Q12` cerrado en [`AUDITORIA.md`](../../AUDITORIA.md) y [`estado-actual.md`](../estado-actual.md); `ROADMAP.md`, `README.md` (cantidad de pruebas), índice de specs y este estado al día.
- Sin pruebas manuales ni revisión visual: la app no cambia.
