import { Router, type Request, type Response } from "express";
import { Types } from "mongoose";
import { authenticate } from "../middleware/auth.js";
import { ActivityLog } from "../models/ActivityLog.js";
import { ApprovalHistory } from "../models/ApprovalHistory.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { Post } from "../models/Post.js";
import { PublishedPost } from "../models/PublishedPost.js";
import { AppError } from "../utils/errors.js";

const router = Router();
router.use(authenticate);

router.get("/overview", async (req: Request, res: Response, next) => {
  try {
    const ownerId = req.user!._id as Types.ObjectId;
    const rawBusinessId = req.query.businessId ? String(req.query.businessId).trim() : undefined;
    const rawDays = Number(req.query.days || 30);
    const days = [7, 30, 90].includes(rawDays) ? rawDays : 30;

    const match: Record<string, unknown> = { ownerId };
    if (rawBusinessId) {
      if (!Types.ObjectId.isValid(rawBusinessId)) {
        throw new AppError(400, "INVALID_IDENTIFIER", "Invalid businessId format");
      }
      const ownedBusiness = await BusinessProfile.exists({
        _id: new Types.ObjectId(rawBusinessId),
        ownerId,
      });
      if (!ownedBusiness) {
        throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
      }
      match.businessId = new Types.ObjectId(rawBusinessId);
    }

    const ownedPostIds = await Post.find(match).distinct("_id");
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [
      statusCountsRaw,
      platformCountsRaw,
      approvalCountsRaw,
      timelineRaw,
      upcomingPosts,
      recentActivity,
      recentPublished,
    ] = await Promise.all([
      Post.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Post.aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: "$platform", count: { $sum: 1 } } },
      ]),
      ApprovalHistory.aggregate<{ _id: string; count: number }>([
        {
          $match: {
            ...(match.businessId ? { businessId: match.businessId } : {}),
            $or: [
              { ownerId },
              { ownerId: { $exists: false }, postId: { $in: ownedPostIds } },
            ],
            action: { $in: ["approved", "rejected", "changes_requested"] },
          },
        },
        { $group: { _id: "$action", count: { $sum: 1 } } },
      ]),
      Post.aggregate<{ _id: { date: string; status: string }; count: number }>([
        {
          $match: {
            ...match,
            createdAt: { $gte: sinceDate },
          },
        },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              status: "$status",
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.date": 1 } },
      ]),
      Post.find({
        ...match,
        status: { $in: ["scheduled", "queued"] },
      })
        .sort({ scheduledAt: 1 })
        .limit(8)
        .select("title platform status scheduledAt timezone headline"),
      ActivityLog.find({
        ownerId,
        ...(match.businessId ? { businessId: match.businessId } : {}),
      })
        .sort({ createdAt: -1 })
        .limit(12),
      PublishedPost.find(match)
        .sort({ publishedAt: -1 })
        .limit(10)
        .select("platform providerMode externalPostId externalUrl publishedAt snapshotCaption metrics"),
    ]);

    const byStatus: Record<string, number> = {
      draft: 0,
      pending_approval: 0,
      approved: 0,
      rejected: 0,
      scheduled: 0,
      queued: 0,
      processing: 0,
      published: 0,
      failed: 0,
    };
    let totalPosts = 0;
    for (const row of statusCountsRaw) {
      byStatus[row._id] = row.count;
      totalPosts += row.count;
    }

    const platformMap: Record<string, number> = {
      instagram: 0,
      facebook: 0,
      linkedin: 0,
      x: 0,
    };
    for (const row of platformCountsRaw) {
      platformMap[row._id] = row.count;
    }

    const platformDistribution = Object.entries(platformMap).map(([platform, count]) => ({
      platform,
      count,
    }));

    let approvedDecisions = 0;
    let rejectedDecisions = 0;
    for (const row of approvalCountsRaw) {
      if (row._id === "approved") approvedDecisions += row.count;
      if (row._id === "rejected" || row._id === "changes_requested") {
        rejectedDecisions += row.count;
      }
    }
    const totalDecisions = approvedDecisions + rejectedDecisions;
    const approvalRate =
      totalDecisions > 0 ? Math.round((approvedDecisions / totalDecisions) * 100) : null;

    const activityByDayMap = new Map<
      string,
      { date: string; created: number; published: number; scheduled: number }
    >();
    for (const item of timelineRaw) {
      const date = item._id.date;
      const existing = activityByDayMap.get(date) || {
        date,
        created: 0,
        published: 0,
        scheduled: 0,
      };
      existing.created += item.count;
      if (item._id.status === "published") existing.published += item.count;
      if (item._id.status === "scheduled" || item._id.status === "queued") {
        existing.scheduled += item.count;
      }
      activityByDayMap.set(date, existing);
    }

    res.json({
      success: true,
      data: {
        days,
        totals: {
          totalPosts,
          drafts: byStatus.draft,
          pendingApproval: byStatus.pending_approval,
          approved: byStatus.approved,
          rejected: byStatus.rejected,
          scheduledPosts: byStatus.scheduled + byStatus.queued,
          publishedPosts: byStatus.published,
          failedPosts: byStatus.failed,
          approvalRate,
          approvalDecisionsCount: totalDecisions,
        },
        byStatus,
        platformDistribution,
        activityOverTime: Array.from(activityByDayMap.values()),
        upcomingPosts,
        recentActivity,
        recentPublished,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
