import mongoose, { Document, Schema, Types } from "mongoose";
import type { ContentFormat } from "./Post.js";

export interface IPostVersion extends Document {
  postId: Types.ObjectId;
  businessId: Types.ObjectId;
  editorId: Types.ObjectId;
  versionNumber: number;
  title?: string;
  contentFormat?: ContentFormat;
  caption: string;
  hashtags: string[];
  cta: string;
  headline: string;
  mediaUrls: string[];
  changeNote?: string;
  createdAt: Date;
}

const postVersionSchema = new Schema<IPostVersion>(
  {
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true, index: true },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
    },
    editorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    versionNumber: { type: Number, required: true, min: 1 },
    title: { type: String, trim: true, maxlength: 180 },
    contentFormat: {
      type: String,
      enum: ["post", "carousel", "reel_script", "thread", "article_teaser"],
      default: "post",
    },
    caption: { type: String, required: true },
    hashtags: { type: [String], default: [] },
    cta: { type: String, default: "" },
    headline: { type: String, default: "" },
    mediaUrls: { type: [String], default: [] },
    changeNote: { type: String, maxlength: 400 },
  },
  {
    collection: "postVersions",
    timestamps: { createdAt: true, updatedAt: false },
  }
);

postVersionSchema.index({ postId: 1, versionNumber: -1 }, { unique: true });

export const PostVersion = mongoose.model<IPostVersion>("PostVersion", postVersionSchema);
