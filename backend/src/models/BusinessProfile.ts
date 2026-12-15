import mongoose, { Document, Schema, Types } from "mongoose";

export interface IBrandFact {
  statement: string;
  category: string;
  sourceUrl?: string;
  verified: boolean;
  createdAt: Date;
}

export interface IBusinessProfile extends Document {
  ownerId: Types.ObjectId;
  name: string;
  description: string;
  industry: string;
  website?: string;
  productsAndServices: string[];
  brandFacts: IBrandFact[];
  restrictedClaims: string[];
  targetAudience: string;
  brandVoice: string;
  preferredLanguage: string;
  brandKeywords: string[];
  socialGoals: string[];
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const brandFactSchema = new Schema<IBrandFact>(
  {
    statement: { type: String, required: true, trim: true, maxlength: 500 },
    category: { type: String, default: "general", trim: true, maxlength: 60 },
    sourceUrl: { type: String, trim: true, maxlength: 300 },
    verified: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const businessProfileSchema = new Schema<IBusinessProfile>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    industry: { type: String, required: true, trim: true, maxlength: 120 },
    website: { type: String, trim: true, maxlength: 300 },
    productsAndServices: { type: [String], default: [] },
    brandFacts: { type: [brandFactSchema], default: [] },
    restrictedClaims: { type: [String], default: [] },
    targetAudience: { type: String, required: true, trim: true, maxlength: 500 },
    brandVoice: { type: String, required: true, trim: true, maxlength: 300 },
    preferredLanguage: { type: String, default: "English", trim: true, maxlength: 60 },
    brandKeywords: { type: [String], default: [] },
    socialGoals: { type: [String], default: [] },
    isDemo: { type: Boolean, default: false },
  },
  {
    collection: "businessProfiles",
    timestamps: true,
  }
);

businessProfileSchema.index({ ownerId: 1, createdAt: -1 });

export const BusinessProfile = mongoose.model<IBusinessProfile>(
  "BusinessProfile",
  businessProfileSchema
);
