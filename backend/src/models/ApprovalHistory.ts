import mongoose, { Document, Schema, Types } from "mongoose";
import type { PostStatus } from "./Post.js";

export type ApprovalAction =
  | "submitted"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "invalidated_by_edit";

export interface IApprovalHistory extends Document {
  ownerId?: Types.ObjectId;
  postId: Types.ObjectId;
  businessId: Types.ObjectId;
  actorId: Types.ObjectId;
  actorName: string;
  action: ApprovalAction;
  fromStatus: PostStatus;
  toStatus: PostStatus;
  comment?: string;
  postVersion: number;
  createdAt: Date;
}

const approvalHistorySchema = new Schema<IApprovalHistory>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true, index: true },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
      index: true,
    },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorName: { type: String, required: true },
    action: {
      type: String,
      enum: ["submitted", "approved", "rejected", "changes_requested", "invalidated_by_edit"],
      required: true,
    },
    fromStatus: { type: String, required: true },
    toStatus: { type: String, required: true },
    comment: { type: String, maxlength: 1000 },
    postVersion: { type: Number, required: true, min: 1 },
  },
  {
    collection: "approvalHistory",
    timestamps: { createdAt: true, updatedAt: false },
  }
);

approvalHistorySchema.index({ postId: 1, createdAt: -1 });
approvalHistorySchema.index({ ownerId: 1, businessId: 1, createdAt: -1 });

export const ApprovalHistory = mongoose.model<IApprovalHistory>(
  "ApprovalHistory",
  approvalHistorySchema
);
