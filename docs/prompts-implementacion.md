# Prompts de implementación (Specs 015–026)

Un prompt por etapa, en el orden recomendado. Cada bloque ya incluye el **flujo común** al final: copiá el bloque completo y pegalo en una conversación nueva.

**Antes de pegar cada uno:**

- Revisá la línea **«Decisiones»**: son las propuestas de la sección 6 de cada spec. Si querés otra cosa, cambiala ahí.
- Si preferís revisar antes de que se publique la web, cambiá al final «Un solo commit con push a main» por «Un solo commit sin push».
- Las etapas 13, 16, 17 y 19 terminan con pruebas manuales tuyas (teléfono, lector de pantalla o guitarra). La spec queda *En progreso* hasta que las hagas; después avisá para cerrarla.

| # | Etapa | Estado |
|---|---|---|
| 1 | Spec 016, etapa 1 de 2: catálogo de acordes y acompañamientos | ☐ |
| 2 | Spec 015, etapa 1 de 3: posiciones por todo el mástil (núcleo) | ☐ |
| 3 | Spec 015, etapa 2 de 3: diapasón completo | ☐ |
| 4 | Spec 015, etapa 3 de 3: recorrido por el mástil y cierre | ☐ |
| 5 | Spec 016, etapa 2 de 2: armonía de la escala y cierre | ☐ |
| 6 | Spec 018, etapa 1 de 2: identificador horizontal | ☐ |
| 7 | Spec 018, etapa 2 de 2: diccionario y cierre | ☐ |
| 8 | Spec 017, etapa 1 de 2: metrónomo configurable (núcleo) | ☐ |
| 9 | Spec 017, etapa 2 de 2: interfaz del metrónomo y cierre | ☐ |
| 10 | Spec 020, etapa 1 de 2: correcciones y notación | ☐ |
| 11 | Spec 020, etapa 2 de 2: ejercicios nuevos y cierre | ☐ |
| 12 | Spec 019: afinaciones personalizadas | ☐ |
| 13 | Spec 021: exportadores y micrófono | ☐ |
| 14 | Spec 022, etapa 1 de 2: tests, cobertura y lint | ☐ |
| 15 | Spec 022, etapa 2 de 2: dividir los módulos grandes y cierre | ☐ |
| 16 | Spec 024: accesibilidad | ☐ |
| 17 | Spec 026: afinador, octavación y diagnóstico | ☐ |
| 18 | Spec 023: datos seguros y actualizaciones | ☐ |
| 19 | Spec 025: Android y publicación (la parte de código) | ☐ |

---

## 1 · Spec 016, etapa 1 de 2: catálogo de acordes y acompañamientos

```
Implementá la Spec 016 (docs/specs/016-armonia-de-escalas-y-acordes-ampliados.md), etapa 1 de 2.

Decisiones: 11 tipos de acorde de §2.1 tal cual · frigio sin tensión · progresiones de §2.5 ·
cuatríadas por defecto en la tabla.

Alcance: solo §2.1 (tipos nuevos en chords.ts, omittable por tipo en voicings.ts, grupo «Oncenas y
trecenas», orden de lecturas en chord-identify.ts) y §2.2 (acompañamientos en scales.ts, etiqueta 9
en arp-9, categoría «Cuatríadas y novenas»). No implementes §2.3 a §2.6.

Tests: chords, voicings, chord-identify y scales (toda nota del acompañamiento pertenece a la escala).
El límite de < 50 ms va en un test de rendimiento opcional (como mpm.perf.test.ts, solo con
VITE_BENCH), no en la suite normal.
Revisión visual: diccionario (grupo nuevo) e identificador (lecturas nuevas).
Documentación: README (cantidad de tipos de acorde), tablas de las Specs 003 y 005, AUDITORIA T1 y T4.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: 22 trastes en guitarra, 20 en bajo de 4 y 24 en bajos de 5 y 6, configurables · nombres
CAGED solo en afinación estándar (incluidas las transportadas) · mástil vertical opcional en celular,
horizontal por defecto.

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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: cuerda aguda arriba · la cuerda al aire y la muda se marcan solo con el botón de estado
(desaparece la fila ○) · trastes 0–15 con opción de mástil completo · primeras digitaciones de §2.4.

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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: numerador 1–32 · denominadores 2, 4, 8 y 16 · 3/8 compuesto con opción de contar en
corcheas · 4 timbres sintetizados · accesos rápidos de §2.7.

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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: lista de ejercicios de §2.2 tal cual · armadura de la tonalidad menor para la menor
melódica · «Repetir la nota del giro» activado por defecto · acompañamiento en dos pentagramas.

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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: rangos de §2.2 · 3 afinaciones recientes por instrumento · las afinaciones propias entran
en el backup de la biblioteca.

Cuidado: el núcleo recibe las afinaciones propias como parámetro; solo el hook useCustomTunings
toca localStorage.
Tests: los de §5, incluida Open C6 (C2 A2 C3 G3 C4 E4) en el afinador, el diccionario (C6 =
000000), el identificador y el gimnasio, y backup sin duplicados.
Revisión visual: editor de afinaciones en los dos tamaños.
Cierre: spec en Implementado, Spec 002, README, ROADMAP y AUDITORIA (F1 y F6-recientes resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: tope de 8 pasadas por repetición en MIDI · MusicXML 4.0 para exportar el swing.

Tests: los de §5. Para MusicXML, round-trip con alphaTab sin pérdida de notas, ligaduras ni
repeticiones. Para el micrófono, el evento ended con un motor simulado.
Cierre: spec en Implementado, Spec 014, README, ROADMAP y AUDITORIA (X1–X3 resueltos).
Al final, dejame anotada la prueba manual en Android de §5 para hacerla yo.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: límite de 600 líneas por archivo · umbrales de cobertura de §2.3, fijados un poco por
debajo de lo que midas (nunca inventados) · @vitest/coverage-v8 como dependencia de desarrollo.

Alcance: §2.2 (todos los tests nuevos), §2.3 (npm run coverage en la CI) y §2.4 (activar
set-state-in-effect y refs y corregir los avisos). NO dividas ningún archivo todavía (etapa 2).
Cada excepción de lint lleva el motivo en el comentario.
La spec queda En progreso.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: WCAG 2.2 AA · avisos sonoros de afinado desactivados por defecto · notas distinguidas por
forma además de por color.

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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: ±2 cents para «octavación correcta» · referencia: cuerda al aire, con opción de armónico ·
ventana de 4 s en la curva de afinación.

Cuidado: no toques el detector MPM/QIFFT ni sus umbrales. El buffer de la curva va preasignado, sin
asignaciones por cuadro, y el gráfico se dibuja en canvas con requestAnimationFrame (GEMINI.md §2 y
§3.1).
Tests: los de §5, incluida la señal sintética por el pipeline completo (+8 cents → «hacia atrás»).
Cierre: spec en Implementado, Spec 001, README, ROADMAP (cierra «Monitor de Estabilidad Temporal») y
AUDITORIA (F6 resuelto). Dejame anotada la prueba con guitarra real.

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: pedir almacenamiento persistente la primera vez que se guarda algo propio · recordatorio
de backup con 10 partituras propias y 30 días sin backup · aviso de actualización con «Actualizar
ahora» (registerType: prompt).

Cuidado: la migración de prueba v1 → v2 tiene que conservar todas las partituras. Agregá
npm audit --omit=dev a la CI y escribí la política de dependencias en GEMINI.md §4.
Tests: los de §5 (cuota, lote parcial, migración, whenIdle con el editor ocupado, guardado al
ocultar la página).
Revisión visual: aviso de actualización, estado del almacenamiento y recordatorio.
Cierre: spec en Implementado, Spec 009, GEMINI.md, README, ROADMAP y AUDITORIA (Q1 y Q3 resueltos).

— Flujo común —
- Antes de tocar código, leé ROADMAP.md, docs/specs/README.md, la spec indicada y las specs de las
  que depende (GEMINI.md §1.1).
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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

Decisiones: variantes full y offline; F-Droid publica la offline · metadatos en es-AR y en-US ·
@capacitor/app solo si la prueba del botón Atrás lo requiere.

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
- Si es la primera etapa de la spec: pasá su sección 6 a «Decisiones tomadas» con las decisiones de
  arriba, marcala Aprobado → En progreso y actualizá docs/specs/README.md.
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
