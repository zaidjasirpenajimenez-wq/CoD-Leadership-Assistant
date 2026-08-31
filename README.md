# CoD Leadership Assistant

Bot de Discord para la gestión de una alianza de Call of Dragons: moderación,
órdenes de guerra, solicitudes de recursos, verificación de perfiles mediante
OCR, lista negra, diplomacia, eventos y misiones.

Esta guía está pensada para clonar el repositorio y ejecutarlo localmente desde
Visual Studio Code con GitHub Copilot. No depende de los workflows de Replit.

## Requisitos

- Node.js 20 o superior
- pnpm 10.26.1 o compatible
- Un bot creado en [Discord Developer Portal](https://discord.com/developers/applications)
- MongoDB Atlas (necesario para guardar configuraciones y perfiles)

En Windows, PowerShell y Git Bash funcionan. En la terminal del proyecto,
activa pnpm con Corepack:

```bash
corepack enable
corepack prepare pnpm@10.26.1 --activate
```

## Instalación

```bash
git clone <URL_DEL_REPOSITORIO>
cd CoD-Leadership-Assistant
pnpm install
```

Crea el archivo local de variables:

```bash
# Git Bash, macOS o Linux
cp .env.example .env

# PowerShell
Copy-Item .env.example .env
```

Edita `.env` y completa `DISCORD_TOKEN` y `MONGODB_URI`. El archivo `.env` está
ignorado por Git; nunca subas tokens al repositorio.

En el portal de Discord, habilita **Server Members Intent** y **Message Content
Intent** antes de iniciar el bot. Invita el bot al
servidor con permisos suficientes para leer mensajes, administrar miembros y
enviar mensajes.

## Ejecutar el bot

Desde la raíz del repositorio:

```bash
pnpm dev
```

También puedes usar el alias explícito:

```bash
pnpm bot
```

El proceso compila el servidor y lo inicia en `http://localhost:8080`. El
endpoint `http://localhost:8080/api/healthz` sirve para comprobar el estado de
MongoDB y Discord.

Para ejecutar el bundle ya compilado:

```bash
pnpm build
pnpm start
```

## Ejecución 24/7 en Windows con PM2

No dejes el bot dependiendo de una terminal abierta de VS Code. Para una PC
que permanecerá encendida, usa PM2 como supervisor: reinicia el proceso si
falla, limita su memoria y conserva los logs fuera del repositorio.

Instala PM2 una sola vez desde PowerShell:

```powershell
npm install --global pm2
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
pm2 set pm2-logrotate:compress true
```

Desde la raíz del repositorio, inicia el servicio:

```powershell
pnpm service:start
pm2 save
```

Comandos útiles:

```powershell
pnpm service:status
pnpm service:logs
pnpm service:restart
pnpm service:stop
```

Para iniciar el bot automáticamente después de reiniciar Windows, instala el
arranque de PM2 una sola vez y vuelve a guardar la lista:

```powershell
npm install --global pm2-windows-startup
pm2-startup install
pm2 save
```

El archivo `ecosystem.config.cjs` ejecuta el bundle compilado, carga `.env`,
reinicia ante errores, reinicia si supera `512 MB`, espera entre reintentos y
usa logs rotativos de 10 MB. No actives `watch`: el bot no debe recompilarse
ni reiniciarse por cambios de archivos durante la operación normal.

Si Copilot modifica el código, valida y recompila antes de reiniciar:

```powershell
pnpm typecheck
pnpm test:ocr
pnpm build
pnpm service:restart
```

Si `DISCORD_TOKEN` no está configurado, el servidor HTTP arranca pero el bot se
mantiene desactivado. Para que las funciones del bot trabajen correctamente
deben estar configurados ambos valores, `DISCORD_TOKEN` y `MONGODB_URI`.

## Comprobaciones

```bash
pnpm test:ocr
pnpm typecheck
pnpm build
```

## Visual Studio Code y Copilot

El repositorio incluye tareas y una configuración de lanzamiento en `.vscode`.
Abre la carpeta raíz, selecciona **Run CoD Leadership Assistant bot** en el panel
de ejecución y pulsa iniciar. La configuración carga automáticamente el `.env`
local sin incluir sus valores en el repositorio.

Cuando uses Copilot, pídele que ejecute los comandos desde la raíz y que use
pnpm, por ejemplo: “ejecuta `pnpm typecheck` y corrige los errores”. No debe
crear un segundo servidor ni pedir que se peguen secretos en el chat.

## Estructura

- `artifacts/api-server/src/bot/` — comandos, listeners y OCR del bot
- `artifacts/api-server/src/db/` — conexión y esquemas de MongoDB
- `artifacts/api-server/src/routes/health.ts` — endpoint de salud
- `scripts/src/ocr-parser-check.ts` — pruebas deterministas del parser OCR
- `.env.example` — variables necesarias, sin secretos

## Nota sobre Replit

`.replit`, `replit.md` y `Dockerfile` se conservan para despliegues existentes,
pero el desarrollo local documentado arriba usa únicamente Node.js, pnpm y las
variables de `.env`.