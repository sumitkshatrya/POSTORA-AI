import mongoose, { Document, Schema, Types } from "mongoose";

export interface IMediaAsset extends Document {
  ownerId: Types.ObjectId;
  businessId?: Types.ObjectId;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: Date;
  updatedAt: Date;
}

const mediaAssetSchema = new Schema<IMediaAsset>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    businessId: { type: Schema.Types.ObjectId, ref: "BusinessProfile", index: true },
    filename: { type: String, required: true, unique: true, trim: true },
    originalName: { type: String, required: true, trim: true, maxlength: 260 },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true, min: 1 },
    url: { type: String, required: true, trim: true },
  },
  {
    collection: "mediaAssets",
    timestamps: true,
  }
);

mediaAssetSchema.index({ ownerId: 1, createdAt: -1 });
mediaAssetSchema.index({ ownerId: 1, businessId: 1, createdAt: -1 });

export const MediaAsset = mongoose.model<IMediaAsset>("MediaAsset", mediaAssetSchema);
