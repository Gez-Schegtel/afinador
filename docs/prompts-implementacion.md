# Prompts de implementación pendientes

Cada bloque ya incluye el **flujo común** al final: copiá el bloque completo y pegalo en una conversación nueva. Los prompts completados se borran de este archivo y quedan en el historial de git (`git log -p -- docs/prompts-implementacion.md`).

- Las pruebas manuales (teléfono, instrumento, lector de pantalla) y la publicación de Android no tienen prompt: están en [`pendientes-manuales.md`](./pendientes-manuales.md).
- Si preferís revisar antes de que se publique la web, cambiá al final «Un solo commit con push a main» por «Un solo commit sin push».

| # | Etapa | Estado |
| :--- | :--- | :--- |
| 30 | Auditoría X5, resto: cross-spawn y minimatch (no antes del 14/12/2026) | ☐ |

---

## 30 · Auditoría X5, resto: cross-spawn y minimatch (no antes del 14/12/2026)

*El 12/12/2026 se resolvieron tar y glob con overrides. Falta esto; no lo pegues antes del 14/12/2026 (GEMINI.md §4.4).*

```
Resolvé el resto de X5 de AUDITORIA.md: cross-spawn (GHSA-ghv9-86vm-4v8m, vía @capacitor/cli) y
minimatch (vía rimraf y glob).

- Con npm view <paquete> time, confirmá que cada versión que vayas a instalar tenga al menos 2
  semanas de publicada (cross-spawn 7.1.1 desde el 12/12 23:09 UTC; minimatch 11.0.10 desde el
  14/12). Si no, frená y avisame la fecha.
- Agregalas a los overrides de package.json e instalá con npm install --before=<fecha de hace 2
  semanas> para no traer otras versiones nuevas.
- Verificá npm run cap:sync y el build del APK en la CI.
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
