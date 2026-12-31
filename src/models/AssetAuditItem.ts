import mongoose, { InferSchemaType, Model } from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    publicId: { type: String, trim: true, default: undefined },
    secureUrl: { type: String, trim: true, default: undefined },
    url: { type: String, trim: true, default: undefined },
    fileName: { type: String, trim: true, default: "" },
    originalFilename: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, default: "" },
    bytes: { type: Number, min: 0, default: 0 },
    resourceType: {
      type: String,
      enum: ["image", "raw"],
      default: undefined,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
    },
    uploadedAt: { type: Date, default: undefined },
  },
  { _id: false }
);

const assetAuditItemSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    auditCycleId: { type: mongoose.Schema.Types.ObjectId, ref: "AssetAuditCycle", required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
    auditorId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", default: null },
    verificationStatus: {
      type: String,
      enum: ["Pending", "Verified", "Missing", "Damaged"],
      default: "Pending",
      index: true,
    },
    observedCondition: {
      type: String,
      enum: ["Excellent", "Good", "Fair", "Poor", "Damaged"],
      default: null,
    },
    observedLocation: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    attachments: { type: [attachmentSchema], default: [] },
    verifiedAt: { type: Date, default: null },
    reviewStatus: {
      type: String,
      enum: ["Pending", "Reviewed", "Resolved", "Dismissed"],
      default: "Pending",
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewNotes: { type: String, trim: true, default: "" },
  },
  { timestamps: true, collection: "assetAuditItems" }
);

assetAuditItemSchema.index(
  { organizationId: 1, auditCycleId: 1, assetId: 1 },
  { unique: true }
);
assetAuditItemSchema.index({ organizationId: 1, auditCycleId: 1, verificationStatus: 1 });
assetAuditItemSchema.index({ organizationId: 1, reviewStatus: 1, createdAt: -1 });

export type AssetAuditItemDocument = InferSchemaType<typeof assetAuditItemSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const AssetAuditItem =
  (mongoose.models.AssetAuditItem as Model<AssetAuditItemDocument>) ??
  mongoose.model<AssetAuditItemDocument>("AssetAuditItem", assetAuditItemSchema);
