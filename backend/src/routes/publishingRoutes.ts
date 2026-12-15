import crypto from "crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { validateQuery } from "../middleware/validate.js";
import { PublishedPost } from "../models/PublishedPost.js";
import { PublishingJob } from "../models/PublishingJob.js";
import { processDueScheduledJobs, retryPublishingJob } from "../services/publishingService.js";
import { AppError } from "../utils/errors.js";

const router = Router();

function isAuthorizedCronRequest(req: Request): boolean {
  if (!env.CRON_SECRET) return false;
  const auth = req.header("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const token = auth.slice(7);
  const expectedBuf = Buffer.from(env.CRON_SECRET, "utf8");
  const tokenBuf = Buffer.from(token, "utf8");
  return tokenBuf.length === expectedBuf.length && crypto.timingSafeEqual(tokenBuf, expectedBuf);
}

async function handleCronDispatch(req: Request, res: Response, next: (err?: unknown) => void) {
  try {
    if (!env.CRON_SECRET) {
      throw new AppError(
        503,
        "CRON_NOT_CONFIGURED",
        "CRON_SECRET environment variable must be set to invoke publishing cron"
      );
    }
    if (!isAuthorizedCronRequest(req)) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid or missing cron authorization token");
    }

    const summary = await processDueScheduledJobs();
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

// Vercel Cron invokes GET; external schedulers may invoke GET or POST with Bearer CRON_SECRET
router.get("/cron", handleCronDispatch);
router.post("/cron", handleCronDispatch);

router.use(authenticate);

const historyQuerySchema = z.object({
  businessId: z.string().optional(),
  status: z.string().optional(),
  platform: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.get(
  "/history",
  validateQuery(historyQuerySchema),
  async (req: Request, res: Response, next) => {
    try {
      const { businessId, status, platform, page, limit } =
        req.query as unknown as z.infer<typeof historyQuerySchema>;

      const filter: Record<string, unknown> = { ownerId: req.user!._id };
      if (businessId) filter.businessId = businessId;
      if (status && status !== "all") filter.status = status;
      if (platform && platform !== "all") filter.platform = platform;

      const skip = (page - 1) * limit;
      const [jobs, total] = await Promise.all([
        PublishingJob.find(filter)
          .populate("postId", "title caption headline platform status mediaUrls externalPostId")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        PublishingJob.countDocuments(filter),
      ]);

      res.json({
        success: true,
        data: {
          jobs,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/jobs/:id", async (req: Request, res: Response, next) => {
  try {
    const job = await PublishingJob.findOne({
      _id: req.params.id,
      ownerId: req.user!._id,
    }).populate("postId");

    if (!job) {
      throw new AppError(404, "JOB_NOT_FOUND", "Publishing job not found");
    }

    const publishedPost = await PublishedPost.findOne({ publishingJobId: job._id });

    res.json({
      success: true,
      data: { job, publishedPost },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/jobs/:id/retry", async (req: Request, res: Response, next) => {
  try {
    const job = await PublishingJob.findOne({
      _id: req.params.id,
      ownerId: req.user!._id,
    });

    if (!job) {
      throw new AppError(404, "JOB_NOT_FOUND", "Publishing job not found");
    }

    const updated = await retryPublishingJob(job, req.user!);
    res.json({ success: true, data: { job: updated } });
  } catch (err) {
    next(err);
  }
});

export default router;
