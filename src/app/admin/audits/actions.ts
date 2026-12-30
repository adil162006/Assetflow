"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { requireAdminOrganization } from "@/auth/permissions";
import { AuditCycle } from "@/models/AuditCycle";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { createActivityLog } from "@/services/activity-log.service";
import { transitionAudit } from "@/services/audit.service";

function feedback(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params).toString()}`);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

async function validateAuditors(organizationId: mongoose.Types.ObjectId, ids: string[]) {
  if (ids.length === 0) return [];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) throw new Error("Invalid auditor");
  const objectIds = ids.map((id) => new mongoose.Types.ObjectId(id));
  const memberships = await Membership.find({
    _id: { $in: objectIds },
    organizationId,
    status: "ACTIVE",
  }).lean();
  if (memberships.length !== new Set(objectIds.map((id) => id.toString())).size) {
    throw new Error("Every auditor must be an active member of this organization");
  }
  return objectIds;
}

export async function assignAuditAuditor(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const auditId = String(formData.get("auditId") ?? "");
  const membershipId = String(formData.get("membershipId") ?? "");
  if (!mongoose.isValidObjectId(auditId) || !mongoose.isValidObjectId(membershipId)) {
    feedback("/admin/audits", { error: "Invalid audit or auditor" });
  }
  try {
    const audit = await AuditCycle.findOne({ _id: new mongoose.Types.ObjectId(auditId), organizationId: organization._id });
    if (!audit) throw new Error("Audit not found");
    if (!["DRAFT", "SCHEDULED"].includes(audit.status)) throw new Error("Auditors cannot be changed after audit start");
    const auditor = await Membership.findOne({
      _id: new mongoose.Types.ObjectId(membershipId),
      organizationId: organization._id,
      status: "ACTIVE",
    });
    if (!auditor) throw new Error("Auditor must be an active organization member");
    if (audit.assignedAuditors.some((item) => item.membershipId.toString() === membershipId)) {
      throw new Error("Auditor is already assigned");
    }
    audit.assignedAuditors.push({
      membershipId: auditor._id,
      assignedBy: new mongoose.Types.ObjectId(user.id),
      assignedAt: new Date(),
    } as (typeof audit.assignedAuditors)[number]);
    await audit.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: actorMembership._id,
      action: "AUDITOR_ASSIGNED",
      entityType: "AuditCycle",
      entityId: audit._id,
      description: `Admin assigned an auditor to the ${audit.name} audit.`,
    });
    feedback(`/admin/audits/${audit._id}`, { success: "Auditor assigned" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback(`/admin/audits/${auditId}`, { error: error instanceof Error ? error.message : "Unable to assign auditor" });
  }
}

export async function removeAuditAuditor(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const auditId = String(formData.get("auditId") ?? "");
  const membershipId = String(formData.get("membershipId") ?? "");
  if (!mongoose.isValidObjectId(auditId) || !mongoose.isValidObjectId(membershipId)) {
    feedback("/admin/audits", { error: "Invalid audit or auditor" });
  }
  try {
    const audit = await AuditCycle.findOne({ _id: new mongoose.Types.ObjectId(auditId), organizationId: organization._id });
    if (!audit) throw new Error("Audit not found");
    if (!["DRAFT", "SCHEDULED"].includes(audit.status)) throw new Error("Auditors cannot be changed after audit start");
    audit.assignedAuditors = audit.assignedAuditors.filter(
      (item) => item.membershipId.toString() !== membershipId
    ) as typeof audit.assignedAuditors;
    await audit.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: actorMembership._id,
      action: "AUDITOR_REMOVED",
      entityType: "AuditCycle",
      entityId: audit._id,
      description: `Admin removed an auditor from the ${audit.name} audit.`,
    });
    feedback(`/admin/audits/${audit._id}`, { success: "Auditor removed" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback(`/admin/audits/${auditId}`, { error: error instanceof Error ? error.message : "Unable to remove auditor" });
  }
}

export async function createAudit(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  try {
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const scopeType = String(formData.get("scopeType") ?? "ORGANIZATION");
    const startDate = new Date(String(formData.get("startDate") ?? ""));
    const endDate = new Date(String(formData.get("endDate") ?? ""));
    if (!name || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) {
      throw new Error("Provide a name and a valid start/end date range");
    }
    if (!["ORGANIZATION", "DEPARTMENT", "LOCATION"].includes(scopeType)) throw new Error("Invalid audit scope");

    const departmentIdsRaw = formData.getAll("departmentIds").map((value) => String(value)).filter(Boolean);
    const departmentIds = departmentIdsRaw.map((id) => new mongoose.Types.ObjectId(id));
    if (scopeType === "DEPARTMENT") {
      if (departmentIds.length === 0) throw new Error("Select at least one department");
      const count = await Department.countDocuments({ _id: { $in: departmentIds }, organizationId: organization._id });
      if (count !== departmentIds.length) throw new Error("Every department must belong to this organization");
    }
    const locations = String(formData.get("locations") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    if (scopeType === "LOCATION" && locations.length === 0) throw new Error("Provide at least one location");

    const auditorIds = await validateAuditors(
      organization._id,
      formData.getAll("auditorIds").map((value) => String(value)).filter(Boolean)
    );
    const audit = await AuditCycle.create({
      organizationId: organization._id,
      name,
      description,
      scope: {
        type: scopeType as "ORGANIZATION" | "DEPARTMENT" | "LOCATION",
        departmentIds: scopeType === "DEPARTMENT" ? departmentIds : [],
        locations: scopeType === "LOCATION" ? [...new Set(locations.map((value) => value.toLowerCase()))] : [],
      },
      startDate,
      endDate,
      status: "DRAFT",
      assignedAuditors: auditorIds.map((membershipId) => ({
        membershipId,
        assignedBy: new mongoose.Types.ObjectId(user.id),
        assignedAt: new Date(),
      })),
      createdBy: new mongoose.Types.ObjectId(user.id),
    });
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: actorMembership._id,
      action: "AUDIT_CREATED",
      entityType: "AuditCycle",
      entityId: audit._id,
      description: `Admin created the ${audit.name} audit.`,
    });
    feedback("/admin/audits", { success: "Audit created" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/admin/audits", { error: error instanceof Error ? error.message : "Unable to create audit" });
  }
}

export async function updateAudit(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const auditId = String(formData.get("auditId") ?? "");
  if (!mongoose.isValidObjectId(auditId)) feedback("/admin/audits", { error: "Invalid audit" });
  try {
    const audit = await AuditCycle.findOne({ _id: new mongoose.Types.ObjectId(auditId), organizationId: organization._id });
    if (!audit) throw new Error("Audit not found");
    if (!["DRAFT", "SCHEDULED"].includes(audit.status)) throw new Error("Only draft or scheduled audits can be edited");
    audit.name = String(formData.get("name") ?? "").trim();
    audit.description = String(formData.get("description") ?? "").trim();
    const startDate = new Date(String(formData.get("startDate") ?? ""));
    const endDate = new Date(String(formData.get("endDate") ?? ""));
    if (!audit.name || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) {
      throw new Error("Provide a name and valid date range");
    }
    audit.startDate = startDate;
    audit.endDate = endDate;
    const scopeType = String(formData.get("scopeType") ?? audit.scope?.type ?? "ORGANIZATION");
    if (["ORGANIZATION", "DEPARTMENT", "LOCATION"].includes(scopeType)) {
      const departmentIds = String(formData.get("departmentIds") ?? "").split(",").filter(Boolean).map((id) => new mongoose.Types.ObjectId(id));
      const locations = String(formData.get("locations") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
      if (scopeType === "DEPARTMENT" && departmentIds.length === 0) throw new Error("Select at least one department");
      if (scopeType === "LOCATION" && locations.length === 0) throw new Error("Provide at least one location");
      if (scopeType === "DEPARTMENT") {
        const departmentCount = await Department.countDocuments({ _id: { $in: departmentIds }, organizationId: organization._id });
        if (departmentCount !== departmentIds.length) throw new Error("Every department must belong to this organization");
      }
      audit.scope = {
        type: scopeType as "ORGANIZATION" | "DEPARTMENT" | "LOCATION",
        departmentIds: scopeType === "DEPARTMENT" ? departmentIds : [],
        locations: scopeType === "LOCATION" ? locations : [],
      } as typeof audit.scope;
    }
    audit.updatedBy = new mongoose.Types.ObjectId(user.id);
    await audit.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: actorMembership._id,
      action: "AUDIT_UPDATED",
      entityType: "AuditCycle",
      entityId: audit._id,
      description: `Admin updated the ${audit.name} audit.`,
    });
    feedback(`/admin/audits/${audit._id}`, { success: "Audit updated" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/admin/audits", { error: error instanceof Error ? error.message : "Unable to update audit" });
  }
}

export async function updateAuditLifecycle(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const auditId = String(formData.get("auditId") ?? "");
  const to = String(formData.get("status") ?? "");
  if (!mongoose.isValidObjectId(auditId)) feedback("/admin/audits", { error: "Invalid audit" });
  try {
    const audit = await transitionAudit({
      auditId,
      organizationId: organization._id.toString(),
      to: to as "DRAFT" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CLOSED" | "CANCELLED",
      reason: String(formData.get("reason") ?? "").trim() || undefined,
    });
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: actorMembership._id,
      action: to === "SCHEDULED" ? "AUDIT_SCHEDULED" : to === "CANCELLED" ? "AUDIT_CANCELLED" : to === "CLOSED" ? "AUDIT_CLOSED" : "AUDIT_STARTED",
      entityType: "AuditCycle",
      entityId: audit._id,
      description: `Admin changed the ${audit.name} audit lifecycle to ${to}.`,
    });
    feedback(`/admin/audits/${audit._id}`, { success: `Audit moved to ${to}` });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback(`/admin/audits/${auditId}`, { error: error instanceof Error ? error.message : "Unable to change audit status" });
  }
}
