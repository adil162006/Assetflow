import mongoose, { InferSchemaType, Model } from "mongoose";

const assetTransferRequestSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
    currentHolderId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", default: null },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    requestedTo: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: true },
    fromDepartmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    toDepartmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    reason: { type: String, trim: true, required: true },
    requestRemarks: { type: String, trim: true, default: "" },
    departmentHeadDecision: { type: String, enum: ["Pending", "Approved", "Rejected", "Not Required"], default: "Pending" },
    assetManagerDecision: { type: String, enum: ["Pending", "Approved", "Rejected", "Not Reached"], default: "Pending" },
    status: {
      type: String,
      enum: [
        "Pending",
        "Department Head Approved",
        "Asset Manager Approved",
        "Approved",
        "Rejected",
        "Cancelled",
        "Completed",
      ],
      default: "Pending",
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, trim: true, default: "" },
    departmentHeadNotes: { type: String, trim: true, default: "" },
    assetManagerNotes: { type: String, trim: true, default: "" },
    departmentHeadApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    departmentHeadApprovedAt: { type: Date, default: null },
    assetManagerApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assetManagerApprovedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "assetTransferRequests" }
);

assetTransferRequestSchema.index(
  { organizationId: 1, assetId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ["Pending", "Department Head Approved", "Asset Manager Approved", "Approved"],
      },
    },
  }
);
assetTransferRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
assetTransferRequestSchema.index({ organizationId: 1, requestedTo: 1, status: 1 });

export type AssetTransferRequestDocument = InferSchemaType<typeof assetTransferRequestSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const AssetTransferRequest =
  (mongoose.models.AssetTransferRequest as Model<AssetTransferRequestDocument>) ??
  mongoose.model<AssetTransferRequestDocument>("AssetTransferRequest", assetTransferRequestSchema);
