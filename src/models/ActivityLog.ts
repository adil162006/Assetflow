import mongoose, { InferSchemaType, Model } from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", default: null, immutable: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actorMembershipId: { type: mongoose.Schema.Types.ObjectId, ref: "Membership" },
    action: { type: String, required: true, immutable: true },
    entityType: { type: String, required: true, immutable: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, immutable: true },
    description: { type: String, required: true, immutable: true },
    previousState: { type: mongoose.Schema.Types.Mixed, default: undefined, immutable: true },
    newState: { type: mongoose.Schema.Types.Mixed, default: undefined, immutable: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: undefined, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "activity_logs" }
);

activityLogSchema.index({ organizationId: 1, createdAt: -1 });
activityLogSchema.index({ organizationId: 1, actorId: 1, createdAt: -1 });
activityLogSchema.index({ organizationId: 1, action: 1, createdAt: -1 });
activityLogSchema.index({ organizationId: 1, assetId: 1, createdAt: -1 });

activityLogSchema.pre(["updateOne", "updateMany", "findOneAndUpdate", "replaceOne"], function () {
  throw new Error("Activity logs are append-only");
});

activityLogSchema.pre(["deleteOne", "deleteMany", "findOneAndDelete"], function () {
  throw new Error("Activity logs are append-only");
});

export type ActivityLogDocument = InferSchemaType<typeof activityLogSchema> & { _id: mongoose.Types.ObjectId };
export const ActivityLog =
  (mongoose.models.ActivityLog as Model<ActivityLogDocument>) ??
  mongoose.model<ActivityLogDocument>("ActivityLog", activityLogSchema);
