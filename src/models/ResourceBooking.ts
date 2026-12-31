import mongoose, { InferSchemaType, Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
  resourceId: { type: mongoose.Schema.Types.ObjectId, ref: "Asset", required: true, index: true },
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true, index: true },
  bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Membership", required: true },
  startAt: { type: Date, required: true, index: true },
  endAt: { type: Date, required: true },
  purpose: { type: String, trim: true, required: true },
  details: { type: String, trim: true, default: "" },
  status: { type: String, enum: ["Upcoming", "Ongoing", "Completed", "Cancelled"], default: "Upcoming", index: true },
}, { timestamps: true, collection: "resourceBookings" });
schema.index({ organizationId:  1, resourceId: 1, startAt: 1, endAt: 1, status: 1 });
export type ResourceBookingDocument = InferSchemaType<typeof schema> & { _id: mongoose.Types.ObjectId };
export const ResourceBooking = (mongoose.models.ResourceBooking as Model<ResourceBookingDocument>) ?? mongoose.model<ResourceBookingDocument>("ResourceBooking", schema);
