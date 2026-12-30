# Spec 053 — Ejercicio para Aprender las Notas del Mástil

- **ID:** `053`
- **Estado:** `Borrador` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-30`
- **Áreas afectadas:** Tablaturas (pestaña nueva: `src/sections/TabsSection.tsx`, `src/navigation/routes.ts`, `src/components/tabs/neck-notes/`), núcleo de práctica (`src/core/practice/`), ajustes del backup (`src/storage/preferences-backup.ts`). El detector y el afinador no cambian.
- **Depende de:** [Spec 050](./050-la-app-te-escucha-practicar-escalas.md) (escucha), [Spec 039](./039-nombres-de-notas-en-ingles.md) (nombres), [Spec 024](./024-accesibilidad.md), [Spec 037](./037-registro-de-practica-local.md)
- **Origen:** idea `F13` de la [auditoría](../../AUDITORIA.md). Pedido del usuario del 30/12/2026: *«¿Podés escribir estas specs para agregarlas más adelante?»*, sobre *«Un ejercicio para aprender las notas del mástil.»*

---

## 1. Problema / Motivación

La app muestra las notas del mástil en Escalas y en Identificar, pero no ayuda a aprenderlas. Saber dónde está cada nota sirve para armar acordes, cambiar de posición y entender las escalas.

**¿Sirve el oído de «Que me escuche»?** Medido el 30/12/2026 con el detector actual sin cambios, pidiendo una nota suelta por vez, trastes `0` a `12`:

| Sonido | Notas reconocidas | Con un error falso antes de acertar |
| :--- | :---: | :---: |
| Guitarra sintetizada | `37` de `37` | `0` |
| Bajo de 4 y de 5 sintetizado | `28` de `28` y `33` de `33` | `0` |
| Guitarra acústica grabada con el celular | `78` de `78` | `0` |
| Guitarra eléctrica desenchufada, grabada con el celular | `78` de `78` | `4` |

Las dos últimas filas usan las grabaciones del usuario de las seis cuerdas al aire, llevadas a cada traste. No es una persona tocando por todo el mástil, y falta medir un bajo real.

**Un límite importante: la app oye notas, no cuerdas.** La misma altura aparece en varios lugares:

| Instrumento (afinación estándar, trastes `0` a `12`) | Lugares | Alturas distintas | Lugares que no se repiten en otra cuerda |
| :--- | :---: | :---: | :---: |
| Guitarra de 6 | `78` | `37` | `10` |
| Bajo de 4 | `52` | `28` | `10` |
| Bajo de 5 | `65` | `33` | `10` |

Si pide «C en la 5.ª» (traste 3) y tocás el C de la 6.ª (traste 8), suena igual y la app lo da por bueno. No hay forma de evitarlo con el micrófono: hay que decirlo y ofrecer también una manera de responder en la pantalla, donde el lugar sí se sabe.

## 2. Propuesta Funcional y UX

### 2.1 Dónde vive

Pestaña nueva **«Mástil»** en Tablaturas, entre «Escalas» y «Catálogos» (`#/tablaturas/mastil`).

Medido el 30/12/2026 con seis pestañas: en `412×915` y `360×640` la barra sigue midiendo `99px`, porque la nueva ocupa el hueco de la segunda fila; en `1440×900` siguen en una sola fila. Ningún texto se corta.

### 2.2 Dos ejercicios

| Ejercicio | La app te da | Vos respondés |
| :--- | :--- | :--- |
| **Encontrar la nota** | «Tocá C en la 5.ª cuerda» | **Con el instrumento** (micrófono) o **En la pantalla** (tocando el mástil) |
| **Nombrar la nota** | Un punto marcado en el mástil | Eligiendo el nombre entre botones |

«Nombrar la nota» no usa el micrófono: sirve para practicar sin el instrumento.

### 2.3 Qué se practica

- **Instrumento y afinación:** el selector de siempre, con las afinaciones propias.
- **Cuerdas:** una o más, tocando su botón. De fábrica, las dos más graves, que son las que más se usan para ubicar acordes y escalas.
- **Trastes:** «0 a 4», «0 a 12» (de fábrica) o «Todo el mástil».
- **Notas:** «Naturales» (de fábrica) o «Con ♯ y ♭». Las alteradas se piden a veces como `C♯` y a veces como `D♭`.

### 2.4 Una ronda

1. **«Empezar»** arma una ronda de `20` notas al azar.
2. No se repite la misma nota en la misma cuerda hasta haber pasado por todas las elegidas. Dos notas seguidas nunca suenan igual: el micrófono no distinguiría si volviste a tocar.
3. Al acertar, avanza sola.
4. Al errar, dice qué sonó o qué tocaste («Sonó D: va C») y seguís probando. Cuenta un solo error por nota.
5. **«Mostrar»** marca el lugar en el mástil. La nota cuenta como no sabida, pero hay que tocarla igual: así se aprende.
6. **«Saltar»** pasa a la siguiente.

```
┌─────────────────────────────────┐
│ Encontrar la nota          ✕    │
│ ▓▓▓▓▓░░░░░░░░░░░░░░░  5 de 20   │
│                                 │
│        Tocá   C                 │
│        en la 5.ª cuerda         │
│                                 │
│  [ mástil sin nombres ]         │
│                                 │
│  Sonó D: va C                   │
│                                 │
│  [Mostrar]        [Saltar]      │
└─────────────────────────────────┘
```

### 2.5 Qué cuenta como acierto

- **Con el instrumento:** la nota en la octava de esa cuerda, con las reglas de «Que me escuche» (Spec 050 §2.3). Si está en más de un lugar de la cuerda (por ejemplo, al aire y en el traste 12), vale cualquiera. La misma nota en una octava que no está en esa cuerda avisa «Es C, pero en otra octava» y no cuenta como error.
- **En la pantalla:** el lugar exacto, en la cuerda pedida.
- Un «i» aclara: «La app oye la nota, no la cuerda. Si tocás la misma altura en otra cuerda, también la toma».

### 2.6 Al terminar

- «Terminaste: 20 notas en 1:12. A la primera: 15.»
- Las que más costaron, hasta tres, con su cuerda y traste.
- **«Repetir las que fallé»** (si hubo), **«Otra ronda»** y **«Cambiar ejercicio»**.

### 2.7 Celular (`< 900px`)

- La ronda ocupa toda la pantalla y entra sin desplazar en `412×915` y `360×640`.
- Con el instrumento, la nota pedida se lee a un metro y medio: letra de al menos `64px`.
- En la pantalla, cada lugar del mástil mide al menos `44 × 44 px`; el mástil se desplaza a lo largo. Arranca siempre en el traste 0 (o el más bajo elegido), para no dar pistas.
- La pantalla no se apaga mientras escucha.

### 2.8 Escritorio (`>= 900px`)

- La misma pantalla con el mástil entero a la vista. `Esc` cierra, `→` saltea y `M` muestra el lugar.

### 2.9 Accesibilidad

- Diálogo con trampa de foco, `Esc` y retorno del foco. Acierto y error con forma (✓ / ✗) además de color.
- `aria-live="polite"` con la nota que sigue y el resultado.
- En la pantalla, cada lugar se anuncia «cuerda 5, traste 3», **sin decir la nota**, que sería la respuesta. Se recorre con las flechas.
- En «Nombrar la nota», el punto se anuncia también con su cuerda y su traste.
- Respeta zurdo y movimiento reducido.

### 2.10 Qué se guarda

- En `localStorage`, clave `endurend_neck_notes`: ejercicio, forma de responder, instrumento, cuerdas, trastes y notas. Viaja en el backup.
- Los resultados no se guardan.
- Con el instrumento, el tiempo suma a «Tablaturas» en «Mi práctica» como en la Spec 050. Respondiendo en la pantalla no suma.
- El audio no se graba ni sale del teléfono.

## 3. Impacto Técnico

- **`src/core/practice/neck-notes.ts` (nuevo, puro):** arma la ronda con un azar inyectado (en las pruebas, una semilla fija), corrige las respuestas en pantalla y elige las que fallaron.
- **`src/core/practice/note-follower.ts`:** se usa como está. Recibe la lista de alturas de la ronda y ya da progreso, errores y resumen. Falta un solo caso: una nota que está dos veces en la misma cuerda, como al aire y en el traste 12. Se agrega como alturas alternativas opcionales; sin ellas, «Que me escuche» se comporta igual que hoy.
- **`useScaleListener.ts`:** maneja el micrófono, el árbitro de audio y «Mi práctica». Se reutiliza y se muda a una carpeta común si hace falta.
- **`src/components/tabs/neck-notes/` (nuevo):** panel de opciones, diálogo de la ronda y mástil para tocar. `Fretboard.tsx` (Identificar) ya resuelve casillas, flechas y zurdo, pero anuncia el nombre de la nota: hay que poder ocultarlo.
- **`TabsSection.tsx`** (`411` líneas) y **`routes.ts`:** suman la pestaña y su ruta.
- **El afinador no se toca:** ni el detector ni `tuner-engine.ts`. `npm run afinador:comparar` se corre igual, para dejar constancia.
- **Red, permisos y dependencias:** ninguno nuevo.

**Alternativas descartadas:**

- *Adivinar la cuerda por el timbre:* cambia con cada guitarra, púa y micrófono. Un juez que se equivoca es peor que ninguno.
- *Pedir solo los `10` lugares que no se repiten:* deja afuera casi todo el mástil.
- *Otro ejercicio dentro de «Oído»:* no se practica el oído sino el mástil, y Acordes ya tiene cinco pestañas.

## 4. Fuera de Alcance

- Saber con qué cuerda o dedo se tocó.
- «Tocá todos los C del mástil»: hay lugares seguidos que suenan igual (el C de la 6.ª y el de la 5.ª) y la app no notaría el cambio de cuerda. Se puede sumar después, respondiendo en la pantalla.
- Contrarreloj, niveles, puntos o rachas entre días.
- Repetición espaciada: que la app recuerde qué notas te cuestan de un día a otro.
- Notas en el pentagrama y otros instrumentos.

## 5. Criterios de Aceptación y Tests

- [ ] **`neck-notes.test.ts`:** solo salen lugares de las cuerdas, trastes y notas elegidos; no se repite una nota en la misma cuerda antes de pasar por todas; dos seguidas nunca suenan igual, en las 34 afinaciones, salvo que la selección tenga una sola altura; ortografía con ♯ y ♭; corrección en pantalla; «Repetir las que fallé».
- [ ] **`note-follower.test.ts`:** nota al aire y traste 12 valen las dos; todas las pruebas actuales siguen iguales.
- [ ] **Con el detector real y sonido sintetizado:** las rondas de guitarra y de bajo de 4 y 5 completas, a la primera.
- [ ] **Con las grabaciones del usuario** (solo en su computadora, sin versionar): no puede dar menos que la tabla de §1.
- [ ] **Pruebas de pantalla:** los dos ejercicios, las dos formas de responder, «Mostrar», «Saltar» y el resumen. El lector de pantalla no recibe la respuesta.
- [ ] **E2E** en `412×915` y `1440×900`: una ronda en la pantalla y otra con micrófono simulado, que queda apagado al cerrar. Más `axe` y áreas de `44 × 44 px`.
- [ ] **Verificación visual** en `412×915`, `360×640` y `1440×900`, también zurdo y con siete cuerdas.
- [ ] **`npm run afinador:comparar`:** idéntico.
- [ ] **Manual (usuario):** una ronda con guitarra y otra con bajo; anotar si se queda esperando una nota bien tocada. Va en [`pendientes-manuales.md`](../pendientes-manuales.md).
- [ ] `README.md`, `ROADMAP.md`, [`estado-actual.md`](../estado-actual.md), índice de specs y este estado al día.

## 6. Para Decidir al Aprobar

1. **Pestaña propia «Mástil»** (recomendado: se encuentra fácil y entra sin agrandar la barra) **o un botón dentro de Escalas.**
2. **Los dos ejercicios juntos** (recomendado) **o empezar solo por «Encontrar la nota».**
3. **De fábrica, las dos cuerdas más graves y notas naturales** (recomendado) **o todo el mástil.**
