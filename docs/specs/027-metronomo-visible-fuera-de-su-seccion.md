# Spec 027 — Metrónomo Visible y Controlable Fuera de su Sección

- **ID:** `027`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-03`
- **Áreas afectadas:**
  - Shell: `src/App.tsx`, `src/shell/MetronomeContext.tsx`
  - UI: nuevos `src/components/metronome/MetronomeMiniBar.tsx` (barra y estado en la navegación) y `MetronomeBeatLed.tsx` (LED), `index.css`
  - Tablaturas: `PracticePlayer.tsx` (aviso al detener el metrónomo)
- **Depende de:** [Spec 004](./004-metrónomo.md), [Spec 006](./006-navegacion-por-secciones.md) (el metrónomo vive a nivel de la app) y [Spec 017](./017-metronomo-configurable.md)
- **Origen:** pedido del usuario del 03/12/2026.

> **Pedido original:** «Cuando se está en el metrónomo y se pasa a otro modo, el metrónomo sigue sonando. ¿Te parece bien este comportamiento o debería cambiar esto?»

---

## 1. Problema / Motivación

Que el metrónomo siga sonando al cambiar de sección **es intencional** ([Spec 006](./006-navegacion-por-secciones.md) §2 y criterio 2): sirve para practicar acordes o leer el diccionario con pulso. Ya se detiene solo en dos casos:

- al activar el micrófono del afinador, que si no captaría los clics (aviso: «Se detuvo el metrónomo para que el micrófono no capte sus clics.»);
- al reproducir una tablatura (`AudioArbitrator`, conflicto `tabs ↔ metronome`).

El problema real es otro: **fuera de su sección el metrónomo es invisible.**

1. Ninguna parte de la interfaz indica que está sonando ni a qué tempo.
2. Para detenerlo hay que volver a la sección Metrónomo.
3. Si el volumen del teléfono está bajo o se usan auriculares, el usuario puede no saber de dónde sale el clic.

Se conserva el comportamiento actual y se resuelven estos tres puntos.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Indicador en la navegación

Mientras el metrónomo suena, la pestaña **«Metrónomo»** de la barra de secciones muestra un LED pequeño:

- destella en cada pulso, en ámbar y en verde en el tiempo acentuado, igual que la grilla de LEDs de la sección;
- con `prefers-reduced-motion: reduce`, el LED queda encendido fijo, sin destellos (`GEMINI.md` §3.4);
- el enlace suma al nombre accesible el estado: «Metrónomo (sonando a 120 BPM)».

El indicador también se ve dentro de la sección Metrónomo, para que el estado sea coherente en todas.

### 2.2 Barra mínima de control

Cuando el metrónomo suena **y la sección activa no es Metrónomo**, aparece una barra fina debajo de la navegación:

```
● Metrónomo · 120 BPM · 4/4                [■ Detener]
```

- **«■ Detener»** detiene el metrónomo sin cambiar de sección.
- Tocar el texto («Metrónomo · 120 BPM · 4/4») lleva a `#/metronomo`.
- La barra desaparece al detenerse, sea por el botón, por el micrófono o por una tablatura.
- No incluye otros controles (BPM, compás): para eso está la sección.

**Celular (`< 900px`):**

- la barra ocupa el ancho completo de la columna;
- el botón y el enlace tienen áreas táctiles de al menos `44 × 44 px` ([Spec 024](./024-accesibilidad.md));
- el contenido de la sección se desplaza hacia abajo; nada queda tapado (la barra no es `position: fixed`).

**Escritorio (`>= 900px`):**

- la misma barra, alineada con el ancho de la consola;
- las adaptaciones van dentro de `@media (min-width: 900px)` en `src/index.css`.

### 2.3 Avisos

- Al aparecer la barra, una región `aria-live="polite"` anuncia una sola vez «El metrónomo sigue sonando». No se anuncia cada pulso.
- Cuando una tablatura detiene el metrónomo, se muestra el mismo tipo de aviso que ya muestra el afinador: «Se detuvo el metrónomo para reproducir la tablatura.»

### 2.4 Persistencia / Estado

Sin estado nuevo. La barra y el LED se derivan de `MetronomeController.running` y `settings`.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/shell/MetronomeContext.tsx`:** ya expone `running`, `settings`, `stop()` y `getVisualClick()`. No cambia la API.
- **LED de la navegación:** se dibuja leyendo `getVisualClick()` dentro de `requestAnimationFrame` y escribiendo directamente en el elemento (clase o `data-` atributo) por `ref`. **No dispara renders de React por pulso** (`GEMINI.md` §3.1). El bucle `rAF` corre solo mientras `running` es `true`.
- **Nuevo `MetronomeMiniBar.tsx`:** se renderiza en `App.tsx` entre `<nav>` y `<Suspense>`, dentro de `MetronomeProvider`. Se re-renderiza solo cuando cambian `running`, `bpm` o el compás.
- **Aviso al reproducir tablaturas:** el reproductor ya llama a `audioArbitrator.acquire('tabs')`, que devuelve los canales detenidos. Si incluye `metronome`, se muestra el aviso de §2.3.
- **Contraste:** el LED usa `--led-amber` y `--led-green` sobre el fondo de la barra (`--bg-panel`), pares ya cubiertos por `src/a11y-contrast.test.ts`.
- Sin cambios en el DSP ni en `MetronomeEngine`.

---

## 4. Fuera de Alcance

- **Detener el metrónomo al salir de su sección.** Se descarta: rompe el uso de practicar acordes con pulso, y la barra resuelve el problema de no poder detenerlo. Si más adelante se quiere, sería una preferencia opcional, desactivada por defecto.
- Cambiar BPM, compás o volumen desde la barra.
- Un atajo de teclado global para detener el metrónomo: la tecla `Espacio` ya lo hace dentro de su sección y las letras libres chocan con los atajos del editor de tablaturas.
- Notificación del sistema operativo o control en la pantalla de bloqueo de Android.

---

## 5. Criterios de Aceptación y Tests

- [x] `MetronomeMiniBar.test.tsx`:
  - no se muestra con el metrónomo detenido ni dentro de la sección Metrónomo;
  - se muestra con el metrónomo sonando en Afinador, Acordes y Tablaturas, con BPM y compás correctos;
  - «■ Detener» llama a `stop()` y la barra desaparece;
  - el enlace apunta a `#/metronomo`.
- [x] El enlace «Metrónomo» de la navegación incluye «(sonando a N BPM)» en su nombre accesible solo mientras suena (`MetronomeMiniBar.test.tsx` y `e2e/metronomo.spec.ts`).
- [x] El LED no provoca renders de React por pulso (`<Profiler>` con cuadros simulados de `requestAnimationFrame`: el contador no cambia entre pulsos).
- [x] Con `prefers-reduced-motion: reduce`, el LED queda fijo (test unitario y `e2e/accesibilidad.spec.ts`, sin animaciones en curso).
- [x] Reproducir una tablatura con el metrónomo en marcha lo detiene y muestra el aviso de §2.3 (`e2e/metronomo.spec.ts`).
- [x] Verificación visual en móvil (`412×915`) y escritorio (`1440×900`) con las capturas de `e2e/capturas.spec.ts`.
- [x] Actualización de `README.md`, `ROADMAP.md` y cambio de estado de este spec a `Implementado`.
