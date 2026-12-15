import mongoose, { Document, Schema, Types } from "mongoose";

export type ActivityEntityType =
  | "business"
  | "post"
  | "approval"
  | "publishing"
  | "account"
  | "auth";

export interface IActivityLog extends Document {
  ownerId: Types.ObjectId;
  businessId?: Types.ObjectId;
  actorId: Types.ObjectId;
  entityType: ActivityEntityType;
  entityId?: Types.ObjectId;
  action: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const activityLogSchema = new Schema<IActivityLog>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    businessId: { type: Schema.Types.ObjectId, ref: "BusinessProfile", index: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    entityType: {
      type: String,
      enum: ["business", "post", "approval", "publishing", "account", "auth"],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId },
    action: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    metadata: { type: Schema.Types.Mixed },
  },
  {
    collection: "activityLogs",
    timestamps: { createdAt: true, updatedAt: false },
  }
);

activityLogSchema.index({ ownerId: 1, createdAt: -1 });
activityLogSchema.index({ businessId: 1, createdAt: -1 });

export const ActivityLog = mongoose.model<IActivityLog>("ActivityLog", activityLogSchema);
