import mongoose, { Document, Schema, Types } from "mongoose";
import type { SocialPlatform } from "./SocialAccount.js";

export interface IPublishedPost extends Document {
  postId: Types.ObjectId;
  publishingJobId: Types.ObjectId;
  businessId: Types.ObjectId;
  ownerId: Types.ObjectId;
  platform: SocialPlatform;
  providerMode: "live_meta" | "mock_sandbox";
  externalPostId: string;
  externalUrl?: string;
  publishedAt: Date;
  snapshotCaption: string;
  snapshotHashtags: string[];
  metrics?: {
    source: "platform_api" | "demo_sample";
    impressions?: number;
    likes?: number;
    comments?: number;
    shares?: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const publishedPostSchema = new Schema<IPublishedPost>(
  {
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true, index: true },
    publishingJobId: {
      type: Schema.Types.ObjectId,
      ref: "PublishingJob",
      required: true,
      unique: true,
    },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
      index: true,
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    platform: {
      type: String,
      enum: ["instagram", "facebook", "linkedin", "x"],
      required: true,
    },
    providerMode: {
      type: String,
      enum: ["live_meta", "mock_sandbox"],
      required: true,
    },
    externalPostId: { type: String, required: true },
    externalUrl: { type: String },
    publishedAt: { type: Date, required: true, index: true },
    snapshotCaption: { type: String, required: true },
    snapshotHashtags: { type: [String], default: [] },
    metrics: {
      source: { type: String, enum: ["platform_api", "demo_sample"] },
      impressions: { type: Number },
      likes: { type: Number },
      comments: { type: Number },
      shares: { type: Number },
    },
  },
  {
    collection: "publishedPosts",
    timestamps: true,
  }
);

publishedPostSchema.index({ businessId: 1, publishedAt: -1 });
publishedPostSchema.index({ ownerId: 1, publishedAt: -1 });

export const PublishedPost = mongoose.model<IPublishedPost>("PublishedPost", publishedPostSchema);
