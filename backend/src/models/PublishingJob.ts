import mongoose, { Document, Schema, Types } from "mongoose";
import type { SocialPlatform } from "./SocialAccount.js";

export type PublishingJobStatus =
  | "scheduled"
  | "queued"
  | "processing"
  | "published"
  | "failed"
  | "cancelled";

export interface IJobEvent {
  timestamp: Date;
  level: "info" | "warn" | "error";
  event: string;
  detail?: string;
}

export interface IPublishingJob extends Document {
  postId: Types.ObjectId;
  postTitleSnapshot?: string;
  businessId: Types.ObjectId;
  ownerId: Types.ObjectId;
  socialAccountId?: Types.ObjectId;
  platform: SocialPlatform;
  idempotencyKey: string;
  bullJobId?: string;
  status: PublishingJobStatus;
  scheduledFor: Date;
  attempts: number;
  maxAttempts: number;
  startedAt?: Date;
  completedAt?: Date;
  providerMode: "live_meta" | "mock_sandbox";
  providerResponse?: Record<string, unknown>;
  errorMessage?: string;
  eventLog: IJobEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const jobEventSchema = new Schema<IJobEvent>(
  {
    timestamp: { type: Date, default: Date.now },
    level: { type: String, enum: ["info", "warn", "error"], default: "info" },
    event: { type: String, required: true },
    detail: { type: String },
  },
  { _id: false }
);

const publishingJobSchema = new Schema<IPublishingJob>(
  {
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true, index: true },
    postTitleSnapshot: { type: String, trim: true, maxlength: 180 },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
      index: true,
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    socialAccountId: { type: Schema.Types.ObjectId, ref: "SocialAccount" },
    platform: {
      type: String,
      enum: ["instagram", "facebook", "linkedin", "x"],
      required: true,
    },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    bullJobId: { type: String, index: true },
    status: {
      type: String,
      enum: ["scheduled", "queued", "processing", "published", "failed", "cancelled"],
      default: "scheduled",
      index: true,
    },
    scheduledFor: { type: Date, required: true, index: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    startedAt: { type: Date },
    completedAt: { type: Date },
    providerMode: {
      type: String,
      enum: ["live_meta", "mock_sandbox"],
      default: "mock_sandbox",
    },
    providerResponse: { type: Schema.Types.Mixed },
    errorMessage: { type: String },
    eventLog: { type: [jobEventSchema], default: [] },
  },
  {
    collection: "publishingJobs",
    timestamps: true,
  }
);

publishingJobSchema.index({ ownerId: 1, businessId: 1, createdAt: -1 });
publishingJobSchema.index({ status: 1, scheduledFor: 1 });
publishingJobSchema.index({ status: 1, startedAt: 1 });

export const PublishingJob = mongoose.model<IPublishingJob>("PublishingJob", publishingJobSchema);
