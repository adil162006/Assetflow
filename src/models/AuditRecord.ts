import mongoose, { InferSchemaType, Model } from "mongoose";

const auditRecordSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    auditCycleId: { type: mongoose.Schema.Types.ObjectId, ref: "AuditCycle", required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true },
    assignedAuditorId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: true },
    verificationStatus: {
      type: String,
      enum: ["PENDING", "VERIFIED", "MISSING", "DAMAGED"],
      default: "PENDING",
    },
    expectedLocation: String,
    actualLocation: String,
    expectedCondition: String,
    actualCondition: String,
    notes: String,
    evidence: [
      {
        url: { type: String, required: true },
        fileName: { type: String, required: true },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verifiedAt: Date,
    discrepancyStatus: {
      type: String,
      enum: ["NONE", "FLAGGED", "UNDER_REVIEW", "RESOLVED", "REJECTED"],
      default: "NONE",
    },
    resolutionNotes: String,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolvedAt: Date,
  },
  { timestamps: true, collection: "audit_records" }
);

auditRecordSchema.index({ organizationId: 1, auditCycleId: 1, assetId: 1 }, { unique: true });

export type AuditRecordDocument = InferSchemaType<typeof auditRecordSchema> & { _id: mongoose.Types.ObjectId };
export const AuditRecord =
  (mongoose.models.AuditRecord as Model<AuditRecordDocument>) ??
  mongoose.model<AuditRecordDocument>("AuditRecord", auditRecordSchema);
