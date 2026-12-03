# Spec 024 — Accesibilidad: Lector de Pantalla, Teclado, Movimiento Reducido, Contraste y Áreas Táctiles

- **ID:** `024`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - UI: todas las secciones; `TunerGauge.tsx`, diagramas SVG, `index.css`
  - Tests de componentes
- **Depende de:** [Spec 007](./007-identidad-visual-endurend.md) (identidad visual: los colores se ajustan sin perder la estética)
- **Origen:** revisión técnica del 28/11/2026.

---

## 1. Problema / Motivación

La app tiene una base accesible:

- 84 `aria-label` y botones nativos;
- ningún botón sin nombre accesible (verificado en todas las secciones);
- `lang="es"`;
- estilo `:focus-visible` global.

Pero no hay un criterio verificado. Hay huecos concretos:

1. **Movimiento:** no se respeta «reducir movimiento» del sistema (`prefers-reduced-motion`). Hay 9 animaciones o transiciones en `index.css`, más el estroboscopio y la aguja del afinador.
2. **Afinador:** se dibuja en `<canvas>` (aguja, LEDs, estroboscopio), y lo que entiende un lector de pantalla no está verificado. Una persona ciega o con baja visión necesita oír «Mi, 5 cents bajo… afinado».
3. **Diagramas:** los de acordes, el gimnasio y el diapasón en vivo son SVG. Su lectura por lector de pantalla no está definida: qué cuerdas suenan, en qué traste, qué grado.
4. **Contraste:** los colores del tema no se midieron contra WCAG. Algunos pueden quedar justos: textos atenuados (`--text-muted`), etiquetas sobre `--select` lavanda y notas con opacidad 0,28 en los diagramas.
5. **Áreas táctiles:** hay botones chicos («−1 st», «×», *chips*) cuyo tamaño mínimo no se verificó (44 × 44 px recomendado).
6. **Teclado:** varias pantallas tienen atajos, pero no se verificó que todo se pueda usar sin mouse: diálogos modales que atrapan el foco y lo devuelven, el orden de tabulación y el cierre con `Esc`.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Criterio

**Objetivo: WCAG 2.2 nivel AA** en todas las secciones, con estas excepciones:

- partituras renderizadas por alphaTab, cuyo contenido no se puede describir nota por nota;
- la forma de onda del *beat-mapper*.

Ambas tienen alternativas textuales en §2.3.

### 2.2 Afinador para lector de pantalla

- Región `aria-live="polite"` con la lectura en texto, como máximo **una vez por segundo** y solo cuando cambia la nota o el estado: «Mi 2, 12 cents bajo», «Mi 2, afinado». No sigue el ritmo de ~47 paquetes por segundo, para no saturar el lector; respeta el *throttling* de `GEMINI.md` §3.1.
- **Opción «Avisos sonoros de afinado»:** al entrar en la zona de afinado suena un tono breve de confirmación, y otro distinto al salir. Sirve también a quien afina sin mirar la pantalla.
  - Se desactiva automáticamente si el micrófono podría captarlo: el tono se emite 50 ms después del último análisis y se ignoran los análisis de los 150 ms siguientes.
- El `<canvas>` queda con `aria-hidden="true"`, como hoy; la información va en el texto.

### 2.3 Diagramas y partituras

- **Diagrama de acorde:** `role="img"` con descripción completa. Ejemplo: «Do mayor, posición abierta: 6.ª cuerda muda, 5.ª traste 3 (Do, fundamental), 4.ª traste 2 (Mi, 3.ª), 3.ª al aire (Sol, 5.ª), 2.ª traste 1 (Do), 1.ª al aire (Mi)».
- **Gimnasio y diapasón:** descripción de la posición elegida por cuerda: «6.ª cuerda: trastes 5 (La, tónica) y 8 (Do, ♭3)…». Las casillas que se pueden tocar son botones con nombre, como ya ocurre en el identificador.
- **Partitura (alphaTab):**
  - región con `aria-label` «Partitura: [título], [n] compases»;
  - el compás actual y el tiempo se anuncian en una región `aria-live` al pausar o saltar de compás, no durante la reproducción.

### 2.4 Movimiento reducido

Con `prefers-reduced-motion: reduce`:

- se desactivan las transiciones y animaciones decorativas de `index.css`;
- la aguja del afinador salta sin animación de inercia;
- el estroboscopio se reemplaza por una barra fija que se llena según los cents;
- el desplazamiento automático de la partitura pasa de suave a salto por sistema;
- los LEDs del metrónomo cambian sin desvanecido.

### 2.5 Contraste

- **Medición automática** con un test que calcula la relación de contraste de cada par de colores de las variables CSS del tema:
  - texto normal, al menos **4,5:1**;
  - texto grande y elementos gráficos (bordes de botones, LEDs, puntos de diagramas), al menos **3:1**.
- Los pares que no cumplan se corrigen ajustando el tono, sin cambiar la paleta del [Spec 007](./007-identidad-visual-endurend.md).
- Las notas atenuadas de los diagramas (opacidad 0,28) se acompañan de un contorno de 3:1, para que no dependan solo del color y la opacidad.
- **Información no dependiente del color:** la tónica, las notas del acorde y las notas características se distinguen también por forma o borde (doble borde, cuadrado, rombo), no solo por color. Esto también ayuda a las personas daltónicas.

### 2.6 Áreas táctiles y teclado

- Todo control interactivo mide al menos **44 × 44 px** en celular. Si el dibujo es más chico, se agranda el área táctil con relleno invisible.
- **Diálogos** (editor de *bend*, importación, revisiones, afinaciones personalizadas del [Spec 019](./019-afinaciones-personalizadas.md)):
  - atrapan el foco mientras están abiertos;
  - se cierran con `Esc`;
  - devuelven el foco al botón que los abrió.
- **Orden de tabulación:** sigue el orden visual en las dos disposiciones (celular y escritorio).
- **Atajos:** cada sección tiene un botón «Atajos de teclado» que los lista. Hoy algunos solo aparecen en textos de ayuda.
- **Atajo pendiente `F`:** en Práctica, `F` muestra u oculta el diapasón en vivo ([Spec 012](./012-herramientas-practica-integradas.md)). Estaba en el mapa de atajos del informe de producto inicial (retirado el 28/11/2026) y nunca se implementó. Se agrega a `practice-shortcuts.ts` y a la lista de atajos.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`TunerGauge.tsx` / `TunerSection.tsx`:** región `aria-live` alimentada por la telemetría ya limitada; nada se agrega al bucle de dibujo de 60 FPS.
- **Avisos sonoros:** reutilizan `reference-tone.ts`, con una ventana de exclusión para que el detector no se escuche a sí mismo.
- **Diagramas:** las descripciones se generan con funciones puras en `src/core/music/` (por ejemplo, `describeVoicing(voicing, tuning)`), con tests.
- **`index.css`:** bloque `@media (prefers-reduced-motion: reduce)`, contornos y tamaños mínimos.
- **Test de contraste:** lee las variables del tema desde `index.css`, con un analizador simple de las declaraciones `--*` de `:root`.
- **Sin cambios** en el DSP. La región `aria-live` del afinador no puede causar re-renders a la frecuencia de audio (`GEMINI.md` §3.1).

---

## 4. Fuera de Alcance

- Lectura nota por nota de partituras completas.
- Traducción de la interfaz a otros idiomas (todo sigue en español rioplatense).
- Modo de alto contraste propio (más allá de cumplir AA con el tema actual).

---

## 5. Criterios de Aceptación y Tests

- [x] `describeVoicing` y la descripción de posiciones dan los textos de §2.3 para Do mayor abierto y La menor pentatónica, caja 1.
- [x] Test de contraste: todos los pares texto/fondo ≥ 4,5:1 y gráficos ≥ 3:1.
- [x] Test de componente del afinador: con lecturas simuladas, la región `aria-live` se actualiza como máximo una vez por segundo y solo cuando cambia la nota o el estado.
- [x] Test de diálogos: el foco queda atrapado, `Esc` cierra y el foco vuelve al botón que lo abrió.
- [x] `practice-shortcuts.test.ts`: `F` devuelve la acción de mostrar u ocultar el diapasón, y el reproductor la aplica.
- [ ] Revisión con lector de pantalla (TalkBack en Android y Orca o NVDA en escritorio): se puede afinar, buscar un acorde, identificar uno y arrancar el metrónomo sin mirar la pantalla.
- [x] Revisión con «reducir movimiento» activado en el sistema.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] Actualización de `README.md` (sección de accesibilidad), `GEMINI.md` §3 (criterio AA como invariante de interfaz), `ROADMAP.md` y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Objetivo WCAG 2.2 AA.
2. Avisos sonoros de afinado como opción desactivada por defecto.
3. Distinguir las notas por forma además de por color en los diagramas.
