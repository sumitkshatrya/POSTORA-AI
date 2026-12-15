import mongoose, { Document, Schema } from "mongoose";

export type UserRole = "owner" | "editor" | "reviewer";
export type SubscriptionPlan = "starter" | "studio" | "agency";

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  timezone: string;
  avatarUrl?: string;
  plan: SubscriptionPlan;
  onboardingCompleted: boolean;
  preferences: {
    theme: "light" | "dark" | "system";
    emailDigest: boolean;
    approvalNotifications: boolean;
  };
  lastLoginAt?: Date;
  failedLoginAttempts: number;
  lockoutUntil?: Date;
  tokenVersion: number;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["owner", "editor", "reviewer"], default: "owner" },
    timezone: { type: String, default: "UTC" },
    avatarUrl: { type: String },
    plan: { type: String, enum: ["starter", "studio", "agency"], default: "studio" },
    onboardingCompleted: { type: Boolean, default: false },
    preferences: {
      theme: { type: String, enum: ["light", "dark", "system"], default: "light" },
      emailDigest: { type: Boolean, default: true },
      approvalNotifications: { type: Boolean, default: true },
    },
    lastLoginAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockoutUntil: { type: Date, select: false },
    tokenVersion: { type: Number, default: 0 },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
  },
  {
    collection: "users",
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.failedLoginAttempts;
        delete ret.lockoutUntil;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model<IUser>("User", userSchema);
