# Reglas del Proyecto — Endurend Musical Gadgets (Afinador, Acordes y Metrónomo)

Estas reglas rigen todo trabajo de desarrollo, refactoring, documentación y automatización en este repositorio (tanto para Antigravity como para Claude Code).

---

## 1. Flujo Basado en Specs y Documentación Viva

1. **Leer contexto antes de modificar:** antes de implementar un cambio no trivial, leé [`docs/estado-actual.md`](./docs/estado-actual.md) (resumen de lo pendiente) y revisá [`ROADMAP.md`](./ROADMAP.md) y [`docs/specs/`](./docs/specs/README.md) para entender qué ya existe y qué está en progreso.
2. **Spec primero para nuevas funcionalidades:** toda nueva funcionalidad o cambio importante de UX/DSP debe quedar registrada primero como especificación en `docs/specs/NNN-nombre-corto.md` (partiendo de `docs/specs/000-plantilla.md`) y contar con aprobación del usuario antes de modificar código. Cómo escribirla, medir el problema y redactar su prompt de implementación: [`docs/guia-specs.md`](./docs/guia-specs.md).
   - **Sin spec (arreglo directo):** errores que contradicen lo ya especificado, textos, ajustes visuales chicos y cambios internos sin efecto visible (tests, refactor, dependencias). Se arreglan con su test de regresión cuando corresponda y la documentación al día (§1.3).
   - **Con spec:** funciones nuevas, cambios de comportamiento o de flujo para el usuario, cambios en el DSP o en la teoría musical (escalas, acordes, afinaciones, ejercicios), nuevos formatos de archivo, dependencias o permisos nuevos y cualquier cosa que toque las reglas de §2–§4.
   - **Ante la duda, preguntá antes de programar:** explicá en una línea por qué podría necesitar spec y esperá la respuesta del usuario.
3. **Documentación siempre sincronizada:** nunca des por terminada una tarea sin actualizar:
   - El estado del spec correspondiente (`Estado: Implementado`).
   - [`ROADMAP.md`](./ROADMAP.md) (moviendo o registrando el hito completado y ajustando el backlog).
   - [`docs/estado-actual.md`](./docs/estado-actual.md) si cambia algo de lo que falta, espera fecha o queda por decidir.
   - [`README.md`](./README.md) si cambiaron especificaciones técnicas, parámetros del DSP, controles visibles para el usuario, comandos o requisitos de operación.
   - Los datos en [`README.md`](./README.md) deben reflejar valores **exactos** medidos y verificados en el código/tests (prohibido inventar o exagerar métricas).
   - [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md) siempre que una tarea agregue, modifique o cierre pruebas manuales (hardware real, teléfono Android, lectores de pantalla, navegadores), credenciales/Secrets, pasos de despliegue/publicación o decisiones que deba ejecutar el usuario.
4. **Auditorías:** cuando se pida una auditoría del proyecto, seguí [`docs/guia-auditoria.md`](./docs/guia-auditoria.md): solo diagnóstico, sin tocar código. El resultado reemplaza [`AUDITORIA.md`](./AUDITORIA.md) y las revisiones anteriores quedan en git.

---

## 2. Invariantes Críticas de Audio y DSP

1. **Cero asignaciones por cuadro en tiempo real:** dentro de `AudioWorkletProcessor.process()` (`src/audio/pitch-worklet.ts`) y `MPMDetector.detect()` (`src/core/dsp/mpm.ts`), reutilizá siempre buffers preasignados (`Float64Array` / `Float32Array`). Prohibido crear arrays o objetos grandes por cada bloque de audio.
2. **Frecuencia de muestreo dinámica:** leé siempre `AudioContext.sampleRate` en tiempo de ejecución (`44100 Hz`, `48000 Hz`, etc.). Nunca asumas `44100 Hz` fijos.
3. **Audio crudo sin filtros de voz:** mantené siempre `echoCancellation: false`, `noiseSuppression: false` y `autoGainControl: false` en `getUserMedia()` (`src/audio/tuner-engine.ts`) para no cortar el *sustain* de las cuerdas.
4. **Separación pura de núcleos matemáticos:** `src/core/dsp/` y `src/core/music/` deben permanecer **100% puros** (cero imports de React, DOM o APIs del navegador) para ejecutarse directamente en Node con Vitest y dentro del `AudioWorklet`.
5. **Estabilidad acústica real:**
   - Conservá la inmunidad a ecos de sala (preferir métricas basadas en magnitud/energía periódica como QIFFT + FFT-MPM sobre derivadas crudas de fase).
   - Mantené la histéresis tipo *Schmitt trigger* (`IN_TUNE_TOLERANCE_CENTS` / `IN_TUNE_EXIT_HYSTERESIS_CENTS` y `NOTE_SWITCH_HYSTERESIS_SEMITONES`) en `src/core/music/notes.ts` y el estabilizador `PitchSmoother` para evitar agujas nerviosas.
6. **Afinador comparado con su punto de retorno:** si tocás algo del camino del afinador (`src/core/dsp/`, `src/audio/pitch-worklet.ts`, `src/audio/tuner-engine.ts`, `src/core/music/notes.ts` o `tuner-reading.ts`), corré `npm run afinador:comparar`. Compara con la etiqueta `checkpoint-afinador-*` más nueva usando grabaciones reales y tiene que dar **idéntico**; si el cambio es a propósito, mostrale las diferencias al usuario antes de subirlo. No muevas ni borres esas etiquetas, y nunca subas las grabaciones ni sus mediciones.

---

## 3. Invariantes de Interfaz, Rendimiento y Rutas

1. **Renderizado 60 FPS desacoplado de React:** la aguja, los LEDs y el estroboscopio (`src/components/TunerGauge.tsx`) se dibujan en `<canvas>` leyendo `ref`s en `requestAnimationFrame`. Evitá disparar re-renders de React en cada paquete de audio (~47 Hz); mantené *throttling* para la telemetría numérica.
2. **Proteger la vista móvil (`< 900px`):** el diseño móvil es prioritario. Las adaptaciones de escritorio deben vivir dentro de `@media (min-width: 900px)` en `src/index.css` sin romper las áreas táctiles ni el flujo vertical en teléfonos.
3. **Rutas compatibles con subdirectorio (GitHub Pages):** cualquier referencia a activos en `public/` desde JSX debe usar `${import.meta.env.BASE_URL}...` (y en `vite.config.ts` usar `base`) para funcionar tanto en `/` (Capacitor/local) como en `/endurend-guitar-toolkit/` (GitHub Pages).
4. **Accesibilidad WCAG 2.2 AA ([Spec 024](./docs/specs/024-accesibilidad.md)):**
   - Conservá el contraste verificado (`>= 4,5:1` en texto normal y `>= 3,0:1` en bordes, LEDs y gráficos; controlado por [`src/a11y-contrast.test.ts`](./src/a11y-contrast.test.ts)).
   - Respetá `@media (prefers-reduced-motion: reduce)` en `src/index.css`, `TunerGauge.tsx` (aguja sin amortiguación e indicador estático en el estroboscopio) y el reproductor de Práctica (`usePracticeAlphaTab.ts`, `ScrollMode.OffScreen`).
   - Mantené áreas táctiles móviles (`< 900px`) de al menos `44 × 44 px`, codificación por forma además de color en los diagramas (`FretboardNoteDot` / `ChordDiagram` con borde opaco en notas atenuadas), descripciones puras (`src/core/music/a11y-descriptions.ts`), regiones `aria-live="polite"` alimentadas solo desde telemetría ya limitada y trampa de foco con `Esc` y retorno al disparador (`useDialogFocusTrap`) en todo diálogo modal.

---

## 4. Software Libre (`GPL-3.0-or-later`) y Compatibilidad F-Droid

1. **100% libre y offline:** cero telemetría, analíticas, anuncios o peticiones a servidores externos. Todo el audio se procesa localmente en el dispositivo.
   - **Única excepción, siempre a pedido del usuario:** los *Catálogos Externos* ([Spec 011](./docs/specs/011-catalogos-externos-json.md)) descargan por `https://` el `catalog.json` y las partituras de la URL que el usuario escribe, solo cuando toca el botón correspondiente: sin sincronización automática, sin enviar datos propios y con tope de tamaño. Todo lo demás (incluido el resto de Tablaturas) funciona sin red, y un catálogo también se puede importar como `.zip` local.
   - Ninguna otra función puede hacer pedidos a otros servidores. Pedir archivos del propio sitio (p. ej. para guardarlos en la caché *offline*) no cuenta como pedido externo.
2. **Capa nativa `android/` limpia:** prohibido reintroducir el plugin propietario `com.google.gms:google-services` o dependencias cerradas en `android/build.gradle`; mantené `dependenciesInfo { includeInApk = false; includeInBundle = false }` en `android/app/build.gradle`.
3. **Higiene del repositorio:** nunca subas binarios compilados (`.apk`, `.aab`), llaves privadas (`.jks`, `.keystore`), `local.properties` ni capturas temporales al repositorio.
4. **Política de dependencias ([Spec 023](./docs/specs/023-datos-seguros-y-actualizaciones.md)):**
   - **Vulnerabilidades en producción (`dependencies`, que entran al *bundle* web o al APK):** se corrigen antes del próximo `commit` a `main`. La CI ejecuta `npm audit --omit=dev --audit-level=moderate` y bloquea cualquier vulnerabilidad moderada o superior en producción.
   - **Vulnerabilidades solo de compilación (`devDependencies`, p. ej. `minimatch`/`glob` vía `vite-plugin-pwa`):** se aceptan mientras no exista una versión corregida compatible; deben quedar anotadas en [`ROADMAP.md`](./ROADMAP.md) con su identificador GHSA y revisarse en cada actualización semanal de Dependabot.
   - **Versiones nuevas de dependencias:** solo se instalan paquetes o actualizaciones publicadas hace al menos **2 semanas**.

---

## 5. Verificación Obligatoria Antes de Confirmar / Hacer Push

Antes de cada `commit` y `push` a `main`, ejecutá y verificá con código de salida `0`:

```bash
npm run lint
npm test -- --run
npm run coverage
npm run e2e
VITE_BASE_PATH=/endurend-guitar-toolkit/ npm run build
npm run cap:sync
git status
```

`npm run e2e` corre los recorridos de usuario de Playwright ([Spec 028](./docs/specs/028-pruebas-de-extremo-a-extremo.md)) en `412×915` y `1440×900`: falla ante errores en la consola, pedidos a otros servidores o activos rotos en `/endurend-guitar-toolkit/`. La primera vez instalá el navegador con `npx playwright install chromium`. Sus capturas quedan en `test-results/` (ignorado por git) y sirven para la revisión visual de abajo.

El build de GitHub Pages va **antes** de `cap:sync`: así `dist/` termina compilado con la base `/` que usa Capacitor, y un `npx cap copy` / `cap run` posterior no empaqueta rutas `/endurend-guitar-toolkit/…` (que dejarían el APK en blanco).

**Después de cada `push` a `main`, controlá GitHub Actions** con `gh run list --limit 3` y `gh run watch <id> --exit-status` hasta que terminen los tres flujos del commit (`Tests`, `Deploy PWA to GitHub Pages` y `Build Android APK`). La tarea no está terminada con un flujo en rojo: si falla, mirá el motivo con `gh run view <id> --log-failed` (o `gh api repos/<dueño>/<repo>/actions/jobs/<job>/logs` cuando ese comando no muestra nada) y arreglalo, o anotá el diagnóstico en [`ROADMAP.md`](./ROADMAP.md) si es una falla ajena al cambio (por ejemplo, un test inestable de la CI). Las corridas de las ramas de Dependabot también cuentan: un PR en rojo no se fusiona.

Si modificaste interfaz o estilos (`src/components/`, `src/App.tsx`, `src/index.css`), verificá visualmente tanto escritorio (`1440×900`) como móvil (`412×915`) antes de dar la tarea por finalizada.
