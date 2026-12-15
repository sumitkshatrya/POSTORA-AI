import dns from "dns";
import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

let memoryServer: { stop: () => Promise<boolean>; getUri: () => string } | null = null;
let connectPromise: Promise<void> | null = null;

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    let uri = env.MONGODB_URI;

    if (uri.startsWith("mongodb+srv://")) {
      try {
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
      } catch {
        // Ignore if environment disallows custom DNS override
      }
    }

    if (process.env.TEST_MONGODB_URI) {
      uri = process.env.TEST_MONGODB_URI;
    } else if (env.USE_IN_MEMORY_DB || env.NODE_ENV === "test") {
      const { MongoMemoryServer } = await import("mongodb-memory-server");
      const server = await MongoMemoryServer.create();
      memoryServer = server;
      uri = server.getUri();
      logger.info({ uri }, "Connected to in-memory MongoDB instance");
    }

    await mongoose.connect(uri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    });

    logger.info({ db: mongoose.connection.name }, "MongoDB connected");
  })();

  try {
    await connectPromise;
  } finally {
    connectPromise = null;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
