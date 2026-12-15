import { Worker } from "bullmq";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import {
  closeQueueConnections,
  getRedisConnection,
  PUBLISHING_QUEUE_NAME,
  type PublishingQueueJobData,
} from "./queue/publishingQueue.js";
import {
  executePublishingJob,
  recoverStaleProcessingJobs,
} from "./services/publishingService.js";

async function startWorker(): Promise<void> {
  await connectDatabase();

  if (env.USE_IN_MEMORY_QUEUE) {
    logger.warn("USE_IN_MEMORY_QUEUE=true — worker process exiting because jobs run in-process.");
    return;
  }

  const initialRecovered = await recoverStaleProcessingJobs();
  if (initialRecovered > 0) {
    logger.info({ count: initialRecovered }, "Recovered stale processing jobs on worker startup");
  }

  const recoveryTimer = setInterval(() => {
    void recoverStaleProcessingJobs().catch((err) => {
      logger.warn({ err }, "Stale job recovery sweep failed");
    });
  }, 60_000);

  const worker = new Worker<PublishingQueueJobData>(
    PUBLISHING_QUEUE_NAME,
    async (job) => {
      logger.info(
        { bullJobId: job.id, publishingJobId: job.data.publishingJobId },
        "Worker processing publishing job"
      );
      await executePublishingJob(job.data);
    },
    {
      connection: getRedisConnection(),
      concurrency: 5,
    }
  );

  worker.on("completed", (job) => {
    logger.info({ bullJobId: job.id }, "Publishing job completed");
  });

  worker.on("failed", (job, err) => {
    logger.error({ bullJobId: job?.id, err: err.message }, "Publishing job attempt failed");
  });

  const shutdown = async () => {
    logger.info("Shutting down Postora publishing worker...");
    clearInterval(recoveryTimer);
    await worker.close();
    await closeQueueConnections();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  logger.info("Postora BullMQ publishing worker is listening");
}

startWorker().catch((err) => {
  logger.error({ err }, "Worker startup failure");
  process.exit(1);
});
