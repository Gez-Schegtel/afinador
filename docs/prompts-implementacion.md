# Prompts de implementación pendientes

Un prompt por etapa, en el orden recomendado. Cada bloque ya incluye el **flujo común** al final: copiá el bloque completo y pegalo en una conversación nueva. Los prompts ya completados (1–29: Specs 015–032 y auditorías hasta Q8) se borraron de este archivo; quedan en el historial de git (`git log -p -- docs/prompts-implementacion.md`).

**Antes de pegar cada uno:**

- **Aprobá la spec primero.** Las Specs 033–039 están en `Borrador`: cada prompt frena si su spec no figura como `Aprobado`. Si cambiás de idea sobre algo, editá primero la spec y después pegá el prompt.
- Si preferís revisar antes de que se publique la web, cambiá al final «Un solo commit con push a main» por «Un solo commit sin push».
- Los prompts 32, 34, 35, 37 y 39 terminan con pruebas manuales tuyas (lector de pantalla, teléfono o instrumento real). La spec queda *En progreso* hasta que las hagas; después avisá para cerrarla.
- La Spec 025 (Android y publicación, `En progreso`) no tiene prompt: lo que falta son pasos manuales tuyos ([`pendientes-manuales.md`](./pendientes-manuales.md)).
- El checklist incluye `npm run e2e` (Spec 028). La primera vez instalá el navegador con `npx playwright install chromium`.

| # | Etapa | Estado |
| :--- | :--- | :--- |
| 30 | Auditoría X5: vulnerabilidades de compilación (no antes del 17/12/2026) | ☐ |
| 31 | Spec 033: tríadas invertidas en el identificador y escala alterada (T9–T11) | ☐ |
| 32 | Spec 039: nombres de notas en cifrado inglés | ☐ |
| 33 | Spec 035: «¿En qué tonalidad estoy?» a partir de acordes | ☐ |
| 34 | Spec 034: entrenamiento auditivo | ☐ |
| 35 | Spec 036: progresiones para acompañar | ☐ |
| 36 | Spec 037: registro de práctica local | ☐ |
| 37 | Spec 038, etapa 1 de 3: afinador y ukelele | ☐ |
| 38 | Spec 038, etapa 2 de 3: acordes en ukelele y mandolina | ☐ |
| 39 | Spec 038, etapa 3 de 3: charango y Tablaturas | ☐ |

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

---

## 31 · Spec 033: tríadas invertidas en el identificador y escala alterada (auditoría T9–T11)

*No corre en paralelo con el 32 (Spec 039): los dos tocan chords.ts, harmony.ts, ScaleHarmonyPanel.tsx y los mismos tests.*

```
Implementá la Spec 033 (docs/specs/033-correcciones-de-teoria-identificador-y-escala-alterada.md).

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. Tests que fallan hoy: x32210 → Am/C como 1.ª lectura (y los 7 casos de la tabla de §2.1); la
   alterada de Do con 7 letras distintas y los 7 cifrados de §2.2; Em6 con «D♭ (= C♯)» y las raíces
   equivalentes «Do, Mi♭, Sol♭, La» en las dos disminuidas (T11).
2. chord-identify.ts: la excepción de §2.1 como paso puro después del sort actual. Solo tríadas
   (maj, min, dim, aug) completas e invertidas suben al 1.er lugar. NO uses la regla amplia de la
   auditoría («menos omitidas» antes que «raíz en el bajo»): cambia 2264 digitaciones y empeora
   formas comunes.
3. Barrido en Vitest sobre generateAllVoicings (guitarra 6 estándar): anotá cuántas 1.as lecturas
   cambian (el 07/12/2026 eran 428, todas X6 sin 5 → Xm/X y Xm6 sin 5 → X°/X).
4. scales.ts: separá ortografía (degreeLabels) de etiquetas visibles (displayDegreeLabels, con
   displayFormula opcional en scaleDef). Revisá con grep cada uso de degreeLabels y decidí cuál
   corresponde: el diapasón nunca debe mostrar ♭4 en la alterada.
5. spellScale: regla de dobles alteraciones solo para 'altered' (§2.2). harmony.ts: texto
   enarmónico y ortografía única de relativas (§2.3).
6. Barrido de no regresión: todas las demás escalas conservan notas y etiquetas.

Cuidado: scale-generator.ts está en LEGACY_FILE_LINE_CAPS con margen 0 (1557): reemplazá líneas o
extraé código, no subas el techo. Actualizá el test de chord-identify.test.ts que hoy fija C6 antes
que Am/C, explicando el cambio. E2E: «Identificar» con x32210 muestra Am/C; Gimnasio con la
alterada de Do muestra Cm7♭5 como iø7.
Si la Spec 039 ya está implementada, los nombres de §2.3 salen en cifrado inglés (C, E♭, G♭, A).
Cierre: spec en Implementado, notas en Spec 005 §5 y Spec 016 §2.1 que remitan a la 033,
AUDITORIA.md (T9–T11 resueltos), README si menciona el orden de lecturas, ROADMAP e índice.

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

## 32 · Spec 039: nombres de notas en cifrado inglés

*Después del 31 (Spec 033). No corre en paralelo con ningún otro prompt de Acordes o del Gimnasio: cambia textos en muchos archivos y tests compartidos. Termina con una prueba manual con lector de pantalla.*

```
Implementá la Spec 039 (docs/specs/039-nombres-de-notas-en-ingles.md).

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. Tests que fallan hoy: el del Gimnasio de §5 (posiciones CAGED Em/Am…, «forma de Am», etiqueta
   «Nota» sin Do–Re–Mi) y el barrido del núcleo por las 17 raíces sin nombres latinos.
2. spelling.ts: spokenPitchName para lectores de pantalla («C sostenido», «B bemol», «F doble
   sostenido», con y sin octava).
3. Recorré el inventario de §1 archivo por archivo: chords.ts, harmony.ts, notes.ts,
   a11y-descriptions.ts, custom-tunings.ts, tunings.ts, caged.ts, voicings.ts (movableShapeName),
   factory-examples.ts y los componentes de la tabla. Texto visible con formatPitchName;
   aria-label y aria-live con spokenPitchName.
4. Afinador: quitá la píldora latina y «(Mi)» del objetivo (§2.2).
5. grep final de latinPitchName, LATIN_LETTER_NAMES y de «forma de Mi/La/Do/Sol/Re»: no debe
   quedar ningún uso visible. Eliminá lo que quede muerto.

Cuidado:
- factory-examples.ts (1144) y ScaleNeckMap.tsx (766) tienen techo legacy con margen 0: solo
  reemplazos dentro de la misma línea.
- Los tests que fijan textos viejos se actualizan, no se borran; listámelos en el resumen.
- No toques títulos de partituras, catálogos ni afinaciones escritas por el usuario.
- Volvé a medir que el nombre de la posición del Gimnasio no se corte en 412 px.
Pendiente manual: TalkBack y NVDA/Orca leen bien «C sostenido» / «B bemol» (registralo en
docs/pendientes-manuales.md).
Cierre: spec en Implementado (o En progreso hasta la prueba manual), README, ROADMAP, índice y nota
en las specs que citan textos viejos (029, 005).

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

## 33 · Spec 035: «¿En qué tonalidad estoy?» a partir de acordes

*Después del 32 (Spec 039), para que las tonalidades salgan en cifrado inglés. No corre en paralelo con el 34 ni el 35: comparten routes.ts y los e2e de Acordes.*

```
Implementá la Spec 035 (docs/specs/035-tonalidad-a-partir-de-acordes.md).

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. src/core/music/key-finder.ts (puro) con los casos de §5 como tests primero: Am F C G, C F G C,
   Dm7 G7 Cmaj7, Am Dm E7 Am, C Bb F C y C E7 Am.
2. routes.ts: ?raiz= y ?escala= en #/tablaturas/escalas (lectura y escritura, con test);
   useScaleGymState.ts los aplica una vez al montar y los guarda en endurend_scale_gym.
3. KeyFinderPanel.tsx (nuevo) y el botón «Agregar a la lista» en ChordIdentifier.tsx; lista en
   localStorage endurend_key_finder.
4. Accesibilidad: fichas reordenables con teclado, «Quitar X» con aria-label, anuncio del resultado
   en aria-live, áreas táctiles ≥ 44×44 px.

Cuidado: reutilizá parseChordSymbol (capo.ts), harmonizeScale y keySignatureForScale; no dupliques
lógica de ortografía. Para la menor sumá los acordes de la armónica (V, V7, vii°7) como dice §2.3.
E2E: escribir Am F C G, ver A menor primero y abrir el Gimnasio en A eólico.
Cierre: spec en Implementado, README, ROADMAP e índice.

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

## 34 · Spec 034: entrenamiento auditivo (pestaña «Oído»)

*No corre en paralelo con el 35 (Spec 036): los dos suman una pestaña en ChordsSection.tsx y tocan routes.ts y reference-tone.ts. Termina con una prueba manual en teléfono.*

```
Implementá la Spec 034 (docs/specs/034-entrenamiento-auditivo.md).

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. src/core/music/ear-training.ts (puro) con rng inyectado: niveles de §2.2, createQuestion,
   checkAnswer y puntaje. Tests con semilla fija.
2. ReferenceToneEngine.playSequence programado sobre AudioContext.currentTime (no setTimeout por
   nota), con test que verifique los tiempos y la cancelación con stop().
3. ChordsTab 'ear' y ruta #/acordes/oido; componentes en src/components/ear/.
4. Atajos (Espacio, 1–9, Enter, nunca con foco en un campo de texto), aria-live con «Correcto…» /
   «Incorrecto…», ✓/✗ además del color, preferencias en endurend_ear_training.

Cuidado: respetá el árbitro de audio (con el afinador activo no suena y se avisa). Medí el ancho de
la barra «Herramientas de acordes» en 412 px y anotalo en la spec.
Pendiente manual: en Android, «Escuchar» suena sin cortes (registralo en pendientes-manuales.md).
Cierre: spec en Implementado (o En progreso hasta la prueba manual), README, ROADMAP e índice.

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

## 35 · Spec 036: progresiones para acompañar

*Después del 34 (Spec 034). No corre en paralelo con el 36 (Spec 037), que también engancha el metrónomo. Termina con una prueba manual en teléfono.*

```
Implementá la Spec 036 (docs/specs/036-progresiones-para-acompanar.md).

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. src/core/music/progressions.ts (puro): grados ↔ cifrados, plantillas, transposición, capo y
   patrón de rasgueo por pulso (4/4, 3/4, 6/8; acordes de ½ y 2 compases). Tests primero.
2. src/audio/pluck-synth.ts: extraé schedulePluck de ReferenceToneEngine sin cambio audible
   (reference-tone.test.ts tiene que seguir pasando).
3. MetronomeEngine.onClickScheduled(click, ctx, destination), llamado una vez por evento dentro
   del look-ahead, con test.
4. src/audio/progression-player.ts sobre ese oyente; cambios de lista desde el compás siguiente.
5. Pestaña «Progresiones» (#/acordes/progresiones), persistencia endurend_progression y campo
   opcional en el manifiesto del backup (compatible con backups viejos).

Cuidado:
- meters.ts (1012) y MetronomeSection.tsx (654) tienen techo legacy con margen 0: NO los toques.
- Prepará las alturas MIDI al editar la lista, no en cada pulso. Medí que el programador no supere
  su tic de 25 ms con 6 notas por golpe y anotalo en la spec.
- Un solo reloj: nada de un AudioContext aparte para los acordes.
Pendiente manual: 5 minutos a 120 BPM en Android sin desfasaje (pendientes-manuales.md).
Cierre: spec en Implementado (o En progreso hasta la prueba manual), README, ROADMAP e índice.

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

## 36 · Spec 037: registro de práctica local

*Después del 34 y del 35 (Specs 034 y 036), para registrar también «Oído» y «Progresiones». Si alguna de las dos no se aprobó, implementá el resto y dejá su fuente anotada como pendiente.*

```
Implementá la Spec 037 (docs/specs/037-registro-de-practica-local.md).

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. src/core/practice/practice-log.ts (puro): addSpan (corte a medianoche, tramos < 10 s), racha,
   resumen semanal, velocidad máxima solo con vuelta completa, mergeLogs sin duplicar minutos.
2. src/storage/practice-log-store.ts sobre TabsKVBackend (meta/practice_log): escritura cada 30 s
   y al ocultar la página, con el manejo de cuota de Spec 023; campo opcional practiceLog en el
   backup.
3. PracticeTracker en src/shell/ alimentado por MetronomeContext.tsx y por un hook nuevo
   usePracticeTracking en PracticePlayer.
4. Vista «Mi práctica» en la Biblioteca (PracticeLogPanel.tsx): barras HTML/CSS con el número
   escrito, tabla equivalente, «Registrar mi práctica» y «Borrar registro» con diálogo accesible.

Cuidado: PracticePlayer.tsx (1489) y MetronomeSection.tsx (654) tienen techo legacy con margen 0:
el primero solo recibe la llamada al hook reemplazando líneas; el segundo no se toca. Nada sale del
dispositivo. Medí el tamaño del registro por año de uso simulado y anotalo en el README.
E2E con el reloj de Playwright: 40 s de partitura + 40 s de metrónomo → «Hoy: 1 min», también
después de recargar.
Cierre: spec en Implementado, README (función, tamaño medido y nota de privacidad), ROADMAP e índice.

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

## 37 · Spec 038, etapa 1 de 3: afinador y ukelele

*Requiere que el usuario haya respondido las decisiones de §6 de la spec. No corre en paralelo con prompts que toquen tunings.ts. Termina con una prueba manual con un ukelele real.*

```
Implementá la etapa 1 de la Spec 038 (docs/specs/038-ukelele-mandolina-y-charango.md), §2.2.

Antes de empezar, confirmá en la spec y en docs/specs/README.md que esté Aprobada. Si sigue en
Borrador, frená y preguntame: no la implementes sin aprobación (GEMINI.md §1.2). Si está aprobada,
pasala a En progreso. No cambies las decisiones de §2 y §3.
Si §6 todavía tiene decisiones sin responder, frená y preguntame.

Orden sugerido:
1. Antes de programar: inventario de los 17 archivos que miran family y de cada uso de [0] sobre
   cuerdas («índice 0 = más grave»). Anotalo en la spec (§3).
2. tunings.ts: instrumentos, familias, courses, reentrant, trastes por instrumento y afinaciones
   de §2.1 (las que §6 haya confirmado). Tests de alturas MIDI y de valores guardados desconocidos.
3. lowestSoundingIndex (puro) y su uso donde el inventario lo pida para el afinador.
4. Afinador guiado en orden físico (4.ª → 1.ª) con señales sintéticas; regresión del modo
   octavación. TuningPicker con el grupo «Otros instrumentos» y afinaciones propias (Spec 019).

Cuidado: guitarras y bajos no cambian en nada (barrido de no regresión). No habilites todavía el
diccionario para ukelele: eso es la etapa 2.
Pendiente manual: afinar un ukelele real (pendientes-manuales.md).
Cierre: spec En progreso (etapa 1 de 3), README, ROADMAP e índice.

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

## 38 · Spec 038, etapa 2 de 3: acordes en ukelele y mandolina

*Requiere el 37.*

```
Implementá la etapa 2 de la Spec 038 (docs/specs/038-ukelele-mandolina-y-charango.md), §2.3.

Confirmá que la etapa 1 esté commiteada y la spec En progreso. No cambies las decisiones de §2 y §3.

Orden sugerido:
1. Tests primero en voicings.test.ts: en ukelele estándar C incluye 0003, Am 2000, F 2010 y G 0232,
   con el bajo en la nota más grave que suena y sin formas CAGED con nombre; barrido 17 × 45 en
   ukelele y mandolina (anotá los acordes sin digitación posible).
2. voicings.ts: bajo por nota más grave que suena, mínimo de cuerdas por instrumento, sin CAGED
   fuera de guitarra.
3. Diccionario, identificador, Fretboard y ChordDiagram con 4 cuerdas y nota al aire visible en
   las reentrantes; chord-identify.test.ts con 0003 → C y 2010 → F.

Cuidado: barrido de no regresión de guitarras y bajos (mismas digitaciones que antes). Medí el
costo de generateVoicings en ukelele con VITE_BENCH=1 y anotalo.
Cierre: spec En progreso (etapa 2 de 3), README, ROADMAP e índice.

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

## 39 · Spec 038, etapa 3 de 3: charango y Tablaturas

*Requiere el 38 y que §6.3 de la spec confirme que hace falta Tablaturas. Termina con una prueba manual con un charango real.*

```
Implementá la etapa 3 de la Spec 038 (docs/specs/038-ukelele-mandolina-y-charango.md), §2.4.

Confirmá que las etapas 1 y 2 estén commiteadas. Si §6.3 dice que no hace falta Tablaturas, hacé
solo la parte del charango (afinador, diccionario e identificador) y cerrá la spec.

Orden sugerido:
1. Charango en afinador (10 cuerdas, por orden y cuerda), diccionario e identificador; el 3.er
   orden en octava cuenta por su nota más grave (E4).
2. TrackFamily y pistas de ukelele, mandolina y charango en el editor, la importación (incluida la
   MIDI de Spec 031) y las exportaciones, con su afinación. Round-trip de un ejercicio por
   instrumento.

Cuidado: commands.ts (677), musicxml-exporter.ts (713), scale-generator.ts (1557) y
PracticePlayer.tsx (1489) tienen techo legacy con margen 0: reemplazá líneas o extraé código.
Pendiente manual: afinar un charango real (pendientes-manuales.md).
Cierre: spec en Implementado, README, ROADMAP e índice.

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
