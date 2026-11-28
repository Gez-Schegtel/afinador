# Spec 022 — Calidad del Código: División de Módulos Grandes, Cobertura de Tests y Reglas de Lint

- **ID:** `022`
- **Estado:** `Aprobado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Tablaturas: `ScoreEditor.tsx`, `TabsLibrary.tsx`, `alphatab-bridge.ts`, `tabs-db.ts`, `history.ts`
  - Audio: `src/audio/*`
  - Componentes y secciones
  - CI: `.github/workflows/tests.yml`, `.oxlintrc.json`, `package.json`
- **Depende de:** [Spec 008](./008-motor-tablaturas-y-modelo-canonico.md), [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md), [Spec 013](./013-editor-tablaturas-nucleo.md) y [Spec 014](./014-edicion-avanzada-exportacion-y-beat-mapper.md). No cambia el comportamiento de ninguna.
- **Origen:** [`AUDITORIA.md`](../../AUDITORIA.md), punto X4.

---

## 1. Problema / Motivación

El núcleo musical y DSP está bien cubierto por tests. La capa de Tablaturas creció rápido (Specs 008–014, unas 21 600 líneas en un solo commit) y hoy es difícil de mantener sin romper algo.

1. **Cuatro módulos concentran demasiadas responsabilidades:**

   | Archivo | Líneas | Responsabilidades |
   |---|---|---|
   | `ScoreEditor.tsx` | 1542 | Cursor, entrada de trastes, atajos, inspector, paleta de batería, ChordPro, revisiones y exportación |
   | `alphatab-bridge.ts` | ~1260 | Ida y vuelta del modelo, ortografía, técnicas, detección de formatos e importación ZIP/MXL |
   | `tabs-db.ts` | ~1200 | Biblioteca, setlists, backup, catálogos, revisiones, bucles y sincronización |
   | `TabsLibrary.tsx` | 923 | Lista, filtros, importación, setlists, backup y diálogos |

2. **Huecos de tests:**
   - **Historial:** `history.ts` (deshacer/rehacer del editor) no tiene tests propios. Solo se prueba indirectamente a través de los comandos.
   - **Audio:** en `src/audio/` hay 3 archivos de test para 12 módulos. Sin cubrir: `tab-audio-engine`, `sync-audio-player`, `reference-tone` y la lógica de `alphatab-runtime`.
   - **Interfaz:** `src/components/` y `src/sections/` no tienen ningún test. Solo hay 2 tests de componentes en Tablaturas (gimnasio y paneles de Práctica).
   - **Sin medición:** no se mide la cobertura, así que no se puede saber si un cambio la baja.
3. **Avisos de lint desactivados:** oxlint tiene apagadas `react/set-state-in-effect` (9 avisos) y `react/refs` (3 avisos). Son recomendaciones del React Compiler. Algunas esconden renders de más; por ejemplo, el borrador de ChordPro se recalcula con `setState` dentro de un efecto.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

Sin cambios visibles. **Todo refactor debe dejar la app idéntica:** se verifica con la suite completa, más una revisión visual de cada pantalla afectada antes y después.

### 2.1 División de módulos

| Hoy | Después |
|---|---|
| `ScoreEditor.tsx` | `ScoreEditor.tsx` (composición) · `editor/useEditorCaret.ts` (cursor y foco) · `editor/useEditorShortcuts.ts` (mapa de teclas puro en `core/tabs/editor-shortcuts.ts`) · `editor/EditorToolbar.tsx` · `editor/EditorSidePanel.tsx` (inspector, ChordPro, revisiones) |
| `alphatab-bridge.ts` | `bridge/to-alphatab.ts` · `bridge/from-alphatab.ts` · `bridge/mappings.ts` (técnicas, *slides*, armónicos, *swing*, ortografía) · `bridge/import-formats.ts` (detección e importación ZIP/MXL/GP/MIDI) · `alphatab-bridge.ts` reexporta la API pública actual |
| `tabs-db.ts` | `storage/kv-backend.ts` · `storage/library.ts` · `storage/setlists.ts` · `storage/backup.ts` · `storage/catalogs.ts` · `storage/revisions.ts` · `tabs-db.ts` reexporta `TabsLibraryService` y los tipos |
| `TabsLibrary.tsx` | `TabsLibrary.tsx` · `library/LibraryList.tsx` · `library/ImportPanel.tsx` · `library/SetlistsPanel.tsx` · `library/BackupPanel.tsx` |

**Regla de tamaño:** ningún archivo de `src/` supera las **600 líneas**. Lo verifica un test de CI que cuenta líneas, con excepciones explícitas y justificadas si hicieran falta.

Las importaciones existentes siguen funcionando gracias a las reexportaciones, así que no hay cambios en cascada.

### 2.2 Tests nuevos

- **`history.test.ts`:**
  - límite de 150 pasos (el más viejo se descarta);
  - una acción nueva borra el «rehacer»;
  - `dispatchBatch` vacío no agrega pasos;
  - deshacer y rehacer 150 veces deja el documento idéntico (comparación profunda).
- **Audio** (con un `AudioContext` simulado, como `tuner-engine.test.ts`):
  - `tab-audio-engine`: preferencias de práctica (carga, guardado y valores inválidos) y `ScreenWakeController`;
  - `sync-audio-player`: rango de velocidad 15–150 % y posición después de cambiar la velocidad;
  - `reference-tone`: armónicos de cuerda pulsada y cancelación del tono anterior.
- **Componentes y secciones** (`happy-dom` y `react-dom`, como los tests actuales):
  - `TunerSection`: estado inicial, botón de encendido y aviso de permiso denegado (con motor simulado);
  - `MetronomeSection`: cambio de compás y LEDs;
  - `ChordDictionary`: cambio de raíz y tipo, cantidad de diagramas y conmutador grado/nota;
  - `ChordIdentifier`: marcar Do mayor abierto da «C»;
  - `TabsLibrary`: lista de los ejercicios de fábrica, filtro por instrumento e importación de un `.alphatex` con base de datos simulada;
  - `AppShell` y rutas: navegación por *hash* y botón «Atrás».

### 2.3 Cobertura medida

- Se agrega `@vitest/coverage-v8` (licencia MIT), con `npm run coverage`.
- **Umbrales mínimos** (la CI falla si se bajan):

  | Carpeta | Líneas |
  |---|---|
  | `src/core/` | 90 % |
  | `src/storage/` | 70 % |
  | `src/audio/` | 50 % |
  | `src/components/` y `src/sections/` | 40 % |

  Al implementar se mide el valor real y los umbrales se fijan un poco por debajo, sin inventar números.
- El informe de cobertura no se sube al repositorio: `coverage/` ya está en `.gitignore`.

### 2.4 Reglas de lint

- **Activar `react/set-state-in-effect` y `react/refs`** y corregir los 12 avisos, derivando el estado durante el render o moviéndolo al evento que lo cambia.
  - Los casos legítimos (por ejemplo, leer un `ref` de un `<canvas>` en el bucle de dibujo del afinador, que `GEMINI.md` §3.1 exige) llevan `// eslint-disable-next-line` con el motivo.
- **Sumar** `typescript/no-floating-promises`, que detecta promesas sin manejar, si oxlint la ofrece sin necesitar el compilador de TypeScript. Si no, queda fuera.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- Refactor puro: no cambia el modelo, el formato de almacenamiento ni el audio.
- **Riesgo:** romper algo al mover código. Por eso el orden es:
  1. primero los tests de §2.2 sobre el código actual;
  2. después la división, con los tests como red de seguridad.
- **Dependencia nueva solo de desarrollo:** `@vitest/coverage-v8`. No entra en el bundle ni en el APK.
- **CI (`tests.yml`):** suma `npm run coverage` y el test de tamaño de archivos.

---

## 4. Fuera de Alcance

- Tests de punta a punta con navegador real (Playwright): requieren descargar navegadores en la CI. Queda como evaluación futura.
- Cambiar de framework o de gestor de estado.
- Reescribir el puente de alphaTab con otra librería.

---

## 5. Criterios de Aceptación y Tests

- [ ] Ningún archivo de `src/` supera las 600 líneas (test de CI).
- [ ] `history.test.ts` y los tests de audio y de componentes de §2.2 pasan.
- [ ] `npm run coverage` cumple los umbrales y corre en la CI.
- [ ] `npm run lint` pasa con `react/set-state-in-effect` y `react/refs` activadas.
- [ ] La suite completa pasa sin cambios en los tests existentes, salvo rutas de import.
- [ ] Verificación visual en `412×915` y `1440×900`: biblioteca, práctica y editor se ven y funcionan igual.
- [ ] Actualización de `GEMINI.md` (agregar `npm run coverage` al checklist de §5), `README.md` (comandos), `ROADMAP.md` y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Límite de 600 líneas por archivo.
2. Umbrales de cobertura de §2.3.
3. Agregar `@vitest/coverage-v8` como dependencia de desarrollo.
