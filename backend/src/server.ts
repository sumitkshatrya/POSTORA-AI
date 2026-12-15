import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { closeQueueConnections } from "./queue/publishingQueue.js";
import { ensureDemoWorkspace } from "./scripts/seed.js";

async function startServer(): Promise<void> {
  await connectDatabase();

  if (env.SEED_DEMO_ON_START) {
    await ensureDemoWorkspace();
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(
      {
        port: env.PORT,
        env: env.NODE_ENV,
        aiProvider: env.AI_PROVIDER,
        queueMode: env.USE_IN_MEMORY_QUEUE ? "in-memory" : "bullmq-redis",
      },
      "Postora AI backend API running"
    );
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.error(
        { port: env.PORT },
        `Port ${env.PORT} is already in use. Stop the existing process or change PORT in .env.`
      );
      process.exit(1);
    }
    logger.error({ err }, "HTTP server error");
    process.exit(1);
  });

  const shutdown = async () => {
    logger.info("Gracefully shutting down Postora API...");
    server.close(async () => {
      await closeQueueConnections();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
  logger.error({ err }, "Failed to start Postora API server");
  process.exit(1);
});
