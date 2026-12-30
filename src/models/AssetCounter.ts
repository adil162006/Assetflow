import mongoose, { InferSchemaType, Model } from "mongoose";

const assetCounterSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    counterType: { type: String, required: true, trim: true },
    currentValue: { type: Number, required: true, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { collection: "assetCounters", timestamps: false }
);

assetCounterSchema.index({ organizationId: 1, counterType: 1 }, { unique: true });

export type AssetCounterDocument = InferSchemaType<typeof assetCounterSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const AssetCounter =
  (mongoose.models.AssetCounter as Model<AssetCounterDocument>) ??
  mongoose.model<AssetCounterDocument>("AssetCounter", assetCounterSchema);
