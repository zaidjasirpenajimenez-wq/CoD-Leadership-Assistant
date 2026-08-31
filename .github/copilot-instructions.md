# Instrucciones para GitHub Copilot

- Este es un monorepo pnpm; ejecuta los comandos desde la raíz del repositorio.
- Usa Node.js 20+ y pnpm. No sustituyas pnpm por npm o yarn.
- El bot se inicia con `pnpm dev` y las variables locales se leen desde `.env`.
- Nunca escribas tokens, contraseñas ni cadenas de conexión reales en código,
  documentación, commits o mensajes.
- Antes de entregar cambios, ejecuta `pnpm test:ocr` y `pnpm typecheck`.
- El servidor HTTP local usa el puerto 8080 por defecto y expone
  `/api/healthz`.