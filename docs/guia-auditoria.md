# Guía de Auditoría del Proyecto

Cuando el usuario pide «hacé una auditoría», se sigue esta guía. Si el pedido agrega algo puntual, se suma a lo de acá.

**Alcance:** solo diagnóstico, sin modificar código ni escribir specs. El resultado reemplaza [`AUDITORIA.md`](../AUDITORIA.md); las revisiones anteriores quedan en git.

---

## 1. Preparación

1. **Leé el contexto:**
   - [`estado-actual.md`](./estado-actual.md), [`GEMINI.md`](../GEMINI.md), [`ROADMAP.md`](../ROADMAP.md) y el [índice de specs](./specs/README.md);
   - la `AUDITORIA.md` actual;
   - [`pendientes-manuales.md`](./pendientes-manuales.md).
2. **Mirá `git status` y `git log`:** puede haber otro agente trabajando. No toques sus archivos.
3. **Ubicá la auditoría anterior** con `git log -1 --format=%h -- AUDITORIA.md`. Después revisá `git log <hash>..HEAD --stat` para saber qué cambió desde entonces: lo nuevo es lo que más chances tiene de traer problemas.

## 2. Cómo detectar lo nuevo

Corré y anotá los valores exactos:

| Qué | Cómo |
|---|---|
| Lint y tests | `npm run lint` · `npm test -- --run` (pasan / omitidos) |
| Cobertura | `npm run coverage`: % de líneas por carpeta frente a los umbrales de `vite.config.ts` |
| E2E | `npm run e2e`: pasan, omitidos y duración |
| Rendimiento | `npm run bench`; tamaño de cada chunk en `dist/assets` después del build |
| CI | `gh run list --limit 15`. Si hay fallas: `gh run view <id> --json jobs` y `gh run download <id> -n playwright-report` (puede tardar minutos: en segundo plano) |
| Vulnerabilidades | `npm audit --omit=dev` (producción, bloqueante) y `npm audit` (compilación). Compará con las GHSA anotadas en el ROADMAP. Con `npm view <paquete> time` calculá desde qué fecha se puede instalar la corrección (2 semanas, §4.4) |
| Versiones | `npm outdated`: los saltos mayores de Capacitor y Gradle se hacen a mano |
| Techos de líneas | `wc -l` frente al límite de `600` de `src/file-size.test.ts` (`LEGACY_FILE_LINE_CAPS` está vacío: no hay excepciones); señalá los archivos casi sin margen |
| Red | `grep` de `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` e imports `https://` en `src/`: solo se permiten los Catálogos Externos (§4.1) |
| Sueltos | archivos sin trackear en la raíz y capturas o binarios fuera de lugar |

## 3. Áreas a revisar

### 3.1 Teoría musical

Barridos automáticos, más una revisión manual elemento por elemento:

- **Escalas, modos y arpegios:**
  - intervalos, grados y ortografía en las 17 raíces;
  - notas características;
  - acorde de acompañamiento, armonía por grado, relativas y progresiones.
- **Posiciones y digitaciones** (3NPS, CAGED, 2 octavas, 1 cuerda, *sweep*) en todo el mástil, en cada instrumento y afinación, incluidas las propias: que sean tocables y respeten el tope de trastes.
- **Acordes:**
  - ortografía de todos los tipos del catálogo, inversiones y bajos ajenos;
  - digitaciones del diccionario: que sean tocables y estén en buen orden;
  - identificador con acordes comunes, inversiones y *slash*.
- **Afinaciones y afinador:**
  - alturas reales de cada afinación;
  - referencia A4 y sus presets;
  - matemática de cents e histéresis;
  - octavación (dirección de ajuste de la silleta).
- **Metrónomo:** compases, agrupaciones, acentos, subdivisiones y figura de pulso.
- **Ejercicios de fábrica, nota por nota:**
  - que el contenido coincida con el título;
  - conducción de voces y digitación;
  - notación: clave 8vb, armaduras, enarmonías, dos pentagramas.
- **Exportadores** MIDI, MusicXML y `.gp`: ligaduras, *swing*, repeticiones y *bends*.

### 3.2 Técnico

- **Invariantes de `GEMINI.md` §2 y §3:**
  - sin asignaciones por cuadro en `pitch-worklet.ts` y `mpm.ts`;
  - `sampleRate` leído en tiempo de ejecución;
  - *flags* de `getUserMedia` apagados;
  - `src/core/dsp` y `src/core/music` sin imports del navegador;
  - dibujo a 60 FPS sin re-renders de React por cada paquete de audio.
- **Seguridad:** validación de catálogos y archivos importados (`.zip`, `.gp`, MusicXML), topes de tamaño y contenido HTML inseguro.
- **Datos:** almacenamiento, migraciones, backup y restauración; caché de la PWA y actualizaciones.
- **Android:**
  - plugins nativos;
  - permisos de las variantes `full` y `offline`;
  - `build.gradle` limpio según §4.2.
- **Calidad:**
  - pruebas inestables, tanto en el CI como en local;
  - módulos importantes sin tests;
  - duplicación evidente.

### 3.3 UI/UX

- **Recorrido:** cada sección y subsección en `412×915` y `1440×900`, con las capturas de `npm run e2e` (`test-results/`) y capturas propias en el *scratchpad*.
- **Qué buscar:**
  - controles difíciles de encontrar;
  - flujos con pasos de más;
  - estados vacíos y mensajes de error poco claros;
  - inconsistencias de nombres, de voseo o de estilo de botones;
  - texto cortado o desbordes;
  - jerarquía visual;
  - contraste más allá de lo que mide `axe`;
  - qué pasa la primera vez que se abre la app;
  - lo que se siente lento.
- **Solo aportes de valor real:** cada sugerencia indica el problema concreto, a quién afecta y dónde ocurre. Se descartan los gustos personales.

### 3.4 Documentación y proceso

Que `README.md` (valores medidos), `ROADMAP.md` (backlog sin ítems ya hechos), las specs (estados), `estado-actual.md` (qué falta y qué espera), `prompts-implementacion.md` (sin prompts ya hechos), `pendientes-manuales.md` (las pruebas manuales del §5 de cada spec) y los metadatos de Fastlane (*changelog* y descripciones) coincidan con el código.

## 4. Reglas de evidencia

- Cada hallazgo lleva `archivo:línea` y su evidencia: la salida de un comando, un test que falla o una captura.
- Se marca **Confirmado** o **Sospecha (verificar)**.
- Prohibido inventar números: todo valor sale de una medición o del código.
- **Prioridades:**
  - **Alta:** el usuario recibe algo incorrecto o muy limitado, o algo bloquea el release;
  - **Media:** funciona, pero falta algo o confunde;
  - **Baja:** detalle.

## 5. Formato de `AUDITORIA.md`

1. **Reemplazá el contenido completo.** Arriba de todo, «# Auditoría — <fecha> (N.ª revisión completa)» y una línea: «Revisión anterior: <fecha>, ver `git show <hash>:AUDITORIA.md`».
2. **Pasá los ítems de la revisión anterior que sigan abiertos**, con su ID original.
3. **IDs:** nunca reutilices un ID, porque las specs los citan.
   - Prefijos:
     - `T`: teoría;
     - `P`: posiciones y diapasón;
     - `M`: metrónomo;
     - `X` y `Q`: técnico y calidad;
     - `F`: funcionalidades y contenido;
     - `I`: identificador;
     - `U`: UI/UX;
     - `D`: documentación y proceso.
   - Al final del archivo va la tabla **«Último ID usado por prefijo»**, para que la próxima revisión siga numerando aunque esta se reemplace. Si falta, reconstruila con `git log -p -- AUDITORIA.md`. En la revisión del 24/12/2026 los últimos fueron `T14`, `P4`, `M2`, `X10`, `Q13`, `F14`, `I1`, `U7` y `D8`.
4. **Estructura:**
   - estado general medido (la tabla del §2);
   - «Cómo se verificó»;
   - secciones 1. Teoría musical, 2. Técnico, 3. UI/UX y 4. Documentación y proceso;
   - por cada ítem: ID, título, prioridad, archivos, evidencia, propuesta de arreglo y **«Spec sugerida»** (agrupá los ítems relacionados);
   - al final, **«Orden sugerido»**, priorizando lo que bloquea el próximo release;
   - por último, la tabla de IDs.
5. **Revisá los enlaces a `AUDITORIA.md`** desde specs, `ROADMAP.md` y `docs/`. Si alguno cita un ítem que ya no está, que siga entendiéndose; por ejemplo, «Auditoría del 28/11/2026, ver git».

## 6. Cierre

1. Registrá en [`pendientes-manuales.md`](./pendientes-manuales.md) las tareas manuales nuevas que encuentres y poné al día [`estado-actual.md`](./estado-actual.md).
2. Corré el checklist de `GEMINI.md` §5.
3. Hacé un solo commit de documentación, con push a `main`.
4. Resumile al usuario los hallazgos de prioridad Alta y Media, y el orden sugerido.
