import mongoose from "mongoose";
import { logger } from "../lib/logger";

let isConnected = false;
let isConnecting = false;
let isShuttingDown = false;
let connectionUri: string | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let listenersRegistered = false;

export async function connectMongo(): Promise<void> {
  if (isConnected || isConnecting || isShuttingDown) return;

  const uri = process.env["MONGODB_URI"];
  if (!uri) {
    logger.warn("MONGODB_URI not set — MongoDB features disabled");
    return;
  }

  connectionUri = uri;
  registerConnectionListeners();
  await attemptConnect();
}

function registerConnectionListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("connected", () => {
    isConnected = true;
    logger.info("MongoDB connected");
  });

  mongoose.connection.on("disconnected", () => {
    isConnected = false;
    if (!isShuttingDown) {
      logger.warn("MongoDB disconnected — scheduling reconnect");
      scheduleReconnect();
    }
  });

  mongoose.connection.on("error", (err) => {
    logger.error({ err }, "MongoDB error");
  });
}

async function attemptConnect(): Promise<void> {
  const uri = connectionUri;
  if (!uri || isConnected || isConnecting || isShuttingDown) return;

  isConnecting = true;
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10_000,
      socketTimeoutMS: 45_000,
      maxPoolSize: 10,
      minPoolSize: 0,
      heartbeatFrequencyMS: 10_000,
    });
    isConnected = true;
  } catch (err) {
    logger.error({ err }, "MongoDB connection failed — retrying in 5s");
    scheduleReconnect();
  } finally {
    isConnecting = false;
  }
}

function scheduleReconnect(): void {
  if (reconnectTimer || isShuttingDown || !connectionUri) return;

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void attemptConnect();
  }, 5_000);
}

export async function closeMongo(): Promise<void> {
  isShuttingDown = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch((err) => {
      logger.warn({ err }, "MongoDB disconnect failed during shutdown");
    });
  }
  isConnected = false;
}

export function isMongoConnected(): boolean {
  return isConnected;
}