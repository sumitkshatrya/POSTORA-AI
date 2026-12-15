import { Types } from "mongoose";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { Post, type IPost } from "../models/Post.js";
import { PublishedPost } from "../models/PublishedPost.js";
import { PublishingJob, type IJobEvent, type IPublishingJob } from "../models/PublishingJob.js";
import { SocialAccount } from "../models/SocialAccount.js";
import type { IUser } from "../models/User.js";
import {
  cancelQueuedPublishingJob,
  enqueuePublishingJob,
  registerInMemoryJobProcessor,
  type PublishingQueueJobData,
} from "../queue/publishingQueue.js";
import { decryptSecret } from "../utils/crypto.js";
import { AppError } from "../utils/errors.js";
import { recordActivity } from "./activityService.js";
import { getPublisherProvider } from "./providers/index.js";

const MAX_EVENT_LOG_ENTRIES = 50;

function shouldExecuteInlineInServerless(): boolean {
  return process.env.VERCEL === "1" && env.USE_IN_MEMORY_QUEUE && env.NODE_ENV !== "test";
}

async function runJobInlineSafe(data: PublishingQueueJobData): Promise<void> {
  try {
    await executePublishingJob(data);
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err), publishingJobId: data.publishingJobId },
      "Inline serverless publishing attempt failed"
    );
  }
}

function pushJobEvent(job: IPublishingJob, entry: IJobEvent): void {
  job.eventLog.push(entry);
  if (job.eventLog.length > MAX_EVENT_LOG_ENTRIES) {
    job.eventLog = job.eventLog.slice(-MAX_EVENT_LOG_ENTRIES);
  }
}

function sanitizeProviderResponse(raw: Record<string, unknown>): Record<string, unknown> {
  try {
    const serialized = JSON.stringify(raw);
    if (serialized.length <= 16_000) return raw;
    return {
      truncated: true,
      preview: serialized.slice(0, 2000),
    };
  } catch {
    return { error: "Unserializable provider response" };
  }
}

function assertReadyForPublishing(post: IPost, allowScheduledState = false): void {
  if (post.status === "rejected") {
    throw new AppError(
      409,
      "POST_REJECTED",
      "Rejected posts cannot be scheduled or published. Edit and re-submit for approval first."
    );
  }

  if (post.status === "published") {
    throw new AppError(409, "ALREADY_PUBLISHED", "This post has already been published.");
  }

  const validStatuses = allowScheduledState
    ? ["approved", "scheduled", "queued", "processing", "failed"]
    : ["approved", "scheduled", "failed"];

  if (!validStatuses.includes(post.status)) {
    throw new AppError(
      409,
      "APPROVAL_REQUIRED",
      `Post must be approved before scheduling or publishing (current status: '${post.status}')`
    );
  }

  if (post.approvalState?.lastApprovedVersion !== post.currentVersion) {
    throw new AppError(
      409,
      "APPROVAL_STALE",
      "Post was modified after its last approval and requires re-approval before publishing."
    );
  }
}

export async function scheduleOrPublishPost(params: {
  post: IPost;
  actor: IUser;
  scheduledAt: Date;
  timezone?: string;
  immediate?: boolean;
}): Promise<{ post: IPost; job: IPublishingJob }> {
  const { post, actor, scheduledAt, timezone, immediate = false } = params;

  // Duplicate publishing protection: check if an identical active job is already processing/queued
  const existingProcessing = await PublishingJob.findOne({
    postId: post._id,
    status: { $in: ["queued", "processing"] },
  });
  if (existingProcessing || post.status === "queued" || post.status === "processing") {
    throw new AppError(
      409,
      "DUPLICATE_PUBLISHING_JOB",
      "A publishing job for this post is already queued or in progress."
    );
  }

  assertReadyForPublishing(post, false);

  const now = new Date();
  if (!immediate && scheduledAt.getTime() < now.getTime() - 10_000) {
    throw new AppError(400, "PAST_SCHEDULE_TIME", "Cannot schedule a post in the past.");
  }

  // Cancel prior pending scheduled jobs if rescheduling
  const priorScheduled = await PublishingJob.find({
    postId: post._id,
    status: "scheduled",
  });

  for (const prior of priorScheduled) {
    await cancelQueuedPublishingJob(prior.bullJobId);
    prior.status = "cancelled";
    pushJobEvent(prior, {
      timestamp: new Date(),
      level: "info",
      event: "job.cancelled_for_reschedule",
      detail: `Replaced by new schedule ${scheduledAt.toISOString()}`,
    });
    await prior.save();
  }

  const account = await SocialAccount.findOne({
    businessId: post.businessId,
    platform: post.platform,
    status: "connected",
  });

  const targetTime = immediate ? now : scheduledAt;
  const idempotencyKey = `postora_${String(post._id)}_v${post.currentVersion}_${targetTime.getTime()}`;

  const existingSameKey = await PublishingJob.findOne({ idempotencyKey });
  if (existingSameKey) {
    return { post, job: existingSameKey };
  }

  const providerMode =
    account?.connectionMode === "oauth" ? "live_meta" : "mock_sandbox";

  const job = await PublishingJob.create({
    postId: post._id,
    postTitleSnapshot: post.title,
    businessId: post.businessId,
    ownerId: post.ownerId,
    socialAccountId: account?._id,
    platform: post.platform,
    idempotencyKey,
    status: immediate ? "queued" : "scheduled",
    scheduledFor: targetTime,
    attempts: 0,
    maxAttempts: 3,
    providerMode,
    eventLog: [
      {
        timestamp: new Date(),
        level: "info",
        event: immediate ? "job.queued_immediate" : "job.scheduled",
        detail: `Scheduled for ${targetTime.toISOString()} (${timezone || post.timezone}) via ${providerMode}`,
      },
    ],
  });

  const delayMs = immediate ? 0 : Math.max(0, targetTime.getTime() - Date.now());
  const runInline = immediate && shouldExecuteInlineInServerless();
  const bullJobId = runInline
    ? `inline_${String(job._id)}`
    : await enqueuePublishingJob(
        {
          publishingJobId: String(job._id),
          postId: String(post._id),
          idempotencyKey,
        },
        delayMs
      );

  job.bullJobId = bullJobId;
  await job.save();

  post.status = immediate ? "queued" : "scheduled";
  post.scheduledAt = targetTime;
  if (timezone) post.timezone = timezone;
  post.lastError = undefined;
  await post.save();

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "publishing",
    entityId: job._id as Types.ObjectId,
    action: immediate ? "post.publish_now_queued" : "post.scheduled",
    description: immediate
      ? `Queued "${post.title}" for immediate ${post.platform} publishing`
      : `Scheduled "${post.title}" for ${targetTime.toISOString()}`,
  });

  if (runInline) {
    await runJobInlineSafe({
      publishingJobId: String(job._id),
      postId: String(post._id),
      idempotencyKey,
    });
    const [freshPost, freshJob] = await Promise.all([
      Post.findById(post._id),
      PublishingJob.findById(job._id),
    ]);
    return { post: freshPost || post, job: freshJob || job };
  }

  return { post, job };
}

export async function cancelScheduledPost(post: IPost, actor: IUser): Promise<IPost> {
  if (!["scheduled", "queued"].includes(post.status)) {
    throw new AppError(
      409,
      "CANNOT_CANCEL",
      `Only scheduled or queued posts can be cancelled (current: '${post.status}')`
    );
  }

  const activeJobs = await PublishingJob.find({
    postId: post._id,
    status: { $in: ["scheduled", "queued"] },
  });

  for (const job of activeJobs) {
    await cancelQueuedPublishingJob(job.bullJobId);
    job.status = "cancelled";
    pushJobEvent(job, {
      timestamp: new Date(),
      level: "info",
      event: "job.cancelled_by_user",
      detail: `Cancelled by ${actor.email}`,
    });
    await job.save();
  }

  post.status = "approved";
  post.scheduledAt = undefined;
  await post.save();

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "publishing",
    entityId: post._id as Types.ObjectId,
    action: "post.schedule_cancelled",
    description: `Cancelled schedule for "${post.title}"`,
  });

  return post;
}

async function failJobPermanently(
  job: IPublishingJob,
  post: IPost,
  errMsg: string,
  eventName = "job.failed"
): Promise<void> {
  job.status = "failed";
  job.completedAt = new Date();
  job.errorMessage = errMsg;
  pushJobEvent(job, {
    timestamp: new Date(),
    level: "error",
    event: eventName,
    detail: errMsg,
  });
  await job.save();

  post.status = "failed";
  post.lastError = errMsg;
  await post.save();

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: post.ownerId,
    entityType: "publishing",
    entityId: post._id as Types.ObjectId,
    action: "post.publish_failed",
    description: `Publishing failed for "${post.title}": ${errMsg}`,
  });
}

export async function executePublishingJob(data: PublishingQueueJobData): Promise<void> {
  // Atomically claim the job so concurrent workers or duplicate triggers cannot double-execute
  const job = await PublishingJob.findOneAndUpdate(
    {
      _id: data.publishingJobId,
      status: { $in: ["scheduled", "queued"] },
    },
    {
      $set: { status: "processing" },
    },
    { new: true }
  );

  if (!job) {
    logger.info({ data }, "PublishingJob already claimed, completed, cancelled, or missing; skipping");
    return;
  }

  // Idempotency check against PublishedPost
  const alreadyPublished = await PublishedPost.findOne({ publishingJobId: job._id });
  if (alreadyPublished) {
    job.status = "published";
    await job.save();
    return;
  }

  const post = await Post.findById(job.postId);
  if (!post) {
    job.status = "failed";
    job.errorMessage = "Referenced post no longer exists";
    job.completedAt = new Date();
    pushJobEvent(job, {
      timestamp: new Date(),
      level: "error",
      event: "job.missing_post",
    });
    await job.save();
    return;
  }

  // Re-verify approval integrity right before publishing
  try {
    assertReadyForPublishing(post, true);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Approval validation failed";
    job.status = "failed";
    job.errorMessage = msg;
    job.completedAt = new Date();
    pushJobEvent(job, {
      timestamp: new Date(),
      level: "error",
      event: "job.approval_guard_blocked",
      detail: msg,
    });
    await job.save();
    return;
  }

  job.attempts += 1;
  job.startedAt = new Date();
  pushJobEvent(job, {
    timestamp: new Date(),
    level: "info",
    event: "job.processing_attempt",
    detail: `Attempt ${job.attempts} of ${job.maxAttempts}`,
  });
  await job.save();

  post.status = "processing";
  await post.save();

  const account = job.socialAccountId
    ? await SocialAccount.findById(job.socialAccountId).select("+encryptedAccessToken")
    : await SocialAccount.findOne({
        businessId: post.businessId,
        platform: post.platform,
        status: "connected",
      }).select("+encryptedAccessToken");

  let accessToken: string | undefined;
  if (account?.connectionMode === "oauth") {
    if (account.status === "expired" || (account.tokenExpiresAt && account.tokenExpiresAt.getTime() <= Date.now())) {
      if (account.status !== "expired") {
        account.status = "expired";
        await account.save();
      }
      await failJobPermanently(
        job,
        post,
        "OAuth access token has expired. Reconnect the social account before retrying.",
        "job.oauth_token_expired"
      );
      return;
    }

    if (!account.encryptedAccessToken) {
      await failJobPermanently(
        job,
        post,
        "OAuth account has no stored encrypted access token. Reconnect the social account.",
        "job.oauth_token_missing"
      );
      return;
    }

    try {
      accessToken = decryptSecret(account.encryptedAccessToken);
    } catch (err) {
      logger.error({ err, jobId: job._id }, "Failed to decrypt OAuth access token");
      await failJobPermanently(
        job,
        post,
        "Failed to decrypt stored OAuth token. Ensure TOKEN_ENCRYPTION_KEY / JWT_SECRET matches across API and worker, or reconnect the account.",
        "job.token_decryption_failed"
      );
      return;
    }
  }

  const provider = getPublisherProvider(post.platform);
  let result;
  try {
    result = await provider.publish({
      post,
      account,
      accessToken,
      idempotencyKey: job.idempotencyKey,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unexpected provider transport error";
    job.errorMessage = errMsg;
    pushJobEvent(job, {
      timestamp: new Date(),
      level: "error",
      event: "job.provider_exception",
      detail: errMsg,
    });

    if (job.attempts < job.maxAttempts) {
      job.status = "queued";
      await job.save();
      throw err instanceof Error ? err : new Error(errMsg);
    }

    await failJobPermanently(job, post, errMsg, "job.failed_after_exception");
    return;
  }

  job.providerMode = result.providerMode;
  job.providerResponse = sanitizeProviderResponse(result.rawResponse);

  if (result.success) {
    const publishedAt = new Date();
    job.status = "published";
    job.completedAt = publishedAt;
    job.errorMessage = undefined;
    pushJobEvent(job, {
      timestamp: publishedAt,
      level: "info",
      event: "job.published",
      detail: `External ID: ${result.externalPostId || "n/a"} (${result.providerMode})`,
    });
    await job.save();

    post.status = "published";
    post.publishedAt = publishedAt;
    post.externalPostId = result.externalPostId;
    post.externalPostUrl = result.externalUrl;
    post.lastError = undefined;
    await post.save();

    await PublishedPost.findOneAndUpdate(
      { publishingJobId: job._id },
      {
        $setOnInsert: {
          postId: post._id,
          publishingJobId: job._id,
          businessId: post.businessId,
          ownerId: post.ownerId,
          platform: post.platform,
          providerMode: result.providerMode,
          externalPostId: result.externalPostId || `ext_${String(job._id)}`,
          externalUrl: result.externalUrl,
          publishedAt,
          snapshotCaption: post.caption,
          snapshotHashtags: post.hashtags,
        },
      },
      { upsert: true, new: true }
    );

    await recordActivity({
      ownerId: post.ownerId,
      businessId: post.businessId,
      actorId: post.ownerId,
      entityType: "publishing",
      entityId: post._id as Types.ObjectId,
      action: "post.published",
      description: `Published "${post.title}" to ${post.platform} (${result.providerMode})`,
    });
    return;
  }

  const errMsg = result.errorMessage || "Unknown provider failure";
  job.errorMessage = errMsg;
  pushJobEvent(job, {
    timestamp: new Date(),
    level: "error",
    event: "job.attempt_failed",
    detail: errMsg,
  });

  if (result.retryable && job.attempts < job.maxAttempts) {
    // Release back to queued so BullMQ backoff retry can re-claim it
    job.status = "queued";
    await job.save();
    throw new Error(errMsg);
  }

  await failJobPermanently(job, post, errMsg, "job.failed");
}

export async function retryPublishingJob(
  job: IPublishingJob,
  actor: IUser
): Promise<IPublishingJob> {
  if (job.status !== "failed") {
    throw new AppError(
      409,
      "RETRY_NOT_ELIGIBLE",
      `Only failed jobs can be retried (current status: '${job.status}')`
    );
  }

  const post = await Post.findOne({ _id: job.postId, ownerId: actor._id });
  if (!post) {
    throw new AppError(404, "POST_NOT_FOUND", "Associated post not found");
  }

  assertReadyForPublishing(post, false);

  // Prevent duplicate active jobs
  const active = await PublishingJob.findOne({
    postId: post._id,
    _id: { $ne: job._id },
    status: { $in: ["scheduled", "queued", "processing"] },
  });
  if (active) {
    throw new AppError(
      409,
      "DUPLICATE_PUBLISHING_JOB",
      "An active publishing job already exists for this post."
    );
  }

  const newKey = `postora_${String(post._id)}_v${post.currentVersion}_retry_${Date.now()}`;
  job.status = "queued";
  job.attempts = 0;
  job.errorMessage = undefined;
  job.completedAt = undefined;
  job.idempotencyKey = newKey;
  job.scheduledFor = new Date();
  pushJobEvent(job, {
    timestamp: new Date(),
    level: "info",
    event: "job.manual_retry",
    detail: `Retry triggered by ${actor.email}`,
  });

  const runInline = shouldExecuteInlineInServerless();
  const bullJobId = runInline
    ? `inline_retry_${String(job._id)}_${Date.now()}`
    : await enqueuePublishingJob(
        {
          publishingJobId: String(job._id),
          postId: String(post._id),
          idempotencyKey: newKey,
        },
        0
      );
  job.bullJobId = bullJobId;
  await job.save();

  post.status = "queued";
  post.lastError = undefined;
  await post.save();

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "publishing",
    entityId: job._id as Types.ObjectId,
    action: "publishing.job_retried",
    description: `Retried failed publishing job for "${post.title}"`,
  });

  if (runInline) {
    await runJobInlineSafe({
      publishingJobId: String(job._id),
      postId: String(post._id),
      idempotencyKey: newKey,
    });
    const freshJob = await PublishingJob.findById(job._id);
    return freshJob || job;
  }

  return job;
}

/**
 * Recovers jobs stranded in `processing` due to worker crash, OOM, or SIGKILL.
 * Jobs with remaining attempts are re-enqueued; exhausted jobs are marked failed.
 */
export async function recoverStaleProcessingJobs(staleAfterMs = 5 * 60 * 1000): Promise<number> {
  const cutoff = new Date(Date.now() - staleAfterMs);
  const staleJobs = await PublishingJob.find({
    status: "processing",
    $or: [{ startedAt: { $lte: cutoff } }, { startedAt: { $exists: false }, updatedAt: { $lte: cutoff } }],
  });

  let recovered = 0;
  for (const job of staleJobs) {
    const alreadyPublished = await PublishedPost.findOne({ publishingJobId: job._id });
    if (alreadyPublished) {
      job.status = "published";
      job.completedAt = alreadyPublished.publishedAt;
      await job.save();
      await Post.updateOne(
        { _id: job.postId },
        { $set: { status: "published", publishedAt: alreadyPublished.publishedAt } }
      );
      recovered += 1;
      continue;
    }

    const post = await Post.findById(job.postId);
    if (job.attempts < job.maxAttempts && post) {
      const recoveryKey = `${job.idempotencyKey}_rec_${Date.now()}`;
      job.status = "queued";
      job.idempotencyKey = recoveryKey;
      pushJobEvent(job, {
        timestamp: new Date(),
        level: "warn",
        event: "job.recovered_from_stale_processing",
        detail: "Worker restarted or timed out while processing; re-queued automatically.",
      });
      const bullJobId = await enqueuePublishingJob(
        {
          publishingJobId: String(job._id),
          postId: String(post._id),
          idempotencyKey: recoveryKey,
        },
        1000
      );
      job.bullJobId = bullJobId;
      await job.save();
      post.status = "queued";
      await post.save();
      recovered += 1;
    } else if (post) {
      await failJobPermanently(
        job,
        post,
        "Worker terminated unexpectedly while processing job; max attempts exhausted.",
        "job.stale_processing_failed"
      );
      recovered += 1;
    } else {
      job.status = "failed";
      job.completedAt = new Date();
      job.errorMessage = "Orphaned stale job with missing post";
      await job.save();
      recovered += 1;
    }
  }

  return recovered;
}

/**
 * Processes due scheduled/queued publishing jobs for serverless cron execution
 * when no dedicated long-running BullMQ worker process is attached.
 */
export async function processDueScheduledJobs(limit = 25): Promise<{
  recovered: number;
  processed: number;
  succeeded: number;
  failed: number;
}> {
  const recovered = await recoverStaleProcessingJobs();
  const dueJobs = await PublishingJob.find({
    status: { $in: ["scheduled", "queued"] },
    scheduledFor: { $lte: new Date() },
  })
    .sort({ scheduledFor: 1 })
    .limit(limit);

  let succeeded = 0;
  let failed = 0;

  for (const job of dueJobs) {
    try {
      await executePublishingJob({
        publishingJobId: String(job._id),
        postId: String(job.postId),
        idempotencyKey: job.idempotencyKey,
      });
      const updated = await PublishingJob.findById(job._id).select("status");
      if (updated?.status === "published") {
        succeeded += 1;
      } else if (updated?.status === "failed") {
        failed += 1;
      }
    } catch (err) {
      failed += 1;
      logger.warn(
        { err: err instanceof Error ? err.message : String(err), publishingJobId: String(job._id) },
        "Cron publishing job attempt failed"
      );
    }
  }

  return {
    recovered,
    processed: dueJobs.length,
    succeeded,
    failed,
  };
}

// Register in-memory processor for local dev/test mode without Redis
registerInMemoryJobProcessor(executePublishingJob);
