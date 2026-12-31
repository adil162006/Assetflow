import mongoose, { InferSchemaType, Model } from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    publicId: { type: String, trim: true, default: undefined },
    secureUrl: { type: String, trim: true, default: undefined },
    url: { type: String, trim: true, default: undefined },
    fileName: { type: String, trim: true, default: "" },
    originalFilename: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, default: "" },
    bytes: { type: Number, min: 0, default: 0 },
    width: { type: Number, min: 0, default: undefined },
    height: { type: Number, min: 0, default: undefined },
    resourceType: {
      type: String,
      enum: ["image", "raw"],
      default: undefined,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
    },
    uploadedAt: { type: Date, default: undefined },
  },
  { _id: false }
);

const bookingWindowSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, required: true },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  status: { type: String, enum: ["Active", "Cancelled", "Completed"], default: "Active" },
}, { _id: false });

const assetSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    assetTag: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "AssetCategory", required: true, index: true },
    serialNumber: { type: String, trim: true, default: undefined },
    acquisitionDate: { type: Date, default: null },
    acquisitionCost: { type: Number, min: 0, default: null },
    condition: {
      type: String,
      enum: ["Excellent", "Good", "Fair", "Poor", "Damaged"],
      default: "Good",
    },
    location: { type: String, trim: true, default: "" },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null, index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", default: null },
    status: {
      type: String,
      enum: ["Available", "Allocated", "Reserved", "Under Maintenance", "Lost", "Retired", "Disposed"],
      default: "Available",
      index: true,
    },
    isSharedBookable: { type: Boolean, default: false },
    bookingWindows: { type: [bookingWindowSchema], default: [] },
    images: { type: [attachmentSchema], default: [] },
    documents: { type: [attachmentSchema], default: [] },
    customFields: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, collection: "assets" }
);

assetSchema.index({ organizationId: 1, assetTag: 1 }, { unique: true });
assetSchema.index({ organizationId: 1, serialNumber: 1 }, { unique: true, sparse: true });
assetSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
assetSchema.index({ organizationId: 1, categoryId: 1, status: 1 });
assetSchema.index({ organizationId: 1, departmentId: 1, status: 1 });
assetSchema.index({ organizationId: 1, name: "text", assetTag: "text", serialNumber: "text" });

export type AssetDocument = InferSchemaType<typeof assetSchema> & { _id: mongoose.Types.ObjectId };
export const Asset =
  (mongoose.models.Asset as Model<AssetDocument>) ??
  mongoose.model<AssetDocument>("Asset", assetSchema);
