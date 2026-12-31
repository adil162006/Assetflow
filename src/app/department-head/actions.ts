"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { requireRole } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { ResourceBooking } from "@/models/ResourceBooking";
import { createActivityLog } from "@/services/activity-log.service";

function result(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params)}`);
}
function isRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String(error.digest).includes("NEXT_REDIRECT");
}
async function context() {
  const auth = await requireRole("DEPARTMENT_HEAD");
  if (!auth.membership.departmentId) redirect("/unauthorized");
  return auth;
}
function parseDate(value: string) {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) throw new Error("Enter a valid booking date and time");
  return d;
}

export async function decideAllocationRequest(formData: FormData) {
  const { user, membership } = await context();
  const id = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!mongoose.isValidObjectId(id) || !["approve", "reject"].includes(decision)) result("/department-head/requests", { error: "Invalid request" });
  try {
    const request = await AssetAllocationRequest.findOne({ _id: id, organizationId: membership.organizationId, departmentId: membership.departmentId, status: "Pending" });
    if (!request) throw new Error("Request is no longer pending or is outside your department");
    const asset = await Asset.findOne({ _id: request.assetId, organizationId: membership.organizationId, departmentId: membership.departmentId, status: "Available" }).lean();
    if (decision === "approve" && !asset) throw new Error("Asset is no longer available to this department");
    const status = decision === "approve" ? "Department Head Approved" : "Rejected";
    const updated = await AssetAllocationRequest.findOneAndUpdate({ _id: request._id, organizationId: membership.organizationId, departmentId: membership.departmentId, status: "Pending" }, { $set: { status, reviewNotes: String(formData.get("reviewNotes") ?? "").trim(), departmentHeadApprovedBy: new mongoose.Types.ObjectId(user.id), departmentHeadApprovedAt: new Date() } }, { new: true });
    if (!updated) throw new Error("Request was already reviewed");
    await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: request.assetId, action: decision === "approve" ? "ALLOCATION_REQUEST_DEPARTMENT_APPROVED" : "ALLOCATION_REQUEST_REJECTED", entityType: "AssetAllocationRequest", entityId: request._id, description: decision === "approve" ? "Department Head approved an asset allocation request." : "Department Head rejected an asset allocation request.", previousState: { status: "Pending" }, newState: { status } });
    result("/department-head/requests", { success: decision === "approve" ? "Request approved for Asset Manager review" : "Request rejected" });
  } catch (error) { if (isRedirect(error)) throw error; result("/department-head/requests", { error: error instanceof Error ? error.message : "Unable to review request" }); }
}

export async function createDepartmentBooking(formData: FormData) {
  const { user, membership } = await context();
  try {
    const resourceId = String(formData.get("resourceId") ?? "");
    if (!mongoose.isValidObjectId(resourceId)) throw new Error("Select a shared resource");
    const resource = await Asset.findOne({ _id: resourceId, organizationId: membership.organizationId, isSharedBookable: true, status: { $nin: ["Retired", "Disposed", "Lost", "Under Maintenance"] } }).lean();
    if (!resource) throw new Error("Bookable resource not found or unavailable");
    const startAt = parseDate(String(formData.get("startAt") ?? ""));
    const endAt = parseDate(String(formData.get("endAt") ?? ""));
    if (startAt < new Date()) throw new Error("Past booking slots are not accepted");
    if (startAt >= endAt) throw new Error("Start time must be earlier than end time");
    const purpose = String(formData.get("purpose") ?? "").trim();
    if (!purpose || purpose.length > 200) throw new Error("Purpose is required and must be under 200 characters");
    const overlap = await ResourceBooking.exists({ organizationId: membership.organizationId, resourceId: resource._id, status: { $in: ["Upcoming", "Ongoing"] }, startAt: { $lt: endAt }, endAt: { $gt: startAt } });
    if (overlap) throw new Error("That resource is already booked during this time");
    const bookingId = new mongoose.Types.ObjectId();
    const reserved = await Asset.updateOne({ _id: resource._id, organizationId: membership.organizationId, isSharedBookable: true, $nor: [{ bookingWindows: { $elemMatch: { status: "Active", startAt: { $lt: endAt }, endAt: { $gt: startAt } } } }] }, { $push: { bookingWindows: { bookingId, startAt, endAt, status: "Active" } } });
    if (reserved.modifiedCount !== 1) throw new Error("That resource was booked by another request. Choose another time.");
    let booking;
    try {
      booking = await ResourceBooking.create({ _id: bookingId, organizationId: membership.organizationId, resourceId: resource._id, departmentId: membership.departmentId!, bookedBy: membership._id, startAt, endAt, purpose, details: String(formData.get("details") ?? "").trim(), status: "Upcoming" });
    } catch (error) {
      await Asset.updateOne({ _id: resource._id, organizationId: membership.organizationId }, { $pull: { bookingWindows: { bookingId } } });
      throw error;
    }
    await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: resource._id, action: "RESOURCE_BOOKED", entityType: "ResourceBooking", entityId: booking._id, description: `Booked shared resource ${resource.assetTag} for the department.`, newState: { status: booking.status, startAt, endAt } });
    result("/department-head/bookings", { success: "Resource booked" });
  } catch (error) { if (isRedirect(error)) throw error; result("/department-head/bookings", { error: error instanceof Error ? error.message : "Unable to create booking" }); }
}

export async function cancelDepartmentBooking(formData: FormData) {
  const { user, membership } = await context();
  const id = String(formData.get("bookingId") ?? "");
  if (!mongoose.isValidObjectId(id)) result("/department-head/bookings", { error: "Invalid booking" });
  try {
    const booking = await ResourceBooking.findOneAndUpdate({ _id: id, organizationId: membership.organizationId, departmentId: membership.departmentId, status: "Upcoming", startAt: { $gt: new Date() } }, { $set: { status: "Cancelled" } }, { new: true });
    if (!booking) throw new Error("Booking cannot be cancelled");
    await Asset.updateOne({ _id: booking.resourceId, organizationId: membership.organizationId, "bookingWindows.bookingId": booking._id }, { $set: { "bookingWindows.$.status": "Cancelled" } });
    await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: booking.resourceId, action: "RESOURCE_BOOKING_CANCELLED", entityType: "ResourceBooking", entityId: booking._id, description: "Cancelled a department resource booking.", previousState: { status: "Upcoming" }, newState: { status: "Cancelled" } });
    result("/department-head/bookings", { success: "Booking cancelled" });
  } catch (error) { if (isRedirect(error)) throw error; result("/department-head/bookings", { error: error instanceof Error ? error.message : "Unable to cancel booking" }); }
}

export async function rescheduleDepartmentBooking(formData: FormData) {
  const { membership } = await context();
  const id = String(formData.get("bookingId") ?? "");
  if (!mongoose.isValidObjectId(id)) result("/department-head/bookings", { error: "Invalid booking" });
  try {
    const booking = await ResourceBooking.findOne({ _id: id, organizationId: membership.organizationId, departmentId: membership.departmentId, status: "Upcoming", startAt: { $gt: new Date() } });
    if (!booking) throw new Error("Booking cannot be rescheduled");
    const startAt = parseDate(String(formData.get("startAt") ?? ""));
    const endAt = parseDate(String(formData.get("endAt") ?? ""));
    if (startAt < new Date() || startAt >= endAt) throw new Error("Choose a future time range with start before end");
    const resource = await Asset.findOneAndUpdate({ _id: booking.resourceId, organizationId: membership.organizationId, $and: [{ bookingWindows: { $elemMatch: { bookingId: booking._id, status: "Active" } } }, { bookingWindows: { $not: { $elemMatch: { bookingId: { $ne: booking._id }, status: "Active", startAt: { $lt: endAt }, endAt: { $gt: startAt } } } } }] }, { $set: { "bookingWindows.$[slot].startAt": startAt, "bookingWindows.$[slot].endAt": endAt } }, { arrayFilters: [{ "slot.bookingId": booking._id, "slot.status": "Active" }] });
    if (!resource) throw new Error("That resource is already booked or its booking reservation is unavailable");
    const previousStartAt = booking.startAt;
    const previousEndAt = booking.endAt;
    try { booking.startAt = startAt; booking.endAt = endAt; await booking.save(); }
    catch (error) {
      await Asset.updateOne({ _id: booking.resourceId, organizationId: membership.organizationId, "bookingWindows.bookingId": booking._id }, { $set: { "bookingWindows.$.startAt": previousStartAt, "bookingWindows.$.endAt": previousEndAt } });
      throw error;
    }
    result("/department-head/bookings", { success: "Booking rescheduled" });
  } catch (error) { if (isRedirect(error)) throw error; result("/department-head/bookings", { error: error instanceof Error ? error.message : "Unable to reschedule booking" }); }
}

export async function approveAllocationRequestAsAssetManager(formData: FormData) {
  const { user, membership } = await requireRole("ASSET_MANAGER");
  const id = String(formData.get("requestId") ?? "");
  if (!mongoose.isValidObjectId(id)) result("/asset-manager/allocations", { error: "Invalid request" });
  try {
    const req = await AssetAllocationRequest.findOneAndUpdate({ _id: id, organizationId: membership.organizationId, status: "Department Head Approved" }, { $set: { status: "Asset Manager Approved", assetManagerApprovedBy: new mongoose.Types.ObjectId(user.id), assetManagerApprovedAt: new Date() } }, { new: true });
    if (!req) throw new Error("Request is no longer awaiting Asset Manager review");
    const asset = await Asset.findOneAndUpdate({ _id: req.assetId, organizationId: membership.organizationId, departmentId: req.departmentId, status: "Available", assignedTo: null }, { $set: { status: "Allocated", assignedTo: req.requestedBy, updatedBy: new mongoose.Types.ObjectId(user.id) } }, { new: true });
    if (!asset) {
      await AssetAllocationRequest.updateOne({ _id: req._id, status: "Asset Manager Approved", assetManagerApprovedBy: new mongoose.Types.ObjectId(user.id) }, { $set: { status: "Department Head Approved", assetManagerApprovedBy: null, assetManagerApprovedAt: null } });
      throw new Error("Asset is no longer available");
    }
    let allocationId: mongoose.Types.ObjectId | undefined;
    try {
      const allocation = await AssetAllocation.create({ organizationId: membership.organizationId, assetId: asset._id, employeeId: req.requestedBy, departmentId: req.departmentId, allocatedBy: new mongoose.Types.ObjectId(user.id), expectedReturnDate: req.expectedReturnDate, status: "Active", allocationNotes: req.reason, approvedBy: new mongoose.Types.ObjectId(user.id) });
      allocationId = allocation._id;
      const completed = await AssetAllocationRequest.findOneAndUpdate({ _id: req._id, status: "Asset Manager Approved", assetManagerApprovedBy: new mongoose.Types.ObjectId(user.id) }, { $set: { status: "Completed" } });
      if (!completed) throw new Error("Request state changed during allocation");
    } catch (error) {
      if (allocationId) await AssetAllocation.updateOne({ _id: allocationId, organizationId: membership.organizationId, status: "Active" }, { $set: { status: "Cancelled" } });
      await Asset.updateOne({ _id: asset._id, organizationId: membership.organizationId, status: "Allocated", assignedTo: req.requestedBy }, { $set: { status: "Available", assignedTo: null } });
      await AssetAllocationRequest.updateOne({ _id: req._id, status: "Asset Manager Approved", assetManagerApprovedBy: new mongoose.Types.ObjectId(user.id) }, { $set: { status: "Department Head Approved", assetManagerApprovedBy: null, assetManagerApprovedAt: null } });
      throw error;
    }
    await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: asset._id, action: "ALLOCATION_REQUEST_COMPLETED", entityType: "AssetAllocationRequest", entityId: req._id, description: "Asset Manager completed a Department Head approved allocation.", previousState: { status: "Department Head Approved" }, newState: { status: "Completed", allocationId: allocationId?.toString() } });
    result("/asset-manager/allocations", { success: "Department allocation request completed" });
  } catch (error) { if (isRedirect(error)) throw error; result("/asset-manager/allocations", { error: error instanceof Error ? error.message : "Unable to complete request" }); }
}
