# Spec 050 — La App te Escucha Practicar Escalas

- **ID:** `050`
- **Estado:** `Implementado` (aprobado por el usuario e implementado el 24/12/2026; probada por el usuario el 30/12/2026, resta el bajo)
- **Fecha:** `2026-12-24`
- **Áreas afectadas:** Gimnasio de Escalas (`src/components/tabs/ScaleGym.tsx`, `src/components/tabs/gym/`), núcleo de práctica (`src/core/practice/`), micrófono (`src/audio/tuner-engine.ts`, solo un aviso más; el detector no cambia), arbitraje de audio (`src/shell/audio-arbitrator.ts`)
- **Depende de:** [Spec 044](./044-afinador-respuesta-rapida-y-modo-cuerdas.md) (detector), [Spec 015](./015-diapason-completo-y-posiciones.md) y [Spec 049](./049-escalas-por-varias-posiciones.md) (posiciones y recorridos), [Spec 024](./024-accesibilidad.md)
- **Origen:** idea `F12` de la [5.ª auditoría](../../AUDITORIA.md) y etapa 5 del plan del 24/12/2026. Pedido del usuario del 24/12/2026, sobre «que la app te escuche practicar escalas y avance cuando acertás cada nota»: *«Es una muy buena idea. Hacelo.»*

---

## 1. Problema / Motivación

El Gimnasio muestra la escala y la reproduce, pero no sabe si la estás tocando bien. Para comprobarlo hay que tocar y mirar la pantalla a la vez, y un error pasa inadvertido.

**¿El detector actual alcanza?** Medido el 24/12/2026 con el código del afinador sin cambios (modo Cromático). Se armaron tres escalas de subida y bajada (`81` notas en total) con las grabaciones reales de las cuerdas del usuario, llevadas a cada traste:

| Guitarra grabada con el celular | Velocidad | Notas reconocidas | Demora típica |
|---|---|---|---|
| Acústica | 2 notas por segundo | `81` de `81` | `0,15` s cortando cada nota, `0,25` s dejándola sonar |
| Acústica | 4 notas por segundo | `81` de `81` | `0,15` a `0,30` s |
| Acústica | 5 notas por segundo | `81` cortando, `67` dejando sonar | `0,15` a `0,30` s |
| Eléctrica desenchufada | 2 notas por segundo | `79` cortando, `78` dejando sonar | `0,16` a `0,19` s |
| Eléctrica desenchufada | 4 notas por segundo | `74` cortando, `75` dejando sonar | `0,16` a `0,22` s |

Tocando a propósito `20` notas equivocadas (un traste más arriba), las marcó a las `20` en las dos guitarras. Marcó como error una nota bien tocada en `0` a `3` de `81` a 2 por segundo.

**Límites de esta medición:** son escalas armadas con cuerdas sueltas grabadas, no una persona tocando. El bajo no se midió: se espera que funcione, porque el afinador ya lee su registro.

**Conclusión:** sirve para practicar a tu ritmo, hasta unas 4 notas por segundo. No sirve para juzgar velocidad ni exigir un tempo.

## 2. Propuesta Funcional y UX

### 2.1 Cómo se usa

1. En **Tablaturas → Escalas** armás el ejercicio como hoy y tocás **«Que me escuche»**, al lado de «Practicar ahora».
2. Se abre una pantalla con el mástil y la primera nota marcada. La app pide el micrófono, como el afinador.
3. Tocás la nota. Si es la correcta, avanza sola a la siguiente. Si no, se queda ahí y te dice qué sonó.
4. Al final ves cómo te fue y podés repetir.

```
┌─────────────────────────────────┐
│ A pentatónica menor · Pos. 5   ✕ │
│ ▓▓▓▓▓▓▓▓░░░░░░░░░░░░  8 de 23   │
│                                 │
│        Tocá   D                 │
│        cuerda 3 · traste 7      │
│                                 │
│  [ mástil con la nota marcada ] │
│                                 │
│  Sonó C: va D                   │
│                                 │
│  [Saltar nota] [Empezar de nuevo]│
└─────────────────────────────────┘
```

### 2.2 Qué se toca

- **Las mismas notas y en el mismo orden** que «Practicar ahora», con el patrón, las posiciones y la unión elegidos (también las relativas enlazadas y todo el mástil).
- **A tu ritmo:** no hay tempo ni figuras; importa el orden, no la duración.
- Si el ejercicio repite la misma nota dos veces seguidas, cuenta como una.

### 2.3 Qué cuenta como acierto o error

- **Acierto:** suena la nota pedida, en su octava, a menos de medio semitono según el A4 elegido en el afinador.
- **Error:** otra nota se sostiene más de `0,1` s. Se muestra «Sonó C: va D» y cuenta una sola vez por nota pedida. No frena ni resta: seguís hasta acertar.
- **La misma nota en otra octava** no avanza ni cuenta como error: avisa «Es D, pero en otra octava».
- **La nota anterior que sigue sonando** no cuenta como error.
- **La app oye notas, no dedos:** si tocás la misma altura en otra cuerda, avanza igual. Se aclara en un «i» de la pantalla.

### 2.4 Ayudas

- **«Saltar nota»** pasa a la siguiente y la anota como salteada.
- **Si no oye nada** durante `8` s: «No te escucho: acercá el instrumento al micrófono o tocá más fuerte».
- **Si está desafinada:** cuando las notas acertadas se corren en promedio más de `25` cents, avisa «La guitarra parece desafinada» con un enlace al afinador.
- **Si no hay permiso** de micrófono, el mismo mensaje del afinador, con **«Volver a escuchar»**. El mismo botón aparece si otro sonido apaga el micrófono: se sigue desde la misma nota. El rato con el micrófono apagado no cuenta en el tiempo ni para «No te escucho».
- **Si estaba sonando el metrónomo**, lo detiene y avisa con el mismo texto del afinador, hasta que tocás la primera nota.

### 2.5 Al terminar

- «Terminaste: 23 notas en 0:48. A la primera: 20.»
- Las notas que más costaron, hasta tres, con su cuerda y traste.
- **«Repetir»** y **«Volver a Escalas»**. El micrófono se apaga al terminar y «Repetir» lo prende de nuevo.
- El tiempo suma a «Tablaturas» en «Mi práctica», si el registro está activado. Cuenta mientras se toca: tras `8` s de silencio deja de contar.

### 2.6 Celular (`< 900px`)

- Ocupa toda la pantalla y entra sin desplazar en `412×915` y `360×640`: el celular va apoyado, lejos de las manos.
- La nota pedida se lee a un metro y medio: letra de al menos `64px`.
- El mástil se centra solo en la nota pedida y respeta los ajustes de zurdo, vertical y nota o grado. Si la nota ya está en la mitad central no se mueve, para no marear.
- La pantalla no se apaga mientras escucha.

### 2.7 Escritorio (`>= 900px`)

- La misma pantalla, con el mástil entero a la vista (en vertical se desplaza solo). `Esc` cierra, `→` saltea la nota y `R` empieza de nuevo.

### 2.8 Accesibilidad y persistencia

- Diálogo con trampa de foco, `Esc` y retorno del foco. La nota pedida se distingue por color, tamaño y borde.
- Región `aria-live="polite"` con la nota que sigue y el error, solo cuando cambian.
- Con movimiento reducido, el mástil salta a la nota sin animación.
- **No se guarda nada nuevo** y **el audio no se graba ni sale del teléfono**.

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/core/practice/listen-notes.ts` (nuevo, puro):** saca del ejercicio las notas a tocar, con su escritura, y elige las que más costaron.
- **`src/core/practice/note-follower.ts` (nuevo, puro):** recibe la lista de notas y cada lectura del detector; devuelve «acertó», «sonó otra», «otra octava» o nada. Reglas medidas en §1: acierto con `2` lecturas seguidas (`≈ 43` ms) y error con `5` (`≈ 107` ms).
- **`src/audio/tuner-engine.ts`:** un aviso opcional con la lectura sin suavizar. La suavizada del afinador llega tarde: a 4 notas por segundo dejando sonar, siguió `42` de `81` notas contra `81`. El afinador no lo usa, así que `npm run afinador:comparar` tiene que dar **idéntico**.
- **`audio-arbitrator.ts`:** canal nuevo `listen`, exclusivo como el del afinador: detiene el metrónomo y la reproducción, y se apaga si alguno arranca.
- **UI:** `ScaleListenDialog.tsx`, `ScaleListenNeck.tsx` y `useScaleListener.ts` nuevos. `useScaleGymState.ts` (`506` líneas) y `ScaleGymControls.tsx` (`454`) solo suman el botón. React se actualiza cuando cambia la nota, no en cada lectura.
- **Red, permisos y dependencias:** ninguno nuevo; el micrófono ya lo usa el afinador.
- **Alternativas descartadas:**
  - *Usar el modo Manual* apuntado a la nota pedida: más sensible, pero no oiría las notas equivocadas.
  - *Acortar la ventana del detector* para ir más rápido: empeora los graves y toca el afinador, que recién quedó bien.

## 4. Fuera de Alcance

- Tocar con tempo o metrónomo, y medir si vas atrasado o adelantado: el micrófono oiría el clic y la demora varía entre `0,15` y `0,30` s.
- Acordes, *bends*, ligados evaluados como tales o dos notas a la vez.
- Saber con qué cuerda o dedo tocaste.
- Escuchar partituras en Práctica, notas del mástil (`F13`) y oído con la guitarra (`F14`): pueden reutilizar `note-follower.ts` más adelante.

## 5. Criterios de Aceptación y Tests

- [x] **`note-follower.test.ts`:** avanza con la nota correcta; no avanza con otra; un error por nota pedida; la anterior que sigue sonando y la otra octava no son error; notas repetidas unidas; saltar; final y resumen.
- [x] **Con audio sintetizado y el detector real:** una escala de subida y bajada completa a 2 y 4 notas por segundo, sin errores falsos, y con una nota equivocada marcada en su lugar.
- [x] **Con las grabaciones del usuario** (solo en su computadora, sin versionar): repetir la tabla de §1 con el código final; no puede dar menos. **Resultado (24/12/2026):** los mismos números de §1 a 2 y 4 notas por segundo, las `20` equivocadas marcadas en las dos guitarras y ningún aviso falso de octava. El bajo se probó solo con sonido sintetizado (4 cuerdas desde `E1` y 5 cuerdas desde `B0`, a 2 y 4 notas por segundo): siguió todas las notas. Falta un bajo real.
- [x] **`npm run afinador:comparar`:** idéntico (`64` pasadas, `42 527` cuadros).
- [x] **E2E** con micrófono simulado: abrir, oír la escala, llegar al final, cerrar y comprobar que el micrófono se apagó. Más `axe` y áreas táctiles de `44×44 px`.
- [x] **Verificación visual** en `412×915`, `360×640` y `1440×900`.
- [ ] **Manual (usuario):** acústica, eléctrica enchufada y desenchufada, y bajo, con el celular apoyado; anotada en [`pendientes-manuales.md`](../pendientes-manuales.md). **30/12/2026:** *«“Que me escuche” funcionó genial.»* No quedó anotado con qué instrumento; falta el bajo.
- [x] `README.md`, `ROADMAP.md`, índice de specs y este estado al día.
