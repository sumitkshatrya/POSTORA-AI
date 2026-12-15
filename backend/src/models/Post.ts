import mongoose, { Document, Schema, Types } from "mongoose";
import type { SocialPlatform } from "./SocialAccount.js";

export type PostStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "scheduled"
  | "queued"
  | "processing"
  | "published"
  | "failed";

export type ContentFormat = "post" | "carousel" | "reel_script" | "thread" | "article_teaser";

export type ClaimStatus = "verified" | "unsupported" | "needs_review" | "high_risk";

export interface IFactualClaim {
  claim: string;
  source: "business_profile" | "user_input" | "unverified";
  status?: ClaimStatus;
  warning?: string;
  explanation?: string;
}

export interface IPost extends Document {
  ownerId: Types.ObjectId;
  businessId: Types.ObjectId;
  title: string;
  platform: SocialPlatform;
  contentFormat: ContentFormat;
  status: PostStatus;
  caption: string;
  hashtags: string[];
  cta: string;
  headline: string;
  contentAngle: string;
  summary: string;
  suggestedTime: string;
  aiRationale: string;
  factualClaims: IFactualClaim[];
  mediaUrls: string[];
  generationMeta?: {
    provider?: string;
    model?: string;
    objective?: string;
    tone?: string;
    language?: string;
    topic?: string;
    targetAudience?: string;
    generatedAt?: Date;
    isFallback?: boolean;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    estimatedCostUsd?: number;
    providerError?: string;
  };
  currentVersion: number;
  approvalState: {
    lastApprovedAt?: Date;
    lastApprovedBy?: Types.ObjectId;
    lastApprovedVersion?: number;
    rejectionReason?: string;
    submittedAt?: Date;
  };
  scheduledAt?: Date;
  timezone: string;
  publishedAt?: Date;
  externalPostId?: string;
  externalPostUrl?: string;
  lastError?: string;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const factualClaimSchema = new Schema<IFactualClaim>(
  {
    claim: { type: String, required: true, trim: true },
    source: {
      type: String,
      enum: ["business_profile", "user_input", "unverified"],
      default: "unverified",
    },
    status: {
      type: String,
      enum: ["verified", "unsupported", "needs_review", "high_risk"],
    },
    warning: { type: String, trim: true },
    explanation: { type: String, trim: true },
  },
  { _id: false }
);

const postSchema = new Schema<IPost>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    platform: {
      type: String,
      enum: ["instagram", "facebook", "linkedin", "x"],
      required: true,
      index: true,
    },
    contentFormat: {
      type: String,
      enum: ["post", "carousel", "reel_script", "thread", "article_teaser"],
      default: "post",
    },
    status: {
      type: String,
      enum: [
        "draft",
        "pending_approval",
        "approved",
        "rejected",
        "scheduled",
        "queued",
        "processing",
        "published",
        "failed",
      ],
      default: "draft",
      index: true,
    },
    caption: { type: String, required: true, maxlength: 5000 },
    hashtags: { type: [String], default: [] },
    cta: { type: String, default: "", maxlength: 400 },
    headline: { type: String, default: "", maxlength: 300 },
    contentAngle: { type: String, default: "", maxlength: 500 },
    summary: { type: String, default: "", maxlength: 600 },
    suggestedTime: { type: String, default: "", maxlength: 160 },
    aiRationale: { type: String, default: "", maxlength: 1200 },
    factualClaims: { type: [factualClaimSchema], default: [] },
    mediaUrls: { type: [String], default: [] },
    generationMeta: {
      provider: { type: String },
      model: { type: String },
      objective: { type: String },
      tone: { type: String },
      language: { type: String },
      topic: { type: String },
      targetAudience: { type: String },
      generatedAt: { type: Date },
      isFallback: { type: Boolean, default: false },
      promptTokens: { type: Number },
      completionTokens: { type: Number },
      totalTokens: { type: Number },
      estimatedCostUsd: { type: Number },
      providerError: { type: String },
    },
    currentVersion: { type: Number, default: 1, min: 1 },
    approvalState: {
      lastApprovedAt: { type: Date },
      lastApprovedBy: { type: Schema.Types.ObjectId, ref: "User" },
      lastApprovedVersion: { type: Number },
      rejectionReason: { type: String },
      submittedAt: { type: Date },
    },
    scheduledAt: { type: Date, index: true },
    timezone: { type: String, default: "UTC" },
    publishedAt: { type: Date },
    externalPostId: { type: String },
    externalPostUrl: { type: String },
    lastError: { type: String },
    isDemo: { type: Boolean, default: false },
  },
  {
    collection: "posts",
    timestamps: true,
  }
);

postSchema.index({ ownerId: 1, businessId: 1, status: 1, createdAt: -1 });
postSchema.index({ businessId: 1, scheduledAt: 1 });
postSchema.index({ ownerId: 1, scheduledAt: 1 });
postSchema.index({ title: "text", caption: "text", headline: "text" });

export const Post = mongoose.model<IPost>("Post", postSchema);
