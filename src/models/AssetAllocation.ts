import mongoose, { InferSchemaType, Model } from "mongoose";

const assetAllocationSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", default: null, index: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null, index: true },
    allocatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    allocationDate: { type: Date, default: Date.now },
    expectedReturnDate: { type: Date, default: null },
    actualReturnDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ["Active", "Returned", "Overdue", "Cancelled"],
      default: "Active",
      index: true,
    },
    allocationNotes: { type: String, trim: true, default: "" },
    returnCondition: {
      type: String,
      enum: ["Excellent", "Good", "Fair", "Poor", "Damaged"],
      default: null,
    },
    returnNotes: { type: String, trim: true, default: "" },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    returnRequestedAt: { type: Date, default: null },
    returnRequestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    returnRequestReason: { type: String, trim: true, default: "" },
    returnRequestRemarks: { type: String, trim: true, default: "" },
    returnReviewNotes: { type: String, trim: true, default: "" },
    returnRequestStatus: {
      type: String,
      enum: ["None", "Pending", "Approved", "Rejected"],
      default: "None",
      index: true,
    },
  },
  { timestamps: true, collection: "assetAllocations" }
);

assetAllocationSchema.index(
  { organizationId: 1, assetId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ["Active", "Overdue"] } } }
);
assetAllocationSchema.index({ organizationId: 1, status: 1, expectedReturnDate: 1 });
assetAllocationSchema.index({ organizationId: 1, employeeId: 1, status: 1, allocationDate: -1 });
assetAllocationSchema.index({ organizationId: 1, departmentId: 1, status: 1, allocationDate: -1 });
assetAllocationSchema.index({ organizationId: 1, returnRequestStatus: 1, returnRequestedAt: -1 });

export type AssetAllocationDocument = InferSchemaType<typeof assetAllocationSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const AssetAllocation =
  (mongoose.models.AssetAllocation as Model<AssetAllocationDocument>) ??
  mongoose.model<AssetAllocationDocument>("AssetAllocation", assetAllocationSchema);
