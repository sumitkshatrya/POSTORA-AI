import { Types } from "mongoose";
import { ApprovalHistory } from "../models/ApprovalHistory.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { Post, type IPost, type PostStatus } from "../models/Post.js";
import { PostVersion } from "../models/PostVersion.js";
import { PublishingJob } from "../models/PublishingJob.js";
import type { IUser } from "../models/User.js";
import { cancelQueuedPublishingJob } from "../queue/publishingQueue.js";
import { AppError } from "../utils/errors.js";
import { recordActivity } from "./activityService.js";
import { auditPostContentClaims } from "./aiService.js";

const APPROVER_ROLES = new Set(["owner", "reviewer"]);

export function assertCanReview(user: IUser): void {
  if (!APPROVER_ROLES.has(user.role)) {
    throw new AppError(
      403,
      "APPROVAL_FORBIDDEN",
      "Only workspace owners or designated reviewers can approve or reject posts"
    );
  }
}

export function isPostCurrentlyApproved(post: IPost): boolean {
  if (post.status !== "approved" && post.status !== "scheduled") {
    return false;
  }
  return (
    typeof post.approvalState?.lastApprovedVersion === "number" &&
    post.approvalState.lastApprovedVersion === post.currentVersion
  );
}

export async function submitPostForApproval(
  post: IPost,
  actor: IUser,
  comment?: string
): Promise<IPost> {
  const allowedFrom: PostStatus[] = ["draft", "rejected"];
  if (!allowedFrom.includes(post.status)) {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      `Cannot submit post from '${post.status}' status. Only drafts or rejected posts can be submitted.`
    );
  }

  const fromStatus = post.status;
  post.status = "pending_approval";
  post.approvalState = {
    ...post.approvalState,
    submittedAt: new Date(),
    rejectionReason: undefined,
  };
  await post.save();

  await ApprovalHistory.create({
    ownerId: post.ownerId,
    postId: post._id,
    businessId: post.businessId,
    actorId: actor._id,
    actorName: actor.name,
    action: "submitted",
    fromStatus,
    toStatus: "pending_approval",
    comment,
    postVersion: post.currentVersion,
  });

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "approval",
    entityId: post._id as Types.ObjectId,
    action: "post.submitted_for_approval",
    description: `Submitted "${post.title}" (v${post.currentVersion}) for approval`,
  });

  return post;
}

export async function approvePost(
  post: IPost,
  actor: IUser,
  comment?: string
): Promise<IPost> {
  assertCanReview(actor);

  if (post.status !== "pending_approval" && post.status !== "draft") {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      `Post must be pending approval or draft to approve (current: '${post.status}')`
    );
  }

  const fromStatus = post.status;
  post.status = "approved";
  post.approvalState = {
    ...post.approvalState,
    lastApprovedAt: new Date(),
    lastApprovedBy: actor._id as Types.ObjectId,
    lastApprovedVersion: post.currentVersion,
    rejectionReason: undefined,
  };
  await post.save();

  await ApprovalHistory.create({
    ownerId: post.ownerId,
    postId: post._id,
    businessId: post.businessId,
    actorId: actor._id,
    actorName: actor.name,
    action: "approved",
    fromStatus,
    toStatus: "approved",
    comment,
    postVersion: post.currentVersion,
  });

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "approval",
    entityId: post._id as Types.ObjectId,
    action: "post.approved",
    description: `Approved "${post.title}" (v${post.currentVersion})`,
  });

  return post;
}

async function cancelPendingJobsForPost(
  postId: Types.ObjectId,
  eventName: string,
  detail: string
): Promise<void> {
  const pendingJobs = await PublishingJob.find({
    postId,
    status: { $in: ["scheduled", "queued"] },
  });

  for (const job of pendingJobs) {
    await cancelQueuedPublishingJob(job.bullJobId);
    job.status = "cancelled";
    job.eventLog.push({
      timestamp: new Date(),
      level: "info",
      event: eventName,
      detail,
    });
    if (job.eventLog.length > 50) {
      job.eventLog = job.eventLog.slice(-50);
    }
    await job.save();
  }
}

export async function rejectPost(
  post: IPost,
  actor: IUser,
  reason: string,
  actionType: "rejected" | "changes_requested" = "rejected"
): Promise<IPost> {
  assertCanReview(actor);

  if (!["pending_approval", "approved", "scheduled"].includes(post.status)) {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      `Cannot reject post from '${post.status}' status`
    );
  }

  const fromStatus = post.status;
  if (fromStatus === "scheduled") {
    await cancelPendingJobsForPost(
      post._id as Types.ObjectId,
      "job.cancelled_by_rejection",
      `Cancelled because post was ${actionType} by ${actor.email}: ${reason}`
    );
  }

  post.status = "rejected";
  post.scheduledAt = undefined;
  post.approvalState = {
    lastApprovedAt: undefined,
    lastApprovedBy: undefined,
    lastApprovedVersion: undefined,
    rejectionReason: reason,
    submittedAt: post.approvalState?.submittedAt,
  };
  await post.save();

  await ApprovalHistory.create({
    ownerId: post.ownerId,
    postId: post._id,
    businessId: post.businessId,
    actorId: actor._id,
    actorName: actor.name,
    action: actionType,
    fromStatus,
    toStatus: "rejected",
    comment: reason,
    postVersion: post.currentVersion,
  });

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "approval",
    entityId: post._id as Types.ObjectId,
    action: "post.rejected",
    description: `Rejected "${post.title}": ${reason}`,
  });

  return post;
}

export interface EditPostFields {
  title?: string;
  caption?: string;
  hashtags?: string[];
  cta?: string;
  headline?: string;
  contentAngle?: string;
  summary?: string;
  suggestedTime?: string;
  mediaUrls?: string[];
  platform?: IPost["platform"];
  contentFormat?: IPost["contentFormat"];
  timezone?: string;
  changeNote?: string;
}

export async function applyPostEditWithApprovalGuard(
  post: IPost,
  actor: IUser,
  updates: EditPostFields
): Promise<{ post: IPost; approvalInvalidated: boolean }> {
  if (["queued", "processing", "published"].includes(post.status)) {
    throw new AppError(
      409,
      "POST_LOCKED",
      `Posts in '${post.status}' status cannot be edited directly. Duplicate the post instead.`
    );
  }

  const contentFieldsChanged =
    (updates.caption !== undefined && updates.caption !== post.caption) ||
    (updates.headline !== undefined && updates.headline !== post.headline) ||
    (updates.cta !== undefined && updates.cta !== post.cta) ||
    (updates.platform !== undefined && updates.platform !== post.platform) ||
    (updates.contentFormat !== undefined && updates.contentFormat !== post.contentFormat) ||
    (updates.hashtags !== undefined &&
      JSON.stringify(updates.hashtags) !== JSON.stringify(post.hashtags)) ||
    (updates.mediaUrls !== undefined &&
      JSON.stringify(updates.mediaUrls) !== JSON.stringify(post.mediaUrls));

  const wasApprovedOrScheduled =
    post.status === "approved" ||
    post.status === "scheduled" ||
    post.status === "pending_approval";

  if (updates.title !== undefined) post.title = updates.title;
  if (updates.caption !== undefined) post.caption = updates.caption;
  if (updates.hashtags !== undefined) {
    post.hashtags = updates.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`));
  }
  if (updates.cta !== undefined) post.cta = updates.cta;
  if (updates.headline !== undefined) post.headline = updates.headline;
  if (updates.contentAngle !== undefined) post.contentAngle = updates.contentAngle;
  if (updates.summary !== undefined) post.summary = updates.summary;
  if (updates.suggestedTime !== undefined) post.suggestedTime = updates.suggestedTime;
  if (updates.mediaUrls !== undefined) post.mediaUrls = updates.mediaUrls;
  if (updates.platform !== undefined) post.platform = updates.platform;
  if (updates.contentFormat !== undefined) post.contentFormat = updates.contentFormat;
  if (updates.timezone !== undefined) post.timezone = updates.timezone;

  let approvalInvalidated = false;

  if (contentFieldsChanged) {
    const business = await BusinessProfile.findById(post.businessId);
    if (business) {
      post.factualClaims = auditPostContentClaims(
        {
          headline: post.headline,
          caption: post.caption,
          cta: post.cta,
          factualClaims: post.factualClaims,
        },
        business,
        post.generationMeta?.topic || post.title
      );
    }

    post.currentVersion += 1;

    await PostVersion.create({
      postId: post._id,
      businessId: post.businessId,
      editorId: actor._id,
      versionNumber: post.currentVersion,
      title: post.title,
      contentFormat: post.contentFormat,
      caption: post.caption,
      hashtags: post.hashtags,
      cta: post.cta,
      headline: post.headline,
      mediaUrls: post.mediaUrls,
      changeNote: updates.changeNote || "Edited in Content Studio",
    });

    if (wasApprovedOrScheduled) {
      const fromStatus = post.status;
      if (fromStatus === "scheduled") {
        await cancelPendingJobsForPost(
          post._id as Types.ObjectId,
          "job.cancelled_by_edit",
          `Cancelled because post v${post.currentVersion} was edited after scheduling`
        );
      }
      post.status = "draft";
      post.scheduledAt = undefined;
      post.approvalState = {
        ...post.approvalState,
        lastApprovedAt: undefined,
        lastApprovedBy: undefined,
        lastApprovedVersion: undefined,
      };
      approvalInvalidated = true;

      await ApprovalHistory.create({
        ownerId: post.ownerId,
        postId: post._id,
        businessId: post.businessId,
        actorId: actor._id,
        actorName: actor.name,
        action: "invalidated_by_edit",
        fromStatus,
        toStatus: "draft",
        comment: "Content edited after approval/submission; approval reset to draft.",
        postVersion: post.currentVersion,
      });
    } else if (post.status === "rejected") {
      post.status = "draft";
    }
  }

  await post.save();

  await recordActivity({
    ownerId: post.ownerId,
    businessId: post.businessId,
    actorId: actor._id,
    entityType: "post",
    entityId: post._id as Types.ObjectId,
    action: approvalInvalidated ? "post.edited_approval_reset" : "post.edited",
    description: approvalInvalidated
      ? `Edited "${post.title}" (v${post.currentVersion}) — previous approval invalidated`
      : `Updated "${post.title}" (v${post.currentVersion})`,
  });

  return { post, approvalInvalidated };
}

export async function createInitialVersion(post: IPost, actor: IUser): Promise<void> {
  await PostVersion.create({
    postId: post._id,
    businessId: post.businessId,
    editorId: actor._id,
    versionNumber: post.currentVersion,
    title: post.title,
    contentFormat: post.contentFormat,
    caption: post.caption,
    hashtags: post.hashtags,
    cta: post.cta,
    headline: post.headline,
    mediaUrls: post.mediaUrls,
    changeNote: "Initial draft created",
  });
}

export async function restorePostVersion(
  post: IPost,
  actor: IUser,
  versionNumber: number
): Promise<{ post: IPost; approvalInvalidated: boolean }> {
  const version = await PostVersion.findOne({ postId: post._id, versionNumber });
  if (!version) {
    throw new AppError(404, "VERSION_NOT_FOUND", `Version v${versionNumber} not found`);
  }

  return applyPostEditWithApprovalGuard(post, actor, {
    ...(version.title ? { title: version.title } : {}),
    caption: version.caption,
    hashtags: version.hashtags,
    cta: version.cta,
    headline: version.headline,
    mediaUrls: version.mediaUrls,
    contentFormat: version.contentFormat || post.contentFormat,
    changeNote: `Restored from version v${versionNumber}`,
  });
}

export async function getOwnedPostOrThrow(postId: string, ownerId: Types.ObjectId): Promise<IPost> {
  const post = await Post.findOne({ _id: postId, ownerId });
  if (!post) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found");
  }
  return post;
}
