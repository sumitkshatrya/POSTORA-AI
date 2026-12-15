import { Queue, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export const PUBLISHING_QUEUE_NAME = "postora-publishing";

export interface PublishingQueueJobData {
  publishingJobId: string;
  postId: string;
  idempotencyKey: string;
}

let redisConnection: Redis | null = null;
let publishingQueue: Queue<PublishingQueueJobData> | null = null;
const inMemoryTimers = new Map<string, NodeJS.Timeout>();
let inMemoryProcessor: ((data: PublishingQueueJobData) => Promise<void>) | null = null;

export function registerInMemoryJobProcessor(
  processor: (data: PublishingQueueJobData) => Promise<void>
): void {
  inMemoryProcessor = processor;
}

export function getRedisConnection(): Redis {
  if (!redisConnection) {
    redisConnection = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    redisConnection.on("error", (err: Error) => {
      logger.warn({ err: err.message }, "Redis connection warning");
    });
  }
  return redisConnection;
}

export function getPublishingQueue(): Queue<PublishingQueueJobData> | null {
  if (env.USE_IN_MEMORY_QUEUE || env.NODE_ENV === "test") {
    return null;
  }
  if (!publishingQueue) {
    publishingQueue = new Queue<PublishingQueueJobData>(PUBLISHING_QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 3000,
        },
        removeOnComplete: 200,
        removeOnFail: 200,
      },
    });
  }
  return publishingQueue;
}

function scheduleInMemoryAttempt(
  jobId: string,
  data: PublishingQueueJobData,
  delayMs: number,
  attemptNumber: number
): void {
  const existing = inMemoryTimers.get(jobId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    inMemoryTimers.delete(jobId);
    if (!inMemoryProcessor) return;

    void inMemoryProcessor(data).catch((err) => {
      if (attemptNumber < 3) {
        const retryDelayMs = 1000 * 2 ** (attemptNumber - 1);
        logger.warn(
          { err: err instanceof Error ? err.message : String(err), jobId, attemptNumber, retryDelayMs },
          "In-memory queue job failed; scheduling retry"
        );
        scheduleInMemoryAttempt(jobId, data, retryDelayMs, attemptNumber + 1);
        return;
      }
      logger.error({ err, jobId }, "In-memory queue job execution error after max retries");
    });
  }, Math.min(Math.max(0, delayMs), 2147483647));

  inMemoryTimers.set(jobId, timer);
}

export async function enqueuePublishingJob(
  data: PublishingQueueJobData,
  delayMs: number
): Promise<string> {
  const safeDelay = Math.max(0, delayMs);
  const queue = getPublishingQueue();

  if (!queue) {
    const jobId = `mem_${data.publishingJobId}`;
    scheduleInMemoryAttempt(jobId, data, safeDelay, 1);
    return jobId;
  }

  const options: JobsOptions = {
    jobId: data.idempotencyKey,
    delay: safeDelay,
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 3000,
    },
  };

  const job = await queue.add("publish-post", data, options);
  return String(job.id || data.idempotencyKey);
}

export async function cancelQueuedPublishingJob(bullJobId?: string): Promise<void> {
  if (!bullJobId) return;

  if (bullJobId.startsWith("mem_")) {
    const timer = inMemoryTimers.get(bullJobId);
    if (timer) {
      clearTimeout(timer);
      inMemoryTimers.delete(bullJobId);
    }
    return;
  }

  const queue = getPublishingQueue();
  if (!queue) return;

  try {
    const job = await queue.getJob(bullJobId);
    if (job) {
      await job.remove();
    }
  } catch (err) {
    logger.warn({ err, bullJobId }, "Could not remove BullMQ job during cancellation");
  }
}

export async function closeQueueConnections(): Promise<void> {
  for (const timer of inMemoryTimers.values()) {
    clearTimeout(timer);
  }
  inMemoryTimers.clear();

  if (publishingQueue) {
    await publishingQueue.close();
    publishingQueue = null;
  }
  if (redisConnection) {
    if (redisConnection.status === "ready") {
      await redisConnection.quit();
    } else {
      redisConnection.disconnect();
    }
    redisConnection = null;
  }
}
