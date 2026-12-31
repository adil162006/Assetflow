import mongoose, { InferSchemaType, Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true, index: true },
  assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: true },
  reason: { type: String, trim: true, default: "" },
  expectedReturnDate: { type: Date, default: null },
  status: { type: String, enum: ["Pending", "Department Head Approved", "Asset Manager Approved", "Rejected", "Completed"], default: "Pending", index: true },
  reviewNotes: { type: String, trim: true, default: "" },
  departmentHeadApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  departmentHeadApprovedAt: { type: Date, default: null },
  assetManagerApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  assetManagerApprovedAt: { type: Date, default: null },
}, { timestamps: true, collection: "assetAllocationRequests" });
schema.index({ organizationId: 1, departmentId: 1, status: 1, createdAt: -1 });
schema.index({ organizationId: 1, requestedBy: 1, assetId: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["Pending", "Department Head Approved", "Asset Manager Approved"] } } });
export type AssetAllocationRequestDocument = InferSchemaType<typeof schema> & { _id: mongoose.Types.ObjectId };
export const AssetAllocationRequest = (mongoose.models.AssetAllocationRequest as Model<AssetAllocationRequestDocument>) ?? mongoose.model<AssetAllocationRequestDocument>("AssetAllocationRequest", schema);
