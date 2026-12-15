import fs from "fs";
import path from "path";
import { Router, type Request, type Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { resolveUploadDir } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { ActivityLog } from "../models/ActivityLog.js";
import { ApprovalHistory } from "../models/ApprovalHistory.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { MediaAsset } from "../models/MediaAsset.js";
import { Post } from "../models/Post.js";
import { PostVersion } from "../models/PostVersion.js";
import { PublishedPost } from "../models/PublishedPost.js";
import { PublishingJob } from "../models/PublishingJob.js";
import { SocialAccount } from "../models/SocialAccount.js";
import { cancelQueuedPublishingJob } from "../queue/publishingQueue.js";
import { recordActivity } from "../services/activityService.js";
import { AppError } from "../utils/errors.js";

const router = Router();

const brandFactSchema = z.object({
  statement: z.string().trim().min(3).max(500),
  category: z.string().trim().min(1).max(60).default("general"),
  sourceUrl: z.string().trim().max(300).optional().or(z.literal("")),
  verified: z.boolean().default(true),
});

const businessSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(2000),
  industry: z.string().trim().min(2).max(120),
  website: z.string().trim().max(300).optional().or(z.literal("")),
  productsAndServices: z.array(z.string().trim().min(1)).default([]),
  brandFacts: z.array(brandFactSchema).max(50).default([]),
  restrictedClaims: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
  targetAudience: z.string().trim().min(3).max(500),
  brandVoice: z.string().trim().min(2).max(300),
  preferredLanguage: z.string().trim().min(2).max(60).default("English"),
  brandKeywords: z.array(z.string().trim().min(1)).default([]),
  socialGoals: z.array(z.string().trim().min(1)).default([]),
});

const updateBusinessSchema = businessSchema.partial();

router.use(authenticate);

router.get("/", async (req: Request, res: Response, next) => {
  try {
    const businesses = await BusinessProfile.find({ ownerId: req.user!._id }).sort({
      createdAt: -1,
    });
    res.json({ success: true, data: { businesses } });
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(businessSchema), async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const body = req.body as z.infer<typeof businessSchema>;

    const business = await BusinessProfile.create({
      ...body,
      ownerId: user._id,
      isDemo: false,
    });

    if (!user.onboardingCompleted) {
      user.onboardingCompleted = true;
      await user.save();
    }

    await recordActivity({
      ownerId: user._id,
      businessId: business._id as Types.ObjectId,
      actorId: user._id,
      entityType: "business",
      entityId: business._id as Types.ObjectId,
      action: "business.created",
      description: `Created brand workspace "${business.name}"`,
    });

    res.status(201).json({ success: true, data: { business, user } });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req: Request, res: Response, next) => {
  try {
    const business = await BusinessProfile.findOne({
      _id: req.params.id,
      ownerId: req.user!._id,
    });
    if (!business) {
      throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
    }
    res.json({ success: true, data: { business } });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id",
  validateBody(updateBusinessSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const body = req.body as z.infer<typeof updateBusinessSchema>;
      const business = await BusinessProfile.findOneAndUpdate(
        { _id: req.params.id, ownerId: user._id },
        { $set: body },
        { new: true, runValidators: true }
      );

      if (!business) {
        throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
      }

      await recordActivity({
        ownerId: user._id,
        businessId: business._id as Types.ObjectId,
        actorId: user._id,
        entityType: "business",
        entityId: business._id as Types.ObjectId,
        action: "business.updated",
        description: `Updated brand profile for "${business.name}"`,
      });

      res.json({ success: true, data: { business } });
    } catch (err) {
      next(err);
    }
  }
);

router.delete("/:id", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const business = await BusinessProfile.findOne({
      _id: req.params.id,
      ownerId: user._id,
    });
    if (!business) {
      throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
    }

    const processingExists = await Post.exists({
      businessId: business._id,
      ownerId: user._id,
      status: "processing",
    });
    if (processingExists) {
      throw new AppError(
        409,
        "WORKSPACE_JOB_PROCESSING",
        "Cannot delete workspace while a publishing job is currently processing."
      );
    }

    const activeJobs = await PublishingJob.find({
      businessId: business._id,
      ownerId: user._id,
      status: { $in: ["scheduled", "queued"] },
    });
    for (const job of activeJobs) {
      await cancelQueuedPublishingJob(job.bullJobId);
    }

    const mediaAssets = await MediaAsset.find({
      businessId: business._id,
      ownerId: user._id,
    }).select("filename");
    const uploadDir = resolveUploadDir();
    for (const asset of mediaAssets) {
      const filePath = path.join(uploadDir, path.basename(asset.filename));
      if (fs.existsSync(filePath)) {
        fs.unlink(filePath, () => {});
      }
    }

    await Promise.all([
      PostVersion.deleteMany({ businessId: business._id }),
      ApprovalHistory.deleteMany({ businessId: business._id }),
      PublishingJob.deleteMany({ businessId: business._id, ownerId: user._id }),
      PublishedPost.deleteMany({ businessId: business._id, ownerId: user._id }),
      Post.deleteMany({ businessId: business._id, ownerId: user._id }),
      SocialAccount.deleteMany({ businessId: business._id, ownerId: user._id }),
      MediaAsset.deleteMany({ businessId: business._id, ownerId: user._id }),
      ActivityLog.deleteMany({ businessId: business._id, ownerId: user._id }),
      BusinessProfile.deleteOne({ _id: business._id, ownerId: user._id }),
    ]);

    await recordActivity({
      ownerId: user._id,
      actorId: user._id,
      entityType: "business",
      entityId: business._id as Types.ObjectId,
      action: "business.deleted",
      description: `Deleted brand workspace "${business.name}"`,
    });

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

export default router;
