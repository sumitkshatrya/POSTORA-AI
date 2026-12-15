import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { ApprovalHistory } from "../models/ApprovalHistory.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { Post } from "../models/Post.js";
import { PostVersion } from "../models/PostVersion.js";
import { PublishedPost } from "../models/PublishedPost.js";
import { PublishingJob } from "../models/PublishingJob.js";
import { SocialAccount } from "../models/SocialAccount.js";
import { User } from "../models/User.js";
import {
  closeQueueConnections,
  registerInMemoryJobProcessor,
} from "../queue/publishingQueue.js";
import { FacebookPublisher } from "../services/providers/FacebookPublisher.js";
import { InstagramPublisher } from "../services/providers/InstagramPublisher.js";
import {
  executePublishingJob,
  recoverStaleProcessingJobs,
} from "../services/publishingService.js";
import { encryptSecret } from "../utils/crypto.js";

const app = createApp();

async function setupWorkspace(role: "owner" | "editor" = "owner") {
  const email = `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@postora.test`;
  const reg = await request(app).post("/api/v1/auth/register").send({
    name: `User ${role}`,
    email,
    password: "Password123!",
    timezone: "UTC",
  });
  if (role !== "owner") {
    await User.updateOne({ email }, { $set: { role } });
  }
  const token = reg.body.data.token as string;
  const biz = await request(app)
    .post("/api/v1/business")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Alder & Co",
      description: "Modular architectural lighting designed in Chicago.",
      industry: "Architecture & Lighting",
      targetAudience: "Interior architects",
      brandVoice: "Precise and refined",
    });

  return { token, businessId: biz.body.data.business._id as string };
}

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.USE_IN_MEMORY_DB = "true";
  process.env.USE_IN_MEMORY_QUEUE = "true";
  registerInMemoryJobProcessor(async () => {});
  await connectDatabase();
});

afterAll(async () => {
  await closeQueueConnections();
  await disconnectDatabase();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    BusinessProfile.deleteMany({}),
    Post.deleteMany({}),
    PostVersion.deleteMany({}),
    ApprovalHistory.deleteMany({}),
    PublishingJob.deleteMany({}),
    PublishedPost.deleteMany({}),
    SocialAccount.deleteMany({}),
  ]);
});

describe("Approval Governance, Scheduling & Publishing Workflow", () => {
  it("enforces strict approval gates, invalidates approval after edit, and blocks rejected posts", async () => {
    const { token, businessId } = await setupWorkspace("owner");

    // 1. Create draft post
    const createRes = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "Brass Pendant Launch",
        platform: "linkedin",
        caption: "Introducing our spun-brass pendant series for architectural studios.",
        hashtags: ["#LightingDesign"],
        cta: "Request specification sheet",
        headline: "Architectural warmth in spun brass.",
      });
    expect(createRes.status).toBe(201);
    const postId = createRes.body.data.post._id as string;
    expect(createRes.body.data.post.status).toBe("draft");

    // 2. Scheduling a draft must fail
    const future = new Date(Date.now() + 3600_000).toISOString();
    const draftSched = await request(app)
      .post(`/api/v1/posts/${postId}/schedule`)
      .set("Authorization", `Bearer ${token}`)
      .send({ scheduledAt: future });
    expect(draftSched.status).toBe(409);

    // 3. Submit and Approve
    const submitRes = await request(app)
      .post(`/api/v1/posts/${postId}/submit`)
      .set("Authorization", `Bearer ${token}`)
      .send({ comment: "Ready for check" });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.post.status).toBe("pending_approval");

    const approveRes = await request(app)
      .post(`/api/v1/posts/${postId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .send({ comment: "Looks accurate" });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.post.status).toBe("approved");
    expect(approveRes.body.data.post.approvalState.lastApprovedVersion).toBe(1);

    // 4. Editing approved content invalidates prior approval and increments version
    const editRes = await request(app)
      .patch(`/api/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        caption: "Updated copy: Introducing our spun-brass pendant series for studios.",
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.approvalInvalidated).toBe(true);
    expect(editRes.body.data.post.status).toBe("draft");
    expect(editRes.body.data.post.currentVersion).toBe(2);

    // Attempting to schedule invalidated post fails
    const staleSched = await request(app)
      .post(`/api/v1/posts/${postId}/schedule`)
      .set("Authorization", `Bearer ${token}`)
      .send({ scheduledAt: future });
    expect(staleSched.status).toBe(409);

    // 5. Re-submit and Reject -> blocks publishing
    await request(app)
      .post(`/api/v1/posts/${postId}/submit`)
      .set("Authorization", `Bearer ${token}`)
      .send({});

    const rejectRes = await request(app)
      .post(`/api/v1/posts/${postId}/reject`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Needs updated lead time" });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.post.status).toBe("rejected");

    const rejectedPublish = await request(app)
      .post(`/api/v1/posts/${postId}/publish-now`)
      .set("Authorization", `Bearer ${token}`);
    expect(rejectedPublish.status).toBe(409);
    expect(rejectedPublish.body.error.code).toBe("POST_REJECTED");
  });

  it("prevents unauthorized editor roles from approving posts", async () => {
    const { token, businessId } = await setupWorkspace("editor");
    const created = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "Editor Draft",
        platform: "instagram",
        caption: "Draft authored by editor role.",
      });
    const postId = created.body.data.post._id as string;

    await request(app)
      .post(`/api/v1/posts/${postId}/submit`)
      .set("Authorization", `Bearer ${token}`)
      .send({});

    const approveAttempt = await request(app)
      .post(`/api/v1/posts/${postId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(approveAttempt.status).toBe(403);
    expect(approveAttempt.body.error.code).toBe("APPROVAL_FORBIDDEN");
  });

  it("prevents past scheduling, prevents duplicate active jobs, executes publishing, and supports retries", async () => {
    const { token, businessId } = await setupWorkspace("owner");

    const created = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "Failure & Retry Test",
        platform: "facebook",
        caption: "Initial post with [SIMULATE_PUBLISH_ERROR] marker.",
      });
    const postId = created.body.data.post._id as string;

    await request(app)
      .post(`/api/v1/posts/${postId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .send({});

    // Past scheduling must fail
    const pastTime = new Date(Date.now() - 3600_000).toISOString();
    const pastRes = await request(app)
      .post(`/api/v1/posts/${postId}/schedule`)
      .set("Authorization", `Bearer ${token}`)
      .send({ scheduledAt: pastTime });
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe("PAST_SCHEDULE_TIME");

    // Publish now queues job
    const pubNowRes = await request(app)
      .post(`/api/v1/posts/${postId}/publish-now`)
      .set("Authorization", `Bearer ${token}`);
    expect(pubNowRes.status).toBe(200);
    const jobId = pubNowRes.body.data.job._id as string;

    // Duplicate publish-now while queued must be blocked
    const dupRes = await request(app)
      .post(`/api/v1/posts/${postId}/publish-now`)
      .set("Authorization", `Bearer ${token}`);
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe("DUPLICATE_PUBLISHING_JOB");

    // Cancel auto-timer in test mode so we can deterministically step through worker execution
    const { cancelQueuedPublishingJob } = await import("../queue/publishingQueue.js");
    await cancelQueuedPublishingJob(pubNowRes.body.data.job.bullJobId);

    // Simulate worker attempts exhausting maxAttempts=3 -> fails cleanly
    await PublishingJob.updateOne({ _id: jobId }, { $set: { attempts: 2 } });
    await executePublishingJob({
      publishingJobId: jobId,
      postId,
      idempotencyKey: pubNowRes.body.data.job.idempotencyKey,
    });

    const failedJob = await PublishingJob.findById(jobId);
    expect(failedJob?.status).toBe("failed");

    // Fix the simulated failure marker, re-approve, and retry
    await Post.updateOne(
      { _id: postId },
      { $set: { caption: "Clean post ready for sandbox publishing." } }
    );
    const retryRes = await request(app)
      .post(`/api/v1/publishing/jobs/${jobId}/retry`)
      .set("Authorization", `Bearer ${token}`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.job.status).toBe("queued");

    await cancelQueuedPublishingJob(retryRes.body.data.job.bullJobId);
    await executePublishingJob({
      publishingJobId: jobId,
      postId,
      idempotencyKey: retryRes.body.data.job.idempotencyKey,
    });

    const publishedJob = await PublishingJob.findById(jobId);
    expect(publishedJob?.status).toBe("published");
    expect(publishedJob?.providerMode).toBe("mock_sandbox");

    const publishedRecord = await PublishedPost.findOne({ publishingJobId: jobId });
    expect(publishedRecord).toBeTruthy();

    const analyticsRes = await request(app)
      .get(`/api/v1/analytics/overview?businessId=${businessId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.totals.publishedPosts).toBe(1);
  });

  it("tests FacebookPublisher and InstagramPublisher sandbox success and error behavior", async () => {
    const fb = new FacebookPublisher();
    const ig = new InstagramPublisher();

    const okPost = new Post({
      ownerId: "507f1f77bcf86cd799439011",
      businessId: "507f1f77bcf86cd799439012",
      title: "Sandbox OK",
      platform: "facebook",
      caption: "Hello community",
      hashtags: ["#Craft"],
    });
    const fbOk = await fb.publish({ post: okPost, idempotencyKey: "key-fb-1" });
    expect(fbOk.success).toBe(true);
    expect(fbOk.providerMode).toBe("mock_sandbox");

    const errPost = new Post({
      ownerId: "507f1f77bcf86cd799439011",
      businessId: "507f1f77bcf86cd799439012",
      title: "Sandbox Err",
      platform: "instagram",
      caption: "Testing [SIMULATE_PUBLISH_ERROR]",
    });
    const igErr = await ig.publish({ post: errPost, idempotencyKey: "key-ig-1" });
    expect(igErr.success).toBe(false);
    expect(igErr.retryable).toBe(true);
  });

  it("cancels scheduled PublishingJobs when a post is edited or rejected, and recovers stale processing jobs", async () => {
    const { token, businessId } = await setupWorkspace("owner");

    const createRes = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "Scheduled Cancellation Test",
        platform: "linkedin",
        caption: "Initial approved scheduled copy.",
      });
    const postId = createRes.body.data.post._id as string;

    await request(app).post(`/api/v1/posts/${postId}/approve`).set("Authorization", `Bearer ${token}`).send({});

    const future = new Date(Date.now() + 2 * 3600_000).toISOString();
    const schedRes = await request(app)
      .post(`/api/v1/posts/${postId}/schedule`)
      .set("Authorization", `Bearer ${token}`)
      .send({ scheduledAt: future });
    expect(schedRes.status).toBe(200);
    const job1Id = schedRes.body.data.job._id as string;

    // Editing a scheduled post must cancel the pending PublishingJob
    const editRes = await request(app)
      .patch(`/api/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ caption: "Modified scheduled copy requiring re-approval." });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.approvalInvalidated).toBe(true);

    const job1AfterEdit = await PublishingJob.findById(job1Id);
    expect(job1AfterEdit?.status).toBe("cancelled");

    // Re-approve, re-schedule, then reject -> must cancel job2
    await request(app).post(`/api/v1/posts/${postId}/approve`).set("Authorization", `Bearer ${token}`).send({});
    const sched2Res = await request(app)
      .post(`/api/v1/posts/${postId}/schedule`)
      .set("Authorization", `Bearer ${token}`)
      .send({ scheduledAt: future });
    const job2Id = sched2Res.body.data.job._id as string;

    const rejectRes = await request(app)
      .post(`/api/v1/posts/${postId}/reject`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Campaign paused" });
    expect(rejectRes.status).toBe(200);

    const job2AfterReject = await PublishingJob.findById(job2Id);
    expect(job2AfterReject?.status).toBe("cancelled");

    // Version restore works & increments version
    const restoreRes = await request(app)
      .post(`/api/v1/posts/${postId}/versions/1/restore`)
      .set("Authorization", `Bearer ${token}`);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.post.currentVersion).toBe(3);

    // Stale processing recovery sweeps stuck jobs cleanly
    const reApprove = await request(app)
      .post(`/api/v1/posts/${postId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(reApprove.status).toBe(200);

    const pub3Res = await request(app)
      .post(`/api/v1/posts/${postId}/publish-now`)
      .set("Authorization", `Bearer ${token}`);
    expect(pub3Res.status).toBe(200);
    const job3Id = pub3Res.body.data.job._id as string;
    const { cancelQueuedPublishingJob } = await import("../queue/publishingQueue.js");
    await cancelQueuedPublishingJob(pub3Res.body.data.job.bullJobId);

    await PublishingJob.updateOne(
      { _id: job3Id },
      {
        $set: {
          status: "processing",
          attempts: 1,
          startedAt: new Date(Date.now() - 10 * 60 * 1000),
        },
      }
    );
    const recoveredCount = await recoverStaleProcessingJobs(5 * 60 * 1000);
    expect(recoveredCount).toBe(1);
    const job3Recovered = await PublishingJob.findById(job3Id);
    expect(job3Recovered?.status).toBe("queued");
  });

  it("fails loudly on OAuth token decryption error, blocks LinkedIn/X OAuth connect, and verifies /health", async () => {
    const healthRes = await request(app).get("/api/v1/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.checks.database).toBe("up");

    const { token, businessId } = await setupWorkspace("owner");

    // LinkedIn OAuth must be rejected explicitly
    const liOauth = await request(app)
      .post("/api/v1/social-accounts/connect")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        platform: "linkedin",
        accountName: "Test LI",
        handle: "@testli",
        connectionMode: "oauth",
        accessToken: "fake-token",
      });
    expect(liOauth.status).toBe(400);
    expect(liOauth.body.error.code).toBe("PROVIDER_OAUTH_NOT_IMPLEMENTED");

    // Facebook OAuth with corrupted encrypted token must fail instead of falling back to mock_sandbox
    const fbConnect = await request(app)
      .post("/api/v1/social-accounts/connect")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        platform: "facebook",
        accountName: "Test FB",
        handle: "@testfb",
        externalAccountId: "123456",
        connectionMode: "oauth",
        accessToken: encryptSecret("initial-token"),
      });
    expect(fbConnect.status).toBe(201);
    const accountId = fbConnect.body.data.account._id as string;
    await SocialAccount.updateOne(
      { _id: accountId },
      { $set: { encryptedAccessToken: "corrupted:cipher:text" } }
    );

    const postRes = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "OAuth Decrypt Guard Test",
        platform: "facebook",
        caption: "Testing OAuth decryption guard.",
      });
    const postId = postRes.body.data.post._id as string;
    await request(app).post(`/api/v1/posts/${postId}/approve`).set("Authorization", `Bearer ${token}`).send({});

    const pubRes = await request(app)
      .post(`/api/v1/posts/${postId}/publish-now`)
      .set("Authorization", `Bearer ${token}`);
    const jobId = pubRes.body.data.job._id as string;
    const { cancelQueuedPublishingJob } = await import("../queue/publishingQueue.js");
    await cancelQueuedPublishingJob(pubRes.body.data.job.bullJobId);

    await executePublishingJob({
      publishingJobId: jobId,
      postId,
      idempotencyKey: pubRes.body.data.job.idempotencyKey,
    });

    const failedJob = await PublishingJob.findById(jobId);
    expect(failedJob?.status).toBe("failed");
    expect(failedJob?.errorMessage).toContain("decrypt");

    // Deleting a processing post must be blocked with 409 POST_PROCESSING
    await Post.updateOne({ _id: postId }, { $set: { status: "processing" } });
    const delProcessing = await request(app)
      .delete(`/api/v1/posts/${postId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(delProcessing.status).toBe(409);
    expect(delProcessing.body.error.code).toBe("POST_PROCESSING");
  });

  it("secures /publishing/cron with CRON_SECRET and publishes due scheduled jobs", async () => {
    const { token, businessId } = await setupWorkspace("owner");
    const { env } = await import("../config/env.js");
    const originalSecret = env.CRON_SECRET;

    try {
      env.CRON_SECRET = "";
      const unconfigured = await request(app).get("/api/v1/publishing/cron");
      expect(unconfigured.status).toBe(503);

      env.CRON_SECRET = "test-cron-secret-123";
      const unauthorized = await request(app)
        .get("/api/v1/publishing/cron")
        .set("Authorization", "Bearer wrong-secret");
      expect(unauthorized.status).toBe(401);

      const postRes = await request(app)
        .post("/api/v1/posts")
        .set("Authorization", `Bearer ${token}`)
        .send({
          businessId,
          title: "Cron Due Post",
          platform: "linkedin",
          caption: "Scheduled via cron test.",
        });
      const postId = postRes.body.data.post._id as string;
      await request(app).post(`/api/v1/posts/${postId}/approve`).set("Authorization", `Bearer ${token}`).send({});

      const future = new Date(Date.now() + 3600_000).toISOString();
      const schedRes = await request(app)
        .post(`/api/v1/posts/${postId}/schedule`)
        .set("Authorization", `Bearer ${token}`)
        .send({ scheduledAt: future });
      const jobId = schedRes.body.data.job._id as string;

      const { cancelQueuedPublishingJob } = await import("../queue/publishingQueue.js");
      await cancelQueuedPublishingJob(schedRes.body.data.job.bullJobId);

      // Make the job due now
      await PublishingJob.updateOne({ _id: jobId }, { $set: { scheduledFor: new Date(Date.now() - 1000) } });

      const cronRes = await request(app)
        .get("/api/v1/publishing/cron")
        .set("Authorization", "Bearer test-cron-secret-123");
      expect(cronRes.status).toBe(200);
      expect(cronRes.body.data.processed).toBe(1);
      expect(cronRes.body.data.succeeded).toBe(1);

      const updatedPost = await Post.findById(postId);
      expect(updatedPost?.status).toBe("published");
    } finally {
      env.CRON_SECRET = originalSecret;
    }
  });
});
