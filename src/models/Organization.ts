import mongoose, { InferSchemaType, Model } from "mongoose";

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
  },
  { timestamps: true, collection: "organizations" }
);

export type OrganizationDocument = InferSchemaType<typeof organizationSchema> & { _id: mongoose.Types.ObjectId };
export const Organization =
  (mongoose.models.Organization as Model<OrganizationDocument>) ??
  mongoose.model<OrganizationDocument>("Organization", organizationSchema);
