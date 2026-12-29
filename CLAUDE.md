@GEMINI.md

# Guía Rápida para Claude Code

Las reglas completas de arquitectura, specs, DSP, UI, licencia GPLv3 y checklist de verificación viven en [`GEMINI.md`](./GEMINI.md) (importado arriba como fuente única de verdad).

- **Para retomar el desarrollo, empezá acá:** [`docs/estado-actual.md`](./docs/estado-actual.md) (cómo quedó, qué falta y en qué orden)
- **Historia y backlog:** [`ROADMAP.md`](./ROADMAP.md)
- **Pendientes manuales del usuario:** [`docs/pendientes-manuales.md`](./docs/pendientes-manuales.md)
- **Especificaciones de funcionalidades:** [`docs/specs/README.md`](./docs/specs/README.md) (plantilla en [`docs/specs/000-plantilla.md`](./docs/specs/000-plantilla.md); cómo escribirlas y sus prompts: [`docs/guia-specs.md`](./docs/guia-specs.md))
- **Auditorías:** [`docs/guia-auditoria.md`](./docs/guia-auditoria.md) (resultado en [`AUDITORIA.md`](./AUDITORIA.md))
- **Comandos clave:** `npm run lint` · `npm test -- --run` · `npm run coverage` · `npm run e2e` · `npm run dev` · `VITE_BASE_PATH=/endurend-guitar-toolkit/ npm run build` · `npm run cap:sync` (en ese orden en el checklist) · `npm run bench`
- **Después del push:** `gh run list --limit 3` y `gh run watch <id> --exit-status` hasta ver en verde `Tests`, `Deploy PWA to GitHub Pages` y `Build Android APK` (GEMINI.md §5).
