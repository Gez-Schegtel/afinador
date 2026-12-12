# Spec 042 — Afinador sin Desplazamiento en el Celular: Ajustes en un Panel desde Abajo

- **ID:** `042`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-11`
- **Áreas afectadas:**
  - Interfaz móvil (`< 900px`): `src/sections/TunerSection.tsx`, `src/components/tuner/TunerControlsColumn.tsx`, `src/components/TargetNoteControl.tsx` (`TuningStringButtons` aparte), componente nuevo `src/components/tuner/TunerSettingsSheet.tsx`, `src/index.css` (solo fuera de `@media (min-width: 900px)`)
  - Indicador: `src/components/TunerGauge.tsx` (texto en espera; el dibujo en `<canvas>` sigue igual)
  - Cabecera: `src/App.tsx` (botón «Atajos» en celulares angostos, §2.1)
- **Depende de:** [Spec 002](./002-afinaciones.md) (modo Manual y afinaciones), [Spec 024](./024-accesibilidad.md) (diálogos con trampa de foco, áreas táctiles de `44 × 44 px`), [Spec 028](./028-pruebas-de-extremo-a-extremo.md) (E2E en `412×915` y `1440×900`)
- **Origen:** pedido del usuario del 11/12/2026: «La experiencia no es buena en el teléfono porque hay que escrollear hacia abajo para iniciar el afinador y eso confunde» y «¿hay alguna forma para no tener que escrollear en el teléfono? A lo mejor que las opciones salgan en un popup». Eligió el **panel desde abajo** y pidió que no cambie la experiencia en la computadora.

---

## 1. Problema / Motivación

En el celular, el botón **«ACTIVAR AFINADOR»** queda debajo del borde de la pantalla. Lo tapan los ajustes que casi nunca se tocan (modo, calibración, curva, avisos y Octavación), y el texto del indicador dice «Activá el pedal abajo». Medido en el E2E (alto de ventana):

| Ventana | Cabecera + navegación | Indicador | Botón «ACTIVAR AFINADOR» | Alto de la página |
| :--- | :--- | :--- | :--- | :--- |
| `412×915` | `12–141` | `153–609` | `1054–1110` | `1124` |
| `390×844` | `12–197` | `209–665` | `1110–1166` | `1180` |
| `360×640` | `12–244` | `256–712` | `1157–1213` | `1227` |

En un Android real, la barra del navegador le quita además unos `60–110 px` al alto visible. En `360×640`, la cabecera y el indicador solos ya pasan el alto de la pantalla. En escritorio (`1440×900`) la página mide `900` de `900`: entra entera y no hay problema.

## 2. Propuesta Funcional y UX

### 2.1 Celular (`< 900px`): pantalla principal sin desplazamiento

De arriba hacia abajo, todo dentro del alto visible:

1. Cabecera y navegación de secciones (como hoy).
2. **Indicador** (aguja, LEDs, estroboscopio y lecturas «Desviación / Medido / Ref»). Su alto se adapta a la ventana: el tamaño actual en pantallas altas y más chico en las bajas, con un mínimo legible. Se recorta primero el espacio vacío debajo de la aguja.
3. **Solo en modo Manual:** la fila de botones de las cuerdas, porque se usa mientras se afina.
4. Una fila con **«⚙ Ajustes»** y un resumen de lo elegido («Automático · A4 440 Hz» o «Manual · Guitarra de 6 · Estándar · A4 440 Hz», cortado con «…» si no entra). En modo Manual, a su derecha, **«🔊 E2»** toca el tono de referencia (nombre accesible «Tono de referencia (E2)»).
5. **Botón «ACTIVAR / DETENER AFINADOR»**, ancho completo, como hoy.

- El texto del indicador en espera pasa de «Activá el pedal abajo» a «Tocá «Activar afinador» para empezar» (en Manual, «Modo manual · Tocá «Activar afinador»»), también en escritorio.
- **Pantallas bajas (alto `<= 760 px`):** el estroboscopio pasa de `30` a `24 px`, el espacio de la nota de `98` a `80 px`, el relleno del visor a `10 px`, los espacios entre bloques de `12` a `8 px` y el mínimo del arco de `96` a `84 px`. En la CI (otras fuentes) `360×740` en Manual se había pasado `1 px` con mínimo `96`; con `84` quedan `8 px` de margen.
- **Cabecera en celulares angostos (`< 412 px`):** el botón «Atajos de teclado» se lee «Atajos» (nombre accesible completo), así la cabecera entra en una línea y no en dos (`121` → `65 px` de alto en `360` y `390 px` de ancho).
- **«Curva de afinación» encendida:** la curva va debajo del indicador, y el indicador se achica para dejarle lugar. Si en una pantalla muy baja no entra, se acepta desplazar (es una opción que el usuario activa).
- **Octavación** (procedimiento guiado de varios pasos) y el **modo guiado** reemplazan la pantalla mientras duran; en celulares chicos pueden necesitar desplazamiento.

### 2.2 Panel de ajustes desde abajo

- **«⚙ Ajustes»** abre un panel que sube desde el borde inferior. Ocupa como máximo el `85 %` del alto, deja ver arriba parte del afinador y tiene su propio desplazamiento si el contenido no entra.
- **Contenido**, en este orden:
  1. Modo de afinación: Automático/Manual, instrumento y afinación.
  2. Pitch / Calibración (`A4`).
  3. «Curva de afinación» y «Avisos sonoros de afinado».
  4. «Octavación» (cierra el panel y entra al procedimiento).
- **Los cambios se aplican al instante**, como hoy (no hay «Guardar»). Si el afinador está activo, sigue escuchando mientras el panel está abierto.
- **Cerrar:** botón «✕ Cerrar», tocar el fondo oscuro fuera del panel o `Esc`. El foco vuelve a «⚙ Ajustes».
- **Accesibilidad ([Spec 024](./024-accesibilidad.md)):** diálogo modal (`role="dialog"`, `aria-modal`, título «Ajustes del afinador») con `useDialogFocusTrap`, áreas táctiles de `44 × 44 px`, contraste verificado y sin animación de entrada con `prefers-reduced-motion: reduce`. Los avisos del afinador (`aria-live`) siguen funcionando con el panel abierto.

### 2.3 Escritorio (`>= 900px`): sin cambios

Mismo diseño que hoy: el indicador a la izquierda y los ajustes visibles a la derecha. No aparece «⚙ Ajustes» ni el panel. La decisión se toma con `useMediaQuery('(min-width: 900px)')`: en escritorio los controles se dibujan en la columna, como ahora, y en celular dentro del panel (un solo componente, sin duplicar lógica). Si la ventana cambia de ancho con el panel abierto y pasa a `>= 900px`, el panel se cierra.

### 2.4 Persistencia

Sin cambios: los ajustes se guardan donde ya se guardan. El panel no recuerda si estaba abierto.

## 3. Impacto Técnico

- **`TunerControlsColumn.tsx`** se divide en dos partes: «controles de uso» (fila de cuerdas en Manual, tono de referencia y botón) y «ajustes» (modo, calibración, opciones y Octavación). En escritorio se dibujan juntas, como hoy; en celular, los ajustes van dentro de `TunerSettingsSheet`.
- **`TunerSettingsSheet.tsx` (nuevo):** el panel desde abajo, reutilizable si otra sección lo necesita después.
- **Alto del indicador:** sin JavaScript. Con `.pedal-workspace.is-fit` (celular, sin Octavación ni Modo Guiado) el gabinete mide `100dvh` y el arco del indicador **parte de `96 px` y crece hasta `205 px`** con el lugar que sobra (`flex: 1 1 96px`). Que crezca en vez de achicarse hace que el mínimo cuente en el alto propio del gabinete: si ni con `96 px` (`84 px` en pantallas bajas) entra, la página se desplaza y nada se encima. El lienzo del arco va con `position: absolute` para no aportar alto propio. `TunerGauge.tsx` ya redibuja el `<canvas>` con su `ResizeObserver`, sin re-renders de React (§3.1 de `GEMINI.md`).
- **Sin cambios** en el DSP, el audio, los permisos ni los datos guardados.
- **Topes de líneas:** el panel va en su propio archivo; `TunerSection.tsx` pasa de `595` a `596` líneas.

## 4. Fuera de Alcance

- Cambiar el diseño de escritorio.
- Que el afinador arranque solo: el navegador exige un toque para abrir el micrófono, y no corresponde encenderlo sin pedirlo.
- Rediseñar Octavación o el modo guiado.
- Llevar el panel desde abajo a otras secciones (Metrónomo, Acordes).

## 5. Criterios de Aceptación y Tests

Los altos de §1 eran la pantalla entera. Al medir, el criterio pasó al **alto visible** real (pantalla menos la barra del navegador), que es lo que importa en el teléfono.

- [x] E2E ([`e2e/afinador-celular.spec.ts`](../../e2e/afinador-celular.spec.ts)) en `412×915`, `412×839`, `390×844`, `390×760` y `360×740`: el afinador en espera entra sin desplazamiento (alto de la página ≤ alto de la ventana) y «ACTIVAR AFINADOR» se ve entero, en Automático y en Manual.
- [x] `360×640`: no entra del todo (la navegación ocupa dos filas en `<= 360 px` de ancho); la página se desplaza `1 px` en Automático y `78 px` en Manual, el visor no se encima con «⚙ Ajustes» y el botón se alcanza desplazando. *(Superado por la enmienda de §7.)*
- [x] E2E en `1440×900` (Chromium y Firefox): sin «⚙ Ajustes»; modo, calibración y opciones siguen a la vista; la página sigue midiendo `900`.
- [x] E2E del panel: se abre con el foco en «✕ Cerrar»; `432 Hz` se aplica al instante y el resumen lo muestra; se cierra con `Esc`, con «✕ Cerrar» y tocando fuera, y el foco vuelve a «⚙ Ajustes»; `axe` sin violaciones con el panel abierto; «Octavación» cierra el panel y entra al procedimiento.
- [x] Tests de componente (`TunerSection.test.tsx`): escritorio sin «⚙ Ajustes»; en celular, resumen según modo y `A4`, cuerdas fuera del panel, «🔊» con su nombre accesible y `is-fit` desactivado en Octavación.
- [x] E2E existentes del afinador y de persistencia adaptados con `openTunerSettings` / `closeTunerSettings` (`e2e/fixtures/tuner.ts`).
- [x] Verificación visual en `412×915`, `360×740` (Automático, Manual y panel abierto) y `1440×900`.
- [x] `README.md`, `ROADMAP.md`, índice de specs y [`docs/pendientes-manuales.md`](../pendientes-manuales.md) (prueba en un teléfono real).

## 6. Medición (`e2e`, Chromium, versión final)

«Botón» es la posición de «ACTIVAR AFINADOR» desde arriba, sin desplazar. Antes del cambio, el alto de la página era `1124` (`412×915`), `1180` (`390×844`) y `1227` (`360×640`).

| Ventana | Antes: botón | Después: botón (Automático / Manual) | Alto de la página (Automático / Manual) | Arco (Automático / Manual) |
| :--- | :--- | :--- | :--- | :--- |
| `412×915` | `1054–1110` | `845–901` / `845–901` | `915` / `915` | `205` / `205 px` |
| `412×839` | — | `769–825` / `769–825` | `839` / `839` | `205` / `205 px` |
| `390×844` | `1110–1166` | `774–830` / `774–830` | `844` / `844` | `205` / `195 px` |
| `390×760` | — | `690–746` / `690–746` | `760` / `760` | `205` / `159 px` |
| `360×740` | — | `670–726` / `670–726` | `740` / `740` | `169` / `92 px` |
| `360×640` | `1157–1213` | `585–641` / `662–718` | `641` / `718` | `84` / `84 px` |

## 7. Enmienda del 12/12/2026: celulares reales y «Curva de afinación»

**Problema (captura del usuario en su teléfono, `412×790` visibles):** el botón «ACTIVAR AFINADOR» quedaba fuera de la pantalla y las rayitas del arco se veían apiñadas. La causa era la «Curva de afinación» encendida: ocupaba lugar dentro del alto de la pantalla, el arco bajaba a su mínimo (`96 px`) y aun así el botón quedaba en `874–930`. Las pruebas de §5 medían con la curva apagada (el valor por omisión) y con altos de pantalla más generosos que los reales (Chrome y la barra de Android se llevan `100–150 px`).

**Cambios (solo `< 900 px`; escritorio idéntico píxel por píxel en `1440×900`):**

1. La «Curva de afinación» va **debajo** de «ACTIVAR AFINADOR», fuera del alto de la pantalla: la vista de entrada es siempre indicador, ajustes y botón, y la curva se ve desplazando. El arco ya no se achica por tenerla encendida.
2. El arco dibuja `41`, `21` u `11` LEDs (cada `2,5`, `5` o `10` cents) según su tamaño, para dejar al menos `8 px` entre rayitas; el radio deja lugar a los números de arriba y, con el arco chico, se omiten `−10` y `+10`, que se enciman con el `0` (`ledCountForRadius`, `arcRadiusFor` y `fineScaleLabels` en `TunerGauge.tsx`, con su test).
3. La navegación sigue en **una fila** hasta `330 px` de ancho (antes pasaba a dos en `<= 360 px` y se llevaba `47 px`), con letra más chica y áreas táctiles de `44 px`.
4. Con `<= 700 px` de alto se oculta «Guitarra y Bajo · 25–2000 Hz» en el afinador, y con `<= 640 px` se achican un poco la nota, el estroboscopio y los espacios.

**Criterios (E2E en [`e2e/afinador-celular.spec.ts`](../../e2e/afinador-celular.spec.ts)):**

- [x] Entra sin desplazar en Automático y en Manual en `412×915`, `412×790`, `390×760`, `393×740` y `360×670`; en `360×600` entra en Automático y en Manual el botón se alcanza desplazando sin que nada se encime (la fila de cuerdas no entra sin achicar el arco a un tamaño que ya no sirve).
- [x] Con la curva encendida en `412×790`: el botón entra, el arco mide `>= 200 px` y la curva queda debajo del botón, entera al desplazar.
- [x] En `360×670` las cuatro secciones van en una fila con áreas táctiles de `>= 44 px`.
- [x] `360×540`: el botón se alcanza desplazando y el visor no pisa «⚙ Ajustes».

**Medición (Chromium; «botón» = posición de «ACTIVAR AFINADOR» sin desplazar):**

| Ventana | Antes: botón (Automático / Manual) | Después: botón (Automático / Manual) | Arco antes → después (Automático) |
| :--- | :--- | :--- | :--- |
| `412×790`, curva encendida | `874–930` / `790–846` | `720–776` / `720–776` | `96` → `205 px` |
| `412×790` | `720–776` / `720–776` | `720–776` / `720–776` | `205` → `205 px` |
| `393×740` | `670–726` / `670–726` | `670–726` / `670–726` | `205` → `205 px` |
| `360×670` | `600–656` / `662–718` | `600–656` / `600–656` | `99` → `163 px` |
| `360×600` | `585–641` / desplazando | `530–586` / `574–630` | `84` → `115 px` |
