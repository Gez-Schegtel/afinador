# Prompts de implementación pendientes

Un prompt por etapa, en el orden recomendado. Cada bloque ya incluye el **flujo común** al final: copiá el bloque completo y pegalo en una conversación nueva. Los prompts ya completados (1–29: Specs 015–032 y auditorías hasta Q8; 31: Spec 033; 32: Spec 039, que solo espera la prueba manual con lector de pantalla de pendientes-manuales.md; 33: Spec 035; 34: Spec 034 y 35: Spec 036, que esperan su prueba en teléfono; 36: Spec 037; 37: Spec 040) se borraron de este archivo; quedan en el historial de git (`git log -p -- docs/prompts-implementacion.md`).

**Antes de pegar cada uno:**

- **Aprobá la spec primero.** Las Specs 033–037 y 039 están aprobadas (07/12/2026) y la 040 el 08/12/2026; la 038 se descartó. Cada prompt igual frena si su spec no figura como `Aprobado`. Si cambiás de idea sobre algo, editá primero la spec y después pegá el prompt.
- Si preferís revisar antes de que se publique la web, cambiá al final «Un solo commit con push a main» por «Un solo commit sin push».
- Los prompts 32, 34 y 35 terminan con pruebas manuales tuyas (lector de pantalla, teléfono o instrumento real). La spec queda *En progreso* hasta que las hagas; después avisá para cerrarla.
- La Spec 025 (Android y publicación, `En progreso`) no tiene prompt: lo que falta son pasos manuales tuyos ([`pendientes-manuales.md`](./pendientes-manuales.md)).
- El checklist incluye `npm run e2e` (Spec 028). La primera vez instalá el navegador con `npx playwright install chromium`.

| # | Etapa | Estado |
| :--- | :--- | :--- |
| 30 | Auditoría X5: vulnerabilidades de compilación (no antes del 17/12/2026) | ☐ |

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
