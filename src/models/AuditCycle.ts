import mongoose, { InferSchemaType, Model } from "mongoose";

const auditorSchema = new mongoose.Schema(
  {
    membershipId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const auditCycleSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    scope: {
      type: {
        type: String,
        enum: ["ORGANIZATION", "DEPARTMENT", "LOCATION"],
        required: true,
      },
      departmentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Department" }],
      locations: [{ type: String, trim: true }],
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["DRAFT", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CLOSED", "CANCELLED"],
      default: "DRAFT",
      index: true,
    },
    assignedAuditors: { type: [auditorSchema], default: [] },
    statistics: {
      totalAssets: { type: Number, default: 0 },
      pending: { type: Number, default: 0 },
      verified: { type: Number, default: 0 },
      missing: { type: Number, default: 0 },
      damaged: { type: Number, default: 0 },
    },
    startedAt: Date,
    completedAt: Date,
    closedAt: Date,
    cancellationReason: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, collection: "audit_cycles" }
);

auditCycleSchema.index({ organizationId: 1, status: 1, startDate: 1 });

export type AuditCycleDocument = InferSchemaType<typeof auditCycleSchema> & { _id: mongoose.Types.ObjectId };
export const AuditCycle =
  (mongoose.models.AuditCycle as Model<AuditCycleDocument>) ??
  mongoose.model<AuditCycleDocument>("AuditCycle", auditCycleSchema);
