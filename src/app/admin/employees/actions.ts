"use server";

import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { requireAdminOrganization } from "@/auth/permissions";
import { Invitation } from "@/models/Invitation";
import { Membership } from "@/models/Membership";
import { Department } from "@/models/Department";
import { inviteSchema, createEmployeeInvitation, resendEmployeeInvitation, revokeEmployeeInvitation } from "@/services/invitation.service";
import { createActivityLog } from "@/services/activity-log.service";

function withFeedback(path: string, params: Record<string, string>): never {
  const query = new URLSearchParams(params).toString();
  redirect(`${path}?${query}`);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

export async function inviteEmployee(formData: FormData) {
  const { user, organization } = await requireAdminOrganization();
  const parsed = inviteSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    departmentId: formData.get("departmentId") || null,
  });
  if (!parsed.success) withFeedback("/admin/employees", { error: "Please check the invitation details" });

  try {
    await createEmployeeInvitation({
      organizationId: organization._id.toString(),
      organizationName: organization.name,
      invitedBy: user.id,
      inviterName: user.name ?? "An AssetFlow administrator",
      name: parsed.data.name,
      email: parsed.data.email,
      departmentId: parsed.data.departmentId,
    });
    withFeedback("/admin/employees", { success: "Invitation sent" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    withFeedback("/admin/employees", { error: error instanceof Error ? error.message : "Unable to send invitation" });
  }
}

export async function resendInvitation(formData: FormData) {
  const { user, organization } = await requireAdminOrganization();
  const invitationId = String(formData.get("invitationId") ?? "");
  if (!mongoose.isValidObjectId(invitationId)) withFeedback("/admin/employees", { error: "Invalid invitation" });

  const invitation = await Invitation.findOne({
    _id: new mongoose.Types.ObjectId(invitationId),
    organizationId: organization._id,
    status: "PENDING",
  }).lean();
  if (!invitation) withFeedback("/admin/employees", { error: "Pending invitation not found" });

  try {
    await resendEmployeeInvitation({
      organizationId: organization._id.toString(),
      organizationName: organization.name,
      invitedBy: user.id,
      inviterName: user.name ?? "An AssetFlow administrator",
      name: invitation.name,
      email: invitation.email,
      departmentId: invitation.departmentId?.toString(),
      existingInvitationId: invitationId,
    });
    withFeedback("/admin/employees", { success: "Invitation resent" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    withFeedback("/admin/employees", { error: error instanceof Error ? error.message : "Unable to resend invitation" });
  }
}

export async function revokeInvitation(formData: FormData) {
  const { organization } = await requireAdminOrganization();
  const invitationId = String(formData.get("invitationId") ?? "");
  try {
    await revokeEmployeeInvitation(organization._id.toString(), invitationId);
    withFeedback("/admin/employees", { success: "Invitation revoked" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    withFeedback("/admin/employees", { error: error instanceof Error ? error.message : "Unable to revoke invitation" });
  }
}

export async function updateMembershipRole(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const membershipId = String(formData.get("membershipId") ?? "");
  const role = String(formData.get("role") ?? "");
  if (!mongoose.isValidObjectId(membershipId)) withFeedback("/admin/employees", { error: "Invalid employee" });
  if (!["EMPLOYEE", "DEPARTMENT_HEAD", "ASSET_MANAGER"].includes(role)) {
    withFeedback("/admin/employees", { error: "Invalid role" });
  }

  const membership = await Membership.findOne({
    _id: new mongoose.Types.ObjectId(membershipId),
    organizationId: organization._id,
  });
  if (!membership) withFeedback("/admin/employees", { error: "Employee not found" });
  if (membership.userId.toString() === user.id) withFeedback("/admin/employees", { error: "You cannot change your own role" });

  if (role === "DEPARTMENT_HEAD") {
    const departmentId = String(formData.get("departmentId") ?? "");
    if (!mongoose.isValidObjectId(departmentId)) withFeedback("/admin/employees", { error: "Department Head requires a department" });
    const department = await Department.findOne({
      _id: new mongoose.Types.ObjectId(departmentId),
      organizationId: organization._id,
      status: "ACTIVE",
    });
    if (!department) withFeedback("/admin/employees", { error: "Department does not belong to this organization" });
    membership.departmentId = department._id;
  } else if (role === "ASSET_MANAGER") {
    membership.departmentId = null;
  }

  if (membership.role === "ADMIN" && role !== "ADMIN") {
    const adminCount = await Membership.countDocuments({
      organizationId: organization._id,
      role: "ADMIN",
      status: "ACTIVE",
    });
    if (adminCount <= 1) withFeedback("/admin/employees", { error: "The organization must retain at least one Admin" });
  }

  membership.role = role as "EMPLOYEE" | "DEPARTMENT_HEAD" | "ASSET_MANAGER";
  await membership.save();
  await createActivityLog({
    organizationId: organization._id,
    actorId: user.id,
    actorMembershipId: actorMembership._id,
    action: "EMPLOYEE_ROLE_CHANGED",
    entityType: "Membership",
    entityId: membership._id,
    description: `Admin changed an employee role to ${role}.`,
  });
  withFeedback("/admin/employees", { success: "Employee role updated" });
}

export async function updateMembershipDepartment(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const membershipId = String(formData.get("membershipId") ?? "");
  const departmentId = String(formData.get("departmentId") ?? "");
  if (!mongoose.isValidObjectId(membershipId)) withFeedback("/admin/employees", { error: "Invalid employee" });

  const membership = await Membership.findOne({
    _id: new mongoose.Types.ObjectId(membershipId),
    organizationId: organization._id,
  });
  if (!membership) withFeedback("/admin/employees", { error: "Employee not found" });

  if (!departmentId) {
    membership.departmentId = null;
  } else {
    if (!mongoose.isValidObjectId(departmentId)) withFeedback("/admin/employees", { error: "Invalid department" });
    const department = await Department.findOne({
      _id: new mongoose.Types.ObjectId(departmentId),
      organizationId: organization._id,
      status: "ACTIVE",
    });
    if (!department) withFeedback("/admin/employees", { error: "Department does not belong to this organization" });
    membership.departmentId = department._id;
  }
  if (membership.role === "DEPARTMENT_HEAD" && !membership.departmentId) {
    withFeedback("/admin/employees", { error: "Department Head requires a department" });
  }
  await membership.save();
  await createActivityLog({
    organizationId: organization._id,
    actorId: user.id,
    actorMembershipId: actorMembership._id,
    action: "EMPLOYEE_DEPARTMENT_CHANGED",
    entityType: "Membership",
    entityId: membership._id,
    description: "Admin changed an employee department assignment.",
  });
  withFeedback("/admin/employees", { success: "Department updated" });
}

export async function setMembershipStatus(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const membershipId = String(formData.get("membershipId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!mongoose.isValidObjectId(membershipId)) withFeedback("/admin/employees", { error: "Invalid employee" });
  if (!["ACTIVE", "INACTIVE"].includes(status)) withFeedback("/admin/employees", { error: "Invalid status" });

  const membership = await Membership.findOne({
    _id: new mongoose.Types.ObjectId(membershipId),
    organizationId: organization._id,
  });
  if (!membership) withFeedback("/admin/employees", { error: "Employee not found" });
  if (membership.userId.toString() === user.id) {
    withFeedback("/admin/employees", { error: "You cannot deactivate your own membership" });
  }

  if (status === "INACTIVE" && membership.role === "ADMIN") {
    const activeAdminCount = await Membership.countDocuments({
      organizationId: organization._id,
      role: "ADMIN",
      status: "ACTIVE",
    });
    if (activeAdminCount <= 1) {
      withFeedback("/admin/employees", { error: "The organization must retain at least one active Admin" });
    }
  }

  membership.status = status as "ACTIVE" | "INACTIVE";
  await membership.save();
  await createActivityLog({
    organizationId: organization._id,
    actorId: user.id,
    actorMembershipId: actorMembership._id,
    action: status === "ACTIVE" ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED",
    entityType: "Membership",
    entityId: membership._id,
    description: `Admin ${status === "ACTIVE" ? "activated" : "deactivated"} an employee membership.`,
  });
  withFeedback("/admin/employees", { success: status === "ACTIVE" ? "Employee activated" : "Employee deactivated" });
}
