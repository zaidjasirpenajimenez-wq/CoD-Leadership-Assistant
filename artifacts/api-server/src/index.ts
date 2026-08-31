import type { Server } from "node:http";
import app from "./app";
import { logger } from "./lib/logger";
import { startBot, stopBot } from "./bot/client";
import { closeMongo } from "./db/mongoose";
import { terminateOcrWorker } from "./bot/ocr";

// Replit and cloud hosts inject PORT, while local development uses 8080.
const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

let httpServer: Server | null = null;
let isShuttingDown = false;

httpServer = app.listen(port, () => {
  logger.info({ port }, "Server listening");
});

httpServer.on("error", (err) => {
  logger.error({ err }, "HTTP server error");
  void shutdown("http-server-error", 1);
});

// Start the Discord bot without blocking the health endpoint.
startBot().catch((err) => {
  logger.error({ err }, "Bot startup failed");
  void shutdown("bot-startup-failure", 1);
});

async function shutdown(signal: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info({ signal }, "Shutdown signal received — cleaning up");

  await stopBot().catch((err) => logger.warn({ err }, "Discord shutdown failed"));
  await terminateOcrWorker().catch((err) => logger.warn({ err }, "OCR shutdown failed"));
  await closeMongo().catch((err) => logger.warn({ err }, "MongoDB shutdown failed"));

  if (httpServer?.listening) {
    await new Promise<void>((resolve) => {
      httpServer?.close(() => resolve());
    });
  }

  process.exit(exitCode);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception");
  void shutdown("uncaught-exception", 1);
});
process.on("unhandledRejection", (reason) => {
  logger.fatal({ reason }, "Unhandled promise rejection");
  void shutdown("unhandled-rejection", 1);
});