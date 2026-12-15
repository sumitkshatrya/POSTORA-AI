import fs from "fs";
import path from "path";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import { Types } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { env, resolveUploadDir } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody, validateQuery } from "../middleware/validate.js";
import { ApprovalHistory } from "../models/ApprovalHistory.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { MediaAsset } from "../models/MediaAsset.js";
import { Post } from "../models/Post.js";
import { PostVersion } from "../models/PostVersion.js";
import { PublishingJob } from "../models/PublishingJob.js";
import { recordActivity } from "../services/activityService.js";
import {
  auditPostContentClaims,
  CONTENT_OBJECTIVES,
  generateStructuredContent,
  TONE_OPTIONS,
} from "../services/aiService.js";
import {
  applyPostEditWithApprovalGuard,
  approvePost,
  createInitialVersion,
  getOwnedPostOrThrow,
  rejectPost,
  restorePostVersion,
  submitPostForApproval,
} from "../services/approvalService.js";
import { cancelScheduledPost, scheduleOrPublishPost } from "../services/publishingService.js";
import { AppError } from "../utils/errors.js";

const router = Router();
router.use(["/content", "/media", "/posts"], authenticate);

// Secure image upload setup with magic-byte verification
const uploadDir = resolveUploadDir();
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MIME_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

function verifyImageMagicBytes(filePath: string, mimeType: string): boolean {
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead < 4) return false;

    if (mimeType === "image/png") {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mimeType === "image/jpeg") {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === "image/gif") {
      const head = buf.subarray(0, 4).toString("ascii");
      return head === "GIF8";
    }
    if (mimeType === "image/webp") {
      if (bytesRead < 12) return false;
      return (
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
      );
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = MIME_EXT[file.mimetype] || ".png";
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
    files: 4,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError(400, "UNSUPPORTED_MEDIA_TYPE", "Only PNG, JPG, WebP, and GIF images are allowed"));
      return;
    }
    cb(null, true);
  },
});

const safeMediaUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(val)) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Media URL must be an /uploads/... asset path or an http(s) URL" }
  );

const generateSchema = z.object({
  businessId: z.string().min(1),
  topic: z.string().trim().min(3).max(500),
  objective: z.enum(CONTENT_OBJECTIVES),
  targetAudience: z.string().trim().max(300).optional(),
  tone: z.enum(TONE_OPTIONS),
  platform: z.enum(["instagram", "facebook", "linkedin", "x"]),
  contentFormat: z
    .enum(["post", "carousel", "reel_script", "thread", "article_teaser"])
    .default("post"),
  language: z.string().trim().min(2).max(60).default("English"),
  ctaPreference: z.string().trim().max(300).optional(),
  keywords: z.array(z.string().trim().min(1)).max(15).optional(),
  alternateCount: z.number().int().min(1).max(3).default(1),
});

const createPostSchema = z.object({
  businessId: z.string().min(1),
  title: z.string().trim().min(2).max(180),
  platform: z.enum(["instagram", "facebook", "linkedin", "x"]),
  contentFormat: z
    .enum(["post", "carousel", "reel_script", "thread", "article_teaser"])
    .default("post"),
  caption: z.string().trim().min(1).max(5000),
  hashtags: z.array(z.string().trim()).default([]),
  cta: z.string().trim().max(400).default(""),
  headline: z.string().trim().max(300).default(""),
  contentAngle: z.string().trim().max(500).default(""),
  summary: z.string().trim().max(600).default(""),
  suggestedTime: z.string().trim().max(160).default(""),
  aiRationale: z.string().trim().max(1200).default(""),
  factualClaims: z
    .array(
      z.object({
        claim: z.string().min(1),
        source: z.enum(["business_profile", "user_input", "unverified"]),
        status: z.enum(["verified", "unsupported", "needs_review", "high_risk"]).optional(),
        warning: z.string().optional(),
        explanation: z.string().optional(),
      })
    )
    .default([]),
  mediaUrls: z.array(safeMediaUrlSchema).max(10).default([]),
  timezone: z.string().trim().default("UTC"),
  generationMeta: z
    .object({
      provider: z.string().optional(),
      model: z.string().optional(),
      objective: z.string().optional(),
      tone: z.string().optional(),
      language: z.string().optional(),
      topic: z.string().optional(),
      targetAudience: z.string().optional(),
      isFallback: z.boolean().optional(),
      promptTokens: z.number().optional(),
      completionTokens: z.number().optional(),
      totalTokens: z.number().optional(),
      estimatedCostUsd: z.number().optional(),
      providerError: z.string().optional(),
    })
    .optional(),
});

const updatePostSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  platform: z.enum(["instagram", "facebook", "linkedin", "x"]).optional(),
  contentFormat: z
    .enum(["post", "carousel", "reel_script", "thread", "article_teaser"])
    .optional(),
  caption: z.string().trim().min(1).max(5000).optional(),
  hashtags: z.array(z.string().trim()).optional(),
  cta: z.string().trim().max(400).optional(),
  headline: z.string().trim().max(300).optional(),
  contentAngle: z.string().trim().max(500).optional(),
  summary: z.string().trim().max(600).optional(),
  suggestedTime: z.string().trim().max(160).optional(),
  mediaUrls: z.array(safeMediaUrlSchema).max(10).optional(),
  timezone: z.string().trim().optional(),
  changeNote: z.string().trim().max(400).optional(),
});

const isoDateString = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), { message: "Invalid date format" });

const listPostsQuerySchema = z.object({
  businessId: z.string().optional(),
  status: z.string().optional(),
  platform: z.string().optional(),
  search: z.string().optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

const approvalActionSchema = z.object({
  comment: z.string().trim().max(1000).optional(),
});

const rejectActionSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
  actionType: z.enum(["rejected", "changes_requested"]).default("rejected"),
});

const scheduleSchema = z.object({
  scheduledAt: z.string().datetime(),
  timezone: z.string().trim().min(1).max(80).optional(),
});

router.post(
  "/content/generate",
  validateBody(generateSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const body = req.body as z.infer<typeof generateSchema>;

      const business = await BusinessProfile.findOne({
        _id: body.businessId,
        ownerId: user._id,
      });
      if (!business) {
        throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
      }

      const result = await generateStructuredContent({
        business,
        topic: body.topic,
        objective: body.objective,
        targetAudience: body.targetAudience,
        tone: body.tone,
        platform: body.platform,
        contentFormat: body.contentFormat,
        language: body.language,
        ctaPreference: body.ctaPreference,
        keywords: body.keywords,
        alternateCount: body.alternateCount,
      });

      await recordActivity({
        ownerId: user._id,
        businessId: business._id as Types.ObjectId,
        actorId: user._id,
        entityType: "post",
        action: "content.ai_generated",
        description: `Generated ${result.variants.length} ${body.platform} draft variant(s) on "${body.topic}"`,
      });

      res.json({
        success: true,
        data: {
          ...result,
          generatedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/media/upload", upload.single("file"), async (req: Request, res: Response, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, "MISSING_FILE", "No image file provided");
    }

    const isValidMagic = verifyImageMagicBytes(req.file.path, req.file.mimetype);
    if (!isValidMagic) {
      fs.unlink(req.file.path, () => {});
      throw new AppError(
        400,
        "INVALID_IMAGE_FILE",
        "Uploaded file signature does not match an allowed PNG, JPG, WebP, or GIF image"
      );
    }

    const businessIdRaw =
      typeof req.body?.businessId === "string" ? req.body.businessId.trim() : undefined;
    let validBusinessId: Types.ObjectId | undefined;
    if (businessIdRaw && Types.ObjectId.isValid(businessIdRaw)) {
      const owned = await BusinessProfile.exists({
        _id: new Types.ObjectId(businessIdRaw),
        ownerId: req.user!._id,
      });
      if (owned) validBusinessId = new Types.ObjectId(businessIdRaw);
    }

    const url = `/uploads/${req.file.filename}`;
    const asset = await MediaAsset.create({
      ownerId: req.user!._id,
      businessId: validBusinessId,
      filename: req.file.filename,
      originalName: req.file.originalname || req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      url,
    });

    res.status(201).json({
      success: true,
      data: {
        asset,
        url,
        filename: req.file.filename,
        size: req.file.size,
        mimeType: req.file.mimetype,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/media", async (req: Request, res: Response, next) => {
  try {
    const filter: Record<string, unknown> = { ownerId: req.user!._id };
    if (req.query.businessId && Types.ObjectId.isValid(String(req.query.businessId))) {
      filter.$or = [
        { businessId: new Types.ObjectId(String(req.query.businessId)) },
        { businessId: { $exists: false } },
      ];
    }
    const assets = await MediaAsset.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: { assets } });
  } catch (err) {
    next(err);
  }
});

router.delete("/media/:id", async (req: Request, res: Response, next) => {
  try {
    const asset = await MediaAsset.findOneAndDelete({
      _id: req.params.id,
      ownerId: req.user!._id,
    });
    if (!asset) {
      throw new AppError(404, "MEDIA_NOT_FOUND", "Media asset not found");
    }

    const filePath = path.join(uploadDir, path.basename(asset.filename));
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, () => {});
    }

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/posts",
  validateQuery(listPostsQuerySchema),
  async (req: Request, res: Response, next) => {
    try {
      const { businessId, status, platform, search, from, to, page, limit } =
        req.query as unknown as z.infer<typeof listPostsQuerySchema>;

      const filter: Record<string, unknown> = { ownerId: req.user!._id };
      if (businessId) {
        if (!Types.ObjectId.isValid(businessId)) {
          throw new AppError(400, "INVALID_IDENTIFIER", "Invalid businessId format");
        }
        filter.businessId = businessId;
      }
      if (status && status !== "all") {
        filter.status = status.includes(",") ? { $in: status.split(",") } : status;
      }
      if (platform && platform !== "all") {
        filter.platform = platform.includes(",") ? { $in: platform.split(",") } : platform;
      }
      if (from || to) {
        const range: Record<string, Date> = {};
        if (from) range.$gte = new Date(from);
        if (to) range.$lte = new Date(to);
        filter.scheduledAt = range;
      }
      if (search && search.trim()) {
        const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$or = [{ title: regex }, { caption: regex }, { headline: regex }];
      }

      const skip = (page - 1) * limit;
      const [posts, total] = await Promise.all([
        Post.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit),
        Post.countDocuments(filter),
      ]);

      res.json({
        success: true,
        data: {
          posts,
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

router.post("/posts", validateBody(createPostSchema), async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const body = req.body as z.infer<typeof createPostSchema>;

    const business = await BusinessProfile.findOne({
      _id: body.businessId,
      ownerId: user._id,
    });
    if (!business) {
      throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
    }

    // Server-side claim audit to prevent client-forged business_profile claims
    const auditedClaims = auditPostContentClaims(
      {
        headline: body.headline,
        caption: body.caption,
        cta: body.cta,
        factualClaims: body.factualClaims,
      },
      business,
      body.generationMeta?.topic || body.title
    );

    const post = await Post.create({
      ownerId: user._id,
      businessId: business._id,
      title: body.title,
      platform: body.platform,
      contentFormat: body.contentFormat,
      status: "draft",
      caption: body.caption,
      hashtags: body.hashtags
        .filter(Boolean)
        .map((h) => (h.startsWith("#") ? h : `#${h}`)),
      cta: body.cta,
      headline: body.headline,
      contentAngle: body.contentAngle,
      summary: body.summary,
      suggestedTime: body.suggestedTime,
      aiRationale: body.aiRationale,
      factualClaims: auditedClaims,
      mediaUrls: body.mediaUrls,
      timezone: body.timezone || user.timezone || "UTC",
      generationMeta: body.generationMeta
        ? { ...body.generationMeta, generatedAt: new Date() }
        : undefined,
      currentVersion: 1,
      isDemo: false,
    });

    await createInitialVersion(post, user);

    await recordActivity({
      ownerId: user._id,
      businessId: business._id as Types.ObjectId,
      actorId: user._id,
      entityType: "post",
      entityId: post._id as Types.ObjectId,
      action: "post.created",
      description: `Created draft "${post.title}" for ${post.platform}`,
    });

    res.status(201).json({ success: true, data: { post } });
  } catch (err) {
    next(err);
  }
});

router.get("/posts/:id", async (req: Request, res: Response, next) => {
  try {
    const post = await getOwnedPostOrThrow(String(req.params.id), req.user!._id as Types.ObjectId);
    const [versions, approvalHistory] = await Promise.all([
      PostVersion.find({ postId: post._id }).sort({ versionNumber: -1 }).limit(20),
      ApprovalHistory.find({ postId: post._id }).sort({ createdAt: -1 }).limit(30),
    ]);

    res.json({
      success: true,
      data: { post, versions, approvalHistory },
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/posts/:id",
  validateBody(updatePostSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
      const body = req.body as z.infer<typeof updatePostSchema>;

      const result = await applyPostEditWithApprovalGuard(post, user, body);

      res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/posts/:id/versions/:version/restore", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
    const versionNum = Number(req.params.version);
    if (!Number.isInteger(versionNum) || versionNum < 1) {
      throw new AppError(400, "INVALID_VERSION", "Invalid version number");
    }
    const result = await restorePostVersion(post, user, versionNum);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.delete("/posts/:id", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);

    if (post.status === "processing") {
      throw new AppError(
        409,
        "POST_PROCESSING",
        "Cannot delete a post while its publishing job is currently processing."
      );
    }

    if (["scheduled", "queued"].includes(post.status)) {
      await cancelScheduledPost(post, user);
    }

    await Promise.all([
      PostVersion.deleteMany({ postId: post._id }),
      ApprovalHistory.deleteMany({ postId: post._id }),
      PublishingJob.deleteMany({ postId: post._id, status: { $ne: "published" } }),
      PublishingJob.updateMany(
        { postId: post._id, status: "published" },
        { $set: { postTitleSnapshot: post.title } }
      ),
      Post.deleteOne({ _id: post._id }),
    ]);

    await recordActivity({
      ownerId: user._id,
      businessId: post.businessId,
      actorId: user._id,
      entityType: "post",
      entityId: post._id as Types.ObjectId,
      action: "post.deleted",
      description: `Deleted post "${post.title}"`,
    });

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

router.post("/posts/:id/duplicate", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const source = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);

    const copy = await Post.create({
      ownerId: user._id,
      businessId: source.businessId,
      title: `${source.title} (Copy)`,
      platform: source.platform,
      contentFormat: source.contentFormat,
      status: "draft",
      caption: source.caption,
      hashtags: source.hashtags,
      cta: source.cta,
      headline: source.headline,
      contentAngle: source.contentAngle,
      summary: source.summary,
      suggestedTime: source.suggestedTime,
      aiRationale: source.aiRationale,
      factualClaims: source.factualClaims,
      mediaUrls: source.mediaUrls,
      timezone: source.timezone,
      currentVersion: 1,
      isDemo: false,
    });

    await createInitialVersion(copy, user);

    await recordActivity({
      ownerId: user._id,
      businessId: copy.businessId,
      actorId: user._id,
      entityType: "post",
      entityId: copy._id as Types.ObjectId,
      action: "post.duplicated",
      description: `Duplicated "${source.title}" into new draft`,
    });

    res.status(201).json({ success: true, data: { post: copy } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/posts/:id/submit",
  validateBody(approvalActionSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
      const { comment } = req.body as z.infer<typeof approvalActionSchema>;
      const updated = await submitPostForApproval(post, user, comment);
      res.json({ success: true, data: { post: updated } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/posts/:id/approve",
  validateBody(approvalActionSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
      const { comment } = req.body as z.infer<typeof approvalActionSchema>;
      const updated = await approvePost(post, user, comment);
      res.json({ success: true, data: { post: updated } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/posts/:id/reject",
  validateBody(rejectActionSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
      const { reason, actionType } = req.body as z.infer<typeof rejectActionSchema>;
      const updated = await rejectPost(post, user, reason, actionType);
      res.json({ success: true, data: { post: updated } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/posts/:id/schedule",
  validateBody(scheduleSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
      const { scheduledAt, timezone } = req.body as z.infer<typeof scheduleSchema>;

      const result = await scheduleOrPublishPost({
        post,
        actor: user,
        scheduledAt: new Date(scheduledAt),
        timezone: timezone || post.timezone || user.timezone,
        immediate: false,
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/posts/:id/publish-now", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);

    const result = await scheduleOrPublishPost({
      post,
      actor: user,
      scheduledAt: new Date(),
      timezone: post.timezone || user.timezone,
      immediate: true,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post("/posts/:id/cancel", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const post = await getOwnedPostOrThrow(String(req.params.id), user._id as Types.ObjectId);
    const updated = await cancelScheduledPost(post, user);
    res.json({ success: true, data: { post: updated } });
  } catch (err) {
    next(err);
  }
});

export default router;
