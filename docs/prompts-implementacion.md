# Prompts de implementación (Specs 015–032)

Un prompt por etapa, en el orden recomendado. Cada bloque ya incluye el **flujo común** al final: copiá el bloque completo y pegalo en una conversación nueva.

**Antes de pegar cada uno:**

- Las decisiones de cada spec ya están tomadas y aprobadas (sección 6 de cada spec). Si cambiás de idea, editá primero la spec y después pegá el prompt.
- Si preferís revisar antes de que se publique la web, cambiá al final «Un solo commit con push a main» por «Un solo commit sin push».
- Las etapas 13, 16, 17 y 19 terminan con pruebas manuales tuyas (teléfono, lector de pantalla o guitarra). La spec queda *En progreso* hasta que las hagas; después avisá para cerrarla.
- Desde la etapa 20, el checklist incluye `npm run e2e` (Spec 028). La primera vez instalá el navegador con `npx playwright install chromium`.

| # | Etapa | Estado |
|---|---|---|
| 1 | Spec 016, etapa 1 de 2: catálogo de acordes y acompañamientos | ✓ |
| 2 | Spec 015, etapa 1 de 3: posiciones por todo el mástil (núcleo) | ✓ |
| 3 | Spec 015, etapa 2 de 3: diapasón completo | ✓ |
| 4 | Spec 015, etapa 3 de 3: recorrido por el mástil y cierre | ✓ |
| 5 | Spec 016, etapa 2 de 2: armonía de la escala y cierre | ✓ |
| 6 | Spec 018, etapa 1 de 2: identificador horizontal | ✓ |
| 7 | Spec 018, etapa 2 de 2: diccionario y cierre | ✓ |
| 8 | Spec 017, etapa 1 de 2: metrónomo configurable (núcleo) | ✓ |
| 9 | Spec 017, etapa 2 de 2: interfaz del metrónomo y cierre | ✓ |
| 10 | Spec 020, etapa 1 de 2: correcciones y notación | ✓ |
| 11 | Spec 020, etapa 2 de 2: ejercicios nuevos y cierre | ✓ |
| 12 | Spec 019: afinaciones personalizadas | ✓ |
| 13 | Spec 021: exportadores y micrófono | ✓ |
| 14 | Spec 022, etapa 1 de 2: tests, cobertura y lint | ✓ |
| 15 | Spec 022, etapa 2 de 2: dividir los módulos grandes y cierre | ✓ |
| 16 | Spec 024: accesibilidad | ✓ |
| 17 | Spec 026: afinador, octavación y diagnóstico | ✓ |
| 18 | Spec 023: datos seguros y actualizaciones | ✓ |
| 19 | Spec 025: Android y publicación (la parte de código) | ✓ |
| 20 | Specs 027 y 028 (etapa 1): verificar y commitear lo ya implementado | ✓ |
| 21 | Spec 028, etapa 2: Firefox y auditoría axe | ✓ |
| 22 | Spec 030: exportar partituras a PDF sin recortes | ✓ |
| 23 | Auditoría D1–D5 + X5: documentación, ficha de tienda y limpieza | ✓ |
| 24 | Spec 031: importación MIDI con cuerdas (auditoría X6) | ✓ |
| 25 | Spec 032: digitaciones por todo el mástil (auditoría T8) | ✓ |
| 26 | Auditoría U1–U2: ajustes visuales | ✓ |
| 27 | Auditoría Q7: dividir ScaleGym.tsx y scale-fingering.ts | ✓ |
| 28 | Spec 029: empezar la escala desde una tónica | ☐ |
| 29 | Auditoría Q8: tests del editor avanzado y del backup | ☐ |
| 30 | Auditoría X5: vulnerabilidades de compilación (no antes del 17/12/2026) | ☐ |

---

## 1 · Spec 016, etapa 1 de 2: catálogo de acordes y acompañamientos

```
Implementá la Spec 016 (docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md), etapa 1 de 2.

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance: solo §2.1 (los 25 tipos nuevos de la tabla en chords.ts, alias add2, omittable por tipo en
voicings.ts, grupos «Oncenas y trecenas» y «Dominantes alterados», orden de lecturas en
chord-identify.ts) y §2.2 (acompañamientos en scales.ts; el pad de buildDroneTrackForBars toma todas
las notas del tipo, con las extensiones una octava arriba; etiqueta 9 en arp-9; categoría
«Cuatríadas y novenas»). No implementes §2.3 a §2.6.

Tests: chords, voicings, chord-identify y scales (toda nota del acompañamiento pertenece a la escala).
El límite de < 50 ms va en un test de rendimiento opcional (como mpm.perf.test.ts, solo con
VITE_BENCH), no en la suite normal.
Revisión visual: diccionario (grupos nuevos y 45 tipos) e identificador (lecturas nuevas).
Documentación: README (de 20 a 45 tipos de acorde), tablas de las Specs 003 y 005, AUDITORIA T1 y T4.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 2 · Spec 015, etapa 1 de 3: posiciones por todo el mástil (núcleo)

```
Implementá la Spec 015 (docs/specs/015-diapason-completo-y-posiciones.md), etapa 1 de 3.

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance: §2.1, §2.2, §2.3 y §2.6 (trastes por instrumento, listScalePositions, posiciones ordenadas
sin el reemplazo de 3NPS por cajas, 2 Octavas sin repetidas, nombres CAGED, selector con «Posición N ·
trastes a–b · forma de X», migración de la posición guardada). No toques el diagrama (etapa 2) ni el
patrón de recorrido (etapa 3).

Antes de cambiar nada, guardá en un test las notas actuales de los 16 ejercicios de fábrica: tienen
que seguir idénticas.
Tests: los de §5 sobre posiciones (42 escalas × 12 tónicas × instrumentos), CAGED de Do mayor y La
menor, y migración.
Revisión visual: selector de posición del gimnasio.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 3 · Spec 015, etapa 2 de 3: diapasón completo

*Requiere el prompt 2.*

```
Implementá la Spec 015, etapa 2 de 3: §2.4 completo (ScaleNeckMap.tsx extraído del SVG de
ScaleGym.tsx, mástil 0 al último traste, franjas de posición que se pueden tocar, etiquetas
grado/nota/intervalo, marcas, zurdos, botones ◀ ▶ en celular, mástil vertical opcional, flechas del
teclado en escritorio).
No implementes el patrón de recorrido (etapa 3).

Tests: componente de ScaleNeckMap (tocar una franja elige la posición; el conmutador cambia las
etiquetas).
Revisión visual a fondo en los dos tamaños: horizontal, vertical, zurdos, guitarra de 7 cuerdas y
bajo de 4.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 4 · Spec 015, etapa 3 de 3: recorrido por el mástil y cierre

*Requiere el prompt 3.*

```
Implementá la Spec 015, etapa 3 de 3: §2.5 (patrón «Recorrido por el mástil» y opción «Escala diagonal
(3NPS)» en scale-generator.ts y el gimnasio).

Tests: empieza y termina en la tónica, recorre todas las posiciones en orden, compases válidos en
PPQ = 960.
Cierre: spec en Implementado, Spec 010 actualizada (sistemas de digitación), README, ROADMAP y
AUDITORIA (P1, P2 y T2 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 5 · Spec 016, etapa 2 de 2: armonía de la escala y cierre

*Requiere el prompt 1.*

```
Implementá la Spec 016, etapa 2 de 2: §2.3 (tabla de acordes de cada grado y acordes compatibles),
§2.4 (escalas relativas), §2.5 (acompañamiento con progresión del modo) y §2.6 (celular, escritorio
y persistencia, con migración de la casilla «Acorde pedal»).

Incluye: src/core/music/harmony.ts puro; ortografía desde spellScale (Do locrio → E♭m7); parámetros
?raiz=&tipo=&afinacion= en la ruta del diccionario; rasgueo con ReferenceToneEngine respetando el
AudioArbitrator.
Tests: harmony.test.ts con las 5 tablas de §2.3, acordes compatibles, relativas y progresiones;
progresión en scale-generator; componente del gimnasio.
Cierre: spec en Implementado, Specs 003, 005 y 010, README, ROADMAP y AUDITORIA (P3 y F3 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 6 · Spec 018, etapa 1 de 2: identificador horizontal

*Requiere los prompts 1 a 5 (usa el mástil de la Spec 015 y los acordes de la Spec 016).*

```
Implementá la Spec 018 (docs/specs/018-acordes-mastil-horizontal-inversiones-y-orden.md), etapa 1 de 2.

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance: §2.1, §2.2 y §2.3 (Fretboard.tsx horizontal reutilizando la geometría de ScaleNeckMap,
botones ○/× por cuerda de 44 px, ayuda de una sola vez, columna fija al desplazar, navegación con
flechas). El diccionario es la etapa 2.

Antes de cambiar nada, escribí un test de componente del identificador actual (marcar Do mayor
abierto da «C»); tiene que seguir pasando.
Revisión visual: guitarras de 6, 7 y 8 cuerdas, bajo de 4 y modo para zurdos.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 7 · Spec 018, etapa 2 de 2: diccionario y cierre

*Requiere el prompt 6.*

```
Implementá la Spec 018, etapa 2 de 2: §2.4 (nuevo orden de digitaciones), §2.5 (inversiones y acordes
con bajo), §2.6 (forma movible, filtro de zona, botón «Escuchar» con AudioArbitrator) y §2.7
(persistencia).

Tests: tabla de §2.4 (F → 133211, Bm → x24432…), C/E con Mi en el bajo, G/B y D/F♯ esperados, nombres
de forma movible.
Cierre: spec en Implementado, Specs 003 y 005, README, ROADMAP y AUDITORIA (T3, F2 e I1 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 8 · Spec 017, etapa 1 de 2: metrónomo configurable (núcleo)

*No depende de los prompts anteriores: se puede adelantar.*

```
Implementá la Spec 017 (docs/specs/017-metronomo-configurable.md), etapa 1 de 2.

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance: el núcleo y el motor: MeterSpec, classifyMeter, groupingsFor, validateCustomGrouping,
acentos por pulso con nivel «group», subdivisiones en simples, subida progresiva y compases mudos en
la línea de tiempo, timbres y volumen en el motor, corrección de la carrera al iniciar, y migración
v1 → v2 de afinador_metronome. Conectá lo mínimo a la UI actual para que siga funcionando; la UI
nueva es la etapa 2.

Antes de cambiar nada, escribí un test de componente del metrónomo actual que fije su comportamiento.
Tests: todos los de §5 sobre meters, el de deriva con 7/4 y 11/8, y la migración de los 9 compases
sin cambio de sonido.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 9 · Spec 017, etapa 2 de 2: interfaz del metrónomo y cierre

*Requiere el prompt 8.*

```
Implementá la Spec 017, etapa 2 de 2: la UI de §2.1 a §2.8 (numerador y denominador, agrupaciones con
«Más» y entrada propia, LEDs-botón con fuerte/normal/silencio, subdivisión, sonido, volumen, Tap con
la tecla T, subida progresiva, compases mudos, accesos rápidos, LEDs en dos filas a partir de 9
pulsos).

Tests: tap tempo (500 ms → 120 BPM; reinicio a los 2 s) y componente (rotación de acentos y acceso
rápido).
Prueba manual: doble toque en «Iniciar» crea un solo contexto de audio.
Revisión visual: 13/8 con 13 LEDs en los dos tamaños.
Cierre: spec en Implementado, Spec 004 (remitir a esta spec), README, ROADMAP y AUDITORIA (M1 y M2
resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 10 · Spec 020, etapa 1 de 2: correcciones y notación

*Requiere las Specs 015 y 016 terminadas (prompts 1 a 5).*

```
Implementá la Spec 020 (docs/specs/020-contenido-de-fabrica-y-notacion.md), etapa 1 de 2.

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance: §2.1 (títulos del 12 y el 13, conducción de voces del 15, opción del giro) y §2.3
(cromática ♯ al subir y ♭ al bajar, armadura de la menor melódica, clefOttava 8vb en guitarra,
acompañamiento en dos pentagramas). Los IDs 01 a 16 no cambian. Los ejercicios nuevos son la etapa 2.

Tests: los de §5 que correspondan (el 15 sin cuerdas al aire, Do menor melódica → −3, ortografía de la
cromática, clefOttava y 2 pentagramas en el puente). Comprobá que la exportación MusicXML y GP conserve
los dos pentagramas.
Revisión visual: ejercicios 01, 13 y 15 en el reproductor.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 11 · Spec 020, etapa 2 de 2: ejercicios nuevos y cierre

*Requiere el prompt 10.*

```
Implementá la Spec 020, etapa 2 de 2: los ejercicios 17 a 26 de §2.2 y el catálogo de ejemplo de §2.4.

Usá la armonización de la Spec 016 para los acordes, voicings.ts para las digitaciones y las
posiciones de la Spec 015 para el 24 y el 25. Medí con esbuild el tamaño que agregan y anotalo.
Tests: las reglas musicales de §2.2 en los 26 ejercicios (notas en el acorde o la escala, apertura,
tónica), exactamente una aproximación cromática por compás en el 20, y catálogo de ejemplo sin
pedidos de red que pasa validateCatalogManifest.
Revisión visual: ejercicios 17, 21, 22, 24 y 26 en el reproductor.
Cierre: spec en Implementado, Spec 010 (lista de ejercicios), README («26 ejercicios»), ROADMAP y
AUDITORIA (T5–T7, F4 y F5 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 12 · Spec 019: afinaciones personalizadas

```
Implementá la Spec 019 completa (docs/specs/019-afinaciones-personalizadas.md).

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Cuidado: el núcleo recibe las afinaciones propias como parámetro; solo el hook useCustomTunings
toca localStorage.
Tests: los de §5, incluida Open C6 (C2 A2 C3 G3 C4 E4) en el afinador, el diccionario (C6 =
000000), el identificador y el gimnasio, y backup sin duplicados.
Revisión visual: editor de afinaciones en los dos tamaños.
Cierre: spec en Implementado, Spec 002, README, ROADMAP y AUDITORIA (F1 y F6-recientes resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 13 · Spec 021: exportadores y micrófono

*Al terminar queda una prueba manual tuya en Android.*

```
Implementá la Spec 021 completa (docs/specs/021-exportadores-fieles-y-microfono.md).

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Tests: los de §5. Para MusicXML, round-trip con alphaTab sin pérdida de notas, ligaduras ni
repeticiones. Para el micrófono, el evento ended con un motor simulado.
Cierre: spec en Implementado, Spec 014, README, ROADMAP y AUDITORIA (X1–X3 resueltos).
Al final, dejame anotada la prueba manual en Android de §5 para hacerla yo.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 14 · Spec 022, etapa 1 de 2: tests, cobertura y lint

```
Implementá la Spec 022 (docs/specs/022-calidad-de-codigo-y-tests.md), etapa 1 de 2.

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance: §2.2 (todos los tests nuevos), §2.3 (npm run coverage en la CI) y §2.4 (activar
set-state-in-effect y refs y corregir los avisos). NO dividas ningún archivo todavía (etapa 2).
Cada excepción de lint lleva el motivo en el comentario.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 15 · Spec 022, etapa 2 de 2: dividir los módulos grandes y cierre

*Requiere el prompt 14.*

```
Implementá la Spec 022, etapa 2 de 2: la división de §2.1 (ScoreEditor, alphatab-bridge, tabs-db y
TabsLibrary) con reexportaciones, más el test de CI que limita a 600 líneas.

Es un refactor puro: no puede cambiar ningún comportamiento ni ningún test salvo rutas de import.
Hacé un archivo por vez y corré la suite después de cada uno.
Revisión visual: biblioteca, práctica y editor iguales que antes.
Cierre: spec en Implementado, GEMINI.md §5 (npm run coverage en el checklist), README, ROADMAP y
AUDITORIA (X4 y Q2 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 16 · Spec 024: accesibilidad

*Al terminar queda una prueba manual tuya con lector de pantalla.*

```
Implementá la Spec 024 completa (docs/specs/024-accesibilidad.md).

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Incluye el atajo F (mostrar u ocultar el diapasón en Práctica).
Cuidado: la región aria-live del afinador se alimenta de la telemetría ya limitada; nada nuevo en el
bucle de 60 FPS ni re-renders a la frecuencia del audio (GEMINI.md §3.1).
Tests: los de §5 (descripciones, contraste, aria-live como máximo 1 por segundo, foco de diálogos,
atajo F).
Revisión visual: también con prefers-reduced-motion activado.
Cierre: spec en Implementado, GEMINI.md §3 (criterio AA), README (sección de accesibilidad), ROADMAP
y AUDITORIA (Q4 y Q6 resueltos). Dejame anotada la prueba con TalkBack y NVDA u Orca para hacerla yo.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 17 · Spec 026: afinador, octavación y diagnóstico

*Al terminar queda una prueba manual tuya con guitarra real.*

```
Implementá la Spec 026 completa (docs/specs/026-afinador-octavacion-y-diagnostico-de-audio.md).

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Cuidado: no toques el detector MPM/QIFFT ni sus umbrales. El buffer de la curva va preasignado, sin
asignaciones por cuadro, y el gráfico se dibuja en canvas con requestAnimationFrame (GEMINI.md §2 y
§3.1).
Tests: los de §5, incluida la señal sintética por el pipeline completo (+8 cents → «hacia atrás»).
Cierre: spec en Implementado, Spec 001, README, ROADMAP (cierra «Monitor de Estabilidad Temporal») y
AUDITORIA (F6 resuelto). Dejame anotada la prueba con guitarra real.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 18 · Spec 023: datos seguros y actualizaciones

*Tiene que estar lista antes de publicar la v0.1.0.*

```
Implementá la Spec 023 completa (docs/specs/023-datos-seguros-y-actualizaciones.md).

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Cuidado: la migración de prueba v1 → v2 tiene que conservar todas las partituras. Agregá
npm audit --omit=dev a la CI y escribí la política de dependencias en GEMINI.md §4.
Tests: los de §5 (cuota, lote parcial, migración, whenIdle con el editor ocupado, guardado al
ocultar la página).
Revisión visual: aviso de actualización, estado del almacenamiento y recordatorio.
Cierre: spec en Implementado, Spec 009, GEMINI.md, README, ROADMAP y AUDITORIA (Q1 y Q3 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 19 · Spec 025: Android y publicación (la parte de código)

*La última. Después quedan tareas tuyas (teléfono, claves, tag y F-Droid).*

```
Implementá la parte de código de la Spec 025 (docs/specs/025-android-y-publicacion.md).

Decisiones: ya tomadas (sección 6 de la spec). No las cambies.

Alcance:
- flavors full/offline en build.gradle;
- VITE_OFFLINE_ONLY y un test de que el bundle offline no incluye el fetch de catálogos;
- wake-lock.ts con plugin mínimo de respaldo, y quitar FLAG_KEEP_SCREEN_ON;
- build-apk.yml con las dos variantes;
- scripts/capturas.mjs sin dependencias;
- metadatos de Fastlane con las capturas;
- docs/verificacion-android.md con el protocolo de §2.1 y la tabla de resultados vacía.

No generes claves ni toques Secrets, y no crees tags: eso lo hago yo. Mantené
dependenciesInfo { includeInApk = false; includeInBundle = false } (GEMINI.md §4.2).
Al terminar, dejame la lista exacta de lo que tengo que hacer yo: las 8 pruebas en el teléfono,
generar release.jks, cargar los Secrets, crear el tag v0.1.0 y abrir la solicitud en F-Droid.
La spec queda En progreso hasta que yo complete esa lista.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: marcala En progreso (ya está Aprobado, con sus decisiones en la
  sección 6) y actualizá docs/specs/README.md.
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (marcá los puntos resueltos) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915, sin desplazamiento horizontal. No dejes
  capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run ·
  VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Si es la última etapa de la spec: estado Implementado, hito completado en ROADMAP.md y README.md
  al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 20 · Specs 027 y 028 (etapa 1): verificar y commitear lo ya implementado

*El código ya está en el árbol de trabajo (sesión del 03/12/2026); falta verificarlo y commitearlo.*

```
Las Specs 027 (metrónomo visible fuera de su sección) y 028 etapa 1 (pruebas E2E con Playwright)
ya están implementadas en el árbol de trabajo, sin commit, junto con tres correcciones que hallaron
las pruebas (Spec 028 §6). No reescribas nada: revisalo, verificalo y commitealo.

Archivos de este trabajo:
- Spec 027: src/components/metronome/MetronomeBeatLed.tsx, MetronomeMiniBar.tsx y su test,
  src/App.tsx, src/index.css (bloque «Spec 027»), src/components/tabs/PracticePlayer.tsx (aviso).
- Spec 028: playwright.config.ts, e2e/, package.json y package-lock.json (@playwright/test 1.65.1 y
  scripts e2e), vite.config.ts (test.include), .oxlintrc.json, .gitignore, .github/workflows/tests.yml
  (job e2e), GEMINI.md §5, CLAUDE.md.
- Correcciones: LiveFretboard.tsx y VirtualKeyboard.tsx (panel-card) con LiveInstrumentPanels.test.tsx,
  src/sections/TabsSection.tsx (cantidad de ejemplos y subtítulo duplicado en Estudio).
- Documentación: docs/specs/027, 028 y 029, docs/specs/README.md, README.md, ROADMAP.md (Fase 28) y
  este archivo.

Pasos:
1. git status y git diff: confirmá que no se mezclan cambios de otra spec. Si los hay, commiteá solo
   los archivos de arriba (git add con rutas) y avisame qué quedó afuera.
2. npx playwright install chromium (si no está) y el checklist completo. Si npm run e2e falla,
   distinguí entre un bug de la app (arreglalo con su test) y una prueba frágil (arreglá la prueba,
   nunca la borres ni la saltees para que pase).
3. Mirá las capturas de test-results/capturas-* en los dos tamaños: barra del metrónomo, LED en la
   navegación y diapasón en vivo sobre panel oscuro.
4. Commit: «feat(metronome,e2e): metrónomo visible fuera de su sección y pruebas E2E con Playwright
   (Specs 027 y 028)».

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 21 · Spec 028, etapa 2: Firefox y auditoría axe

*Después de la etapa 20.*

```
Implementá la etapa 2 de la Spec 028 (docs/specs/028-pruebas-de-extremo-a-extremo.md §2.8).

Alcance:
- Proyecto «firefox-escritorio» (1440×900) en playwright.config.ts que corra los recorridos sin
  micrófono simulado: ignorá afinador*.spec.ts y metronomo.spec.ts (usa el micrófono en un caso).
- @axe-core/playwright (MPL-2.0, versión publicada hace al menos 2 semanas) en un nuevo
  e2e/axe.spec.ts: una auditoría por sección (#/afinador, #/acordes/diccionario,
  #/acordes/identificar, #/metronomo, #/tablaturas, #/tablaturas/escalas y una partitura en
  Práctica) con las reglas wcag2a, wcag2aa, wcag21aa y wcag22aa.
- Cada violación que encuentre axe es un bug de accesibilidad: arreglalo en la app (Spec 024) con su
  test, no la excluyas. Solo si es un falso positivo demostrable, excluí esa regla en ese elemento
  con un comentario que explique por qué.
- CI: instalá también firefox en el job e2e (npx playwright install --with-deps chromium firefox).
  Medí la duración y anotala en la spec.
Cierre: Spec 028 §2.8 y §5 tildados, hallazgos nuevos en §6, README (comando) y ROADMAP.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 22 · Spec 030: exportar partituras a PDF sin recortes

*Pegalo cuando termine la etapa 21: las dos tocan `e2e/` y `playwright.config.ts`. Al final queda una prueba manual tuya en el teléfono.*

```
Implementá la Spec 030 completa (docs/specs/030-exportar-partituras-a-pdf.md).

La spec está Aprobado: pasala a En progreso en la spec y en docs/specs/README.md. Las decisiones
están en §2 y §3; no las cambies. En particular: el PDF lo genera la impresión del sistema
(«Guardar como PDF»), sin jsPDF ni otras bibliotecas, y no se usa api.print() de alphaTab (abre
una ventana emergente).

Primero reproducí el problema de §1 con un test E2E que falle sobre el código actual:
e2e/pdf.spec.ts con «Modo Dórico en Re» (7 compases), A4, en movil y escritorio. Hoy en escritorio
los sistemas pasan del ancho útil de la hoja y en celular solo se dibujan 2 de los 7 compases.
Verificalo con emulateMedia({ media: 'print' }) midiendo la partitura de impresión, y con
page.pdf() (sin hojas en blanco, «Página 1 de N»).

Orden sugerido:
1. src/core/tabs/print-layout.ts puro (printableWidthPx, pdfFileName) con sus tests.
2. createPrintSettings en alphatab-runtime.ts: sin carga diferida, sin reproductor, tema claro de
   impresión, escala y notación elegidas.
3. PdfExportDialog.tsx (opciones de §2.1 persistidas en endurend_pdf_export, progreso
   «Preparando PDF… (compás N de M)» y cancelación que llama a api.destroy()). La partitura de
   impresión va en .print-sheet fuera de la vista (position: fixed; left: -10000px), nunca con
   display: none.
4. @media print y @page en index.css: con body.is-printing-score se imprime solo .print-sheet
   (ocultá también la barra del metrónomo del Spec 027 y los avisos), sin bordes ni hojas en
   blanco, break-inside: avoid por sistema. Quitá las reglas !important de colores sobre la
   partitura de pantalla.
5. Botón «Imprimir / PDF» de Práctica y opción «PDF» en ExportScorePanel (Estudio) abriendo el
   diálogo. ChordPro: solo limpieza de §2.4.
6. Android: PrintPlugin.java (PrintManager + webView.createPrintDocumentAdapter) registrado en
   MainActivity.java, sin dependencias nuevas en build.gradle (GEMINI.md §4.2). En web y PWA,
   window.print(); elegí con Capacitor.isNativePlatform().

Cuidado:
- La vista de Práctica no puede cambiar de maquetado ni perder la posición de reproducción.
- PracticePlayer.tsx está cerca de su techo en LEGACY_FILE_LINE_CAPS (file-size.test.ts): la
  lógica va en archivos nuevos; no subas el techo.
- Medí cuánto tarda en prepararse el PDF del ejemplo más largo y anotalo en la spec §3
  (Rendimiento); no inventes valores.
- Revisá los PDF generados por page.pdf() rasterizándolos (pdftoppm) en los dos tamaños: todos los
  compases, nada cortado, encabezado solo en la primera hoja.
Pendiente manual: agregá a docs/pendientes-manuales.md la prueba de §5 en Android (variantes full
y offline: «Imprimir / PDF» → «Guardar como PDF» genera el PDF completo; confirmar que antes el
botón no hacía nada).
Cierre: spec en Implementado (con la prueba de Android como pendiente manual), Spec 012 §2.4
(referencia a esta spec), README (cómo exportar a PDF), ROADMAP y docs/specs/README.md.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 23 · Auditoría D1–D5 + X5: documentación, ficha de tienda y limpieza

*Arreglos directos, sin spec (GEMINI.md §1.2). Va primero: deja commiteadas las guías y las specs 031–032. Corré los prompts 23 a 30 de a uno, en el orden del archivo: todos tocan ROADMAP.md y AUDITORIA.md.*

```
Resolvé los hallazgos D1, D2, D3, D4 y D5 de AUDITORIA.md y anotá X5 donde corresponde. Es solo
documentación: no toques código.

- D1 · ROADMAP.md: depurá el backlog «Próximos Hitos». Sacá lo ya hecho (metadatos Fastlane,
  variante offline sin INTERNET, la nota sobre FLAG_KEEP_SCREEN_ON) y cerrá el bloque de Specs
  015–026. Que queden solo los pendientes reales: Q5 (Android y release) y los prompts 23–30.
- X5 · Anotá en ROADMAP.md (GEMINI.md §4.4) cross-spawn GHSA-ghv9-86vm-4v8m y tar (todas sus GHSA),
  junto a las de minimatch y glob, con la fecha desde la que se pueden instalar las correcciones.
  Sumalo también a docs/pendientes-manuales.md §6.
- D2 · docs/prompts-implementacion.md: en la tabla, marcá con ✓ las etapas 1–22; las 23–30 quedan
  en ☐. Marcá la 23 con ✓ al terminar.
- D3 · Fastlane:
  - changelogs/100.txt (es-AR y en-US): sumá el metrónomo visible fuera de su sección (Spec 027)
    y la exportación a PDF (Spec 030);
  - en-US/full_description.txt: aclará que la interfaz está solo en español.
  Respetá los límites de largo de F-Droid (500 caracteres el changelog).
- D4 · README.md: volvé a medir con npm run bench y con el precache del build, y reemplazá
  «~1.3 ms» y «540 KiB» por los valores que obtengas. En docs/pendientes-manuales.md, actualizá el
  alcance del encabezado («Specs 001–028») hasta la última spec.
- D5 · Borrá temp.md de la raíz: es el pedido original del 03/12, ya volcado en las Specs 027–029.
  Si el usuario lo borró antes, no hagas nada. Sacá también su ítem de docs/pendientes-manuales.md §6.
- AUDITORIA.md:
  - corregí los enlaces al Spec 025 (dicen 025-empaquetado-android-y-f-droid.md; el archivo es
    025-android-y-publicacion.md);
  - en Q5, quitá FLAG_KEEP_SCREEN_ON (ya lo reemplazan KeepScreenOnPlugin y wake-lock.ts);
  - en la tabla de IDs, el prefijo P es «Posiciones y diapasón» (docs/guia-auditoria.md §5);
  - marcá D1–D5 como resueltos y actualizá «Abiertos actualmente».
- Incluí en el commit los archivos que estaban sin commitear: GEMINI.md, CLAUDE.md,
  docs/guia-specs.md, docs/guia-auditoria.md, docs/specs/031-*.md, docs/specs/032-*.md,
  docs/specs/029-*.md (aprobada), docs/specs/README.md, ROADMAP.md, docs/pendientes-manuales.md y
  este archivo de prompts. Revisalos antes con git diff; no los reescribas.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```


---

## 24 · Spec 031: importación MIDI con cuerdas (auditoría X6)

*Spec aprobada el 03/12/2026.*

```
Implementá la Spec 031 completa (docs/specs/031-importacion-midi-con-cuerdas.md).

La spec está aprobada: pasala a En progreso en la spec y en docs/specs/README.md. No cambies las
decisiones de §2 y §3.

Primero reproducí el problema de §1 con un test que falle sobre el código actual: exportá a MIDI
el ejercicio de fábrica #21, volvé a importarlo y contá los tiempos con dos notas en la misma
cuerda y las notas con traste mayor a 24 o con midi distinto al original.

Orden sugerido:
1. src/core/tabs/bridge/midi-fretting.ts puro (suggestTuning y assignFrets) con los tests de §5.
2. midi-exporter.ts escribe el nombre de pista y endurend:tuning=…; import-formats.ts lo lee.
3. parseMidiBytesToDocument usa la afinación elegida y assignFrets. Exponé el informe completo de
   §2.3 sin romper parseScoreBytes.
4. MidiImportDialog.tsx (§2.1): afinación por pista, con la sugerida preseleccionada. Por lotes o
   .zip, sin diálogo.
5. Informe de §2.3 en la Biblioteca, con todo lo que cambió por pista, o «Importado sin cambios».
6. Ida y vuelta de los 26 ejercicios y en Drop D y 7 cuerdas; recorrido E2E.

Cuidado:
- La afinación se respeta siempre (pedido del usuario): la del archivo, la elegida en el diálogo o
  la sugerida en lotes, nunca la estándar sin avisar.
- midi de cada nota = el que suena; solo cambia si se movió de octava, y eso se informa siempre.
- No agregues dependencias.
- Cierre: X6 resuelto en AUDITORIA.md, spec en Implementado, README (importación MIDI), ROADMAP e
  índice de specs.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```


---

## 25 · Spec 032: digitaciones por todo el mástil (auditoría T8)

*Spec aprobada el 03/12/2026.*

```
Implementá la Spec 032 completa (docs/specs/032-diccionario-digitaciones-en-todo-el-mastil.md).

La spec está aprobada: pasala a En progreso en la spec y en docs/specs/README.md. No cambies las
decisiones de §2 y §3.

Primero reproducí §1 con un test que falle sobre el código actual: con la zona «Todas», C mayor en
guitarra estándar no incluye 8-10-10-9-8-8, y D mayor no incluye 10-12-12-11-10-10.

Orden sugerido:
1. Función pura de selección (por ejemplo, selectVoicingsAcrossNeck) usada al final de
   generateVoicings: abiertas primero, al menos la mejor forma de cada zona, formas completas y
   movibles con nombre antes que parciales, y el cupo restante alternando zonas.
2. Barrido de §5 (45 tipos × 17 raíces; guitarra de 6 y de 7 cuerdas, bajo de 4).
3. VITE_BENCH=1: anotá en la spec el peor caso medido.
4. «Mostrar más digitaciones» (§2.1) en un subcomponente o hook nuevo.
5. Aserciones E2E en Acordes → Diccionario.

Cuidado:
- ChordDictionary.tsx está en 599/600 líneas: el botón va en un archivo nuevo y el componente no
  puede pasar de 600.
- Los tests de orden idiomático del Spec 018 siguen pasando. Si alguno cambia, explicame cuál y por
  qué; nunca lo cambies para tapar una regresión.
- Cierre: T8 resuelto en AUDITORIA.md, spec en Implementado, ROADMAP e índice de specs.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```


---

## 26 · Auditoría U1–U2: ajustes visuales

*Arreglos directos, sin spec (GEMINI.md §1.2).*

```
Resolvé U1 y U2 de AUDITORIA.md.

- Primero reproducilos con las capturas de npm run e2e (test-results/capturas-*) en 412×915 y
  1440×900, y con capturas propias en el scratchpad (nunca en el repo). Arreglá solo lo que la
  captura muestre como un problema concreto. Si un punto de U2 (sobre todo el 3, espaciados de la
  cabecera y la navegación) no se ve mal, anotalo como descartado en la auditoría.
- U1: el fondo de escritorio tiene que ser continuo al desplazarse en secciones altas (Tablaturas,
  Gimnasio). Va dentro de @media (min-width: 900px).
- U2:
  - selects truncados en .gym-row-2 a 412 px;
  - «Seisillos» estirado a ancho completo en .preset-chips;
  - espaciados de la cabecera y del LED del metrónomo en la navegación.
- Preferí arreglos solo en src/index.css: ScaleGym.tsx y MetronomeSection.tsx no tienen margen de
  líneas (Q7), así que no les sumes líneas. Mantené 44×44 px en celular y el contraste de
  a11y-contrast.test.ts.
- Si alguna regla se puede verificar automáticamente (por ejemplo, el ancho de «Seisillos» o el
  color del fondo al final de la página), sumá una aserción en e2e/.
- Cierre: U1 y U2 resueltos en AUDITORIA.md y ROADMAP.md.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```


---

## 27 · Auditoría Q7: dividir ScaleGym.tsx y scale-fingering.ts

*Refactor interno sin spec (GEMINI.md §1.2). Va justo antes del prompt 28 (Spec 029), que lo necesita.*

```
Resolvé Q7 de AUDITORIA.md: dividí src/components/tabs/ScaleGym.tsx (1132 líneas) y
src/core/tabs/scale-fingering.ts (806) en módulos de 600 líneas o menos.

- Sin cambios de comportamiento: misma interfaz, mismos resultados, mismos tests. Antes de mover
  nada, corré npm test -- --run y npm run e2e y guardá los números para compararlos al final.
- ScaleGym.tsx: separá por responsabilidad (controles, armonía de la escala, vista del
  diapasón/partitura y estado persistido), con hooks o subcomponentes en src/components/tabs/gym/.
- scale-fingering.ts: separá por sistema de digitación (3NPS, CAGED, 2 octavas, 1 cuerda, sweep) y
  el mapa del diapasón, en src/core/tabs/fingering/. Sigue puro, sin imports del navegador.
- Mantené reexportaciones desde las rutas viejas, como hizo el Spec 022, para no tocar los imports
  de todo el proyecto.
- En src/file-size.test.ts, sacá esas dos excepciones de LEGACY_FILE_LINE_CAPS (o bajá su techo al
  tamaño real si alguna parte no se puede dividir con sentido; explicame por qué).
- No toques los otros archivos al límite: se dividen cuando una spec los necesite.
- Cierre: Q7 resuelto (o parcial, aclarando qué queda) en AUDITORIA.md, ROADMAP y la nota del
  prompt 28.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```


---

## 28 · Spec 029: empezar la escala desde una tónica

*Listo para implementar: `ScaleGym.tsx` y `scale-fingering.ts` ya fueron divididos en `<= 600` líneas en el prompt 27 (auditoría Q7); solo `ScaleNeckMap.tsx` mantiene techo *legacy*.*

```
Implementá la Spec 029 completa (docs/specs/029-escalas-empezar-desde-una-tonica.md).

La spec está aprobada (03/12/2026): pasala a En progreso en la spec y en docs/specs/README.md. No
cambies las decisiones de §2 y §3.

Cuidado:
- startRoot tiene que coincidir exactamente con la primera tónica que usa
  applyMelodicPattern(…, fromRoot = true): reutilizá esa misma lógica, no la dupliques.
- No cambies la numeración ni las ventanas de las posiciones del Spec 015, ni las notas de los 26
  ejercicios de fábrica (el test de notas antes/después tiene que seguir pasando).
- ScaleNeckMap.tsx tiene techo en LEGACY_FILE_LINE_CAPS (file-size.test.ts): si crece, extraé
  código a un módulo nuevo en lugar de subir el techo. ScaleGym.tsx (gym/) y scale-fingering.ts
  (fingering/) ya están divididos bajo el límite común de 600 líneas.
- Tónicas tocables con área táctil ≥ 44×44 px en celular, nombre accesible y navegación con Tab y
  Enter (Spec 024), también en modo zurdo y mástil vertical.
Tests: los de §5, más un recorrido en e2e/tablaturas.spec.ts: Mi blues menor, tocar la tónica de
la 5.ª cuerda traste 7 elige la Posición 4 de CAGED y el ejercicio generado empieza en esa nota.
Cierre: spec en Implementado, Spec 015 (referencia cruzada), README y ROADMAP.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```

---

## 29 · Auditoría Q8: tests del editor avanzado y del backup

*Mejora interna de pruebas, sin spec (GEMINI.md §1.2).*

```
Resolvé Q8 de AUDITORIA.md.

- TabsLibrary.test.tsx: reemplazá flushUi() (setTimeout de 20 ms) por esperas deterministas
  (waitFor sobre un estado observable del DOM o vaciado de microtareas). Corré el archivo 20 veces
  seguidas (también con npm run coverage) sin fallas.
- Sumá tests de componente para BeatMapperView.tsx, TrackInspector.tsx, EditorPalette.tsx,
  BackupPanel.tsx y useEditorShortcuts.ts. Cubrí lo que ve y hace el usuario (acciones, atajos,
  errores, estados vacíos), no detalles internos. Objetivo: cada uno por encima del 60 % de
  líneas.
- Si al escribirlos aparece un bug real, no lo arregles en silencio: si es un arreglo directo
  (GEMINI.md §1.2), arreglalo con su test de regresión y anotalo en AUDITORIA.md; si cambia el
  comportamiento, frená y avisame.
- No subas el umbral de cobertura de components en vite.config.ts sin preguntarme; sí anotá los
  nuevos porcentajes medidos.
- Cierre: Q8 resuelto en AUDITORIA.md (con la cobertura medida antes y después) y ROADMAP.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```


---

## 30 · Auditoría X5: vulnerabilidades de compilación (no antes del 17/12/2026)

*No lo pegues antes del 17/12/2026: las versiones corregidas tienen que tener 2 semanas de publicadas (GEMINI.md §4.4).*

```
Resolvé X5 de AUDITORIA.md: cross-spawn (GHSA-ghv9-86vm-4v8m) y tar (vía @capacitor/cli).

- Con npm view <paquete> time, confirmá que cada versión que vayas a instalar tenga al menos 2
  semanas de publicada. Si no, frená y avisame la fecha.
- Probá primero npm audit fix sin --force. Si no alcanza, usá overrides en package.json con la
  versión corregida mínima.
- tar: la corrección está en la 8.x y @capacitor/cli trae la 7.x. Verificá que npm run cap:sync,
  npx cap copy y el build del APK en CI sigan funcionando con el override. Si se rompe, sacá el
  override, dejalo documentado y avisame.
- Revisá también minimatch y glob (vía vite-plugin-pwa): si ya hay versión compatible con 2
  semanas, actualizala.
- Cierre:
  - npm audit sin las vulnerabilidades resueltas;
  - ROADMAP.md (lista de GHSA aceptadas) y docs/pendientes-manuales.md §6 al día;
  - X5 resuelto (o parcial) en AUDITORIA.md.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Tests primero, sobre el código actual, verificando que fallen por la razón esperada. Si un test
  existente cambia porque la spec lo pide, explicame cuál y por qué; nunca lo cambies para tapar una
  regresión.
- src/core/dsp y src/core/music siguen 100% puros (§2.4). Sin asignaciones por cuadro en el audio
  (§2.1). Sin pedidos a servidores externos (§4.1). Dependencias nuevas solo si la spec las prevé,
  con una versión publicada hace al menos 2 semanas.
- Documentación en el mismo commit, con todo lo que cambie de forma visible: README.md (solo valores
  medidos), specs afectadas, AUDITORIA.md (si corresponde) y ROADMAP.md.
- Si tocás UI: verificación visual en 1440×900 y 412×915 con las capturas de npm run e2e
  (test-results/), sin desplazamiento horizontal. No dejes capturas en el repositorio.
- Checklist en este orden, con salida 0: npm run lint · npm test -- --run · npm run coverage ·
  npm run e2e · VITE_BASE_PATH=/afinador/ npm run build · npm run cap:sync · git status
- Al terminar: estado de la spec al día, hito en ROADMAP.md y README.md al día.
- Un solo commit con push a main. Después detenete y resumime qué cambió y qué quedó pendiente.
  Si algo falla tras 3 intentos, frená sin commitear y dejame el diagnóstico.
```
