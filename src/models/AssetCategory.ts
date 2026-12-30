import mongoose, { InferSchemaType, Model } from "mongoose";

const customFieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["TEXT", "NUMBER", "DATE", "BOOLEAN", "SELECT"],
      required: true,
    },
    required: { type: Boolean, default: false },
    options: [{ type: String, trim: true }],
    defaultValue: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { _id: false }
);

const assetCategorySchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    description: { type: String, trim: true, default: "" },
    icon: { type: String, trim: true, default: "" },
    customFields: { type: [customFieldSchema], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, collection: "asset_categories" }
);

assetCategorySchema.index({ organizationId: 1, slug: 1 }, { unique: true });
assetCategorySchema.index({ organizationId: 1, isActive: 1 });
assetCategorySchema.index({ organizationId: 1, name: 1 });

export type AssetCategoryDocument = InferSchemaType<typeof assetCategorySchema> & {
  _id: mongoose.Types.ObjectId;
};
export const AssetCategory =
  (mongoose.models.AssetCategory as Model<AssetCategoryDocument>) ??
  mongoose.model<AssetCategoryDocument>("AssetCategory", assetCategorySchema);
