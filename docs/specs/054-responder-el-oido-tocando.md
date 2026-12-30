# Spec 054 — Responder el Entrenamiento de Oído Tocando

- **ID:** `054`
- **Estado:** `Borrador` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-30`
- **Áreas afectadas:** pestaña «Oído» (`src/components/ear/`), núcleo de práctica (`src/core/practice/`), tonos de referencia (`src/audio/reference-tone.ts`, solo un aviso al terminar). El detector y el afinador no cambian.
- **Depende de:** [Spec 034](./034-entrenamiento-auditivo.md) (Oído), [Spec 050](./050-la-app-te-escucha-practicar-escalas.md) (escucha), [Spec 024](./024-accesibilidad.md), [Spec 037](./037-registro-de-practica-local.md)
- **Enmienda:** la Spec 034 §4 dejaba afuera responder con el micrófono. Al implementarse esta, vale para los intervalos.
- **Origen:** idea `F14` de la [auditoría](../../AUDITORIA.md). Pedido del usuario del 30/12/2026: *«¿Podés escribir estas specs para agregarlas más adelante?»*, sobre *«Responder el entrenamiento de oído tocando la guitarra.»*

---

## 1. Problema / Motivación

En «Oído» la app toca un intervalo y elegís su nombre en un botón. Eso enseña a nombrarlo. Para sacar un tema o improvisar hace falta otra cosa: oírlo y **encontrarlo en el instrumento**.

**¿Sirve el oído de «Que me escuche»?** Medido el 30/12/2026 con el detector actual sin cambios y sonido sintetizado: los `12` intervalos desde las `12` tónicas que usa «Oído», ascendentes y descendentes, en el registro de guitarra y una octava más abajo (bajo), cortando la primera nota y dejándola sonar.

- Reconoció los `1152` pares (`8` tandas de `144`), todos sin errores falsos.
- Con las grabaciones del usuario y **notas sueltas** ([Spec 053](./053-notas-del-mastil.md) §1), la acústica no dio ningún error falso y la eléctrica desenchufada dio `4` en `78`.

Esos `4` importan: acá un error falso daría por fallada una pregunta bien respondida (§2.4). No se midió a una persona tocando intervalos ni un bajo real.

## 2. Propuesta Funcional y UX

### 2.1 Cómo se elige

En el ejercicio **Intervalos** aparece **«Responder»**, con dos opciones: **«Eligiendo»** (como hoy, de fábrica) y **«Tocando»**. En Acordes y Modos no aparece (§4).

### 2.2 Una pregunta

1. **«Escuchar»** toca el intervalo, igual que hoy.
2. Al terminar el sonido, la app prende el micrófono y dice de dónde salir: **«Empieza en C. Tocá las dos notas»**.
3. Tocás la primera nota y después la que falta.
4. **Si acertás:** «✓ 3ª mayor · C–E». Dos segundos después suena sola la siguiente, así no hace falta soltar el instrumento.
5. **Si no:** «Tocaste 3ª menor: probá de nuevo». Seguís desde la segunda nota, y la pregunta cuenta como fallada, igual que con los botones.

```
┌─────────────────────────────────┐
│ INTERVALOS DE OÍDO              │
│ [▶ Repetir]  [Tocar la referencia]│
│                                 │
│       Empieza en  C             │
│       ●  ○   tocá la segunda    │
│                                 │
│  Tocaste 3ª menor:              │
│  probá de nuevo                 │
│                                 │
│ [Mostrar respuesta] [Siguiente] │
└─────────────────────────────────┘
```

### 2.3 Qué se toca

- **En cualquier octava:** podés responder más grave o más agudo que la app, que es lo natural con el bajo. Lo que tiene que coincidir es la distancia entre tus dos notas.
- **En el mismo orden en que sonó:** ascendente o descendente. En «Armónico», una y después la otra, primero la más grave.
- **«Mostrar la primera nota»** viene activado. Desactivado, también hay que encontrarla: es un nivel más difícil.

### 2.4 Qué cuenta como error

- **La primera nota nunca cuenta como error.** Si es otra, avisa «Sonó D: empieza en C». Sin la ayuda activada, dice «Esa no es la primera: seguí buscando», para no regalar la respuesta.
- **La segunda, sí:** si se sostiene una distancia equivocada, la pregunta queda fallada. Tiene que durar más que en «Que me escuche» (`≈ 107` ms) para no castigar un ruido del ataque; el tiempo se elige al implementar con las grabaciones.
- **La primera nota que sigue sonando**, o volver a tocarla para tomar envión, no es un error.

### 2.5 El sonido y el micrófono

- **Nunca a la vez:** si no, la app se oiría a sí misma. «Repetir», «Tocar la referencia» y la pregunta siguiente apagan el micrófono y lo vuelven a prender al terminar.
- El metrónomo se detiene, como hoy en «Oído».
- Sin permiso de micrófono: el mensaje del afinador, «Volver a escuchar» y «Responder eligiendo».
- Al salir de la pestaña o volver a «Eligiendo», se apaga.
- Si no oye nada durante `8` s, «No te escucho…», como en la Spec 050.

### 2.6 Puntaje

El mismo de hoy: aciertos, racha y detalle por intervalo, sumando las respuestas de las dos formas. En «Mi práctica» cuenta como «Oído».

### 2.7 Celular (`< 900px`)

- La nota de partida se lee a un metro y medio: letra de al menos `64px`.
- La pregunta entra sin desplazar en `412×915` y `360×640`: los botones de opciones no se muestran, porque se responde tocando.
- Áreas táctiles de al menos `44 × 44 px`. La pantalla no se apaga mientras escucha.

### 2.8 Escritorio (`>= 900px`)

- Las dos columnas de hoy. `Espacio` repite y `Enter` pasa a la siguiente. Los números no hacen nada en «Tocando».

### 2.9 Accesibilidad y persistencia

- `aria-live="polite"` con la nota de partida, el resultado y los avisos. **El lector de pantalla no puede hablar mientras la app escucha:** el micrófono lo captaría. Se ignoran las lecturas durante un momento después de cada anuncio, o se recomiendan auriculares; se prueba al implementar.
- Acierto y error con ✓ / ✗ además de color.
- En `endurend_ear_training` se suman `answerWith` y `showFirstNote`. Ya viaja en el backup, y lo guardado hoy sigue valiendo.
- El audio no se graba ni sale del teléfono.

## 3. Impacto Técnico

- **`src/core/practice/interval-follower.ts` (nuevo, puro):** recibe la nota de partida, la distancia y cada lectura; devuelve «primera correcta», «acertó», «sonó otra distancia» o nada. `note-follower.ts` no alcanza, porque compara alturas exactas y acá vale cualquier octava. Se comparten sus reglas de lecturas seguidas.
- **`ear-training.ts`:** no cambia cómo se arman las preguntas.
- **`src/audio/reference-tone.ts`:** aviso opcional al terminar de sonar. No se toca `playCue`, que son los pitidos del afinador.
- **Micrófono:** un `hook` nuevo en `src/components/ear/`, con el canal `listen` del árbitro, que ya impide que suenen a la vez. `EarTrainer.tsx` tiene `275` líneas; la forma «Tocando» va en su propio componente.
- **A medir primero:** cuánto tarda en prenderse el micrófono después de cada pregunta, en el teléfono. Si la espera molesta, la alternativa es dejarlo prendido e ignorar lo que llega mientras suena la app. En Safari se espera que pida un toque para volver a escuchar.
- **El afinador no se toca:** ni el detector ni `tuner-engine.ts`. `npm run afinador:comparar` se corre igual, para dejar constancia.
- **Red, permisos y dependencias:** ninguno nuevo.

**Alternativas descartadas:**

- *Exigir la misma octava que sonó:* con el bajo obligaría a tocar muy agudo sin enseñar nada más.
- *Tocar solo la segunda nota:* la app no sabría desde dónde contaste, y tocar las dos es lo que fija la distancia en la mano.
- *Hacer sonar la respuesta equivocada, como con los botones:* ya la oíste al tocarla, y habría que apagar el micrófono.

## 4. Fuera de Alcance

- **Acordes rasgueados:** el detector oye una nota por vez.
- **Acordes nota por nota y modos completos:** es posible con el mismo mecanismo. Conviene ver antes si los intervalos resultan cómodos.
- Cantar la respuesta, dictado de melodías y ritmos.
- Mostrar en el mástil dónde tocar: taparía el ejercicio. Para eso está la [Spec 053](./053-notas-del-mastil.md).
- Historial entre sesiones más allá de lo que ya guarda «Mi práctica».

## 5. Criterios de Aceptación y Tests

- [ ] **`interval-follower.test.ts`:** los `12` intervalos, ascendentes y descendentes, en cualquier octava; primera nota equivocada sin error; distancia equivocada con un solo error; dirección contraria; primera nota que sigue sonando o se repite; micrófono apagado en el medio.
- [ ] **Con el detector real y sonido sintetizado:** los `1152` pares de §1, sin errores falsos.
- [ ] **Con las grabaciones del usuario** (solo en su computadora, sin versionar): pares armados con las dos guitarras. Se anota acá el resultado y el tiempo elegido en §2.4.
- [ ] **Pruebas de pantalla:** elegir «Tocando», acertar, errar, «Mostrar respuesta», puntaje, sin permiso de micrófono y volver a «Eligiendo». Con «Eligiendo», todo sigue como hoy.
- [ ] **Sonido y micrófono nunca a la vez:** prueba específica con «Repetir» mientras escucha.
- [ ] **E2E** con micrófono simulado: una pregunta completa, y el micrófono apagado al salir. Más `axe` y áreas de `44 × 44 px`.
- [ ] **Verificación visual** en `412×915`, `360×640` y `1440×900`.
- [ ] **`npm run afinador:comparar`:** idéntico.
- [ ] **Manual (usuario):** diez preguntas con guitarra y diez con bajo, en el teléfono: que la app no se oiga a sí misma, que la espera no moleste y que no marque errores que no hiciste. Va en [`pendientes-manuales.md`](../pendientes-manuales.md).
- [ ] Nota de enmienda en la Spec 034 §4; `README.md`, `ROADMAP.md`, [`estado-actual.md`](../estado-actual.md), índice de specs y este estado al día.

## 6. Para Decidir al Aprobar

1. **Solo intervalos primero** (recomendado) **o sumar de entrada acordes nota por nota.**
2. **Que diga la primera nota** (recomendado, y se puede desactivar) **o que haya que encontrarla siempre.**
3. **Que la siguiente pregunta suene sola** (recomendado: tenés las manos ocupadas) **o esperar a que toques «Siguiente».**

**Orden sugerido:** después de la [Spec 053](./053-notas-del-mastil.md). Comparten el uso del micrófono, y conocer el mástil ayuda a responder.
