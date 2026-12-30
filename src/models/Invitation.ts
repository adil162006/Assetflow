import mongoose, { InferSchemaType, Model } from "mongoose";

const invitationSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["EMPLOYEE"], default: "EMPLOYEE", required: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ["PENDING", "ACCEPTED", "EXPIRED", "REVOKED"], default: "PENDING", index: true },
    expiresAt: { type: Date, required: true, index: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "invitations" }
);

invitationSchema.index(
  { organizationId: 1, email: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" } }
);
invitationSchema.index({ organizationId: 1, status: 1, createdAt: -1 });

export type InvitationDocument = InferSchemaType<typeof invitationSchema> & { _id: mongoose.Types.ObjectId };
export const Invitation =
  (mongoose.models.Invitation as Model<InvitationDocument>) ??
  mongoose.model<InvitationDocument>("Invitation", invitationSchema);
