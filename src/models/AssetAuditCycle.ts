import mongoose, { InferSchemaType, Model } from "mongoose";

const assetAuditCycleSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    scopeType: {
      type: String,
      enum: ["Organization", "Department", "Location"],
      required: true,
    },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    departmentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Department" }],
    location: { type: String, trim: true, default: "" },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["Draft", "Scheduled", "In Progress", "Completed", "Closed", "Cancelled"],
      default: "Draft",
      index: true,
    },
    assignedAuditors: [{ type: mongoose.Schema.Types.ObjectId, ref: "Membership" }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "assetAuditCycles" }
);

assetAuditCycleSchema.index({ organizationId: 1, status: 1, startDate: 1 });
assetAuditCycleSchema.index({ organizationId: 1, createdAt: -1 });

export type AssetAuditCycleDocument = InferSchemaType<typeof assetAuditCycleSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const AssetAuditCycle =
  (mongoose.models.AssetAuditCycle as Model<AssetAuditCycleDocument>) ??
  mongoose.model<AssetAuditCycleDocument>("AssetAuditCycle", assetAuditCycleSchema);
