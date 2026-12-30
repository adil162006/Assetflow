import mongoose, { InferSchemaType, Model } from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    fileName: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const maintenanceRequestSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    issueDescription: { type: String, trim: true, required: true },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High", "Critical"],
      default: "Medium",
    },
    attachments: { type: [attachmentSchema], default: [] },
    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected", "Technician Assigned", "In Progress", "Resolved"],
      default: "Pending",
      index: true,
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    rejectionReason: { type: String, trim: true, default: "" },
    technicianId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", default: null },
    technicianNotes: { type: String, trim: true, default: "" },
    resolutionDescription: { type: String, trim: true, default: "" },
    startedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "maintenanceRequests" }
);

maintenanceRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
maintenanceRequestSchema.index({ organizationId: 1, assetId: 1, createdAt: -1 });
maintenanceRequestSchema.index({ organizationId: 1, technicianId: 1, status: 1 });

export type MaintenanceRequestDocument = InferSchemaType<typeof maintenanceRequestSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const MaintenanceRequest =
  (mongoose.models.MaintenanceRequest as Model<MaintenanceRequestDocument>) ??
  mongoose.model<MaintenanceRequestDocument>("MaintenanceRequest", maintenanceRequestSchema);
