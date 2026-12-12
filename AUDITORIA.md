# Auditoría — 05/12/2026 (4.ª revisión completa)

Revisión anterior: 03/12/2026, ver `git show 066e68b:AUDITORIA.md`.

- **Commit analizado:** `066e68b` (`main`)
- **Alcance:** diagnóstico de teoría musical, calidad técnica, CI, seguridad, UI/UX y documentación, sin cambios de código ni specs nuevas ([`docs/guia-auditoria.md`](./docs/guia-auditoria.md)). Por pedido del usuario se pone el foco en errores de teoría musical y en ideas de funcionalidades.
- **Cambios desde la revisión anterior:** `11` commits (`2de55c6..066e68b`): Spec 031 (MIDI con cuerdas), Spec 032 (digitaciones en todo el mástil), auditorías U1–U2, Q7 (parcial) y Q8, Spec 029 (empezar desde una tónica), encabezado HTML de partituras y control de GitHub Actions.

---

## Estado general medido (`066e68b`)

| Qué | Resultado medido | Observaciones |
| :--- | :--- | :--- |
| `npm run lint` (`oxlint`) | Salida `0` | Sin advertencias |
| `npx tsc -b --noEmit` | Salida `0` | Incluye los tests nuevos de Q8 |
| `npm test -- --run` | `93 passed \| 2 skipped (95)` archivos · `451 passed \| 3 skipped (454)` tests | Los omitidos son los `.perf.test.ts` (solo con `VITE_BENCH=1`) |
| `npm run e2e` | `185 passed`, `7 skipped` (`192`) en `4.7m` | Proyectos `movil`, `escritorio`, `firefox-escritorio`, `github-pages` |
| `npm run bench` | `detect()`: `1.192 ms` y `2.306 ms` en dos corridas seguidas (`300` cuadros) | Misma máquina y carga baja: la medición tiene mucho ruido (ver **`Q9`**) |
| Build (`dist/assets`) | `TabsSection` `1651.3 kB`, `alphatab-render.worker` `1225.0 kB`, `alphatab-audio.worklet` `1225.0 kB`, `index` `331.0 kB`, CSS `60.3 kB`, `ChordsSection` `23.9 kB` | El triplicado de alphaTab sigue abierto (**`X4`**) |
| GitHub Actions (`gh run list --limit 15`) | Los `3` flujos en `success` en `066e68b`, `d7041df`, `cb0b514` y `35b6a50` | `Tests` falló `9` veces del `03/12` al `05/12/2026` (ver **`Q9`**) |
| `npm audit --omit=dev` | `found 0 vulnerabilities` | Producción limpia |
| `npm audit` | `6 vulnerabilities (4 moderate, 1 high, 1 critical)` | Solo compilación (**`X5`**) |
| `npm outdated` | Menores: `vite 8.4.1`, `vitest 5.1.2`, `oxlint 1.96.0`, `@playwright/test 1.65.2`, `@vitejs/plugin-react 6.3.1`. Mayor: `@capacitor/* 9.1.0` (instalado `8.6.3`) | Capacitor 9 es un salto mayor: a mano, y con spec si cambia permisos |
| Techos de líneas (`LEGACY_FILE_LINE_CAPS`) | Los `8` archivos *legacy* con margen `0` | Ver **`Q7`** |
| Red (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`) | Solo `src/storage/catalogs-remote.ts` (Catálogos Externos, `https://` validado y con tope) y `src/audio/alphatab-runtime.ts:69` (precarga de activos del propio sitio) | Cumple `GEMINI.md` §4.1 |
| Sueltos en la raíz | `letras_pegadas.png`, `letras_pegadas2.png` (capturas del usuario, sin trackear) | No subir; borrar cuando ya no hagan falta |

### Cobertura de líneas (`npm run coverage` frente a `vite.config.ts`)

| Área | Medido | Conteo | Umbral |
| :--- | :--- | :--- | :--- |
| Global (`lines` / `statements` / `branches` / `functions`) | `81.85%` / `79.98%` / `71.43%` / `76.52%` | `10286 / 12566` | — |
| `src/core/` | `92.04%` | `5457 / 5929` | `90` |
| `src/storage/` | `75.95%` | `597 / 786` | `70` |
| `src/audio/` | `86.63%` | `855 / 987` | `50` |
| `src/shell` + `src/navigation/` | `88.44%` | `398 / 450` | — |
| `src/{components,sections}/` | `67.39%` | `2962 / 4395` | `40` (subirlo queda a decisión del usuario) |

## Cómo se verificó

- Se corrió todo el checklist de `GEMINI.md` §5 sobre `066e68b` (todo con salida `0`), más `npm run bench`, `npm audit`, `npm outdated` y `gh run list` / `gh api .../actions/jobs/<id>/logs` para las corridas fallidas.
- **Teoría musical:** barrido automático temporal (no versionado) sobre el núcleo puro:
  - las `17` raíces del diccionario × todas las escalas del catálogo: fórmula frente a intervalos, alturas escritas, letras distintas en las heptatónicas, notas características, acorde pedal dentro de la escala, armonización en tríadas y cuatríadas, armaduras, relativas y progresiones modales;
  - los `45` tipos de acorde × `17` raíces: alturas, letras distintas e identificación en posición fundamental y en 1.ª inversión;
  - las `33` afinaciones del catálogo (alturas MIDI);
  - los `26` ejercicios de fábrica: clases de altura usadas frente al título, armadura, compás y afinación.
- Revisión manual de los casos que marcó el barrido y de las reglas de Spec 005 / 016 que los explican.
- **Revisión anterior:** `T8`, `X6`, `Q8`, `U1`, `U2` y `D1–D5` resueltos (detalle en la revisión del 03/12/2026, ver git). Siguen abiertos `Q5`, `Q7` (parcial), `X4` y `X5`.

---

## 1. Teoría musical

**Resultado general:** sin errores en escalas diatónicas, menor armónica, menor melódica y sus modos, pentatónicas, blues, simétricas, acordes del diccionario (ortografía y alturas en las `17` raíces), afinaciones del catálogo, armaduras ni contenido de los ejercicios de fábrica. Los hallazgos se concentran en la escala alterada y en el orden de lecturas del identificador.

### T9 · El identificador antepone un acorde incompleto a la tríada completa en 1.ª inversión

- **Prioridad:** Alta
- **Estado:** Resuelto (08/12/2026, [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md) `Implementado`)
- **Ubicación:** [`src/core/music/chord-identify.ts:166-173`](./src/core/music/chord-identify.ts#L166-L173), regla de [Spec 016](./docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md) §2.1 citada en [Spec 005](./docs/specs/005-identificador-de-acordes.md) §5; test que la fija: [`src/core/music/chord-identify.test.ts:34-37`](./src/core/music/chord-identify.test.ts#L34-L37)
- **Evidencia:** el orden pone «raíz en el bajo» antes que «menos grados omitidos». Por eso, cualquier tríada menor o disminuida en 1.ª inversión se nombra primero como un acorde de sexta **sin 5.ª**:
  - `C E A` (Am/C) → 1.ª lectura `C6 sin 5`, después `Am/C`;
  - `F A D` (Dm/F) → `F6 sin 5`, después `Dm/F`;
  - `E♭ G C` (Cm/E♭, también con notas dobladas) → `E♭6 sin 5`;
  - `E♭ G♭ C` (C°/E♭) → `E♭m6 sin 5`;
  - `E♭ G C D` (Cm(add9)/E♭) → `E♭maj13 sin 5, 9`.

  Las tres notas de Am/C forman una tríada completa; un «C6» al que le falta la 5.ª es una lectura mucho menos probable. Las tríadas mayores en inversión (`C/E`, `G/B`) salen bien porque no tienen esa alternativa. Formas muy comunes en guitarra (Am/C, Dm/F, Em/G) reciben un nombre principal engañoso.
- **Propuesta de arreglo:** ordenar primero por grados omitidos (lectura completa antes que incompleta) y recién después por raíz en el bajo. Así `C E G A` sigue siendo `C6` antes que `Am7/C` (las dos completas) y `C E A` pasa a ser `Am/C` antes que `C6 sin 5`. Revisar los tests de `chord-identify.test.ts` y del e2e de Acordes que fijan el orden actual.
- **Spec sugerida:** cambia una regla escrita de Spec 016 §2.1 / Spec 005 §5. **Escrita el 07/12/2026:** [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md) (`Borrador`), con la regla acotada a tríadas: la propuesta de arriba cambiaba `2264` de `11357` digitaciones y empeoraba formas comunes como `C7sus4` sin 5.ª.

### T10 · Escala alterada: ortografía con letras repetidas que rompe su armonización y sus números romanos

- **Prioridad:** Alta
- **Estado:** Resuelto (08/12/2026, [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md) `Implementado`)
- **Ubicación:** [`src/core/music/scales.ts:284-294`](./src/core/music/scales.ts#L284-L294) (fórmula `1 b2 #2 3 b5 #5 b7`) y [`src/core/music/harmony.ts`](./src/core/music/harmony.ts) (`harmonizeScale` apila `d, d+2, d+4, d+6` sobre las notas escritas y numera por índice de grado)
- **Evidencia:** con esa fórmula, la escala de Do alterada se escribe `C D♭ D♯ E G♭ G♯ B♭` (dos Re, dos Sol, sin Fa ni La). Como la armonización apila «una nota sí, una no» sobre esas notas, los acordes del panel de armonía quedan mal escritos y mal numerados:
  - `iø7 = Cm7♭5` con notas `[C D♯ G♭ B♭]` (la 3.ª escrita como 2.ª aumentada);
  - `♯iii7 = D♯m7` con notas `[D♯ G♭ B♭ D♭]`;
  - `IV+maj7 = Emaj7♯5`: Mi está a una 3.ª mayor de Do, no es un IV; `♯VI7 = G♯7`: Sol♯ es un ♯V;
  - desde La♯ empeora: `♯iii7 = B𝄪m7 [B𝄪 E G♯ B]` (un «Si doble sostenido menor» con un Si natural adentro) y `♭ii(maj7) = Bm(maj7) [B C𝄪 E𝄪 A♯]`.

  Las alturas (clases de altura) son correctas en todos los casos; lo que falla es la ortografía y el número romano que ve el usuario.
- **Propuesta de arreglo:** escribir la escala con siete letras distintas, como 7.º modo de la menor melódica (`1 ♭2 ♭3 ♭4 ♭5 ♭6 ♭7` → `C D♭ E♭ F♭ G♭ A♭ B♭`), y mostrar aparte las etiquetas de jazz (`♭9 ♯9 3 ♯11 ♭13`) en los grados característicos y en el acorde pedal `7♯5♯9`. Así la armonización queda `iø7 = Cm7♭5 [C E♭ G♭ B♭]`, `♭ii(maj7) = D♭m(maj7)`…, igual que en el resto de los modos. Para raíces como La♯, extender a las dobles alteraciones repetidas la regla de raíz enarmónica más simple que `spellScale` ya aplica a las triples.
- **Spec sugerida:** cambio de teoría musical (escala y armonía), agrupando `T10` y `T11`: [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md) (`Borrador`, 07/12/2026).

### T11 · Detalles menores de ortografía enarmónica en armonía y relativas

- **Prioridad:** Baja
- **Estado:** Resuelto (08/12/2026, [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md) `Implementado`)
- **Ubicación:** [`src/core/music/harmony.ts`](./src/core/music/harmony.ts) (`harmonizeScale`, `relativeScales`)
- **Evidencia:**
  - doble armónica de Do, grado iii: notas `[E G B D♭]` con cifrado `Em6`. `Em6` se escribe `E G B C♯`; con `D♭` es una cuatríada «menor con 7.ª disminuida». El cifrado es la convención práctica, pero las notas y el nombre no coinciden;
  - disminuidas simétricas: la semitono-tono lista sus raíces equivalentes como `Do, Re♯, Fa♯, La` y la tono-semitono como `Do, Mi♭, Sol♭, La`: el mismo grupo con ortografías mezcladas.
- **Propuesta de arreglo:** cuando el cifrado del catálogo no coincide con las notas escritas, escribir las notas según el cifrado (o indicar la enarmonía); usar una sola ortografía (la más simple respecto de la raíz) para las raíces simétricas.
- **Spec sugerida:** junto con `T10`.

---

## 2. Técnico

### Q9 · Pruebas inestables en la CI y en local

- **Prioridad:** Media
- **Estado:** Resuelto (12/12/2026): favoritos, barridos de `voicings.test.ts` y `npm run bench` el 07/12/2026; el error de alphaTab el 12/12/2026 (era un error real de «Solo Tab» con batería, ver la evidencia)
- **Ubicación:** [`e2e/pdf.spec.ts`](./e2e/pdf.spec.ts), [`e2e/mono.spec.ts:83`](./e2e/mono.spec.ts#L83), [`e2e/persistencia.spec.ts:38`](./e2e/persistencia.spec.ts#L38), [`src/core/music/voicings.test.ts`](./src/core/music/voicings.test.ts) y [`vite.config.ts:119`](./vite.config.ts#L119) (`testTimeout: 30000`)
- **Evidencia:**
  - `Tests` falló `9` veces entre el `03/12` y el `05/12/2026` (entre otras, corridas `47497627355`, `47411541332`, `47411519317`, `47411471886` y `47271084638`), siempre en el trabajo `e2e`. El caso repetido fue `pdf.spec.ts` «ejemplo de fábrica más largo (14 compases)»: `Expected: "11520"`, `Received: "11521"` en la posición restaurada. **Corregido el 05/12/2026** (`066e68b`): el test acepta ±1 tick (unos `0,5 ms`).
  - `persistencia.spec.ts` «favoritos de la biblioteca (IndexedDB)» falló una vez en la rama de Dependabot `playwright/test-1.65.2` (`toHaveCount`) y pasó al reintentar.
  - `voicings.test.ts`: los dos barridos completos tardan `4768 ms` y `4551 ms` solos; con `npm run coverage` en paralelo uno superó el tope de `30 s` una vez (`31.5 s`) y pasó al repetir.
  - *Sospecha:* `mono.spec.ts` «mono desde #/tablaturas» falló en `47497627355` con `[AlphaTab][Worker] TypeError: Cannot read properties of undefined (reading 'staves')` en `_renderScore`. Parece un render pedido con un índice de pista que ya no existe (cambio de partitura mientras el *worker* dibuja). **Verificado el 12/12/2026:** no era un cambio de partitura, sino el modo «Solo Tab» guardado al abrir una pista de batería (que no tiene tablatura): alphaTab se quedaba sin pentagramas y la partitura quedaba en blanco con el error. Se reproducía siempre; corregido con el pentagrama de percusión para la batería y una prueba e2e.
  - `npm run bench` dio `1.192 ms` y `2.306 ms` en dos corridas seguidas: así no sirve para detectar regresiones menores al doble.
- **Propuesta de arreglo:** en `persistencia.spec.ts`, esperar el estado guardado (por ejemplo, el contador de favoritos) antes de recargar; partir los barridos de `voicings.test.ts` por instrumento o darles un tope propio; reproducir el error de `staves` cambiando de partitura durante el render y filtrar las pistas pedidas contra la partitura actual en `alphatab-runtime.ts`; informar la mediana de varias corridas en `npm run bench`.
- **Spec sugerida:** mejora interna de pruebas bajo [Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md) (sin spec nueva).

### Q5 · Publicación Android firmada y verificación en hardware real pendientes (heredado)

- **Prioridad:** Alta
- **Estado:** Confirmado
- **Ubicación:** [`android/app/build.gradle`](./android/app/build.gradle), [`.github/workflows/build-apk.yml`](./.github/workflows/build-apk.yml) y [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md)
- **Evidencia:** la CI compila los APK `fullRelease` y `offlineRelease` (`Build Android APK` en `success` en `066e68b`), pero siguen pendientes los *Secrets* de firma, el tag `v0.1.0`, las 8 pruebas en teléfono real de [`docs/verificacion-android.md`](./docs/verificacion-android.md) (más el PDF de Spec 030) y el alta en F-Droid. Bloquea el primer release.
- **Propuesta de arreglo:** ejecutar las pruebas manuales, cargar los 4 *Secrets*, crear `v0.1.0` y abrir la solicitud en `fdroiddata`.
- **Spec sugerida:** seguimiento operativo de [Spec 025](./docs/specs/025-android-y-publicacion.md) (sin cambios de arquitectura).

### X5 · Vulnerabilidades de compilación (`cross-spawn` crítica y `tar` alta)

- **Prioridad:** Media
- **Estado:** Resuelto (12/12/2026): `tar` `8.0.2`, `glob` `14.0.6`, `cross-spawn` `7.1.1` y `minimatch` `11.0.10` con `overrides` (las dos últimas antes de cumplir las 2 semanas, por pedido del usuario); `npm audit` = `0`.
- **Ubicación:** `package-lock.json` (`devDependencies`, vía `@capacitor/cli` y `vite-plugin-pwa`)
- **Evidencia:** `npm audit` = `6 vulnerabilities (4 moderate, 1 high, 1 critical)`; producción `0`.
  - `cross-spawn` instalado `7.0.6` (crítica: `GHSA-ghv9-86vm-4v8m`, `GHSA-m6qr-m48x-3xhh`, `GHSA-w3gc-668g-rf8f`): `7.1.2` y `8.0.0` publicadas el `29/11/2026` → elegibles desde el **`13/12/2026`**.
  - `tar` instalado `7.5.24` (alta: `GHSA-25mm-r35j-6hgm`, `GHSA-mhqm-9wj8-w7r4`, `GHSA-jmj2-9c5q-vw73`, `GHSA-hqgx-p3r3-2cfg` y otros): `8.1.1` y `8.1.2` publicadas el `03/12/2026` → elegibles desde el **`17/12/2026`** (`8.1.3`, del `05/12/2026`, desde el `19/12/2026`).
  - `glob` (instalados `11.1.0` y `14.0.6`; `GHSA-3g3m-2fjr-6pw4`, `GHSA-c6wh-w8c3-cv3g`) y `minimatch` (`5.1.9`, `10.2.6` y `11.0.9`; `GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`, `GHSA-3924-r96c-gp9w`): `glob 14.0.7` (`29/11/2026`) y `minimatch 11.0.10` (`30/11/2026`) son elegibles desde el `13–14/12/2026`; falta confirmar que `workbox-build` acepte esas versiones.
- **Propuesta de arreglo:** prompt 30 del ROADMAP a partir del `17/12/2026` (`npm audit fix` sin `--force`, o `overrides`), verificando `cap:sync` y el APK de la CI.
- **Spec sugerida:** mantenimiento bajo [Spec 023](./docs/specs/023-datos-seguros-y-actualizaciones.md) (sin spec nueva).

### Q7 · Archivos *legacy* al límite de líneas (heredado)

- **Prioridad:** Media
- **Estado:** Resuelto (12/12/2026): los `8` archivos quedaron por debajo de `600` líneas y `LEGACY_FILE_LINE_CAPS` está vacío. Cada uno sigue exportando lo mismo (reexporta lo que se movió), así que ningún import cambió. Se verificó con fotos de referencia tomadas antes de dividir: `720` ejercicios de escala, los `26` ejemplos de fábrica con su MusicXML, compases y línea de tiempo del metrónomo, `192` variantes del mástil y `678` pasos del reproductor de Práctica dieron idénticos, y `16` capturas de pantalla (móvil y escritorio) coincidieron píxel a píxel.
- **Ubicación:** [`src/file-size.test.ts:27`](./src/file-size.test.ts#L27)
- **Evidencia:** margen `0` en los `8` techos: `scale-generator.ts 1557`, `PracticePlayer.tsx 1489`, `factory-examples.ts 1144`, `meters.ts 1012`, `ScaleNeckMap.tsx 766`, `musicxml-exporter.ts 713`, `commands.ts 677` y `MetronomeSection.tsx 654`. Cualquier línea nueva en esos archivos obliga a extraer código antes. `T9`–`T11` tocan `chord-identify.ts`, `scales.ts` y `harmony.ts`, que no tienen techo.
- **Propuesta de arreglo:** dividir cada archivo cuando una spec lo necesite (como se hizo con `ScaleGym.tsx` y `scale-fingering.ts`).
- **Spec sugerida:** refactor interno sin spec (`GEMINI.md` §1.2).

### X4 · Empaquetado triplicado de `@coderline/alphatab` (heredado)

- **Prioridad:** Baja
- **Estado:** Resuelto (12/12/2026): el *worker* y el *worklet* comparten el núcleo publicado por alphaTab (`alphatab/js-<hash>/alphaTab.core.min.mjs`, `1206 kB`); el registro de práctica ya no arrastra alphaTab al metrónomo ni al precache (`2186` → `793 KiB`), y Tablaturas vuelve a abrir sin conexión (`ignoreVary`). Pruebas en `e2e/tablaturas-motor.spec.ts`.
- **Ubicación:** [`src/audio/alphatab-runtime.ts`](./src/audio/alphatab-runtime.ts) y [`vite.config.ts`](./vite.config.ts)
- **Evidencia:** `TabsSection` `1651.3 kB` + `alphatab-render.worker` `1225.0 kB` + `alphatab-audio.worklet` `1225.0 kB`: tres copias del motor. Quedan fuera del precache inicial, pero pesan en la primera visita a Tablaturas y en el APK.
- **Propuesta de arreglo:** *entry points* más delgados para el *worker* y el *worklet*, o esperar una versión de alphaTab que separe render, audio y núcleo.
- **Spec sugerida:** optimización interna bajo [Spec 022](./docs/specs/022-calidad-de-codigo-y-tests.md) / [Spec 023](./docs/specs/023-datos-seguros-y-actualizaciones.md).

---

## 3. UI/UX

### U3 · El nombre completo de la posición se corta en el selector de escritorio (Spec 029)

- **Prioridad:** Baja
- **Estado:** Resuelto (07/12/2026): el usuario eligió el nombre sin la forma también en escritorio
- **Ubicación:** [`src/components/tabs/gym/ScaleGymControls.tsx`](./src/components/tabs/gym/ScaleGymControls.tsx) (`.gym-position-select`) y [Spec 029](./docs/specs/029-escalas-empezar-desde-una-tonica.md) §6
- **Evidencia:** en `1440×900` la columna de controles mide `380 px` y el nombre «Posición N · trastes a–b · desde X.ª cuerda, traste F · forma de Y» no entra; en móvil ya se omite «forma de Y».
- **Propuesta de arreglo:** usar también en escritorio el nombre sin la forma (la forma sigue visible en el mapa del mástil), o ensanchar la columna.
- **Spec sugerida:** ajuste visual chico (sin spec), una vez que el usuario elija.

### U4 · El Beat-Mapper habla en términos técnicos

- **Prioridad:** Baja
- **Estado:** Resuelto (07/12/2026): textos nuevos y test de regresión
- **Ubicación:** [`src/components/tabs/BeatMapperView.tsx`](./src/components/tabs/BeatMapperView.tsx)
- **Evidencia:** el título dice «Beat-Mapper Manual + WSOLA (Sin SharedArrayBuffer · Cero IA)», el control se llama «Velocidad WSOLA» y el aviso al guardar es «Sincronización guardada en IndexedDB.». Para quien toca, «WSOLA», «SharedArrayBuffer» e «IndexedDB» no dicen nada.
- **Propuesta de arreglo:** por ejemplo, «Sincronizar con tu audio», «Velocidad (sin cambiar la afinación)» y «Sincronización guardada en este dispositivo.».
- **Spec sugerida:** textos (sin spec).

---

## 4. Documentación y proceso

- **`D6` · Control de GitHub Actions (resuelto el 05/12/2026):** ningún documento pedía revisar las Actions después del push, y `Tests` quedó en rojo `9` veces sin que se notara. `GEMINI.md` §5 y `CLAUDE.md` ahora piden `gh run list` / `gh run watch` hasta ver los tres flujos en verde.
- Sin otras inconsistencias: el estado de las specs, la tabla de `docs/prompts-implementacion.md` (prompts `28` y `29` en `✓`; el `30` pendiente hasta el `17/12/2026`) y el ROADMAP coinciden con el código.

---

## 5. Ideas de funcionalidades

Ideas apoyadas en lo que ya existe en el núcleo puro; cada una necesita su spec (`GEMINI.md` §1.2). **07/12/2026:** escritas en `Borrador` como Specs [034](./docs/specs/034-entrenamiento-auditivo.md) (F7), [035](./docs/specs/035-tonalidad-a-partir-de-acordes.md) (F8), [036](./docs/specs/036-progresiones-para-acompanar.md) (F9), [037](./docs/specs/037-registro-de-practica-local.md) (F10) y [038](./docs/specs/038-ukelele-mandolina-y-charango.md) (F11). El 07/12/2026 el usuario aprobó la 033–037 y la 039, y descartó la 038 (F11). Van ordenadas por valor para quien estudia frente al esfuerzo estimado.

### F7 · Entrenamiento auditivo (intervalos, acordes y modos)

- **Qué:** un ejercicio que toca un intervalo, un acorde o una escala con el sintetizador ya integrado y pide reconocerlo, con niveles (3.ª mayor/menor → todos los intervalos; mayor/menor → séptimas; jónico/eólico → los 7 modos).
- **Por qué:** la app enseña a tocar y a nombrar, pero no a **oír**. Ya existen `intervalName`, el catálogo de acordes, `spellScale`, `chordStrumMidis` y la reproducción de Tablaturas. Funciona sin red.

### F8 · «¿En qué tonalidad estoy?» a partir de acordes

- **Qué:** el usuario elige de 2 a 6 acordes (o los toma del identificador) y la app propone las tonalidades y modos que los contienen, con la función armónica de cada acorde, y abre la escala en el Gimnasio.
- **Por qué:** es la pregunta inversa de `harmonizeScale` / `compatibleChords`, ya implementadas y probadas; conecta Acordes con Escalas.

### F9 · Progresiones para acompañar en Acordes

- **Qué:** armar una progresión (por grados o por cifrados) y reproducirla en bucle con el metrónomo y un rasgueo simple, con transposición y capo.
- **Por qué:** el metrónomo, el capo (`capo.ts`), `chordStrumMidis` y las progresiones modales ya existen por separado; hoy, para practicar sobre una progresión, hay que escribirla en el editor de Tablaturas.

### F10 · Registro de práctica local

- **Qué:** tiempo practicado por día y por ejercicio, y la evolución del BPM alcanzado con el entrenador de velocidad (`speed-trainer.ts`), guardado solo en el dispositivo e incluido en el backup.
- **Por qué:** motiva y muestra el progreso sin telemetría; el historial de la biblioteca y el backup ya existen.

### F11 · Más instrumentos de cuerda (ukelele, mandolina, charango)

- **Qué:** afinaciones y diapasón para instrumentos con cuerdas reentrantes o dobles.
- **Por qué:** amplía el público con poco núcleo nuevo, pero toca afinaciones, digitaciones, identificador y tablaturas (cuerdas que no van de grave a agudo): es la idea de mayor esfuerzo.

---

## Orden sugerido

1. **`Q5`**: bloquea el release `v0.1.0` (pruebas en teléfono real, firma y F-Droid).
2. ~~**`T9`** y **`T10`** (con `T11`)~~: resueltos el 08/12/2026 con la [Spec 033](./docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md).
3. ~~**`X5`**~~: resuelto el `12/12/2026` (`npm audit` = `0`).
4. ~~**`Q9`**~~: resuelto el 12/12/2026 (el error `staves` era «Solo Tab» con batería).
5. **`U3`** y **`U4`**: ajustes chicos de texto y maquetación.
6. Ideas **`F7`–`F11`**: resueltas después de esta revisión (F7–F10 implementadas como Specs 034–037; F11 descartada, Spec 038).
7. ~~**`Q7`**~~ y ~~**`X4`**~~: resueltos el `12/12/2026`.

---

## Último ID usado por prefijo

| Prefijo | Área | Último ID usado | Abiertos actualmente |
| :--- | :--- | :--- | :--- |
| `T` | Teoría musical | `T11` | *(ninguno)* |
| `P` | Posiciones y diapasón | `P3` | *(ninguno)* |
| `M` | Metrónomo y ritmo | `M2` | *(ninguno)* |
| `X` | Exportación, importación, seguridad y bundle | `X6` | *(ninguno)* |
| `Q` | Calidad de código, pruebas y publicación | `Q9` | `Q5` |
| `F` | Funcionalidades, catálogo y biblioteca | `F11` | *(ninguno: F7–F10 implementadas, F11 descartada)* |
| `I` | Identificador (revisión 1) | `I1` | *(ninguno)* |
| `U` | Interfaz, UX y accesibilidad | `U4` | *(ninguno)* |
| `D` | Documentación, Fastlane e higiene | `D6` | *(ninguno)* |
