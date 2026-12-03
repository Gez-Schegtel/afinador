# Spec 023 — Datos Seguros y Actualizaciones sin Pérdidas: Almacenamiento Persistente, Cuota, Migraciones y Recarga Protegida

- **ID:** `023`
- **Estado:** `Implementado` <!-- Borrador | Aprobado | En progreso | Implementado -->
- **Fecha:** `2026-11-28`
- **Áreas afectadas:**
  - Almacenamiento: `src/storage/tabs-db.ts`
  - Arranque y PWA: `src/main.tsx`, `src/shell/audio-activity.ts`
  - Editor: `ScoreEditor.tsx`
  - UI: `TabsLibrary.tsx`, `index.css`
  - Dependencias: `package.json`, Dependabot
- **Depende de:** [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md) (biblioteca en IndexedDB), [Spec 013](./013-editor-tablaturas-nucleo.md) (guardado automático) y [Spec 006](./006-navegacion-por-secciones.md) (coordinación de audio)
- **Origen:** revisión técnica del 28/11/2026 (complemento de auditoría del 28/11/2026, ver `git show 4a35c85:AUDITORIA.md`, punto X4).

---

## 1. Problema / Motivación

1. **La biblioteca puede borrarse sin aviso.** La app guarda en IndexedDB las tablaturas importadas, las del editor, setlists, bucles, revisiones y catálogos descargados, pero nunca pide **almacenamiento persistente** (`navigator.storage.persist()`). Sin ese permiso:
   - el navegador puede borrar todo cuando le falta espacio;
   - Safari borra los datos de los sitios no instalados que no se usan en 7 días.
2. **No se maneja la cuota llena.** Importar un ZIP grande o descargar un catálogo completo puede fallar con `QuotaExceededError` sin un mensaje claro. Nada indica cuánto espacio se usa.
3. **La actualización automática puede cortar una edición.** Ante una versión nueva, `main.tsx` recarga la página en cuanto no hay audio sonando (`whenAudioIdle`). Si el usuario está escribiendo en el editor, cuyo guardado automático espera 1,5 s, se pierde lo último que escribió y el cursor.
4. **No hay estrategia de migración de la base de datos.** `DB_VERSION = 1` no tiene caminos de actualización probados. Las Specs 015, 016, 019 y 020 van a guardar datos nuevos.
5. **Dependencias con vulnerabilidades conocidas.** `npm audit` informa 4 vulnerabilidades moderadas en `minimatch`, que el plugin de PWA usa solo al compilar. No hay una política escrita sobre cuándo actuar.

---

## 2. Propuesta Funcional y UX (Móvil y PC)

### 2.1 Almacenamiento persistente

- La primera vez que el usuario **guarda algo propio** (importa una partitura, guarda desde el gimnasio o el editor, crea un setlist), la app pide `navigator.storage.persist()`.
  - En Chrome y Android suele concederse solo en apps instaladas o usadas con frecuencia.
  - Si se rechaza, no se vuelve a pedir en esa sesión.
- **En Biblioteca → Backup** se muestra el estado:
  - «Tu biblioteca está protegida contra el borrado automático del navegador», o
  - «El navegador podría borrar tu biblioteca si le falta espacio. Instalá la app o hacé un backup».

  A continuación se muestra el espacio usado: «Usás 12,4 MB de 1,2 GB disponibles» (`navigator.storage.estimate()`).
- **Recordatorio de backup:** si el almacenamiento no es persistente y hay 10 partituras propias o más sin backup en los últimos 30 días, aparece un aviso discreto en la Biblioteca con el botón «Hacer backup ahora». Se puede descartar por 30 días.
- **En el APK** (Capacitor) los datos de la WebView no se borran por presión de espacio. Se informa «Los datos se guardan en la app» y no se pide permiso.

### 2.2 Cuota llena

- Toda escritura en IndexedDB atrapa `QuotaExceededError` y muestra: «No hay espacio suficiente para guardar "[título]". Liberá espacio borrando partituras o catálogos descargados.».
- La escritura se hace en una transacción, así que **no deja datos a medias**: una importación por lotes conserva lo que entró y lista lo que no.
- Antes de **descargar un catálogo completo** se estima su tamaño (suma de lo declarado por el servidor o, si no hay datos, 200 KB por tema) y se avisa si supera el 80 % del espacio disponible.

### 2.3 Actualizaciones que no cortan el trabajo

- La recarga automática espera a que no haya ni audio ni **trabajo sin guardar**. Se extiende `audio-activity` a «actividad»: el editor la marca como ocupada mientras tiene cambios pendientes de guardar.
- **Antes de recargar,** el editor guarda los cambios pendientes al instante, sin esperar los 1,5 s.
- Si la página pasa a segundo plano (`visibilitychange` → oculta), el editor también guarda en el acto. En celular es la última oportunidad antes de que el sistema cierre la pestaña.
- **Aviso de actualización:** «Hay una versión nueva. Se aplica sola cuando dejes de tocar o de editar», con el botón «Actualizar ahora». Hoy la recarga ocurre sin aviso.

### 2.4 Migraciones de la base de datos

- Cada cambio de esquema sube `DB_VERSION` y agrega una función de migración `migrate_N_to_N+1`, que se aplica en orden dentro de `onupgradeneeded`.
- Antes de migrar se guarda una copia automática de los datos que se transforman (en el mismo IndexedDB, bajo `backup_pre_vN`), que se borra después de 3 inicios exitosos.
- Las preferencias de `localStorage` siguen el mismo patrón (campo `v`), como ya propone el [Spec 017](./017-metronomo-configurable.md).

### 2.5 Política de dependencias

Se escribe en `GEMINI.md` §4:

- **Vulnerabilidades en dependencias del bundle o del APK:** se corrigen antes del próximo commit a `main`.
- **Vulnerabilidades solo de compilación** (como la actual de `minimatch`): se aceptan mientras no haya versión corregida compatible. Se anotan en `ROADMAP.md` con su identificador (GHSA) y se revisan en cada actualización de Dependabot.
- **Versiones nuevas:** se instalan solo si tienen al menos 2 semanas de publicadas, como se hizo con `oxlint` y `happy-dom`.
- **CI:** `npm audit --omit=dev --audit-level=moderate`, para que falle si una dependencia del bundle tiene una vulnerabilidad.

---

## 3. Impacto Técnico (DSP / Audio / UI)

- **`src/storage/tabs-db.ts`:**
  - `ensurePersistentStorage()`;
  - `storageStatus()`, que devuelve `{ persisted, usage, quota }`;
  - captura de `QuotaExceededError` en `put`;
  - registro de migraciones.
- **`src/shell/audio-activity.ts`:** pasa a ser `activity.ts` y suma el tipo «trabajo sin guardar» además del audio. `whenAudioIdle` pasa a ser `whenIdle`.
- **`ScoreEditor.tsx`:** `flushAutosave()` ante `visibilitychange` y antes de recargar; marca y desmarca la actividad.
- **`vite.config.ts` y `src/main.tsx`:**
  - `registerType` pasa de `autoUpdate` a `prompt`, para que el *service worker* nuevo espere en lugar de tomar el control solo;
  - `onNeedRefresh` muestra el aviso;
  - `updateSW()` se llama con `whenIdle` o al tocar «Actualizar ahora».
- **`TabsLibrary.tsx`:** estado del almacenamiento y recordatorio de backup.
- **`.github/workflows/tests.yml`:** paso de `npm audit` para las dependencias de producción.
- **Sin pedidos externos:** `persist()` y `estimate()` son APIs locales del navegador.

---

## 4. Fuera de Alcance

- Sincronización en la nube o entre dispositivos (contradice `GEMINI.md` §4.1).
- Backup automático a un archivo sin intervención del usuario.
- Cifrado de la base de datos local.

---

## 5. Criterios de Aceptación y Tests

- [x] `tabs-db.test.ts`:
  - una escritura que lanza `QuotaExceededError` devuelve un error con el título y no deja registros a medias;
  - un lote parcial informa qué entró y qué no;
  - la migración de prueba v1 → v2 conserva todas las partituras y crea la copia previa.
- [x] `activity.test.ts`: con el editor marcado como ocupado, `whenIdle` no ejecuta la recarga hasta liberarse.
- [x] Test de componente del editor: al ocultar la página se guarda en el acto.
- [x] La CI corre `npm audit --omit=dev` y pasa.
- [ ] Prueba manual en Chrome (web instalada y no instalada) y en el APK: estado del almacenamiento correcto en Biblioteca → Backup.
- [x] Verificación visual en `412×915` y `1440×900`: aviso de actualización, estado del almacenamiento y recordatorio de backup.
- [x] Actualización de [Spec 009](./009-reproductor-practica-y-biblioteca-byot.md), `GEMINI.md` §4 (política de dependencias), `README.md` y `ROADMAP.md`, y estado `Implementado`.

---

## 6. Decisiones Tomadas (28/11/2026)

Aprobadas tal cual se propusieron:

1. Pedir almacenamiento persistente la primera vez que se guarda algo propio, y no al abrir la app.
2. Recordatorio de backup con 10 partituras propias y 30 días sin backup.
3. Aviso de actualización con «Actualizar ahora», en vez de la recarga silenciosa actual.
