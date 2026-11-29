# Spec 017 — Metrónomo Configurable: Cualquier Compás, Acentos por Pulso, Subdivisiones y Herramientas de Práctica

- **ID:** `017`
- **Estado:** `En progreso` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Ritmo: `src/core/rhythm/meters.ts`
  - Audio: `src/audio/metronome-engine.ts`
  - Estado: `src/shell/MetronomeContext.tsx`
  - UI: `src/sections/MetronomeSection.tsx`, `index.css`
- **Depende de:**
  - [Spec 004](./004-metrónomo.md): lo reemplaza en las secciones de compases y controles, y conserva su precisión temporal (§2.3) y su convivencia con el afinador (§2.4).
  - [Spec 006](./006-navegacion-por-secciones.md).
- **Origen:** [`AUDITORIA.md`](../../AUDITORIA.md), puntos M1 y M2.

> **Pedido original:** «Al metrónomo le faltan más compases. Por ejemplo, no tiene 7/4. ¿No se puede hacer un metrónomo configurable y listo en vez de tener predeterminados los compases? Analizá si conviene o es posible tener esta funcionalidad, así es más práctico que tener una serie de compases definidos.»

---

## 1. Problema / Motivación

1. **El metrónomo ofrece 9 compases fijos:** 2/4, 3/4, 4/4, 5/4, 6/8, 9/8, 12/8, 5/8 y 7/8.
   - Faltan compases habituales: 7/4 y 6/4 (rock progresivo), 11/8 y 13/8 (metal progresivo), 3/8, 2/2 (*alla breve*) y 6/16. Cada uno nuevo exige tocar el código.
2. **No se puede marcar subdivisión en compases simples.** Un 4/4 no puede sonar en corcheas, tresillos ni semicorcheas, que es lo más común al estudiar técnica.
3. **Los acentos son fijos:** solo «acentuar el primer tiempo». No se puede acentuar el 1 y el 5 de un 7/4 (4+3), ni silenciar pulsos para practicar el pulso interno.
4. **Faltan herramientas básicas de práctica:**
   - *tap tempo*;
   - volumen y sonido del clic;
   - subida progresiva de tempo;
   - compases mudos.

**¿Es posible?** Sí. El motor (`MetronomeTimeline`) ya es genérico: trabaja con una unidad (negra o corchea) y una lista de agrupaciones (`[2, 2, 3]`), y calcula los instantes sin deriva. Lo único fijo es el catálogo cerrado `MeterId`.

**¿Conviene?** Sí. Un metrónomo configurable cubre cualquier compás sin agregar casos uno por uno. Los compases actuales quedan como accesos rápidos, así que no se pierde la comodidad de hoy.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Compás libre

**Numerador** (1 a 32) y **denominador** (2, 4, 8 o 16), con botones `−`/`+` y campo numérico.

El tipo de compás y la figura del pulso **se deducen solos**, con la misma teoría del [Spec 004 §2.2](./004-metrónomo.md):

| Denominador | Numerador | Tipo | Pulso (figura del BPM) | Ejemplos |
|---|---|---|---|---|
| 2 | cualquiera | Simple | blanca `𝅗𝅥` | 2/2, 3/2 |
| 4 | cualquiera | Simple | negra `♩` | 3/4, 4/4, 6/4, 7/4 |
| 8 | 3, 6, 9, 12, 15… (múltiplo de 3) | Compuesto | negra con puntillo `♩.` | 3/8, 6/8, 9/8, 12/8 |
| 8 | el resto (1, 2, 4, 5, 7, 8, 10, 11, 13…) | Irregular (amalgama) | corchea `♪` | 5/8, 7/8, 11/8, 13/8 |
| 16 | múltiplo de 3 | Compuesto | corchea con puntillo `♪.` | 6/16, 9/16, 12/16 |
| 16 | el resto | Irregular | semicorchea `𝅘𝅥𝅯` | 7/16, 11/16 |

**Casos de borde:**

- **2/8 y 4/8:** se tratan como irregulares de grupos de 2 (2 = [2]; 4 = [2, 2]). Musicalmente son binarios en corcheas, y así suenan bien.
- **1/x:** un solo pulso por compás. Sirve como «clic» sin compás.

**Contar en la unidad pequeña (opción):** en compuestos, en lugar de un clic por pulso con puntillo, se cuenta un clic por corchea con el BPM en corcheas. Es útil para 6/8 lentos o 3/8 rápidos.

### 2.2 Agrupaciones

- **Irregulares:** se generan automáticamente todas las agrupaciones en grupos de 2 y 3 que suman el numerador, ordenadas por cantidad de grupos y luego lexicográficamente:

  | Compás | Agrupaciones |
  |---|---|
  | 5/8 | 2+3, 3+2 |
  | 7/8 | 2+2+3, 2+3+2, 3+2+2 |
  | 11/8 | 9 agrupaciones |
  | 13/8 | 16 agrupaciones |

  - Cuando hay más de 6, se muestran las 6 primeras y un botón «Más».
  - Además se puede **escribir una agrupación propia** con cualquier número de 1 a 4 por grupo: `3+3+2+3`. Debe sumar el numerador; si no, se avisa y no se aplica.
- **Simples:** la agrupación es un **preajuste de acentos** (§2.3). Ejemplos: 7/4 → `4+3` o `2+2+3`; 5/4 → `3+2` o `2+3`; 6/4 → `3+3` o `2+2+2`. Se ofrecen las agrupaciones en 2, 3 y 4 que suman el numerador, y la opción «sin agrupar».
- **Compuestos:** la agrupación es fija (pulsos de 3) y no se muestra.

### 2.3 Acentos por pulso

Los LEDs del compás pasan a ser **botones**. Tocar uno rota su estado:

- **Fuerte** (sonido de acento);
- **Normal** (sonido de pulso);
- **Silencio** (no suena, pero el LED se enciende igual).

**Valores por defecto:**

- primer pulso fuerte (como «Acentuar el primer tiempo» de hoy) y el resto normales;
- con una agrupación elegida, el inicio de cada grupo **fuerte suave**: un cuarto sonido, intermedio entre acento y pulso, para que 4+3 se escuche;
- botón **«Restablecer acentos»**.

**Celular:** los LEDs crecen a un área táctil mínima de 44 × 44 px; con más de 8 pulsos se reparten en dos filas.

### 2.4 Subdivisión

| Tipo de compás | Opciones |
|---|---|
| Simple | Ninguna · Corcheas (2 por pulso) · Tresillos (3) · Semicorcheas (4) · Seisillos (6) |
| Compuesto | Ninguna · Corcheas (las 3 del pulso, como hoy) |
| Irregular | Ninguna · Corcheas (como hoy) |
| Irregular con «contar en la unidad pequeña» | Ninguna · Semicorcheas |

La subdivisión suena con el sonido suave y se dibuja como puntos chicos bajo cada LED.

### 2.5 Sonido, volumen, *tap tempo*

- **Volumen del clic:** control deslizante 0–100 %. Por defecto, 80 %.
- **Sonido:** cuatro timbres sintetizados (sin archivos de audio). Cada uno con 4 niveles: fuerte, fuerte suave, pulso y subdivisión.

  | Timbre | Cómo se sintetiza |
  |---|---|
  | Clásico (el de hoy) | oscilador triangular con envolvente |
  | Madera | ráfaga de ruido filtrada a ~1,8 kHz |
  | Cencerro | dos osciladores cuadrados a 545 y 800 Hz con filtro |
  | Pitido | oscilador senoidal |

- **Tap tempo:** botón «Tap» (y la tecla `T` en escritorio).
  - El BPM es el promedio de los últimos 4 intervalos entre toques, en la figura del pulso vigente.
  - Si pasan más de 2 s sin tocar, la cuenta se reinicia.
  - El resultado se recorta al rango 30–300.

### 2.6 Herramientas de práctica

- **Subida progresiva de tempo:** BPM inicial, BPM final, incremento (1–20) y cada cuántos compases (1–16).
  - Al llegar al final se mantiene.
  - El BPM actual se muestra en la lectura grande.
  - Reutiliza la lógica de `speed-trainer.ts` del [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md) cuando sea posible.
- **Compases mudos:** «suena N compases, calla M» (1–8 cada uno). Los LEDs siguen marcando el pulso en los compases mudos, para que el músico verifique si se mantuvo en tiempo.
- **Cuenta regresiva / inicio diferido:** fuera de alcance (§4).

### 2.7 Accesos rápidos

Fila de botones con los compases más usados: **2/4 · 3/4 · 4/4 · 5/4 · 6/4 · 7/4 · 3/8 · 6/8 · 7/8 · 9/8 · 12/8**. Tocar uno carga ese compás con su agrupación y acentos por defecto. El selector actual de compases se reemplaza por estos botones más los campos de numerador y denominador.

### 2.8 Celular, escritorio y persistencia

- **Celular (`< 900px`):** una columna, en este orden:
  1. lectura del tempo;
  2. LEDs-botones;
  3. tempo (`−5 −1 [BPM] +1 +5` y «Tap»);
  4. compás (accesos rápidos, numerador/denominador y agrupación);
  5. subdivisión y sonido;
  6. herramientas de práctica, plegadas;
  7. botón Iniciar/Detener.
- **Escritorio (`>= 900px`):** dos columnas, como hoy. A la izquierda, tempo y LEDs; a la derecha, controles.
- **Persistencia:** `afinador_metronome` pasa a la versión 2:

  ```
  {
    v: 2, bpm, numerator, denominator, grouping: number[],
    accents: ('strong' | 'group' | 'normal' | 'mute')[], countSmallUnit: boolean,
    subdivision: 'none' | 'eighths' | 'triplets' | 'sixteenths' | 'sextuplets',
    sound: 'classic' | 'wood' | 'cowbell' | 'beep', volume: number,
    trainer: { enabled, from, to, step, everyBars },
    gap: { enabled, playBars, muteBars }
  }
  ```

  La versión 1 (`meterId`, `groupingIndex`, `accentFirst`, `subdivision`) **se migra sin pérdida**. Ejemplo: `7/8` con `groupingIndex: 1` → `{ numerator: 7, denominator: 8, grouping: [2, 3, 2] }`.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/rhythm/meters.ts` (puro):**
  - `MeterId` y `METERS` se reemplazan por `MeterSpec { numerator, denominator, grouping, countSmallUnit }`;
  - funciones nuevas:
    - `classifyMeter(numerator, denominator)` → tipo y figura del pulso (§2.1);
    - `groupingsFor(numerator, denominator)`, que genera las agrupaciones de 2 y 3 (§2.2);
    - `validateCustomGrouping(text, numerator)`;
  - `buildBarPattern` suma subdivisiones de simples, el nivel de acento `group` y los silencios por pulso;
  - `unitSeconds` contempla blanca, negra con puntillo, corchea con puntillo y semicorchea;
  - `MetronomeTimeline` no cambia su principio (instante = inicio + k · duración), solo el patrón;
  - la subida progresiva y los compases mudos se resuelven en la línea de tiempo, para que cada cambio caiga exacto en el inicio de compás.
- **`src/audio/metronome-engine.ts`:**
  - síntesis de los 4 timbres;
  - volumen en el `GainNode` maestro;
  - **arregla la carrera al iniciar:** un estado `starting` impide crear dos `AudioContext` con toques rápidos.
- **`MetronomeContext.tsx` y `MetronomeSection.tsx`:** controles nuevos, migración de preferencias y LEDs como botones accesibles (`aria-pressed` y etiqueta «Pulso 3: fuerte»).
- **Precisión y rendimiento:**
  - se mantiene la programación con *look-ahead* en el reloj de audio y el temporizador en Web Worker;
  - con 32 pulsos y seisillos son hasta 192 clics por compás; la cola por *look-ahead* de 120 ms sigue acotada (a 300 BPM de negra con seisillos, unos 6 clics por ventana).
- **Convivencia con el afinador ([Spec 004 §2.4](./004-metrónomo.md)):** sin cambios.

---

## 4. Fuera de Alcance

- Polirritmias (3 contra 2 en dos capas).
- Compases que cambian a lo largo de una secuencia (programas de compases).
- Sonidos grabados y vibración.
- Cuenta regresiva antes de empezar.
- Sincronización con MIDI externo.
- Agrupaciones de compases compuestos distintas de pulsos de 3.

---

## 5. Criterios de Aceptación y Tests

- [x] `meters.test.ts`:
  - `classifyMeter` para todos los casos de §2.1 (7/4 simple ♩, 6/8 compuesto ♩., 11/8 irregular ♪, 2/2 simple 𝅗𝅥, 6/16 compuesto ♪., 3/8 compuesto);
  - `groupingsFor`: 5/8 → 2, 7/8 → 3, 11/8 → 9 y 13/8 → 16 agrupaciones, todas sumando el numerador;
  - agrupación propia `3+3+2+3` válida en 11/8 e inválida en 12/8;
  - 7/4 `4+3` con acentos por defecto: fuerte en el 1, fuerte suave en el 5 y normales en el resto;
  - 4/4 con tresillos: 12 clics por compás con instantes `k · (60 / (3 · BPM))`;
  - un pulso en silencio no genera clic, pero sí evento visual;
  - subida progresiva 60 → 80, +5 cada 2 compases: los cambios caen exactos en los compases 3, 5, 7 y 9 y después se mantiene en 80;
  - compases mudos 2/1: el compás 3 no suena y el 4 sí.
- [x] Test de deriva del Spec 004, repetido con 7/4 y 11/8.
- [x] Migración: los 9 compases de la versión 1, con todas sus agrupaciones, se traducen sin cambio de sonido.
- [ ] Tap tempo: toques cada 500 ms → 120 BPM; una pausa de más de 2 s reinicia la cuenta.
- [ ] Test de componente: tocar un LED rota fuerte → normal → silencio → fuerte; un acceso rápido carga el compás.
- [ ] Prueba manual: con doble toque rápido en «Iniciar» se crea un solo contexto de audio. *(Cubierto en mock con `metronome-engine.test.ts` en etapa 1; verificación en UI/navegador en etapa 2.)*
- [ ] Verificación visual en `412×915` y `1440×900`, incluido 13/8 con 13 LEDs en dos filas.
- [ ] Actualización de [Spec 004](./004-metrónomo.md) (remitir a este spec en §2.1–2.2), `README.md` y `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Rango del numerador: 1–32.
2. Denominadores: 2, 4, 8 y 16 (sin 1 ni 32).
3. 3/8 como compuesto (un pulso de ♩.), con la opción de contar en corcheas.
4. Cuatro timbres de clic sintetizados.
5. Accesos rápidos de §2.7.
