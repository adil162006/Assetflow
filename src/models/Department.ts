import mongoose, { InferSchemaType, Model } from "mongoose";

const departmentSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    parentDepartmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    departmentHeadMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Membership",
      default: null,
    },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
  },
  { timestamps: true, collection: "departments" }
);

departmentSchema.index({ organizationId: 1, name: 1 }, { unique: true });
departmentSchema.index({ organizationId: 1, parentDepartmentId: 1 });
departmentSchema.index({ organizationId: 1, status: 1 });

export type DepartmentDocument = InferSchemaType<typeof departmentSchema> & { _id: mongoose.Types.ObjectId };
export const Department =
  (mongoose.models.Department as Model<DepartmentDocument>) ??
  mongoose.model<DepartmentDocument>("Department", departmentSchema);
