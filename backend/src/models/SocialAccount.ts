import mongoose, { Document, Schema, Types } from "mongoose";

export type SocialPlatform = "instagram" | "facebook" | "linkedin" | "x";
export type ConnectionMode = "oauth" | "mock_sandbox";
export type AccountStatus = "connected" | "disconnected" | "expired";

export interface ISocialAccount extends Document {
  ownerId: Types.ObjectId;
  businessId: Types.ObjectId;
  platform: SocialPlatform;
  accountName: string;
  handle: string;
  externalAccountId: string;
  connectionMode: ConnectionMode;
  status: AccountStatus;
  encryptedAccessToken?: string;
  tokenExpiresAt?: Date;
  metadata?: {
    pageCategory?: string;
    followersCount?: number;
    avatarColor?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const socialAccountSchema = new Schema<ISocialAccount>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: ["instagram", "facebook", "linkedin", "x"],
      required: true,
    },
    accountName: { type: String, required: true, trim: true, maxlength: 120 },
    handle: { type: String, required: true, trim: true, maxlength: 100 },
    externalAccountId: { type: String, required: true, trim: true },
    connectionMode: {
      type: String,
      enum: ["oauth", "mock_sandbox"],
      default: "mock_sandbox",
    },
    status: {
      type: String,
      enum: ["connected", "disconnected", "expired"],
      default: "connected",
    },
    encryptedAccessToken: { type: String, select: false },
    tokenExpiresAt: { type: Date },
    metadata: {
      pageCategory: { type: String },
      followersCount: { type: Number },
      avatarColor: { type: String },
    },
  },
  {
    collection: "socialAccounts",
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.encryptedAccessToken;
        delete ret.__v;
        return ret;
      },
    },
  }
);

socialAccountSchema.index({ businessId: 1, platform: 1 }, { unique: true });

export const SocialAccount = mongoose.model<ISocialAccount>("SocialAccount", socialAccountSchema);
