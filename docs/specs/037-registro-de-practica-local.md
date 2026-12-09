# Spec 037 — Registro de Práctica Local: Tiempo por Día y Progreso de Velocidad

- **ID:** `037`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-12-07`
- **Áreas afectadas:**
  - Núcleo puro nuevo: `src/core/practice/practice-log.ts` (acumular, agrupar por día y resumir)
  - Almacenamiento: `src/storage/practice-log-store.ts` (nuevo, sobre `TabsKVBackend`, store `meta`), `src/storage/backup.ts` (campo opcional en el manifiesto)
  - Fuentes de tiempo: `src/shell/MetronomeContext.tsx`, `src/components/tabs/PracticePlayer.tsx` (solo un aviso de «reproduciendo sí/no»), y las de [Spec 034](./034-entrenamiento-auditivo.md) / [Spec 036](./036-progresiones-para-acompanar.md) si ya existen
  - Interfaz: vista nueva **«Mi práctica»** en Tablaturas › Biblioteca (`src/components/tabs/TabsLibrary.tsx`, componente nuevo `src/components/tabs/library/PracticeLogPanel.tsx`)
- **Depende de:** [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md) (Práctica, Entrenador de velocidad, historial), [Spec 017](./017-metronomo-configurable.md) (entrenador de tempo del metrónomo), [Spec 023](./023-datos-seguros-y-actualizaciones.md) (backup, cuota, guardado al ocultar), [Spec 027](./027-metronomo-visible-fuera-de-su-seccion.md) (metrónomo compartido)
- **Origen:** Auditoría del 05/12/2026 ([`AUDITORIA.md`](../../AUDITORIA.md)), idea **F10**.

> **Pedido original:** «Ok, si no hay cosas pendientes, necesito que escribas specs para las nuevas funcionalidades. Si hay cosas por mejorar, mejoralas antes de las specs.» (07/12/2026), sobre las ideas F7–F11 de la auditoría.

---

## 1. Problema / Motivación

Practicar todos los días rinde más cuando se ve el progreso: cuánto se tocó esta semana y si el pasaje que costaba ya sale a más velocidad. Hoy la app no guarda nada de eso:

- la Biblioteca tiene un **«Historial»** ([`library.ts`](../../src/storage/library.ts), `getHistory`) que solo recuerda **qué** se abrió y **dónde** quedó, no cuánto tiempo;
- el **Entrenador de velocidad** de Práctica ([`speed-trainer.ts`](../../src/core/tabs/speed-trainer.ts)) y el **entrenador de tempo** del metrónomo (`TrainerConfig` en [`meters.ts`](../../src/core/rhythm/meters.ts)) suben la velocidad, pero el máximo alcanzado se pierde al cerrar.

Todo debe quedar en el dispositivo: sin cuentas, sin servidores y sin telemetría (`GEMINI.md` §4.1). El backup portátil ya existe para llevarlo a otro equipo.

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Qué se registra (solo mientras suena algo)

| Actividad | Cuenta tiempo mientras… | Además guarda |
| :--- | :--- | :--- |
| **Tablaturas** (Práctica, ejercicios del Gimnasio incluidos) | la partitura se está reproduciendo | por partitura: título, tiempo y **velocidad máxima** alcanzada (`%` y BPM efectivo = tempo de la partitura × `%`), contando solo una vuelta completa del bucle o de la partitura a esa velocidad |
| **Metrónomo** | el metrónomo está en marcha (en cualquier sección) | **BPM máximo** sostenido 4 compases o más, y el máximo alcanzado con el entrenador de tempo |
| **Progresiones** ([Spec 036](./036-progresiones-para-acompanar.md)) | la progresión está sonando | se cuenta dentro del metrónomo, no dos veces |
| **Oído** ([Spec 034](./034-entrenamiento-auditivo.md)) | hay preguntas respondidas (se suma de la 1.ª a la última respuesta, con cortes de más de 2 minutos sin responder) | aciertos y preguntas del día por ejercicio |

- Un tramo de menos de `10 s` no se cuenta.
- El día es el del reloj local del dispositivo.
- **Sin afinador:** afinar no cuenta como práctica.

### 2.2 Vista «Mi práctica»

Nueva vista en la barra de la Biblioteca, después de «Historial»: **«Mi práctica»**. Muestra:

1. **Resumen:** «Hoy: 25 min · Esta semana: 2 h 10 min · Racha: 4 días seguidos». Los tiempos se muestran en minutos enteros, redondeando hacia abajo, y «menos de 1 min» cuando no llega.
2. **Últimos 7 días** (o 30, con selector): una barra por día con el total y su número escrito encima («25 min»), para que no dependa del color. Debajo, en tabla, el mismo dato por actividad.
3. **Progreso de velocidad:** por partitura practicada, la velocidad máxima de cada día en que se practicó («Ejercicio de alternada: 60 % → 75 % → 85 %», con BPM efectivo) y, para el metrónomo, el BPM máximo por día.
4. **«Borrar registro»** con confirmación (diálogo con trampa de foco, `Esc` y retorno del foco, Spec 024).

### 2.3 Celular y escritorio

- **Celular (`< 900px`):** una columna: resumen, barras de 7 días (con desplazamiento horizontal para 30) y listas plegables de velocidad. Botones de al menos `44 × 44 px`.
- **Escritorio (`>= 900px`):** resumen y barras arriba, a lo ancho; debajo, en dos columnas, tiempo por actividad y progreso de velocidad.
- **Lector de pantalla:** el gráfico tiene una tabla equivalente visible (no solo `aria-label`); los números van en texto.
- **Movimiento reducido:** sin animación al dibujar las barras.

### 2.4 Persistencia, privacidad y backup

- Se guarda en IndexedDB (backend de la Biblioteca, store `meta`, clave `practice_log`) como **totales por día**, no como eventos sueltos, para que ocupe poco. El tamaño real por año de uso se mide al implementar y se anota en el README.
- Se escribe cada `30 s` mientras se practica y enseguida al ocultar la página (mismo mecanismo de guardado instantáneo de Spec 023).
- **Ajuste «Registrar mi práctica»** (activado por defecto) dentro de «Mi práctica»: apagado, no se registra nada nuevo.
- El **backup portátil** suma el campo opcional `practiceLog`. Un backup sin ese campo (versiones anteriores) se importa igual; al importar uno con registro, se **suman** los días que no existen y, en los días repetidos, se queda el valor mayor de cada total (no se duplican minutos).
- Nada sale del dispositivo.

## 3. Impacto Técnico

- **`src/core/practice/practice-log.ts` (puro):** tipos (`PracticeDay { date, seconds: Record<Activity, number>, speeds, earStats }`), `addSpan(log, activity, startMs, endMs)` (parte un tramo que cruza la medianoche), `recordSpeed`, `mergeLogs` (regla de §2.4), `summarize(log, today)` (hoy, semana, racha) y `lastDays(log, n)`.
- **Recolector en el *shell*:** un `PracticeTracker` (módulo nuevo en `src/shell/`) recibe avisos «empezó / terminó actividad X» y acumula en memoria; no corre por cuadro de audio ni dispara *re-renders*. `MetronomeContext.tsx` (164 líneas) y `PracticePlayer.tsx` avisan al cambiar su estado de reproducción.
- **`PracticePlayer.tsx` está en `LEGACY_FILE_LINE_CAPS` con margen `0` (`1489`):** el aviso de reproducción y el de velocidad máxima deben entrar reemplazando líneas o con un *hook* nuevo (`usePracticeTracking`) en archivo aparte; no se sube el techo. Lo mismo para `MetronomeSection.tsx` (`654`), que **no** se toca: el metrónomo se registra desde `MetronomeContext`.
- **`TabsLibrary.tsx` (504 líneas):** suma la vista y monta el panel nuevo.
- **Cuota:** la escritura usa el manejo atómico de cuota llena de Spec 023; si falla, se avisa una vez y se sigue sin registrar.
- **Red y dependencias:** ninguna; el gráfico se dibuja con HTML/CSS (barras con `div`), sin librería de gráficos.

## 4. Fuera de Alcance

- Metas, recordatorios o notificaciones.
- Sincronizar entre dispositivos (solo backup manual).
- Medir la precisión al tocar con el micrófono.
- Exportar el registro a CSV.

## 5. Criterios de Aceptación y Tests

- [x] `practice-log.test.ts`: tramos de menos de `10 s`, tramo que cruza la medianoche, racha con días salteados, resumen semanal, velocidad máxima solo con vuelta completa, `mergeLogs` sin duplicar minutos.
- [x] Test de almacenamiento: escritura periódica y al ocultar; registro apagado no escribe; backup con y sin `practiceLog` (compatibilidad con backups viejos).
- [x] Test de componente: «Mi práctica» con un registro de ejemplo muestra los totales en texto y en la tabla equivalente; «Borrar registro» con diálogo accesible.
- [x] E2E: con el reloj de Playwright controlado, reproducir una partitura `40 s` y el metrónomo `40 s` muestra «Hoy: 1 min» en «Mi práctica» (redondeo hacia abajo; menos de un minuto se muestra «menos de 1 min») y sobrevive a una recarga; auditoría `axe`.
- [x] Verificación visual en `412×915` y `1440×900`.
- [x] `README.md` (función y tamaño medido), `ROADMAP.md`, índice de specs y nota de privacidad en el README (todo local).

## 6. Notas de Implementación (09/12/2026)

- **Núcleo puro:** `src/core/practice/practice-log.ts` (registro por día, `addSpan` que parte en la medianoche local, `summarize`, `lastDays`, `scoreProgress`, `metronomeProgress`, `mergeLogs`, `formatPracticeTime`, `sanitizePracticeLog`) y `src/core/practice/speed-round.ts` (vuelta completa y BPM sostenido).
- **«Esta semana»** va de lunes a hoy. **La racha** cuenta hasta ayer si hoy todavía no hay práctica (no se corta a la mañana).
- **Vuelta completa (Tablaturas):** empieza cuando el cursor está a `2` negras o menos del inicio del bucle (o de la partitura) y termina al dar la vuelta el bucle o con `playerFinished`. Un salto con el cursor la invalida: más de `480` *ticks* hacia atrás sin dar la vuelta, o más de `7680` hacia adelante. La velocidad que se acredita es la más baja usada durante esa vuelta (el Entrenador de velocidad puede subirla a mitad). Los ejercicios del Gimnasio se agrupan por escala, raíz y sistema (se quita la hora del id).
- **Metrónomo:** «sostenido» = `4` compases completos al mismo BPM; con el entrenador de tempo se guarda el BPM máximo de los compases completos. El aviso llega por `MetronomeEngineCallbacks.onBarStart`, sin tocar `MetronomeSection.tsx`. Progresiones cuenta dentro del metrónomo, una sola vez.
- **Oído:** suma de la 1.ª a la última respuesta; más de `2` minutos sin responder abre una sesión nueva (que también necesita `10 s` para contar).
- **Recolector** (`src/shell/practice-tracker.ts`): los cambios se encolan hasta leer el registro guardado (así una escritura temprana no pisa lo anterior). Los `10 s` mínimos valen para el tramo entero; si un tramo se guarda en partes (cada `30 s`), las partes siguientes ya no tienen mínimo. Con la cuota llena muestra un aviso y deja de escribir; tras restaurar un backup se une lo guardado con lo que está en memoria.
- **`PracticePlayer.tsx`** sigue en su techo: la llamada a `usePracticeTracking` entró al juntar en una línea la llamada a `resolveScrollMode`. El techo bajó de `1489` a `1487`.
- **30 días en celular:** en vez de desplazamiento horizontal (§2.3), las 30 barras entran a lo ancho, con la fecha cada 5 días y sin el número encima. El número de cada día está en la tabla equivalente, y en escritorio también va escrito sobre cada barra. Con desplazamiento, los días recientes quedaban fuera de la pantalla.
- **Tamaño medido** (`practice-log-size.test.ts`): un año simulado con las 3 actividades todos los días, 3 partituras con velocidad, BPM del metrónomo y los 3 ejercicios de Oído ocupa `235.538` bytes en JSON (≈ `230 KiB`).
- **E2E** (`e2e/registro-practica.spec.ts`): con `page.clock`, `40 s` de metrónomo y `40 s` de partitura dan «Hoy: 1 min» (cada actividad, «menos de 1 min»), también después de recargar, y pasan `axe` sin desplazamiento horizontal. En el navegador de pruebas `api.play()` no arranca hasta cargar el banco de sonidos, así que la prueba reintenta «Reproducir».
