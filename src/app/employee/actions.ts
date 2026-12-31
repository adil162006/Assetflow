"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { ResourceBooking } from "@/models/ResourceBooking";
import { MaintenanceRequest, type MaintenanceRequestDocument } from "@/models/MaintenanceRequest";
import { Membership } from "@/models/Membership";
import { createActivityLog } from "@/services/activity-log.service";
import { createNotifications } from "@/services/notification.service";
import { canRequestAssetTransfer } from "@/services/asset-manager-policy";
import {
  getCloudinaryResourceMetadata,
  isPublicIdInAssetFolder,
  type CloudinaryResourceType,
} from "@/services/cloudinary.service";

function feedback(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params).toString()}`);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

async function requireEmployeeActor() {
  const { user, membership } = await requireOrganizationMembership();
  if (!["EMPLOYEE", "DEPARTMENT_HEAD"].includes(membership.role)) redirect("/unauthorized");
  return { user, membership };
}

async function notifyAssetManagers(
  organizationId: mongoose.Types.ObjectId,
  type: string,
  title: string,
  message: string,
  entityType: string,
  entityId: mongoose.Types.ObjectId
) {
  const managers = await Membership.find({
    organizationId,
    role: "ASSET_MANAGER",
    status: "ACTIVE",
  }).lean();
  await createNotifications(managers.map((manager) => ({
    organizationId,
    recipientId: manager.userId,
    type,
    title,
    message,
    entityType,
    entityId,
  })));
}

export async function requestDepartmentAssetAllocation(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  if (!membership.departmentId) feedback("/employee", { error: "A department assignment is required" });
  const assetId = String(formData.get("assetId") ?? "");
  if (!mongoose.isValidObjectId(assetId)) feedback("/employee", { error: "Select a valid asset" });
  try {
    const asset = await Asset.findOne({ _id: assetId, organizationId: membership.organizationId, departmentId: membership.departmentId, status: "Available", isSharedBookable: false }).lean();
    if (!asset) throw new Error("Asset is not available to your department");
    const reason = String(formData.get("reason") ?? "").trim();
    const expected = String(formData.get("expectedReturnDate") ?? "");
    const expectedReturnDate = expected ? new Date(`${expected}T00:00:00`) : null;
    if (expected && (!expectedReturnDate || Number.isNaN(expectedReturnDate.getTime()))) throw new Error("Invalid expected return date");
    if (expectedReturnDate && expectedReturnDate <= new Date()) throw new Error("Expected return date must be in the future");
    if (reason.length > 1000) throw new Error("Request reason must be under 1,000 characters");
    const duplicate = await AssetAllocationRequest.exists({ organizationId: membership.organizationId, requestedBy: membership._id, assetId: asset._id, status: { $in: ["Pending", "Department Head Approved", "Asset Manager Approved"] } });
    if (duplicate) throw new Error("You already have an active request for this asset");
    const request = await AssetAllocationRequest.create({ organizationId: membership.organizationId, departmentId: membership.departmentId, assetId: asset._id, requestedBy: membership._id, reason, expectedReturnDate, status: "Pending" });
    await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: asset._id, action: "ALLOCATION_REQUESTED", entityType: "AssetAllocationRequest", entityId: request._id, description: "Requested a department asset allocation.", newState: { status: "Pending" } });
    feedback("/employee", { success: "Allocation request submitted to your Department Head" });
  } catch (error) { if (isNextRedirect(error)) throw error; feedback("/employee", { error: error instanceof Error ? error.message : "Unable to request allocation" }); }
}

export async function createTransferRequest(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  const assetId = String(formData.get("assetId") ?? "");
  const requestedToId = String(formData.get("requestedToId") ?? "");
  if (!mongoose.isValidObjectId(assetId) || !mongoose.isValidObjectId(requestedToId)) {
    feedback("/employee", { error: "Invalid asset or recipient" });
  }
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: membership.organizationId,
      status: "Allocated",
      assignedTo: membership._id,
    }).lean() as {
      _id: mongoose.Types.ObjectId;
      assetTag: string;
      assignedTo: mongoose.Types.ObjectId | null;
      departmentId: mongoose.Types.ObjectId | null;
    } | null;
    if (!asset) throw new Error("Allocated asset not found");
    if (asset.assignedTo?.toString() !== membership._id.toString() || !canRequestAssetTransfer({
      role: membership.role,
      requesterMembershipId: membership._id.toString(),
      requesterDepartmentId: membership.departmentId?.toString() ?? null,
      currentHolderId: asset.assignedTo?.toString() ?? null,
      assetDepartmentId: asset.departmentId?.toString() ?? null,
    })) throw new Error("You can only request a transfer for an asset held by you or assigned to your department");
    const requestedTo = await Membership.findOne({
      _id: new mongoose.Types.ObjectId(requestedToId),
      organizationId: membership.organizationId,
      status: "ACTIVE",
    }).lean();
    if (!requestedTo || requestedTo.departmentId?.toString() !== membership.departmentId?.toString()) throw new Error("Recipient must be an active member of your department");
    if (requestedTo._id.toString() === asset.assignedTo?.toString()) throw new Error("Asset is already held by the requested recipient");
    const reason = String(formData.get("reason") ?? "").trim();
    const requestRemarks = String(formData.get("remarks") ?? "").trim();
    if (!reason || reason.length > 1000) throw new Error("Transfer reason is required and must be under 1,000 characters");
    if (requestRemarks.length > 1000) throw new Error("Transfer remarks must be under 1,000 characters");
    const transfer = await AssetTransferRequest.create({
      organizationId: membership.organizationId,
      assetId: asset._id,
      currentHolderId: asset.assignedTo ?? null,
      requestedBy: new mongoose.Types.ObjectId(user.id),
      requestedTo: requestedTo._id,
      fromDepartmentId: asset.departmentId ?? null,
      toDepartmentId: requestedTo.departmentId ?? null,
      reason,
      requestRemarks,
      status: "Pending",
    });
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "TRANSFER_REQUESTED",
      entityType: "AssetTransferRequest",
      entityId: transfer._id,
      description: "Requested an asset transfer.",
      newState: { status: "Pending" },
    });
    await notifyAssetManagers(
      membership.organizationId,
      "TRANSFER_REQUEST",
      "Transfer request",
      `${asset.assetTag} has a pending transfer request.`,
      "AssetTransferRequest",
      transfer._id
    );
    feedback("/employee", { success: "Transfer request submitted" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/employee", { error: error instanceof Error ? error.message : "Unable to request transfer" });
  }
}

export async function requestAssetReturn(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  const allocationId = String(formData.get("allocationId") ?? "");
  if (!mongoose.isValidObjectId(allocationId)) feedback("/employee", { error: "Invalid allocation" });
  try {
    const allocation = await AssetAllocation.findOne({
      _id: new mongoose.Types.ObjectId(allocationId),
      organizationId: membership.organizationId,
      status: { $in: ["Active", "Overdue"] },
      returnRequestStatus: "None",
      employeeId: membership._id,
    });
    if (!allocation) throw new Error("Active allocation not found");
    const reason = String(formData.get("reason") ?? "").trim();
    const remarks = String(formData.get("remarks") ?? "").trim();
    if (!reason || reason.length > 500) throw new Error("Return reason is required (up to 500 characters)");
    const updated = await AssetAllocation.findOneAndUpdate({ _id: allocation._id, organizationId: membership.organizationId, employeeId: membership._id, status: { $in: ["Active", "Overdue"] }, returnRequestStatus: "None" }, { $set: { returnRequestStatus: "Pending", returnRequestedAt: new Date(), returnRequestedBy: new mongoose.Types.ObjectId(user.id), returnRequestReason: reason, returnRequestRemarks: remarks } }, { new: true });
    if (!updated) throw new Error("Return request already exists or allocation is no longer active");
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: allocation.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "RETURN_REQUESTED",
      entityType: "AssetAllocation",
      entityId: updated._id,
      description: "Requested asset return approval.",
      newState: { returnRequestStatus: "Pending" },
    });
    await notifyAssetManagers(
      membership.organizationId,
      "RETURN_REQUEST",
      "Return request",
      "An asset return request is awaiting approval.",
      "AssetAllocation",
      allocation._id
    );
    feedback("/employee", { success: "Return request submitted" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/employee", { error: error instanceof Error ? error.message : "Unable to request return" });
  }
}

export async function createMaintenanceRequest(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  const assetId = String(formData.get("assetId") ?? "");
  if (!mongoose.isValidObjectId(assetId)) {
    return { ok: false as const, error: "Invalid asset" };
  }
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: membership.organizationId,
      assignedTo: membership._id,
      status: "Allocated",
    }).lean();
    if (!asset) throw new Error("Asset not found");
    const allocation = await AssetAllocation.exists({ organizationId: membership.organizationId, assetId: asset._id, employeeId: membership._id, status: { $in: ["Active", "Overdue"] } });
    if (!allocation) throw new Error("Asset is not currently allocated to you");
    const issueDescription = String(formData.get("issueDescription") ?? "").trim();
    if (!issueDescription) throw new Error("Issue description is required");
    const priority = String(formData.get("priority") ?? "Medium") as "Low" | "Medium" | "High" | "Critical";
    if (!["Low", "Medium", "High", "Critical"].includes(priority)) throw new Error("Invalid priority");
    const request = await MaintenanceRequest.create({
      organizationId: membership.organizationId,
      assetId: asset._id,
      requestedBy: new mongoose.Types.ObjectId(user.id),
      issueDescription,
      priority,
      attachments: [],
      status: "Pending",
    }) as unknown as MaintenanceRequestDocument;
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_REQUESTED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Raised a maintenance request.",
      newState: { status: "Pending", priority },
    });
    await notifyAssetManagers(
      membership.organizationId,
      "MAINTENANCE_REQUEST",
      "Maintenance request",
      `${asset.assetTag} has a pending maintenance request.`,
      "MaintenanceRequest",
      request._id
    );
    return { ok: true as const, requestId: request._id.toString() };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to raise maintenance request",
    };
  }
}

type AttachmentMetadataInput = {
  publicId: string;
  secureUrl: string;
  format: string;
  bytes: number;
  resourceType: CloudinaryResourceType;
  kind: "images" | "documents";
  originalFilename?: string;
};

export async function attachMaintenanceAttachments(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  const requestId = String(formData.get("requestId") ?? "");
  const assetId = String(formData.get("assetId") ?? "");
  const metadataRaw = String(formData.get("metadata") ?? "");
  if (
    !mongoose.isValidObjectId(requestId) ||
    !mongoose.isValidObjectId(assetId)
  ) {
    return { ok: false as const, error: "Invalid attachment request" };
  }
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: membership.organizationId,
      requestedBy: new mongoose.Types.ObjectId(user.id),
      assetId: new mongoose.Types.ObjectId(assetId),
    });
    if (!request) throw new Error("Maintenance request not found");
    const parsed = JSON.parse(metadataRaw) as AttachmentMetadataInput[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { ok: true as const };
    }
    const attachments = [];
    for (const item of parsed) {
      if (
        !item.publicId ||
        !["images", "documents"].includes(item.kind) ||
        !isPublicIdInAssetFolder(
          item.publicId,
          membership.organizationId.toString(),
          assetId,
          item.kind
        )
      ) {
        throw new Error("Attachment is outside the authorized asset folder");
      }
      const metadata = await getCloudinaryResourceMetadata(
        item.publicId,
        item.resourceType
      );
      attachments.push({
        publicId: metadata.publicId,
        secureUrl: metadata.secureUrl,
        format: metadata.format || item.format,
        bytes: metadata.bytes || item.bytes,
        resourceType: item.resourceType,
        originalFilename: item.originalFilename ?? "",
        fileName: item.originalFilename ?? "",
        uploadedBy: new mongoose.Types.ObjectId(user.id),
        uploadedAt: new Date(),
      });
    }
    request.attachments.push(...attachments);
    await request.save();
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: request.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_ATTACHMENTS_ADDED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: `Added ${attachments.length} maintenance attachments.`,
      newState: { attachmentCount: request.attachments.length },
    });
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to attach files",
    };
  }
}

function parseBookingDate(value: string) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) throw new Error("Enter a valid booking date and time");
  return date;
}

export async function createEmployeeBooking(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  try {
    const resourceId = String(formData.get("resourceId") ?? "");
    if (!mongoose.isValidObjectId(resourceId)) throw new Error("Select a shared resource");
    const resource = await Asset.findOne({ _id: resourceId, organizationId: membership.organizationId, isSharedBookable: true, status: { $nin: ["Retired", "Disposed", "Lost", "Under Maintenance"] } }).lean();
    if (!resource) throw new Error("Bookable resource not found or unavailable");
    const startAt = parseBookingDate(String(formData.get("startAt") ?? ""));
    const endAt = parseBookingDate(String(formData.get("endAt") ?? ""));
    if (startAt < new Date() || startAt >= endAt) throw new Error("Choose a future time range with start before end");
    const purpose = String(formData.get("purpose") ?? "").trim();
    if (!purpose || purpose.length > 200) throw new Error("Purpose is required and must be under 200 characters");
    if (!membership.departmentId && !resource.departmentId) throw new Error("An organization department is required to record this booking");
    const bookingId = new mongoose.Types.ObjectId();
    const reserved = await Asset.updateOne({ _id: resource._id, organizationId: membership.organizationId, isSharedBookable: true, $nor: [{ bookingWindows: { $elemMatch: { status: "Active", startAt: { $lt: endAt }, endAt: { $gt: startAt } } } }] }, { $push: { bookingWindows: { bookingId, startAt, endAt, status: "Active" } } });
    if (reserved.modifiedCount !== 1) throw new Error("That resource was booked by another request. Choose another time.");
    try {
      await ResourceBooking.create({ _id: bookingId, organizationId: membership.organizationId, resourceId: resource._id, departmentId: membership.departmentId ?? resource.departmentId!, bookedBy: membership._id, startAt, endAt, purpose, details: String(formData.get("details") ?? "").trim(), status: "Upcoming" });
    } catch (error) {
      await Asset.updateOne({ _id: resource._id, organizationId: membership.organizationId }, { $pull: { bookingWindows: { bookingId } } });
      throw error;
    }
    await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: resource._id, action: "RESOURCE_BOOKED", entityType: "ResourceBooking", entityId: bookingId, description: `Booked shared resource ${resource.assetTag}.`, newState: { status: "Upcoming", startAt, endAt } });
    feedback("/employee/bookings", { success: "Resource booked" });
  } catch (error) { if (isNextRedirect(error)) throw error; feedback("/employee/bookings", { error: error instanceof Error ? error.message : "Unable to create booking" }); }
}

export async function rescheduleEmployeeBooking(formData: FormData) {
  const { membership } = await requireEmployeeActor();
  const id = String(formData.get("bookingId") ?? "");
  if (!mongoose.isValidObjectId(id)) feedback("/employee/bookings", { error: "Invalid booking" });
  try {
    const booking = await ResourceBooking.findOne({ _id: id, organizationId: membership.organizationId, bookedBy: membership._id, status: "Upcoming", startAt: { $gt: new Date() } });
    if (!booking) throw new Error("Booking cannot be rescheduled");
    const startAt = parseBookingDate(String(formData.get("startAt") ?? ""));
    const endAt = parseBookingDate(String(formData.get("endAt") ?? ""));
    if (startAt < new Date() || startAt >= endAt) throw new Error("Choose a future time range with start before end");
    const resource = await Asset.findOneAndUpdate(
      {
        _id: booking.resourceId,
        organizationId: membership.organizationId,
        $and: [
          { bookingWindows: { $elemMatch: { bookingId: booking._id, status: "Active" } } },
          { bookingWindows: { $not: { $elemMatch: { bookingId: { $ne: booking._id }, status: "Active", startAt: { $lt: endAt }, endAt: { $gt: startAt } } } } },
        ],
      },
      { $set: { "bookingWindows.$[slot].startAt": startAt, "bookingWindows.$[slot].endAt": endAt } },
      { arrayFilters: [{ "slot.bookingId": booking._id, "slot.status": "Active" }] }
    );
    if (!resource) throw new Error("That resource is already booked or its reservation is unavailable");
    const previous = { startAt: booking.startAt, endAt: booking.endAt };
    try { booking.startAt = startAt; booking.endAt = endAt; await booking.save(); }
    catch (error) {
      await Asset.updateOne({ _id: booking.resourceId, organizationId: membership.organizationId, "bookingWindows.bookingId": booking._id }, { $set: { "bookingWindows.$.startAt": previous.startAt, "bookingWindows.$.endAt": previous.endAt } });
      throw error;
    }
    feedback("/employee/bookings", { success: "Booking rescheduled" });
  } catch (error) { if (isNextRedirect(error)) throw error; feedback("/employee/bookings", { error: error instanceof Error ? error.message : "Unable to reschedule booking" }); }
}

export async function cancelEmployeeBooking(formData: FormData) {
  const { user, membership } = await requireEmployeeActor();
  const id = String(formData.get("bookingId") ?? "");
  if (!mongoose.isValidObjectId(id)) feedback("/employee/bookings", { error: "Invalid booking" });
  const booking = await ResourceBooking.findOneAndUpdate({ _id: id, organizationId: membership.organizationId, bookedBy: membership._id, status: "Upcoming", startAt: { $gt: new Date() } }, { $set: { status: "Cancelled" } }, { new: true });
  if (!booking) feedback("/employee/bookings", { error: "Booking cannot be cancelled" });
  await Asset.updateOne({ _id: booking.resourceId, organizationId: membership.organizationId, "bookingWindows.bookingId": booking._id }, { $set: { "bookingWindows.$.status": "Cancelled" } });
  await createActivityLog({ organizationId: membership.organizationId, actorId: user.id, actorMembershipId: membership._id, assetId: booking.resourceId, action: "RESOURCE_BOOKING_CANCELLED", entityType: "ResourceBooking", entityId: booking._id, description: "Cancelled a resource booking.", previousState: { status: "Upcoming" }, newState: { status: "Cancelled" } });
  feedback("/employee/bookings", { success: "Booking cancelled" });
}
