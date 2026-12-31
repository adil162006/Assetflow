"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import {
  requireAssetManagerOrganization,
  requireOrganizationMembership,
  requireRole,
} from "@/auth/permissions";
import { Asset, type AssetDocument } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { AssetAuditCycle, type AssetAuditCycleDocument } from "@/models/AssetAuditCycle";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { AssetCounter } from "@/models/AssetCounter";
import { AssetCategory } from "@/models/AssetCategory";
import { getAssetUploadLimits } from "@/lib/env";
import { validateAssetCustomFieldValues } from "@/services/asset-category.service";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { Notification } from "@/models/Notification";
import { createActivityLog } from "@/services/activity-log.service";
import { createNotification, createNotifications } from "@/services/notification.service";
import {
  buildAssetTag,
  canTransitionAssetLifecycle,
  canTransitionAudit,
  canTransitionMaintenance,
  canTransitionTransfer,
  maintenanceApprovalAssetStatuses,
  isAssetEligibleForAllocation,
} from "@/services/asset-manager-policy";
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

function parseDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(`${value}T00:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) throw new Error("Invalid date");
  return date;
}

function parseAttachments(value: string) {
  return value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean).map((url) => ({
    url,
    fileName: url.split("/").pop() ?? "attachment",
  }));
}

function parseCustomFields(value: string) {
  if (!value.trim()) return {};
  const parsed = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid custom fields");
  }
  return parsed;
}

async function requireTransferApprover() {
  const { user, membership } = await requireOrganizationMembership();
  if (!["ASSET_MANAGER", "DEPARTMENT_HEAD"].includes(membership.role)) {
    redirect("/unauthorized");
  }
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
  await createNotifications(managers.map((membership) => ({
    organizationId,
    recipientId: membership.userId,
    type,
    title,
    message,
    entityType,
    entityId,
  })));
}

export async function createAsset(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  try {
    const name = String(formData.get("name") ?? "").trim();
    const categoryId = String(formData.get("categoryId") ?? "");
    if (!name || !mongoose.isValidObjectId(categoryId)) throw new Error("Name and category are required");
    const category = await AssetCategory.findOne({
      _id: new mongoose.Types.ObjectId(categoryId),
      organizationId: organization._id,
      isActive: true,
    }).lean() as {
      _id: mongoose.Types.ObjectId;
      customFields: Array<{ key: string; label: string; type: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT"; required?: boolean; options?: string[]; defaultValue?: unknown }>;
    } | null;
    if (!category) throw new Error("Category does not belong to this organization");
    const departmentIdRaw = String(formData.get("departmentId") ?? "");
    let departmentId: mongoose.Types.ObjectId | null = null;
    if (departmentIdRaw) {
      if (!mongoose.isValidObjectId(departmentIdRaw)) throw new Error("Invalid department");
      departmentId = new mongoose.Types.ObjectId(departmentIdRaw);
      const department = await Department.findOne({
        _id: departmentId,
        organizationId: organization._id,
        status: "ACTIVE",
      }).lean() as { _id: mongoose.Types.ObjectId } | null;
      if (!department) throw new Error("Department does not belong to this organization");
    }
    const serialNumber = String(formData.get("serialNumber") ?? "").trim() || undefined;
    if (serialNumber) {
      const duplicate = await Asset.exists({
        organizationId: organization._id,
        serialNumber,
      });
      if (duplicate) throw new Error("Serial number already exists in this organization");
    }
    const acquisitionDateRaw = String(formData.get("acquisitionDate") ?? "");
    const acquisitionDate = acquisitionDateRaw ? parseDateOnly(acquisitionDateRaw) : null;
    if (acquisitionDate && Number.isNaN(acquisitionDate.getTime())) throw new Error("Invalid acquisition date");
    const costRaw = String(formData.get("acquisitionCost") ?? "");
    const acquisitionCost = costRaw ? Number(costRaw) : null;
    if (acquisitionCost !== null && (!Number.isFinite(acquisitionCost) || acquisitionCost < 0)) {
      throw new Error("Acquisition cost must be zero or greater");
    }
    const condition = String(formData.get("condition") ?? "Good") as "Excellent" | "Good" | "Fair" | "Poor" | "Damaged";
    if (!["Excellent", "Good", "Fair", "Poor", "Damaged"].includes(condition)) throw new Error("Invalid condition");
    const counter = await AssetCounter.findOneAndUpdate(
      { organizationId: organization._id, counterType: "ASSET_TAG" },
      { $inc: { currentValue: 1 }, $set: { updatedAt: new Date() }, $setOnInsert: { organizationId: organization._id, counterType: "ASSET_TAG" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    const assetTag = buildAssetTag(counter.currentValue);
    const asset = await Asset.create({
      organizationId: organization._id,
      assetTag,
      name,
      description: String(formData.get("description") ?? "").trim(),
      categoryId: category._id,
      serialNumber,
      acquisitionDate,
      acquisitionCost,
      condition,
      location: String(formData.get("location") ?? "").trim(),
      departmentId,
      assignedTo: null,
      status: "Available",
      isSharedBookable: formData.get("isSharedBookable") === "on",
      images: [],
      documents: [],
      customFields: validateAssetCustomFieldValues(
        category.customFields,
        parseCustomFields(String(formData.get("customFields") ?? "{}"))
      ),
      createdBy: new mongoose.Types.ObjectId(user.id),
      updatedBy: new mongoose.Types.ObjectId(user.id),
    }) as unknown as AssetDocument;
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_REGISTERED",
      entityType: "Asset",
      entityId: asset._id,
      description: `Registered asset ${asset.assetTag} — ${asset.name}.`,
      newState: { status: asset.status, condition: asset.condition },
    });
    return { ok: true as const, assetId: asset._id.toString() };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to register asset",
    };
  }
}

export async function updateAsset(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const assetId = String(formData.get("assetId") ?? "");
  if (!mongoose.isValidObjectId(assetId)) feedback("/asset-manager/assets", { error: "Invalid asset" });
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: organization._id,
    });
    if (!asset) throw new Error("Asset not found");
    const categoryId = String(formData.get("categoryId") ?? "");
    if (!mongoose.isValidObjectId(categoryId)) throw new Error("Invalid category");
    const category = await AssetCategory.findOne({
      _id: new mongoose.Types.ObjectId(categoryId),
      organizationId: organization._id,
      isActive: true,
    }).lean();
    if (!category) throw new Error("Category does not belong to this organization");
    const departmentIdRaw = String(formData.get("departmentId") ?? "");
    let departmentId: mongoose.Types.ObjectId | null = null;
    if (departmentIdRaw) {
      if (!mongoose.isValidObjectId(departmentIdRaw)) throw new Error("Invalid department");
      departmentId = new mongoose.Types.ObjectId(departmentIdRaw);
      const department = await Department.findOne({ _id: departmentId, organizationId: organization._id, status: "ACTIVE" }).lean();
      if (!department) throw new Error("Department does not belong to this organization");
    }

    const serialNumber = String(formData.get("serialNumber") ?? "").trim() || undefined;
    if (serialNumber) {
      const duplicate = await Asset.exists({
        organizationId: organization._id,
        serialNumber,
        _id: { $ne: asset._id },
      });
      if (duplicate) throw new Error("Serial number already exists in this organization");
    }
    const previous = { status: asset.status, condition: asset.condition, location: asset.location };
    asset.name = String(formData.get("name") ?? "").trim();
    if (!asset.name) throw new Error("Asset name is required");
    asset.description = String(formData.get("description") ?? "").trim();
    asset.categoryId = category._id;
    asset.serialNumber = serialNumber;
    const acquisitionDateRaw = String(formData.get("acquisitionDate") ?? "");
    asset.acquisitionDate = acquisitionDateRaw ? parseDateOnly(acquisitionDateRaw) : null;
    if (asset.acquisitionDate && Number.isNaN(asset.acquisitionDate.getTime())) throw new Error("Invalid acquisition date");
    const costRaw = String(formData.get("acquisitionCost") ?? "");
    asset.acquisitionCost = costRaw ? Number(costRaw) : null;
    if (asset.acquisitionCost !== null && (!Number.isFinite(asset.acquisitionCost) || asset.acquisitionCost < 0)) throw new Error("Invalid acquisition cost");
    const condition = String(formData.get("condition") ?? asset.condition);
    if (!["Excellent", "Good", "Fair", "Poor", "Damaged"].includes(condition)) throw new Error("Invalid condition");
    asset.condition = condition as typeof asset.condition;
    asset.location = String(formData.get("location") ?? "").trim();
    asset.departmentId = departmentId;
    asset.isSharedBookable = formData.get("isSharedBookable") === "on";
    asset.customFields = validateAssetCustomFieldValues(
      category.customFields,
      parseCustomFields(String(formData.get("customFields") ?? "{}"))
    );
    asset.updatedBy = new mongoose.Types.ObjectId(user.id);
    await asset.save();
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_UPDATED",
      entityType: "Asset",
      entityId: asset._id,
      description: `Updated asset ${asset.assetTag} — ${asset.name}.`,
      previousState: previous,
      newState: { status: asset.status, condition: asset.condition, location: asset.location },
    });
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to update asset",
    };
  }
}

export async function transitionAssetLifecycle(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const assetId = String(formData.get("assetId") ?? "");
  const to = String(formData.get("status") ?? "");
  if (!mongoose.isValidObjectId(assetId)) {
    feedback("/asset-manager/assets", { error: "Invalid asset" });
  }
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: organization._id,
    });
    if (!asset) throw new Error("Asset not found");
    if (!canTransitionAssetLifecycle(asset.status, to)) {
      throw new Error(`Cannot transition asset from ${asset.status} to ${to}`);
    }
    if (["Retired", "Disposed"].includes(to)) {
      const activeAllocation = await AssetAllocation.exists({
        organizationId: organization._id,
        assetId: asset._id,
        status: { $in: ["Active", "Overdue"] },
      });
      if (activeAllocation) throw new Error("Retire or dispose only after all allocations are returned");
      const unresolvedMaintenance = await MaintenanceRequest.exists({
        organizationId: organization._id,
        assetId: asset._id,
        status: { $in: ["Pending", "Approved", "Technician Assigned", "In Progress"] },
      });
      if (unresolvedMaintenance) throw new Error("Resolve maintenance before retirement or disposal");
    }
    const previousStatus = asset.status;
    asset.status = to as typeof asset.status;
    asset.updatedBy = new mongoose.Types.ObjectId(user.id);
    if (["Retired", "Disposed"].includes(to)) asset.isSharedBookable = false;
    await asset.save();
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_LIFECYCLE_CHANGED",
      entityType: "Asset",
      entityId: asset._id,
      description: `Changed asset lifecycle from ${previousStatus} to ${to}.`,
      previousState: { status: previousStatus },
      newState: { status: to },
    });
    feedback(`/asset-manager/assets/${asset._id}`, { success: `Asset moved to ${to}` });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback(`/asset-manager/assets/${assetId}`, {
      error: error instanceof Error ? error.message : "Unable to change lifecycle",
    });
  }
}

type AttachmentMetadataInput = {
  publicId: string;
  secureUrl: string;
  format: string;
  bytes: number;
  width?: number;
  height?: number;
  resourceType: CloudinaryResourceType;
  originalFilename?: string;
};

export async function attachAssetFiles(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const assetId = String(formData.get("assetId") ?? "");
  const kind = String(formData.get("kind") ?? "") as "images" | "documents";
  const metadataRaw = String(formData.get("metadata") ?? "");
  if (
    !mongoose.isValidObjectId(assetId) ||
    !["images", "documents"].includes(kind)
  ) {
    return { ok: false as const, error: "Invalid attachment request" };
  }
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: organization._id,
    });
    if (!asset) throw new Error("Asset not found");
    const parsed = JSON.parse(metadataRaw) as AttachmentMetadataInput[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { ok: true as const };
    }
    const limits = getAssetUploadLimits();
    const limit = kind === "images" ? limits.images : limits.documents;
    const currentAttachments = asset.get(kind) as Array<{ publicId?: string }>;
    if (currentAttachments.length + parsed.length > limit) {
      throw new Error(`A maximum of ${limit} ${kind} is allowed`);
    }
    const attachments = [];
    for (const item of parsed) {
      if (
        !item.publicId ||
        (kind === "images" && item.resourceType !== "image") ||
        (kind === "documents" && !["image", "raw"].includes(item.resourceType)) ||
        !isPublicIdInAssetFolder(
          item.publicId,
          organization._id.toString(),
          assetId,
          kind
        )
      ) {
        throw new Error("Attachment is outside the authorized asset folder");
      }
      const cloudinaryMetadata = await getCloudinaryResourceMetadata(
        item.publicId,
        item.resourceType
      );
      if (
        !isPublicIdInAssetFolder(
          cloudinaryMetadata.publicId,
          organization._id.toString(),
          assetId,
          kind
        ) ||
        cloudinaryMetadata.resourceType !== item.resourceType
      ) {
        throw new Error("Cloudinary file metadata does not match this asset upload");
      }
      attachments.push({
        publicId: cloudinaryMetadata.publicId,
        secureUrl: cloudinaryMetadata.secureUrl,
        format: cloudinaryMetadata.format || item.format,
        bytes: cloudinaryMetadata.bytes || item.bytes,
        width: cloudinaryMetadata.width,
        height: cloudinaryMetadata.height,
        resourceType: item.resourceType,
        originalFilename: item.originalFilename ?? "",
        fileName: item.originalFilename ?? "",
        uploadedBy: new mongoose.Types.ObjectId(user.id),
        uploadedAt: new Date(),
      });
    }
    asset.set(kind, [...asset.get(kind), ...attachments]);
    asset.updatedBy = new mongoose.Types.ObjectId(user.id);
    await asset.save();
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_ATTACHMENTS_ADDED",
      entityType: "Asset",
      entityId: asset._id,
      description: `Added ${attachments.length} ${kind} to ${asset.assetTag}.`,
      newState: { kind, count: attachments.length },
    });
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to attach files",
    };
  }
}

export async function deleteLegacyAssetAttachment(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const assetId = String(formData.get("assetId") ?? "");
  const kind = String(formData.get("kind") ?? "") as "images" | "documents";
  const url = String(formData.get("url") ?? "");
  if (
    !mongoose.isValidObjectId(assetId) ||
    !["images", "documents"].includes(kind) ||
    !url
  ) {
    return { ok: false as const, error: "Invalid attachment request" };
  }
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: organization._id,
    });
    if (!asset) throw new Error("Asset not found");
    const before = asset.get(kind) as Array<{ url?: string }>;
    if (!before.some((item) => item.url === url)) {
      throw new Error("Legacy attachment not found");
    }
    asset.set(kind, before.filter((item) => item.url !== url));
    asset.updatedBy = new mongoose.Types.ObjectId(user.id);
    await asset.save();
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_LEGACY_ATTACHMENT_REMOVED",
      entityType: "Asset",
      entityId: asset._id,
      description: `Removed a legacy ${kind.slice(0, -1)} attachment.`,
    });
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to remove attachment",
    };
  }
}

export async function allocateAsset(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const assetId = String(formData.get("assetId") ?? "");
  if (!mongoose.isValidObjectId(assetId)) feedback("/asset-manager/allocations", { error: "Invalid asset" });
  try {
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: organization._id,
    }).lean();
    if (!asset) throw new Error("Asset not found");
    if (!isAssetEligibleForAllocation(asset.status)) {
      let holder = "No active holder";
      if (asset.assignedTo) {
        const currentMembership = await Membership.findOne({ _id: asset.assignedTo, organizationId: organization._id }).lean();
        if (currentMembership) {
          const currentUser = await User.findById(currentMembership.userId).lean();
          holder = currentUser?.name ?? currentUser?.email ?? currentMembership.userId.toString();
        }
      }
      throw new Error(`Asset is ${asset.status}. Current holder: ${holder}. Use the transfer workflow for an allocated asset.`);
    }
    const recipientType = String(formData.get("recipientType") ?? "employee");
    const expectedReturnDateRaw = String(formData.get("expectedReturnDate") ?? "");
    const expectedReturnDate = expectedReturnDateRaw ? parseDateOnly(expectedReturnDateRaw) : null;
    if (expectedReturnDate && Number.isNaN(expectedReturnDate.getTime())) throw new Error("Invalid expected return date");
    let employeeId: mongoose.Types.ObjectId | null = null;
    let departmentId: mongoose.Types.ObjectId | null = null;
    if (recipientType === "employee") {
      const raw = String(formData.get("employeeId") ?? "");
      if (!mongoose.isValidObjectId(raw)) throw new Error("Select an employee");
      employeeId = new mongoose.Types.ObjectId(raw);
      const employee = await Membership.findOne({
        _id: employeeId,
        organizationId: organization._id,
        status: "ACTIVE",
      }).lean();
      if (!employee) throw new Error("Employee is not active in this organization");
      departmentId = employee.departmentId ?? null;
      if (!departmentId) throw new Error("Employee must belong to a department");
    } else if (recipientType === "department") {
      const raw = String(formData.get("departmentId") ?? "");
      if (!mongoose.isValidObjectId(raw)) throw new Error("Select a department");
      departmentId = new mongoose.Types.ObjectId(raw);
      const department = await Department.findOne({ _id: departmentId, organizationId: organization._id, status: "ACTIVE" }).lean();
      if (!department) throw new Error("Department does not belong to this organization");
    } else {
      throw new Error("Invalid recipient type");
    }
    const updatedAsset = await Asset.findOneAndUpdate(
      {
        _id: asset._id,
        organizationId: organization._id,
        status: "Available",
        assignedTo: null,
      },
      {
        $set: {
          status: "Allocated",
          assignedTo: employeeId,
          departmentId,
          updatedBy: new mongoose.Types.ObjectId(user.id),
        },
      },
      { new: true }
    );
    if (!updatedAsset) throw new Error("Asset was allocated by another request. Refresh and try again.");
    let allocation;
    try {
      allocation = await AssetAllocation.create({
        organizationId: organization._id,
        assetId: asset._id,
        employeeId,
        departmentId,
        allocatedBy: new mongoose.Types.ObjectId(user.id),
        allocationDate: new Date(),
        expectedReturnDate,
        status: "Active",
        allocationNotes: String(formData.get("allocationNotes") ?? "").trim(),
      });
    } catch (error) {
      await Asset.updateOne(
        { _id: asset._id, organizationId: organization._id, status: "Allocated", assignedTo: employeeId ?? null },
        { $set: { status: "Available", assignedTo: null } }
      );
      throw error;
    }
    try {
      await createActivityLog({
        organizationId: organization._id,
        assetId: asset._id,
        actorId: user.id,
        actorMembershipId: membership._id,
        action: "ASSET_ALLOCATED",
        entityType: "AssetAllocation",
        entityId: allocation._id,
        description: `Allocated ${asset.assetTag} to ${recipientType === "employee" ? "an employee" : "a department"}.`,
        previousState: { status: "Available" },
        newState: { status: "Allocated", allocationId: allocation._id.toString() },
      });
    } catch (error) {
      console.error("Allocation activity log failed", error);
    }
    if (employeeId) {
      try {
        const employee = await Membership.findById(employeeId).lean();
        if (employee) {
          await createNotification({
            organizationId: organization._id,
            recipientId: employee.userId,
            type: "ASSET_ALLOCATION",
            title: "Asset assigned",
            message: `${asset.assetTag} — ${asset.name} was assigned to you.`,
            entityType: "AssetAllocation",
            entityId: allocation._id,
          });
        }
      } catch (error) {
        console.error("Allocation notification failed", error);
      }
    }
    feedback("/asset-manager/allocations", { success: "Asset allocated" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/allocations", { error: error instanceof Error ? error.message : "Unable to allocate asset" });
  }
}

export async function approveTransferRequest(formData: FormData) {
  const { user, membership } = await requireTransferApprover();
  const transferId = String(formData.get("transferId") ?? "");
  if (!mongoose.isValidObjectId(transferId)) feedback("/asset-manager/transfers", { error: "Invalid transfer" });
  try {
    const transfer = await AssetTransferRequest.findOne({
      _id: new mongoose.Types.ObjectId(transferId),
      organizationId: membership.organizationId,
      status: { $in: ["Pending", "Department Head Approved"] },
    });
    if (!transfer) throw new Error("Pending transfer not found");
    const previousStatus = transfer.status;
    if (membership.role === "DEPARTMENT_HEAD") {
      if (
        transfer.status !== "Pending" ||
        membership.departmentId?.toString() !== transfer.toDepartmentId?.toString()
      ) {
        redirect("/unauthorized");
      }
      const recipient = await Membership.findOne({
        _id: transfer.requestedTo,
        organizationId: membership.organizationId,
        departmentId: transfer.toDepartmentId,
        status: "ACTIVE",
      }).lean();
      const currentAsset = await Asset.findOne({
        _id: transfer.assetId,
        organizationId: membership.organizationId,
        departmentId: transfer.fromDepartmentId,
        status: "Allocated",
        assignedTo: transfer.currentHolderId ?? null,
      }).lean();
      const activeAllocation = await AssetAllocation.exists({
        organizationId: membership.organizationId,
        assetId: transfer.assetId,
        departmentId: transfer.fromDepartmentId,
        employeeId: transfer.currentHolderId ?? null,
        status: { $in: ["Active", "Overdue"] },
      });
      if (!recipient || !currentAsset || !activeAllocation) {
        throw new Error("The recipient or current allocation changed. Ask the Asset Manager to review this transfer.");
      }
      if (!canTransitionTransfer(transfer.status as "Pending", "Department Head Approved")) {
        throw new Error("Invalid transfer transition");
      }
      transfer.status = "Department Head Approved";
      transfer.departmentHeadApprovedBy = new mongoose.Types.ObjectId(user.id);
      transfer.departmentHeadApprovedAt = new Date();
      transfer.departmentHeadDecision = "Approved";
    } else {
      if (transfer.status === "Pending") {
        const activeDepartmentHead = await Membership.exists({
          organizationId: membership.organizationId,
          departmentId: transfer.toDepartmentId,
          role: "DEPARTMENT_HEAD",
          status: "ACTIVE",
        });
        if (activeDepartmentHead) {
          throw new Error("Department Head approval is required before Asset Manager approval");
        }
        if (!canTransitionTransfer("Pending", "Asset Manager Approved")) {
          throw new Error("Invalid transfer transition");
        }
        transfer.departmentHeadDecision = "Not Required";
      } else {
        if (!canTransitionTransfer("Department Head Approved", "Asset Manager Approved")) {
          throw new Error("Invalid transfer transition");
        }
      }
      transfer.status = "Asset Manager Approved";
      transfer.assetManagerApprovedBy = new mongoose.Types.ObjectId(user.id);
      transfer.assetManagerApprovedAt = new Date();
      transfer.assetManagerDecision = "Approved";
    }
    transfer.reviewedBy = new mongoose.Types.ObjectId(user.id);
    transfer.reviewedAt = new Date();
    transfer.reviewNotes = String(formData.get("reviewNotes") ?? "").trim();
    if (membership.role === "DEPARTMENT_HEAD") transfer.departmentHeadNotes = transfer.reviewNotes;
    else transfer.assetManagerNotes = transfer.reviewNotes;
    if (membership.role === "DEPARTMENT_HEAD") transfer.departmentHeadDecision = "Rejected";
    else transfer.assetManagerDecision = "Rejected";
    if (membership.role === "DEPARTMENT_HEAD") transfer.assetManagerDecision = "Not Reached";
    if (membership.role === "ASSET_MANAGER" && transfer.status === "Pending") transfer.departmentHeadDecision = "Not Required";
    await transfer.save();
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: transfer.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "TRANSFER_APPROVED",
      entityType: "AssetTransferRequest",
      entityId: transfer._id,
      description: "Approved an asset transfer request.",
      previousState: { status: previousStatus },
      newState: { status: transfer.status },
    });
    const requestedTo = await Membership.findById(transfer.requestedTo).lean();
    const currentHolder = transfer.currentHolderId ? await Membership.findById(transfer.currentHolderId).lean() : null;
    await createNotifications([
      {
        organizationId: membership.organizationId,
        recipientId: transfer.requestedBy,
        type: "TRANSFER_APPROVED",
        title: "Transfer approved",
        message: "Your asset transfer request was approved.",
        entityType: "AssetTransferRequest",
        entityId: transfer._id,
      },
      ...(membership.role === "ASSET_MANAGER" && requestedTo ? [{
        organizationId: membership.organizationId,
        recipientId: requestedTo.userId,
        type: "TRANSFER_APPROVED",
        title: "Asset transfer approved",
        message: "An asset transfer to you was approved.",
        entityType: "AssetTransferRequest",
        entityId: transfer._id,
      }] : []),
      ...(membership.role === "ASSET_MANAGER" && currentHolder ? [{
        organizationId: membership.organizationId,
        recipientId: currentHolder.userId,
        type: "TRANSFER_APPROVED",
        title: "Asset transfer approved",
        message: "The asset currently held by you has an approved transfer.",
        entityType: "AssetTransferRequest",
        entityId: transfer._id,
      }] : []),
    ]);
    feedback(membership.role === "DEPARTMENT_HEAD" ? "/department-head/transfers" : "/asset-manager/transfers", {
      success: membership.role === "DEPARTMENT_HEAD"
        ? "Department Head approval recorded"
        : "Transfer approved",
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/transfers", { error: error instanceof Error ? error.message : "Unable to approve transfer" });
  }
}

export async function rejectTransferRequest(formData: FormData) {
  const { user, membership } = await requireTransferApprover();
  const transferId = String(formData.get("transferId") ?? "");
  if (!mongoose.isValidObjectId(transferId)) feedback("/asset-manager/transfers", { error: "Invalid transfer" });
  try {
    const transfer = await AssetTransferRequest.findOne({
      _id: new mongoose.Types.ObjectId(transferId),
      organizationId: membership.organizationId,
      status: { $in: ["Pending", "Department Head Approved"] },
    });
    if (!transfer) throw new Error("Pending transfer not found");
    if (
      membership.role === "DEPARTMENT_HEAD" &&
      (transfer.status !== "Pending" ||
        membership.departmentId?.toString() !== transfer.toDepartmentId?.toString())
    ) redirect("/unauthorized");
    if (!canTransitionTransfer(transfer.status as "Pending" | "Department Head Approved", "Rejected")) throw new Error("Invalid transfer transition");
    transfer.status = "Rejected";
    transfer.reviewedBy = new mongoose.Types.ObjectId(user.id);
    transfer.reviewedAt = new Date();
    transfer.reviewNotes = String(formData.get("reviewNotes") ?? "").trim();
    if (membership.role === "DEPARTMENT_HEAD") transfer.departmentHeadNotes = transfer.reviewNotes;
    else transfer.assetManagerNotes = transfer.reviewNotes;
    await transfer.save();
    await createNotification({
      organizationId: membership.organizationId,
      recipientId: transfer.requestedBy,
      type: "TRANSFER_REJECTED",
      title: "Transfer rejected",
      message: transfer.reviewNotes || "Your asset transfer request was rejected.",
      entityType: "AssetTransferRequest",
      entityId: transfer._id,
    });
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: transfer.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "TRANSFER_REJECTED",
      entityType: "AssetTransferRequest",
      entityId: transfer._id,
      description: "Rejected an asset transfer request.",
      previousState: { status: "Pending" },
      newState: { status: "Rejected" },
    });
    feedback(membership.role === "DEPARTMENT_HEAD" ? "/department-head/transfers" : "/asset-manager/transfers", { success: "Transfer rejected" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/transfers", { error: error instanceof Error ? error.message : "Unable to reject transfer" });
  }
}

export async function completeTransferRequest(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const transferId = String(formData.get("transferId") ?? "");
  if (!mongoose.isValidObjectId(transferId)) feedback("/asset-manager/transfers", { error: "Invalid transfer" });
  try {
    const transfer = await AssetTransferRequest.findOne({
      _id: new mongoose.Types.ObjectId(transferId),
      organizationId: organization._id,
      status: "Asset Manager Approved",
    });
    if (!transfer) throw new Error("Approved transfer not found");
    if (!canTransitionTransfer(transfer.status as "Asset Manager Approved", "Completed")) throw new Error("Invalid transfer transition");
    const currentAllocation = await AssetAllocation.findOne({
      organizationId: organization._id,
      assetId: transfer.assetId,
      status: { $in: ["Active", "Overdue"] },
    });
    if (!currentAllocation) throw new Error("Current allocation not found");
    const requestedTo = await Membership.findOne({
      _id: transfer.requestedTo,
      organizationId: organization._id,
      status: "ACTIVE",
    }).lean();
    if (!requestedTo) throw new Error("Requested recipient is not active");
    const currentHolderId = transfer.currentHolderId ?? null;
    const updatedAsset = await Asset.findOneAndUpdate(
      {
        _id: transfer.assetId,
        organizationId: organization._id,
        status: "Allocated",
        assignedTo: currentHolderId,
      },
      {
        $set: {
          assignedTo: requestedTo._id,
          departmentId: requestedTo.departmentId ?? transfer.toDepartmentId ?? null,
          updatedBy: new mongoose.Types.ObjectId(user.id),
        },
      },
      { new: true }
    );
    if (!updatedAsset) throw new Error("Asset holder changed. Transfer cannot be completed safely.");
    const previousAllocation = {
      status: currentAllocation.status,
      actualReturnDate: currentAllocation.actualReturnDate,
      returnCondition: currentAllocation.returnCondition,
      returnNotes: currentAllocation.returnNotes,
      returnedBy: currentAllocation.returnedBy,
      approvedBy: currentAllocation.approvedBy,
      returnRequestStatus: currentAllocation.returnRequestStatus,
    };
    const now = new Date();
    const returnedAllocation = await AssetAllocation.findOneAndUpdate(
      { _id: currentAllocation._id, organizationId: organization._id, status: previousAllocation.status },
      {
        $set: {
          status: "Returned",
          actualReturnDate: now,
          returnCondition: "Good",
          returnNotes: "Transferred to another holder",
          returnedBy: new mongoose.Types.ObjectId(user.id),
          approvedBy: new mongoose.Types.ObjectId(user.id),
          returnRequestStatus: "Approved",
        },
      },
      { new: true }
    );
    if (!returnedAllocation) {
      await Asset.updateOne(
        { _id: transfer.assetId, organizationId: organization._id, status: "Allocated", assignedTo: requestedTo._id },
        { $set: { assignedTo: currentHolderId, departmentId: currentAllocation.departmentId } }
      );
      throw new Error("Current allocation changed. Transfer cannot be completed.");
    }
    let newAllocationId: mongoose.Types.ObjectId | null = null;
    try {
      const newAllocation = await AssetAllocation.create({
        organizationId: organization._id,
        assetId: transfer.assetId,
        employeeId: requestedTo._id,
        departmentId: requestedTo.departmentId ?? transfer.toDepartmentId ?? null,
        allocatedBy: new mongoose.Types.ObjectId(user.id),
        allocationDate: now,
        expectedReturnDate: currentAllocation.expectedReturnDate,
        status: "Active",
        allocationNotes: `Transferred from ${currentHolderId?.toString() ?? "department"}`,
      });
      newAllocationId = newAllocation._id;
      transfer.status = "Completed";
      transfer.completedAt = now;
      await transfer.save();
      await createActivityLog({
        organizationId: organization._id,
        assetId: transfer.assetId,
        actorId: user.id,
        actorMembershipId: membership._id,
        action: "TRANSFER_COMPLETED",
        entityType: "AssetTransferRequest",
        entityId: transfer._id,
        description: "Completed an approved asset transfer.",
        previousState: { status: "Approved", holder: currentHolderId?.toString() ?? null },
        newState: { status: "Completed", holder: requestedTo._id.toString(), allocationId: newAllocation._id.toString() },
      });
      await createNotifications([
        {
          organizationId: organization._id,
          recipientId: transfer.requestedBy,
          type: "TRANSFER_COMPLETED",
          title: "Transfer completed",
          message: "The approved asset transfer was completed.",
          entityType: "AssetTransferRequest",
          entityId: transfer._id,
        },
        {
          organizationId: organization._id,
          recipientId: requestedTo.userId,
          type: "ASSET_ALLOCATION",
          title: "Asset transferred to you",
          message: "An asset was transferred to you.",
          entityType: "AssetAllocation",
          entityId: newAllocation._id,
        },
      ]);
      feedback("/asset-manager/transfers", { success: "Transfer completed" });
    } catch (error) {
      if (newAllocationId) {
        await AssetAllocation.deleteOne({
          _id: newAllocationId,
          organizationId: organization._id,
        });
      }
      await AssetAllocation.updateOne(
        { _id: currentAllocation._id, organizationId: organization._id, status: "Returned" },
        {
          $set: {
            status: previousAllocation.status,
            actualReturnDate: previousAllocation.actualReturnDate,
            returnCondition: previousAllocation.returnCondition,
            returnNotes: previousAllocation.returnNotes,
            returnedBy: previousAllocation.returnedBy,
            approvedBy: previousAllocation.approvedBy,
            returnRequestStatus: previousAllocation.returnRequestStatus,
          },
        }
      );
      await Asset.updateOne(
        { _id: transfer.assetId, organizationId: organization._id, status: "Allocated", assignedTo: requestedTo._id },
        { $set: { assignedTo: currentHolderId, departmentId: currentAllocation.departmentId } }
      );
      throw error;
    }
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/transfers", { error: error instanceof Error ? error.message : "Unable to complete transfer" });
  }
}

export async function approveAssetReturn(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const allocationId = String(formData.get("allocationId") ?? "");
  if (!mongoose.isValidObjectId(allocationId)) feedback("/asset-manager/returns", { error: "Invalid return" });
  try {
    const allocation = await AssetAllocation.findOne({
      _id: new mongoose.Types.ObjectId(allocationId),
      organizationId: organization._id,
      status: { $in: ["Active", "Overdue"] },
      returnRequestStatus: "Pending",
    });
    if (!allocation) throw new Error("Pending return not found");
    const condition = String(formData.get("returnCondition") ?? "Good");
    if (!["Excellent", "Good", "Fair", "Poor", "Damaged"].includes(condition)) throw new Error("Invalid return condition");
    const actualReturnDateRaw = String(formData.get("actualReturnDate") ?? "");
    const actualReturnDate = actualReturnDateRaw ? parseDateOnly(actualReturnDateRaw) : new Date();
    if (Number.isNaN(actualReturnDate.getTime())) throw new Error("Invalid return date");
    const asset = await Asset.findOne({ _id: allocation.assetId, organizationId: organization._id });
    if (!asset) throw new Error("Asset not found");
    const otherActiveAllocation = await AssetAllocation.exists({
      organizationId: organization._id,
      assetId: asset._id,
      _id: { $ne: allocation._id },
      status: { $in: ["Active", "Overdue"] },
    });
    const unresolvedMaintenance = await MaintenanceRequest.exists({
      organizationId: organization._id,
      assetId: asset._id,
      status: { $in: ["Pending", "Approved", "Technician Assigned", "In Progress"] },
    });
    const previousStatus = asset.status;
    const previousAssignedTo = asset.assignedTo ?? null;
    const approvedBy = new mongoose.Types.ObjectId(user.id);
    const returnNotes = String(formData.get("returnNotes") ?? "").trim();
    const returnedAllocation = await AssetAllocation.findOneAndUpdate(
      {
        _id: allocation._id,
        organizationId: organization._id,
        status: allocation.status,
        returnRequestStatus: "Pending",
      },
      {
        $set: {
          status: "Returned",
          actualReturnDate,
          returnCondition: condition,
          returnNotes,
          returnedBy: allocation.returnRequestedBy ?? approvedBy,
          approvedBy,
          returnRequestStatus: "Approved",
        },
      },
      { new: true }
    );
    if (!returnedAllocation) throw new Error("Return request was already approved");
    let damageRequestId: mongoose.Types.ObjectId | null = null;
    try {
      if (condition === "Damaged") {
        const damageRequest = await MaintenanceRequest.create({
          organizationId: organization._id,
          assetId: asset._id,
          requestedBy: approvedBy,
          issueDescription: "Damaged asset returned during check-in",
          priority: "High",
          status: "Pending",
        });
        damageRequestId = damageRequest._id;
      }
      const nextAssetStatus = condition === "Damaged"
        ? "Under Maintenance"
        : previousStatus === "Allocated"
          ? otherActiveAllocation
            ? "Allocated"
            : unresolvedMaintenance
              ? "Under Maintenance"
              : "Available"
          : previousStatus;
      const updatedAsset = await Asset.findOneAndUpdate(
        {
          _id: asset._id,
          organizationId: organization._id,
          status: previousStatus,
          assignedTo: previousAssignedTo,
        },
        {
          $set: {
            condition,
            status: nextAssetStatus,
            assignedTo: otherActiveAllocation ? previousAssignedTo : null,
            updatedBy: approvedBy,
          },
        },
        { new: true }
      );
      if (!updatedAsset) throw new Error("Asset changed while approving this return; refresh and retry");
      asset.condition = condition as typeof asset.condition;
      asset.status = nextAssetStatus as typeof asset.status;
      asset.assignedTo = otherActiveAllocation ? previousAssignedTo : null;
    } catch (error) {
      if (damageRequestId) {
        await MaintenanceRequest.deleteOne({ _id: damageRequestId, organizationId: organization._id, status: "Pending" });
      }
      await AssetAllocation.updateOne(
        { _id: allocation._id, organizationId: organization._id, status: "Returned", returnRequestStatus: "Approved", approvedBy },
        {
          $set: {
            status: allocation.status,
            actualReturnDate: allocation.actualReturnDate,
            returnCondition: allocation.returnCondition,
            returnNotes: allocation.returnNotes,
            returnedBy: allocation.returnedBy,
            approvedBy: allocation.approvedBy,
            returnRequestStatus: "Pending",
          },
        }
      );
      throw error;
    }
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_RETURNED",
      entityType: "AssetAllocation",
      entityId: allocation._id,
      description: `Approved return of ${asset.assetTag}.`,
      previousState: { status: previousStatus, allocationStatus: "Active" },
      newState: { status: asset.status, allocationStatus: "Returned", condition },
    });
    if (allocation.employeeId) {
      const employee = await Membership.findById(allocation.employeeId).lean();
      if (employee) {
        await createNotification({
          organizationId: organization._id,
          recipientId: employee.userId,
          type: "RETURN_APPROVED",
          title: "Return approved",
          message: `${asset.assetTag} was returned and approved.`,
          entityType: "AssetAllocation",
          entityId: allocation._id,
        });
      }
    }
    feedback("/asset-manager/returns", { success: "Return approved" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/returns", { error: error instanceof Error ? error.message : "Unable to approve return" });
  }
}

export async function rejectAssetReturn(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const allocationId = String(formData.get("allocationId") ?? "");
  if (!mongoose.isValidObjectId(allocationId)) feedback("/asset-manager/returns", { error: "Invalid return request" });
  try {
    const reviewNotes = String(formData.get("reviewNotes") ?? "").trim();
    if (!reviewNotes || reviewNotes.length > 1000) throw new Error("Enter a rejection reason (up to 1,000 characters)");
    const allocation = await AssetAllocation.findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(allocationId), organizationId: organization._id, status: { $in: ["Active", "Overdue"] }, returnRequestStatus: "Pending" },
      { $set: { returnRequestStatus: "Rejected", returnReviewNotes: reviewNotes } },
      { new: true }
    );
    if (!allocation) throw new Error("Pending return request not found");
    await createActivityLog({
      organizationId: organization._id,
      assetId: allocation.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "RETURN_REQUEST_REJECTED",
      entityType: "AssetAllocation",
      entityId: allocation._id,
      description: "Rejected an employee asset return request.",
      previousState: { returnRequestStatus: "Pending" },
      newState: { returnRequestStatus: "Rejected", reviewNotes },
    });
    feedback("/asset-manager/returns", { success: "Return request rejected" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/returns", { error: error instanceof Error ? error.message : "Unable to reject return request" });
  }
}

export async function approveMaintenance(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const requestId = String(formData.get("requestId") ?? "");
  if (!mongoose.isValidObjectId(requestId)) feedback("/asset-manager/maintenance", { error: "Invalid request" });
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: organization._id,
      status: "Pending",
    });
    if (!request) throw new Error("Pending maintenance request not found");
    if (!canTransitionMaintenance(request.status as "Pending", "Approved")) throw new Error("Invalid maintenance transition");
    const approvedAt = new Date();
    const claimedRequest = await MaintenanceRequest.findOneAndUpdate(
      { _id: request._id, organizationId: organization._id, status: "Pending" },
      { $set: { status: "Approved", approvedBy: new mongoose.Types.ObjectId(user.id), approvedAt } },
      { new: true }
    );
    if (!claimedRequest) throw new Error("Maintenance request was already reviewed");
    const asset = await Asset.findOneAndUpdate(
      {
        _id: request.assetId,
        organizationId: organization._id,
        status: { $in: maintenanceApprovalAssetStatuses },
      },
      { $set: { status: "Under Maintenance", updatedBy: new mongoose.Types.ObjectId(user.id) } },
      { new: true }
    );
    if (!asset) {
      await MaintenanceRequest.updateOne(
        { _id: request._id, organizationId: organization._id, status: "Approved", approvedBy: new mongoose.Types.ObjectId(user.id) },
        { $set: { status: "Pending", approvedBy: null, approvedAt: null } }
      );
      throw new Error("Asset lifecycle does not allow maintenance approval");
    }
    await createActivityLog({
      organizationId: organization._id,
      assetId: request.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_APPROVED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Approved a maintenance request.",
      previousState: { status: "Pending" },
      newState: { status: "Approved", assetStatus: "Under Maintenance" },
    });
    await createNotification({
      organizationId: organization._id,
      recipientId: request.requestedBy,
      type: "MAINTENANCE_APPROVED",
      title: "Maintenance approved",
      message: "Your maintenance request was approved.",
      entityType: "MaintenanceRequest",
      entityId: request._id,
    });
    feedback("/asset-manager/maintenance", { success: "Maintenance approved" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/maintenance", { error: error instanceof Error ? error.message : "Unable to approve maintenance" });
  }
}

export async function rejectMaintenance(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const requestId = String(formData.get("requestId") ?? "");
  if (!mongoose.isValidObjectId(requestId)) feedback("/asset-manager/maintenance", { error: "Invalid request" });
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: organization._id,
      status: "Pending",
    });
    if (!request) throw new Error("Pending maintenance request not found");
    request.status = "Rejected";
    request.rejectedBy = new mongoose.Types.ObjectId(user.id);
    request.rejectionReason = String(formData.get("rejectionReason") ?? "").trim();
    await request.save();
    await createNotification({
      organizationId: organization._id,
      recipientId: request.requestedBy,
      type: "MAINTENANCE_REJECTED",
      title: "Maintenance rejected",
      message: request.rejectionReason || "Your maintenance request was rejected.",
      entityType: "MaintenanceRequest",
      entityId: request._id,
    });
    await createActivityLog({
      organizationId: organization._id,
      assetId: request.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_REJECTED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Rejected a maintenance request.",
      previousState: { status: "Pending" },
      newState: { status: "Rejected" },
    });
    feedback("/asset-manager/maintenance", { success: "Maintenance rejected" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/maintenance", { error: error instanceof Error ? error.message : "Unable to reject maintenance" });
  }
}

export async function assignTechnician(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const requestId = String(formData.get("requestId") ?? "");
  const technicianId = String(formData.get("technicianId") ?? "");
  if (!mongoose.isValidObjectId(requestId) || !mongoose.isValidObjectId(technicianId)) feedback("/asset-manager/maintenance", { error: "Invalid request or technician" });
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: organization._id,
      status: "Approved",
    });
    if (!request) throw new Error("Approved maintenance request not found");
    const technician = await Membership.findOne({
      _id: new mongoose.Types.ObjectId(technicianId),
      organizationId: organization._id,
      status: "ACTIVE",
    }).lean();
    if (!technician) throw new Error("Technician is not active in this organization");
    request.status = "Technician Assigned";
    request.technicianId = technician._id;
    await request.save();
    await createNotification({
      organizationId: organization._id,
      recipientId: technician.userId,
      type: "TECHNICIAN_ASSIGNED",
      title: "Technician assignment",
      message: "You were assigned to a maintenance request.",
      entityType: "MaintenanceRequest",
      entityId: request._id,
    });
    await createActivityLog({
      organizationId: organization._id,
      assetId: request.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "TECHNICIAN_ASSIGNED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Assigned a technician to a maintenance request.",
      previousState: { status: "Approved" },
      newState: { status: "Technician Assigned", technicianId: technician._id.toString() },
    });
    feedback("/asset-manager/maintenance", { success: "Technician assigned" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/maintenance", { error: error instanceof Error ? error.message : "Unable to assign technician" });
  }
}

export async function startMaintenance(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const requestId = String(formData.get("requestId") ?? "");
  if (!mongoose.isValidObjectId(requestId)) feedback("/asset-manager/maintenance", { error: "Invalid request" });
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: organization._id,
      status: "Technician Assigned",
    });
    if (!request) throw new Error("Assigned maintenance request not found");
    request.status = "In Progress";
    request.startedAt = new Date();
    await request.save();
    await createActivityLog({
      organizationId: organization._id,
      assetId: request.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_STARTED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Started maintenance work.",
      previousState: { status: "Technician Assigned" },
      newState: { status: "In Progress" },
    });
    feedback("/asset-manager/maintenance", { success: "Maintenance started" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/maintenance", { error: error instanceof Error ? error.message : "Unable to start maintenance" });
  }
}

export async function updateMaintenanceProgress(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const requestId = String(formData.get("requestId") ?? "");
  if (!mongoose.isValidObjectId(requestId)) feedback("/asset-manager/maintenance", { error: "Invalid request" });
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: organization._id,
      status: "In Progress",
    });
    if (!request) throw new Error("In-progress maintenance request not found");
    request.technicianNotes = String(formData.get("technicianNotes") ?? "").trim();
    await request.save();
    await createActivityLog({
      organizationId: organization._id,
      assetId: request.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_PROGRESS",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Updated maintenance progress.",
      newState: { status: "In Progress", technicianNotes: request.technicianNotes },
    });
    feedback("/asset-manager/maintenance", { success: "Progress updated" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/maintenance", { error: error instanceof Error ? error.message : "Unable to update progress" });
  }
}

export async function resolveMaintenance(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const requestId = String(formData.get("requestId") ?? "");
  if (!mongoose.isValidObjectId(requestId)) feedback("/asset-manager/maintenance", { error: "Invalid request" });
  try {
    const request = await MaintenanceRequest.findOne({
      _id: new mongoose.Types.ObjectId(requestId),
      organizationId: organization._id,
      status: "In Progress",
    });
    if (!request) throw new Error("In-progress maintenance request not found");
    if (!canTransitionMaintenance(request.status as "In Progress", "Resolved")) throw new Error("Invalid maintenance transition");
    const condition = String(formData.get("condition") ?? "Good");
    if (!["Excellent", "Good", "Fair", "Poor", "Damaged"].includes(condition)) throw new Error("Invalid condition");
    const asset = await Asset.findOne({ _id: request.assetId, organizationId: organization._id });
    if (!asset) throw new Error("Asset not found");
    const activeAllocation = await AssetAllocation.findOne({
      organizationId: organization._id,
      assetId: asset._id,
      status: { $in: ["Active", "Overdue"] },
    }).lean();
    const otherMaintenance = await MaintenanceRequest.exists({
      organizationId: organization._id,
      assetId: asset._id,
      _id: { $ne: request._id },
      status: { $in: ["Pending", "Approved", "Technician Assigned", "In Progress"] },
    });
    const eligibleStatus = condition === "Damaged" || otherMaintenance
      ? "Under Maintenance"
      : activeAllocation
        ? "Allocated"
        : asset.status === "Reserved"
          ? "Reserved"
          : ["Lost", "Retired", "Disposed"].includes(asset.status)
            ? asset.status
            : "Available";
    const claimedRequest = await MaintenanceRequest.findOneAndUpdate(
      { _id: request._id, organizationId: organization._id, status: "In Progress" },
      {
        $set: {
          status: "Resolved",
          resolutionDescription: String(formData.get("resolutionDescription") ?? "").trim(),
          resolvedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!claimedRequest) throw new Error("Maintenance request was already resolved");
    const updatedAsset = await Asset.findOneAndUpdate(
      { _id: asset._id, organizationId: organization._id, status: "Under Maintenance" },
      { $set: { condition, status: eligibleStatus, updatedBy: new mongoose.Types.ObjectId(user.id) } },
      { new: true }
    );
    if (!updatedAsset) {
      await MaintenanceRequest.updateOne(
        { _id: request._id, organizationId: organization._id, status: "Resolved" },
        { $set: { status: "In Progress", resolvedAt: null, resolutionDescription: "" } }
      );
      throw new Error("Asset status changed during maintenance resolution; refresh and retry");
    }
    request.status = "Resolved";
    request.resolutionDescription = String(formData.get("resolutionDescription") ?? "").trim();
    request.resolvedAt = new Date();
    asset.condition = condition as typeof asset.condition;
    asset.status = eligibleStatus as typeof asset.status;
    await createActivityLog({
      organizationId: organization._id,
      assetId: asset._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "MAINTENANCE_RESOLVED",
      entityType: "MaintenanceRequest",
      entityId: request._id,
      description: "Resolved a maintenance request.",
      previousState: { status: "In Progress", assetStatus: "Under Maintenance" },
      newState: { status: "Resolved", assetStatus: asset.status, condition },
    });
    await createNotifications([
      {
        organizationId: organization._id,
        recipientId: request.requestedBy,
        type: "MAINTENANCE_RESOLVED",
        title: "Maintenance resolved",
        message: "A maintenance request was resolved.",
        entityType: "MaintenanceRequest",
        entityId: request._id,
      },
      ...(request.technicianId ? [{
        organizationId: organization._id,
        recipientId: (await Membership.findById(request.technicianId).lean())?.userId ?? request.requestedBy,
        type: "MAINTENANCE_RESOLVED",
        title: "Maintenance resolved",
        message: "Your assigned maintenance request was resolved.",
        entityType: "MaintenanceRequest",
        entityId: request._id,
      }] : []),
    ]);
    feedback("/asset-manager/maintenance", { success: "Maintenance resolved" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/maintenance", { error: error instanceof Error ? error.message : "Unable to resolve maintenance" });
  }
}

export async function createAssetAuditCycle(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  try {
    const name = String(formData.get("name") ?? "").trim();
    const scopeType = String(formData.get("scopeType") ?? "") as "Organization" | "Department" | "Location";
    const startDate = parseDateOnly(String(formData.get("startDate") ?? ""));
    const endDate = parseDateOnly(String(formData.get("endDate") ?? ""));
    if (!name || !["Organization", "Department", "Location"].includes(scopeType)) throw new Error("Name and valid scope are required");
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) throw new Error("Invalid date range");
    const departmentIdRaw = String(formData.get("departmentId") ?? "");
    let departmentId: mongoose.Types.ObjectId | null = null;
    if (scopeType === "Department") {
      if (!mongoose.isValidObjectId(departmentIdRaw)) throw new Error("Select a department");
      departmentId = new mongoose.Types.ObjectId(departmentIdRaw);
      const department = await Department.findOne({ _id: departmentId, organizationId: organization._id, status: "ACTIVE" }).lean();
      if (!department) throw new Error("Department does not belong to this organization");
    }
    const location = String(formData.get("location") ?? "").trim();
    if (scopeType === "Location" && !location) throw new Error("Location is required");
    const auditorIds = formData.getAll("auditorIds").map((value) => String(value)).filter(Boolean);
    if (auditorIds.some((id) => !mongoose.isValidObjectId(id))) throw new Error("Invalid auditor");
    const assignedAuditors = auditorIds.map((id) => new mongoose.Types.ObjectId(id));
    const auditorCount = await Membership.countDocuments({
      _id: { $in: assignedAuditors },
      organizationId: organization._id,
      status: "ACTIVE",
    });
    if (auditorCount !== new Set(assignedAuditors.map((id) => id.toString())).size) throw new Error("Every auditor must be active in this organization");
    const cycle = await AssetAuditCycle.create({
      organizationId: organization._id,
      name,
      description: String(formData.get("description") ?? "").trim(),
      scopeType,
      departmentId,
      departmentIds: departmentId ? [departmentId] : [],
      location,
      startDate,
      endDate,
      status: "Draft",
      assignedAuditors,
      createdBy: new mongoose.Types.ObjectId(user.id),
    }) as unknown as AssetAuditCycleDocument;
    const assetFilter: Record<string, unknown> = { organizationId: organization._id };
    if (scopeType === "Department") assetFilter.departmentId = departmentId;
    if (scopeType === "Location") assetFilter.location = { $regex: `^${location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" };
    const assets = await Asset.find(assetFilter).select("_id").lean();
    const items = assets.map((asset, index) => ({
      organizationId: organization._id,
      auditCycleId: cycle._id,
      assetId: asset._id,
      auditorId: assignedAuditors.length ? assignedAuditors[index % assignedAuditors.length] : null,
      verificationStatus: "Pending",
      reviewStatus: "Pending",
    }));
    try {
      if (items.length) await AssetAuditItem.insertMany(items);
    } catch (error) {
      await AssetAuditItem.deleteMany({ organizationId: organization._id, auditCycleId: cycle._id });
      await AssetAuditCycle.deleteOne({ _id: cycle._id, organizationId: organization._id });
      throw error;
    }
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_AUDIT_CREATED",
      entityType: "AssetAuditCycle",
      entityId: cycle._id,
      description: `Created asset audit ${cycle.name} with ${items.length} checklist items.`,
      newState: { status: "Draft", itemCount: items.length },
    });
    const auditorMemberships = await Membership.find({ _id: { $in: assignedAuditors }, organizationId: organization._id }).lean();
    await createNotifications(auditorMemberships.map((auditor) => ({
      organizationId: organization._id,
      recipientId: auditor.userId,
      type: "AUDIT_ASSIGNED",
      title: "Audit assignment",
      message: `You were assigned to audit ${cycle.name}.`,
      entityType: "AssetAuditCycle",
      entityId: cycle._id,
    })));
    feedback("/asset-manager/audits", { success: "Audit cycle created" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/audits", { error: error instanceof Error ? error.message : "Unable to create audit" });
  }
}

export async function updateAssetAuditStatus(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const cycleId = String(formData.get("cycleId") ?? "");
  const to = String(formData.get("status") ?? "");
  if (!mongoose.isValidObjectId(cycleId)) feedback("/asset-manager/audits", { error: "Invalid audit" });
  try {
    const cycle = await AssetAuditCycle.findOne({
      _id: new mongoose.Types.ObjectId(cycleId),
      organizationId: organization._id,
    });
    if (!cycle) throw new Error("Audit not found");
    if (!canTransitionAudit(cycle.status as "Draft" | "Scheduled" | "In Progress" | "Completed" | "Closed" | "Cancelled", to as "Draft" | "Scheduled" | "In Progress" | "Completed" | "Closed" | "Cancelled")) {
      throw new Error(`Cannot transition audit from ${cycle.status} to ${to}`);
    }
    if (to === "Scheduled" && cycle.assignedAuditors.length === 0) throw new Error("At least one auditor is required");
    if (to === "Completed") {
      const pending = await AssetAuditItem.countDocuments({
        organizationId: organization._id,
        auditCycleId: cycle._id,
        verificationStatus: "Pending",
      });
      if (pending > 0) throw new Error("All checklist items must be verified before completion");
    }
    if (to === "Closed") {
      const pendingReview = await AssetAuditItem.countDocuments({
        organizationId: organization._id,
        auditCycleId: cycle._id,
        verificationStatus: { $in: ["Missing", "Damaged"] },
        reviewStatus: { $in: ["Pending", "Reviewed"] },
      });
      if (pendingReview > 0) throw new Error("All discrepancies must be resolved or dismissed before closure");
      cycle.closedBy = new mongoose.Types.ObjectId(user.id);
      cycle.closedAt = new Date();
    }
    const previous = cycle.status;
    cycle.status = to as typeof cycle.status;
    await cycle.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_AUDIT_STATUS_CHANGED",
      entityType: "AssetAuditCycle",
      entityId: cycle._id,
      description: `Changed audit ${cycle.name} status to ${to}.`,
      previousState: { status: previous },
      newState: { status: to },
    });
    feedback(`/asset-manager/audits/${cycle._id}`, { success: `Audit moved to ${to}` });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback(`/asset-manager/audits/${cycleId}`, { error: error instanceof Error ? error.message : "Unable to change audit status" });
  }
}

export async function verifyAuditItem(formData: FormData) {
  const { user, membership } = await requireOrganizationMembership();
  const itemId = String(formData.get("itemId") ?? "");
  const verificationStatus = String(formData.get("verificationStatus") ?? "");
  if (!mongoose.isValidObjectId(itemId)) {
    return { ok: false as const, error: "Invalid audit item" };
  }
  try {
    const item = await AssetAuditItem.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      organizationId: membership.organizationId,
    });
    if (!item) throw new Error("Audit item not found");
    const cycle = await AssetAuditCycle.findOne({
      _id: item.auditCycleId,
      organizationId: membership.organizationId,
      status: "In Progress",
    }).lean();
    if (!cycle) throw new Error("Audit is not in progress");
    if (membership.role !== "ASSET_MANAGER" && item.auditorId?.toString() !== membership._id.toString()) {
      redirect("/unauthorized");
    }
    if (!["Verified", "Missing", "Damaged"].includes(verificationStatus)) throw new Error("Invalid verification status");
    item.verificationStatus = verificationStatus as typeof item.verificationStatus;
    item.observedCondition = (String(formData.get("observedCondition") ?? "") || null) as typeof item.observedCondition;
    item.observedLocation = String(formData.get("observedLocation") ?? "").trim();
    item.notes = String(formData.get("notes") ?? "").trim();
    const attachmentsRaw = String(formData.get("attachments") ?? "");
    let attachments: Array<Record<string, unknown>> = [];
    if (attachmentsRaw.trim().startsWith("[")) {
      const parsed = JSON.parse(attachmentsRaw) as Array<{
        publicId: string;
        secureUrl: string;
        format: string;
        bytes: number;
        resourceType: CloudinaryResourceType;
        originalFilename?: string;
      }>;
      if (!Array.isArray(parsed)) throw new Error("Invalid attachments");
      for (const attachment of parsed) {
        if (
          !attachment.publicId ||
          !isPublicIdInAssetFolder(
            attachment.publicId,
            membership.organizationId.toString(),
            item.assetId.toString(),
            "documents"
          )
        ) {
          throw new Error("Attachment is outside the authorized asset folder");
        }
        const metadata = await getCloudinaryResourceMetadata(
          attachment.publicId,
          attachment.resourceType
        );
        attachments.push({
          publicId: metadata.publicId,
          secureUrl: metadata.secureUrl,
          format: metadata.format || attachment.format,
          bytes: metadata.bytes || attachment.bytes,
          resourceType: attachment.resourceType,
          originalFilename: attachment.originalFilename ?? "",
          fileName: attachment.originalFilename ?? "",
          uploadedBy: new mongoose.Types.ObjectId(user.id),
          uploadedAt: new Date(),
        });
      }
    } else if (attachmentsRaw.trim()) {
      attachments = parseAttachments(attachmentsRaw) as Array<Record<string, unknown>>;
    }
    item.set("attachments", [...item.attachments, ...attachments]);
    item.verifiedAt = new Date();
    item.reviewStatus = verificationStatus === "Verified" ? "Dismissed" : "Pending";
    await item.save();
    await createActivityLog({
      organizationId: membership.organizationId,
      assetId: item.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_AUDIT_VERIFIED",
      entityType: "AssetAuditItem",
      entityId: item._id,
      description: `Audited an asset as ${verificationStatus}.`,
      newState: { verificationStatus, reviewStatus: item.reviewStatus },
    });
    if (verificationStatus !== "Verified") {
      await notifyAssetManagers(
        membership.organizationId,
        "AUDIT_DISCREPANCY",
        "Audit discrepancy",
        `An asset was marked ${verificationStatus} during audit ${cycle.name}.`,
        "AssetAuditItem",
        item._id
      );
    }
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Unable to verify audit item",
    };
  }
}

export async function resolveAuditDiscrepancy(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const itemId = String(formData.get("itemId") ?? "");
  const resolution = String(formData.get("resolution") ?? "");
  if (!mongoose.isValidObjectId(itemId)) feedback("/asset-manager/audits", { error: "Invalid audit item" });
  try {
    const item = await AssetAuditItem.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      organizationId: organization._id,
      verificationStatus: { $in: ["Missing", "Damaged"] },
      reviewStatus: "Pending",
    });
    if (!item) throw new Error("Discrepancy not found");
    if (!["Resolved", "Dismissed"].includes(resolution)) throw new Error("Invalid resolution");
    const review = await AssetAuditItem.updateOne(
      {
        _id: item._id,
        organizationId: organization._id,
        verificationStatus: item.verificationStatus,
        reviewStatus: "Pending",
      },
      {
        $set: {
          reviewStatus: resolution,
          reviewedBy: new mongoose.Types.ObjectId(user.id),
          reviewNotes: String(formData.get("reviewNotes") ?? "").trim(),
        },
      }
    );
    if (review.modifiedCount !== 1) throw new Error("Discrepancy was already reviewed");
    if (resolution === "Resolved" && item.verificationStatus === "Missing") {
      const updatedAsset = await Asset.updateOne(
        { _id: item.assetId, organizationId: organization._id, updatedAt: { $lte: item.verifiedAt ?? item.updatedAt } },
        { $set: { status: "Lost", updatedBy: new mongoose.Types.ObjectId(user.id) } }
      );
      if (updatedAsset.modifiedCount !== 1) {
        await AssetAuditItem.updateOne(
          { _id: item._id, organizationId: organization._id, reviewStatus: resolution, reviewedBy: new mongoose.Types.ObjectId(user.id) },
          { $set: { reviewStatus: "Pending", reviewedBy: null, reviewNotes: "" } }
        );
        throw new Error("Asset changed after this audit observation; review its current state before resolving the discrepancy");
      }
    }
    if (resolution === "Resolved" && item.verificationStatus === "Damaged") {
      try {
        await MaintenanceRequest.findOneAndUpdate(
          { organizationId: organization._id, sourceAuditItemId: item._id },
          { $setOnInsert: {
            organizationId: organization._id,
            assetId: item.assetId,
            requestedBy: new mongoose.Types.ObjectId(user.id),
            issueDescription: "Damaged asset discrepancy from audit",
            priority: "High",
            status: "Pending",
            sourceAuditItemId: item._id,
          } },
          { upsert: true, new: true }
        );
      } catch (error) {
        await AssetAuditItem.updateOne(
          { _id: item._id, organizationId: organization._id, reviewStatus: resolution, reviewedBy: new mongoose.Types.ObjectId(user.id) },
          { $set: { reviewStatus: "Pending", reviewedBy: null, reviewNotes: "" } }
        );
        throw error;
      }
    }
    await createActivityLog({
      organizationId: organization._id,
      assetId: item.assetId,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "AUDIT_DISCREPANCY_RESOLVED",
      entityType: "AssetAuditItem",
      entityId: item._id,
      description: `${resolution} an audit discrepancy.`,
      previousState: { reviewStatus: "Pending" },
      newState: { reviewStatus: resolution, verificationStatus: item.verificationStatus },
    });
    feedback(`/asset-manager/audits/${item.auditCycleId}`, { success: "Discrepancy resolved" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/asset-manager/audits", { error: error instanceof Error ? error.message : "Unable to resolve discrepancy" });
  }
}

export async function closeAssetAuditCycle(formData: FormData) {
  const { user, membership, organization } = await requireAssetManagerOrganization();
  const cycleId = String(formData.get("cycleId") ?? "");
  if (!mongoose.isValidObjectId(cycleId)) feedback("/asset-manager/audits", { error: "Invalid audit" });
  try {
    const cycle = await AssetAuditCycle.findOne({
      _id: new mongoose.Types.ObjectId(cycleId),
      organizationId: organization._id,
      status: "Completed",
    });
    if (!cycle) throw new Error("Completed audit not found");
    const pendingReview = await AssetAuditItem.countDocuments({
      organizationId: organization._id,
      auditCycleId: cycle._id,
      verificationStatus: { $in: ["Missing", "Damaged"] },
      reviewStatus: { $in: ["Pending", "Reviewed"] },
    });
    if (pendingReview > 0) throw new Error("All discrepancies must be resolved or dismissed before closure");
    cycle.status = "Closed";
    cycle.closedBy = new mongoose.Types.ObjectId(user.id);
    cycle.closedAt = new Date();
    await cycle.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_AUDIT_CLOSED",
      entityType: "AssetAuditCycle",
      entityId: cycle._id,
      description: `Closed asset audit ${cycle.name}.`,
      previousState: { status: "Completed" },
      newState: { status: "Closed" },
    });
    feedback(`/asset-manager/audits/${cycle._id}`, { success: "Audit closed" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback(`/asset-manager/audits/${cycleId}`, { error: error instanceof Error ? error.message : "Unable to close audit" });
  }
}

export async function markNotificationRead(formData: FormData) {
  const { user, membership } = await requireRole("ASSET_MANAGER");
  const notificationId = String(formData.get("notificationId") ?? "");
  if (!mongoose.isValidObjectId(notificationId)) feedback("/asset-manager/notifications", { error: "Invalid notification" });
  await Notification.updateOne(
    {
      _id: new mongoose.Types.ObjectId(notificationId),
      organizationId: membership.organizationId,
      recipientId: new mongoose.Types.ObjectId(user.id),
    },
    { $set: { isRead: true } }
  );
  feedback("/asset-manager/notifications", { success: "Notification marked read" });
}
