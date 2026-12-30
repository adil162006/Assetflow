"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { MaintenanceRequest, type MaintenanceRequestDocument } from "@/models/MaintenanceRequest";
import { Membership } from "@/models/Membership";
import { createActivityLog } from "@/services/activity-log.service";
import { createNotifications } from "@/services/notification.service";

function feedback(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params).toString()}`);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

function parseAttachments(value: string) {
  return value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean).map((url) => ({
    url,
    fileName: url.split("/").pop() ?? "attachment",
  }));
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
    }).lean() as {
      _id: mongoose.Types.ObjectId;
      assetTag: string;
      assignedTo: mongoose.Types.ObjectId | null;
      departmentId: mongoose.Types.ObjectId | null;
    } | null;
    if (!asset) throw new Error("Allocated asset not found");
    const requestedTo = await Membership.findOne({
      _id: new mongoose.Types.ObjectId(requestedToId),
      organizationId: membership.organizationId,
      status: "ACTIVE",
    }).lean();
    if (!requestedTo) throw new Error("Recipient is not active in this organization");
    if (requestedTo._id.toString() === asset.assignedTo?.toString()) throw new Error("Asset is already held by the requested recipient");
    const reason = String(formData.get("reason") ?? "").trim();
    if (!reason) throw new Error("Transfer reason is required");
    const transfer = await AssetTransferRequest.create({
      organizationId: membership.organizationId,
      assetId: asset._id,
      currentHolderId: asset.assignedTo ?? null,
      requestedBy: new mongoose.Types.ObjectId(user.id),
      requestedTo: requestedTo._id,
      fromDepartmentId: asset.departmentId ?? null,
      toDepartmentId: requestedTo.departmentId ?? null,
      reason,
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
      $or: [
        { employeeId: membership._id },
        ...(membership.departmentId ? [{ departmentId: membership.departmentId }] : []),
      ],
    });
    if (!allocation) throw new Error("Active allocation not found");
    allocation.returnRequestStatus = "Pending";
    allocation.returnRequestedAt = new Date();
    allocation.returnRequestedBy = new mongoose.Types.ObjectId(user.id);
    await allocation.save();
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: allocation.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "RETURN_REQUESTED",
      entityType: "AssetAllocation",
      entityId: allocation._id,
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
  if (!mongoose.isValidObjectId(assetId)) feedback("/employee", { error: "Invalid asset" });
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: membership.organizationId,
    }).lean();
    if (!asset) throw new Error("Asset not found");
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
      attachments: parseAttachments(String(formData.get("attachments") ?? "")),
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
    feedback("/employee", { success: "Maintenance request submitted" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/employee", { error: error instanceof Error ? error.message : "Unable to raise maintenance request" });
  }
}
