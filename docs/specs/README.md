# Especificaciones Funcionales y Técnicas (`docs/specs/`)

Este directorio centraliza el diseño de nuevas funcionalidades y mejoras del proyecto antes de escribir código (**Spec-Driven Development**), asegurando que cada cambio mantenga la precisión del motor DSP, la calidad de la interfaz y la documentación al día.

---

## Convención de Nombres y Ciclo de Vida

1. **Numeración secuencial:** cada especificación se crea como `docs/specs/NNN-nombre-corto.md` (por ejemplo, `002-tono-de-referencia.md`).
2. **Estados posibles:**
   - `Borrador` — Idea inicial o propuesta en discusión.
   - `Aprobado` — Diseño validado y listo para implementar.
   - `En progreso` — En desarrollo y pruebas.
   - `Implementado` — Completado, verificado por tests/build y reflejado en `README.md` y `ROADMAP.md`. Puede quedar una prueba manual anotada en [`pendientes-manuales.md`](../pendientes-manuales.md).
   - `Descartado` — El usuario decidió no hacerla. Sus casillas sin tildar no son pendientes.

---

## Cómo Proponer una Nueva Funcionalidad

1. Copiá [`000-plantilla.md`](./000-plantilla.md) con el siguiente número correlativo (o pedile a Antigravity / Claude Code: *«Escribí un spec para [tu idea]»*).
2. Completá especialmente el **problema que resuelve**, cómo debe verse tanto en **celular** como en **PC**, y las **restricciones de audio/precisión** si aplica.
3. Una vez que el spec pasa a `Aprobado`, se implementa siguiendo sus criterios de aceptación.
4. Al finalizar la implementación:
   - Se marca el spec como `Estado: Implementado`.
   - Se agregan/actualizan los tests en `src/core/` y se corre el checklist completo de [`GEMINI.md`](../../GEMINI.md) §5.
   - Se actualizan [`ROADMAP.md`](../../ROADMAP.md) y [`README.md`](../../README.md).

---

## Índice de Especificaciones

| ID | Especificación | Estado | Origen / Notas |
| :---: | :--- | :---: | :--- |
| `001` | [Modo Manual de Largo Alcance y Consola Desktop en 2 Columnas](./001-modo-manual-y-consola-desktop.md) | `Implementado` | — |
| `002` | [Catálogo de Afinaciones por Instrumento (Guitarra 6/7/8 y Bajo 4/5/6)](./002-afinaciones.md) | `Implementado` | Base de ortografía `spelling.ts` y `tunings.ts` |
| `003` | [Diccionario de Acordes con Diagramas y Variantes de Posición](./003-acordes.md) | `Implementado` | — |
| `004` | [Metrónomo con Compases, BPM y Acento del Primer Tiempo](./004-metrónomo.md) | `Implementado` | — |
| `005` | [Identificador de Acordes desde el Mástil (Guitarra y Bajo)](./005-identificador-de-acordes.md) | `Implementado` | — |
| `006` | [Navegación por Secciones (Afinador · Acordes · Metrónomo)](./006-navegacion-por-secciones.md) | `Implementado` | — |
| `007` | [Identidad Visual Endurend Musical Gadgets (Estética Stoner / Psicodélica)](./007-identidad-visual-endurend.md) | `Implementado` | — |
| `008` | [Motor Base de Tablaturas, Activos Estáticos y Modelo Canónico (PPQ = 960)](./008-motor-tablaturas-y-modelo-canonico.md) | `Implementado` | Traduce Fase 0 del informe de producto inicial (retirado) |
| `009` | [Modo Práctica Estilo Songsterr y Biblioteca Local BYOT (IndexedDB)](./009-reproductor-practica-y-biblioteca-byot.md) | `Implementado` | Traduce §2.1, §2.4, §3 y Fase 1 del informe maestro |
| `010` | [Gimnasio Procedimental de Escalas, Modos, Arpegios y Ejemplos de Fábrica](./010-generador-escalas-modos-arpegios.md) | `Implementado` | Traduce el anexo técnico del generador de escalas (retirado) y Fase 2 |
| `011` | [Catálogos Externos Enchufables (CatalogManifestV1) y Filtro Persistente por Instrumento](./011-catalogos-externos-json.md) | `Implementado` | Traduce §2.3, §2.4 y Fase 3 del informe maestro |
| `012` | [Diapasón/Teclado en Vivo, Vista ChordPro con Capo, Afinador Guiado con Tonos de Referencia e Impresión Limpia](./012-herramientas-practica-integradas.md) | `Implementado` | Traduce §4 y Fase 4 (conecta con el afinador MPM+QIFFT real) |
| `013` | [Modo Edición Estilo Guitar Pro: Command Bus Reversible, Escritura 100% por Teclado y Multipista](./013-editor-tablaturas-nucleo.md) | `Implementado` | Traduce §5 y Fase 5 del informe maestro |
| `014` | [Edición Avanzada, Exportadores Universales (.gp / MusicXML / MIDI), Beat-Mapper Manual y Revisiones Diff A/B](./014-edicion-avanzada-exportacion-y-beat-mapper.md) | `Implementado` | Traduce §5–§6 y Fase 6 del informe maestro |
| `015` | [Diapasón Completo y Posiciones de Escala a lo Largo de Todo el Mástil](./015-diapason-completo-y-posiciones.md) | `Implementado` | Auditoría 28/11/2026 (`git show 4a35c85:AUDITORIA.md`) P1, P2, T2 |
| `016` | [Armonía de las Escalas: Acordes de Cada Grado, Escalas Relativas, Acompañamientos Correctos y Catálogo de Acordes Ampliado](./016-armonia-de-escalas-y-acordes-ampliados.md) | `Implementado` | Auditoría T1, T4, T5, P3, F3; catálogo de 20 a 45 tipos |
| `017` | [Metrónomo Configurable: Cualquier Compás, Acentos por Pulso, Subdivisiones y Herramientas de Práctica](./017-metronomo-configurable.md) | `Implementado` | Auditoría M1, M2; amplía el Spec 004 |
| `018` | [Sección Acordes: Mástil Horizontal en el Identificador, Cuerdas al Aire Visibles, Orden de Digitaciones e Inversiones](./018-acordes-mastil-horizontal-inversiones-y-orden.md) | `Implementado` | Auditoría T3, F2 y pedido del identificador |
| `019` | [Afinaciones Personalizadas y Recientes](./019-afinaciones-personalizadas.md) | `Implementado` | Auditoría F1, F6 (recientes) |
| `020` | [Ejercicios de Fábrica Nuevos y Corregidos, Notación y Catálogo de Ejemplo](./020-contenido-de-fabrica-y-notacion.md) | `Implementado` | Auditoría T5, T6, T7, F4, F5 |
| `021` | [Exportación MIDI y MusicXML Fiel a la Partitura y Micrófono Desconectado](./021-exportadores-fieles-y-microfono.md) | `Implementado` | Auditoría X1, X2, X3 (resta prueba manual Android §5) |
| `022` | [Calidad del Código: División de Módulos Grandes, Cobertura de Tests y Reglas de Lint](./022-calidad-de-codigo-y-tests.md) | `Implementado` | Auditoría X4 y Q2 (4 módulos divididos ≤ 600 líneas, `file-size.test.ts`, tests §2.2, cobertura en CI y reglas React en `oxlint`) |
| `023` | [Datos Seguros y Actualizaciones sin Pérdidas: Almacenamiento Persistente, Cuota, Migraciones y Recarga Protegida](./023-datos-seguros-y-actualizaciones.md) | `Implementado` | Auditoría Q1, Q3 y X4 (`npm audit`; resta prueba manual en Chrome instalada/no instalada y APK de §5) |
| `024` | [Accesibilidad: Lector de Pantalla, Teclado, Movimiento Reducido, Contraste y Áreas Táctiles](./024-accesibilidad.md) | `Implementado` | Auditoría Q4, Q6 (atajo `F`; resta prueba manual con TalkBack y NVDA/Orca de §5) |
| `025` | [Android y Publicación: Verificación en Dispositivo, Pantalla Encendida, Botón Atrás, Variante sin Internet, F-Droid y Versión Firmada](./025-android-y-publicacion.md) | `En progreso` | Código listo (`full`/`offline`, `VITE_OFFLINE_ONLY`, `KeepScreenOnPlugin`, Fastlane, `scripts/capturas.mjs`, [`docs/verificacion-android.md`](../verificacion-android.md)); restan 8 pruebas en teléfono, `release.jks`, Secrets, tag `v0.1.0` y F-Droid |
| `026` | [Afinador: Modo Octavación, Monitor de Estabilidad y Diagnóstico de la Entrada de Audio](./026-afinador-octavacion-y-diagnostico-de-audio.md) | `Implementado` | ROADMAP («Monitor de Estabilidad Temporal») y auditoría F6 (resta prueba manual con guitarra real de §5) |
| `027` | [Metrónomo Visible y Controlable Fuera de su Sección](./027-metronomo-visible-fuera-de-su-seccion.md) | `Implementado` | Pedido del 03/12/2026 (LED en la navegación y barra mínima con «Detener») |
| `028` | [Pruebas de Extremo a Extremo (E2E): Recorridos de Usuario Automatizados en el Navegador](./028-pruebas-de-extremo-a-extremo.md) | `Implementado` | Pedido del 03/12/2026 (`npm run e2e`: etapas 1 y 2 completas en Chromium y Firefox, más auditoría `axe` WCAG 2.2 AA) |
| `029` | [Gimnasio de Escalas: Elegir Desde Qué Tónica Empieza la Escala](./029-escalas-empezar-desde-una-tonica.md) | `Implementado` | Pedido del 03/12/2026, aprobado el 03/12/2026 e implementado el 05/12/2026 (prompt 28): tónica de partida en el nombre de cada posición y tónicas tocables en el diapasón |
| `030` | [Exportar Partituras a PDF sin Recortes (Web, PWA y Android)](./030-exportar-partituras-a-pdf.md) | `Implementado` | Diálogo «Exportar a PDF», `.print-sheet` sin carga diferida en ancho útil de hoja, `@page`, Estudio/Práctica/ChordPro y `PrintPlugin` nativo (`e2e/pdf.spec.ts` + `pdftoppm`; resta prueba manual en teléfono Android §5) |
| `031` | [Importación MIDI: Asignar Cuerda y Traste a Cada Nota](./031-importacion-midi-con-cuerdas.md) | `Implementado` | Auditoría del 03/12/2026, X6 (`assignFrets`, `endurend:tuning=…`, diálogo «Importar MIDI» e informe por pista en Biblioteca; 26 ejercicios round-trip y E2E) |
| `032` | [Diccionario de Acordes: Digitaciones Repartidas por Todo el Mástil](./032-diccionario-digitaciones-en-todo-el-mastil.md) | `Implementado` | Auditoría del 03/12/2026, T8 (`selectVoicingsAcrossNeck`, `orderVoicingsForPaging`, `useVoicingPages`, `VoicingGrid` y «Mostrar más digitaciones»; barrido `45 × 17` en 3 instrumentos y E2E) |
| `033` | [Correcciones de Teoría: Tríadas Invertidas en el Identificador y Ortografía de la Escala Alterada](./033-correcciones-de-teoria-identificador-y-escala-alterada.md) | `Implementado` | Auditoría del 05/12/2026, T9–T11 (enmienda Spec 005 §5 y Spec 016 §2.1; medido: cambian `428` de `11357` digitaciones) |
| `034` | [Entrenamiento Auditivo: Reconocer Intervalos, Acordes y Modos de Oído](./034-entrenamiento-auditivo.md) | `En progreso` | Auditoría del 05/12/2026, idea F7 (pestaña «Oído» en Acordes) |
| `035` | [«¿En qué Tonalidad Estoy?»: Tonalidades y Funciones a Partir de una Lista de Acordes](./035-tonalidad-a-partir-de-acordes.md) | `Implementado` | Auditoría del 05/12/2026, idea F8 (pestaña «Tonalidad» por enmienda de la Spec 040 y apertura del Gimnasio) |
| `036` | [Progresiones para Acompañar: Acordes en Bucle con el Metrónomo](./036-progresiones-para-acompanar.md) | `En progreso` | Auditoría del 05/12/2026, idea F9 (pestaña «Progresiones», mismo reloj que el metrónomo) |
| `037` | [Registro de Práctica Local: Tiempo por Día y Progreso de Velocidad](./037-registro-de-practica-local.md) | `Implementado` | Auditoría del 05/12/2026, idea F10 (vista «Mi práctica» en la Biblioteca, solo en el dispositivo) |
| `038` | [Más Instrumentos de Cuerda: Ukelele, Mandolina y Charango](./038-ukelele-mandolina-y-charango.md) | `Descartado` | Auditoría del 05/12/2026, idea F11; descartada por el usuario el 07/12/2026 |
| `039` | [Nombres de Notas Uniformes en Cifrado Inglés (C D E F G A B)](./039-nombres-de-notas-en-ingles.md) | `En progreso` | Pedido del 07/12/2026 (Do–Re–Mi en el Gimnasio, posiciones CAGED, diccionario, identificador y afinador; lector de pantalla con «C sostenido») |
| `040` | [Escalas para Improvisar sobre una Progresión de Acordes](./040-escalas-para-improvisar.md) | `Implementado` | Pedido del 08/12/2026 (amplía la Spec 035: escalas para toda la progresión y acorde por acorde, en la pestaña «Tonalidad») |
| `041` | [Ortografía: Escalas Disminuidas sin Dobles Alteraciones y Empate de Tonalidades Enarmónicas](./041-ortografia-disminuidas-y-empate-de-tonalidades.md) | `Implementado` | Decisiones del usuario del 09/12/2026 sobre el pendiente de la Spec 040 §6 (popup «i» en cada empate y en las disminuidas) |
| `042` | [Afinador sin Desplazamiento en el Celular: Ajustes en un Panel desde Abajo](./042-afinador-sin-desplazamiento-en-celular.md) | `Implementado` | Pedido del 11/12/2026 (en el celular había que desplazar para activar el afinador) |
| `043` | [Dobles Alteraciones con Aviso y Alterada sobre la Raíz Escrita](./043-dobles-alteraciones-con-aviso.md) | `Implementado` | Decisiones del usuario del 12/12/2026 sobre los pendientes de la Spec 041 §6 |
| `044` | [Afinador: Aguja Rápida y Estable, «Afinado» Confirmado y Modo Cuerdas](./044-afinador-respuesta-rapida-y-modo-cuerdas.md) | `Implementado` | Diagnóstico del afinador y decisiones del usuario del 12/12/2026; enmienda del mismo día (§7) para guitarra eléctrica desenchufada: volumen adaptativo, notas fantasma y cuerda enganchada; enmienda del 20/12/2026 (§8) con grabaciones reales del usuario: refinamiento sobre varios armónicos con inarmonicidad aprendida y claridad `0.5` con la cuerda enganchada; enmienda del 22/12/2026 (§9) con un video del usuario: reconocimiento por armónicos contra el ruido cercano, en todos los modos (confirmado por el usuario en el teléfono el 24/12/2026); enmienda del 24/12/2026 (§10): margen de «afinado» de ±4 / ±6 cents (resta compararlo de nuevo con el pedal) |
| `045` | [Tonalidad: Constructor de Acordes y Cifrados Complejos con Alteraciones](./045-tonalidad-selector-y-acordes-alterados.md) | `Implementado` | Pedido del 12/12/2026 con referencia de *What Was* (constructor integrado, hasta 32 acordes y parser jazz en Tonalidad, Progresiones y ChordPro) |
| `046` | [Editor de Partituras: Modo Partitura, Ritmo/Tresillos, Armadura, Alteraciones y Claves](./046-editor-modo-partitura-y-ritmo.md) | `Implementado` | Pedido del 12/12/2026 y decisión del 13/12/2026 (negras/corcheas/tresillos, armadura y alteraciones, clave al inicio de cada pista incluida Clave de Fa, y Modo Partitura; resta prueba táctil en Android / lector de pantalla) |
| `047` | [Editor de Partituras: Modo *Lead Sheet* y Acordes](./047-editor-lead-sheet-y-acordes.md) | `Implementado` | Pedido del 14/12/2026 con referencia de *What Was* (cifrados visibles en pentagrama, constructor modal, acompañamiento opcional por cifrados, cuatrillo `4:3` / dosillo `2:3`, calderón `𝄐`, doble barra, compositor y MusicXML `<degree>`) |
| `048` | [Sonido de Guitarra Real: Eléctrica Limpia Grabada en «Escuchar» y en los Ejercicios](./048-sonido-de-guitarra-grabada.md) | `Implementado` | Pedido del 22/12/2026 (sonido elegido de oído por el usuario); resta prueba en el teléfono |
| `049` | [Gimnasio de Escalas: Varias Posiciones a la Vez y Relativas Enlazadas por Todo el Mástil](./049-escalas-por-varias-posiciones.md) | `Implementado` | Pedido del 22/12/2026 (una, varias posiciones o todo el mástil; relativas menor y mayor enlazadas); resta prueba con guitarra |
| `050` | [La App te Escucha Practicar Escalas](./050-la-app-te-escucha-practicar-escalas.md) | `Implementado` | Pedido del 24/12/2026 (idea `F12` de la auditoría): «Que me escuche» avanza cuando acertás cada nota; probada por el usuario el 30/12/2026, resta el bajo |
| `051` | [Cajas sin Notas Salteadas en Afinaciones Alteradas](./051-cajas-completas-en-afinaciones-alteradas.md) | `Implementado` | Revisión de errores del 27/12/2026: en Drop D, abiertas y DADGAD, las cajas ya no se saltean notas; probada por el usuario el 30/12/2026 |
| `052` | [Más Pruebas Automáticas del Editor y los Catálogos](./052-pruebas-del-editor-y-los-catalogos.md) | `Borrador` | Pedido del 30/12/2026 (hallazgo `Q12` de la auditoría): 12 archivos con `43 %` de líneas cubiertas; la app no cambia |
| `053` | [Ejercicio para Aprender las Notas del Mástil](./053-notas-del-mastil.md) | `Borrador` | Pedido del 30/12/2026 (idea `F13`): pestaña «Mástil», con el instrumento o en la pantalla |
| `054` | [Responder el Entrenamiento de Oído Tocando](./054-responder-el-oido-tocando.md) | `Borrador` | Pedido del 30/12/2026 (idea `F14`): en Intervalos, tocar las dos notas en vez de elegir un botón |
