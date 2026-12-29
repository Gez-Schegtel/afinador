# Estado Actual: Por Dónde Retomar

**Última actualización:** 29/12/2026. El desarrollo quedó **en pausa** a pedido del usuario. La app está publicada y funciona; no hay errores conocidos sin arreglar.

Este es el único archivo que hace falta leer para retomar. Resume lo que está repartido en los demás y enlaza el detalle. Si algo no coincide con otro documento, vale el código y después este archivo.

---

## 1. Cómo quedó

| Qué | Estado |
| :--- | :--- |
| Versión en pausa | Etiqueta de git `pausa-2026-12-29` en `main` |
| Web | [gez-schegtel.github.io/endurend-guitar-toolkit](https://gez-schegtel.github.io/endurend-guitar-toolkit/), se publica sola con cada `push` a `main` |
| App de Android | GitHub Actions arma los dos `.apk` en cada `push`, pero **ninguno está publicado** como versión |
| Especificaciones | `51`: `46` implementadas, `4` en progreso (les falta una prueba tuya o la publicación) y `1` descartada |
| Pruebas automáticas | `900` unitarias y `288` recorridos de usuario, todas bien (29/12/2026) |
| Cobertura de líneas | `86.39 %` |
| Vulnerabilidades | `0` (`npm audit`, 29/12/2026) |
| Afinador | Confirmado con guitarra real el 24/12/2026. Punto de retorno: etiqueta `checkpoint-afinador-2026-12-24` |

La última auditoría completa es del 24/12/2026 ([`AUDITORIA.md`](../AUDITORIA.md)). Después se sumaron «Que me escuche» (Spec 050), las cajas completas en afinaciones alteradas (Spec 051), Capacitor `9.2.0`, una revisión de errores y el arreglo de los saltos de compás. Todo está en [`ROADMAP.md`](../ROADMAP.md).

---

## 2. Qué falta, en orden de importancia

### A. Pruebas con el instrumento o el teléfono (solo las puede hacer el usuario)

Los pasos exactos están en [`pendientes-manuales.md`](./pendientes-manuales.md). Ninguna impide usar la app.

| Orden | Prueba | Dónde están los pasos |
| :---: | :--- | :--- |
| 1 | **«Que me escuche»** con acústica, eléctrica y, sobre todo, **bajo**: con bajo no se midió nunca | §4, prueba 17 |
| 2 | **Cajas en Drop D:** que suenen completas y la mano no se estire de más | §4, prueba 18 |
| 3 | **Margen del afinador** (±4 cents) otra vez junto al pedal | §1, paso 8 |
| 4 | **App instalada en Android** (el `.apk`): abre, pide el micrófono, escucha y nada queda tapado. Incluye las 8 pruebas del protocolo | §4 y [`verificacion-android.md`](./verificacion-android.md) |
| 5 | Oído, Progresiones, PDF, guitarra grabada, varias posiciones y Modo Partitura en el teléfono | §4 y §6 |
| 6 | Octavación con guitarra real | §1 |
| 7 | Lector de pantalla (TalkBack, NVDA u Orca) | §2 |
| 8 | Mensajes de almacenamiento en Chrome, instalada y en el `.apk` | §3 |

### B. Publicar la versión `0.1.0` (postergada por el usuario el 24/12/2026, sin fecha)

En orden: las pruebas de Android de arriba, crear la clave de firma, cargar los 4 *Secrets*, subir la etiqueta `v0.1.0` y pedir el alta en F-Droid. Pasos en [`pendientes-manuales.md`](./pendientes-manuales.md) §5 y [Spec 025](./specs/025-android-y-publicacion.md). Hoy no hay ningún *Secret* ni versión publicada.

### C. Trabajo técnico pendiente

- **`Q12`: más pruebas unitarias** de `CatalogsManager.tsx`, `TabsSection.tsx` y los controles del Editor. Hoy los cubren sobre todo los recorridos de Playwright.
- **Archivos al límite:** `PracticePlayer.tsx` tiene `599` de `600` líneas. Si hay que tocarlo, primero hay que sacar algo a otro archivo.

---

## 3. Actualizaciones que esperan

Solo se instalan versiones con al menos 2 semanas de publicadas ([`GEMINI.md`](../GEMINI.md) §4.4). Fechas consultadas el 29/12/2026.

| Qué | Pull request | Se puede desde |
| :--- | :---: | :--- |
| `fflate` `0.8.4` y `@types/react` `19.3.4` | — | Ya |
| Playwright `1.66.1` | `#18` | 31/12/2026 |
| TypeScript `7.1.2` | — | 31/12/2026 |
| `softprops/action-gh-release` `3.1.0` | `#22` | 02/01/2027 |
| Vite `8.4.5` y `@vitejs/plugin-react` `6.4.0` | `#23` | 05/01/2027 |
| Capacitor `9.2.1` (los tres juntos: por separado chocan) | `#19`, `#20`, `#21` | 05/01/2027 |
| `alphaTab` `1.10.0` y `oxlint` `1.100.0` | — | 11/01/2027 |

- Dependabot puede rehacer un pull request con una versión más nueva: mirá la fecha otra vez antes de fusionar.
- `alphaTab` dibuja y toca las partituras: es la que más cuidado pide (recorridos de Tablaturas, PDF y Editor).
- **Ritmo sugerido:** cada 2 o 3 meses, o antes si GitHub avisa de una vulnerabilidad de producción. Alcanza con pedir «hacé el mantenimiento».

---

## 4. Ideas para más adelante

Ninguna está prometida. Cada una necesita su especificación aprobada antes de programar ([`guia-specs.md`](./guia-specs.md)).

**Las que más aprovechan lo que ya hay:**

- **`F13` · Notas en el mástil:** ejercicio para aprender dónde está cada nota. Puede usar el mismo oído que «Que me escuche» (`note-follower.ts`).
- **`F14` · Responder el oído con la guitarra:** en «Oído», tocar la respuesta en vez de elegir un botón.

**Anotadas en especificaciones, como «fuera de alcance»:**

- Escuchar mientras tocás una partitura en Práctica (Spec 050 §4).
- Bajo grabado, como la guitarra, si aparece uno libre y liviano (Spec 048 §4).
- Mover una tablatura ya escrita a otra zona del mástil (Spec 029 §4).
- Usar en Tonalidad los acordes de una partitura de la Biblioteca (Spec 035 §4).
- Rasgueos propios en Progresiones y pasar una progresión a Tablaturas (Spec 036 §4).
- Afinador: respuesta más rápida en las cuerdas agudas y filtro del zumbido eléctrico de 50/60 Hz (Spec 044 §4). Solo si una prueba real muestra que hace falta: el afinador ya anda bien.
- Guardar los navegadores de prueba en la caché de GitHub Actions, si la descarga vuelve a demorar (pasó una vez, el 27/12/2026).

**Descartadas por el usuario, no volver a proponer:** modo piano, ukelele, mandolina, charango y otros instrumentos. La app es para guitarra y bajo.

---

## 5. Cosas que conviene saber

**Límites conocidos y aceptados:**

- Los archivos de TuxGuitar (`.tg`) no se abren: la app explica cómo convertirlos.
- `C2`, `C4` y `C7+` no se leen como acordes, por ambiguos.
- En bajo de 4 cuerdas, la segunda octava de «2 Octavas» va en una sola cuerda.
- En Safari no se pudo probar nada: falta un iPhone, iPad o Mac.
- En afinaciones alteradas, una posición guardada con una versión muy vieja puede abrir la caja de al lado (Spec 051).

**Sospechas sin confirmar** (vistas al leer el código; no se reprodujeron):

- Si el teléfono se bloquea mientras suena una nota en «Que me escuche», «Mi práctica» podría contar esa pausa.
- Al soltar la barra de posición en Práctica podría verse un parpadeo breve.

**Nombre del repositorio (cambiado el 29/12/2026):**

- Ahora es `endurend-guitar-toolkit`. Antes tenía un nombre genérico; se cambió antes de difundir la web y de publicar la app de Android.
- La dirección de la web sale del nombre del repositorio, y el identificador de Android es `org.gezschegtel.endurend`. **No conviene volver a cambiarlos después de publicar:** las instalaciones dejarían de actualizarse.
- Los ajustes se guardan en el navegador con claves que empiezan con `afinador_`. Se dejaron a propósito: cambiarlas borraría lo que cada persona tiene guardado.

**Solo en la computadora del usuario:** las grabaciones de guitarra y los videos con los que se mide el afinador. Nunca se suben al repositorio.

---

## 6. Primeros pasos al retomar

1. Leé este archivo y [`GEMINI.md`](../GEMINI.md) (las reglas del proyecto).
2. Prepará el entorno (Node `24` o mayor):
   ```bash
   git pull
   npm install
   npx playwright install chromium firefox
   ```
3. Comprobá que todo siga bien antes de cambiar nada:
   ```bash
   npm run lint
   npm test -- --run
   npm run e2e
   gh run list --limit 3
   gh pr list
   ```
4. Si pasó mucho tiempo, empezá por el mantenimiento (§3) y revisá `npm audit`.
5. Elegí qué hacer de §2 o §4. Una función nueva empieza por su especificación; un error se arregla directo, con su prueba.
6. Si tocás el afinador, corré `npm run afinador:comparar`: tiene que dar idéntico al punto de retorno.

**Pedidos que ya tienen guía:** «hacé una auditoría» ([`guia-auditoria.md`](./guia-auditoria.md)), «escribí un spec para…» ([`guia-specs.md`](./guia-specs.md)) y «hacé el mantenimiento» (§3).

---

## 7. Dónde está cada cosa

| Documento | Para qué |
| :--- | :--- |
| [`README.md`](../README.md) | Qué hace la app, datos técnicos y comandos |
| [`GEMINI.md`](../GEMINI.md) | Reglas del proyecto y controles antes de subir cambios |
| [`ROADMAP.md`](../ROADMAP.md) | Historia de todo lo hecho |
| [`AUDITORIA.md`](../AUDITORIA.md) | Última auditoría completa (24/12/2026) |
| [`pendientes-manuales.md`](./pendientes-manuales.md) | Pasos de cada prueba manual y de la publicación |
| [`specs/README.md`](./specs/README.md) | Índice de las especificaciones |

> **Mantenimiento:** al retomar, actualizá este archivo cuando algo de §2 a §5 cambie. Si queda viejo, deja de servir.
