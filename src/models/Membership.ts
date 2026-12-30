import mongoose, { InferSchemaType, Model } from "mongoose";

const membershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    role: { type: String, enum: ["ADMIN", "ASSET_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE"], required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "memberships" }
);

membershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });

export type MembershipDocument = InferSchemaType<typeof membershipSchema> & { _id: mongoose.Types.ObjectId };
export const Membership =
  (mongoose.models.Membership as Model<MembershipDocument>) ??
  mongoose.model<MembershipDocument>("Membership", membershipSchema);
