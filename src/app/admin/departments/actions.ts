"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { requireAdminOrganization } from "@/auth/permissions";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { createActivityLog } from "@/services/activity-log.service";

function feedback(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params).toString()}`);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

export async function createDepartment(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentDepartmentId = String(formData.get("parentDepartmentId") ?? "");
  const departmentHeadMembershipId = String(formData.get("departmentHeadMembershipId") ?? "");
  if (name.length < 2 || name.length > 80) feedback("/admin/departments", { error: "Department name must be between 2 and 80 characters" });
  try {
    let parentId = null;
    if (parentDepartmentId) {
      if (!mongoose.isValidObjectId(parentDepartmentId)) feedback("/admin/departments", { error: "Invalid parent department" });
      const parent = await Department.findOne({
        _id: new mongoose.Types.ObjectId(parentDepartmentId),
        organizationId: organization._id,
        status: "ACTIVE",
      });
      if (!parent) feedback("/admin/departments", { error: "Parent department not found or inactive" });
      parentId = parent._id;
    }

    let headMembershipId = null;
    if (departmentHeadMembershipId) {
      if (!mongoose.isValidObjectId(departmentHeadMembershipId)) feedback("/admin/departments", { error: "Invalid department head" });
      const head = await Membership.findOne({
        _id: new mongoose.Types.ObjectId(departmentHeadMembershipId),
        organizationId: organization._id,
        role: "DEPARTMENT_HEAD",
        status: "ACTIVE",
      });
      if (!head) feedback("/admin/departments", { error: "Department head must be an active Department Head membership" });
      headMembershipId = head._id;
    }

    const department = await Department.create({
      organizationId: organization._id,
      name,
      description,
      parentDepartmentId: parentId,
      departmentHeadMembershipId: headMembershipId,
      status: "ACTIVE",
    });
    if (headMembershipId) {
      await Membership.updateOne(
        { _id: headMembershipId, organizationId: organization._id, status: "ACTIVE", role: "DEPARTMENT_HEAD" },
        { $set: { departmentId: department._id } }
      );
      await Department.updateOne(
        { _id: department._id, organizationId: organization._id },
        { $set: { departmentHeadMembershipId: headMembershipId } }
      );
    }
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "DEPARTMENT_CREATED",
      entityType: "Department",
      entityId: department._id,
      description: `Admin created the ${department.name} department.`,
    });
    feedback("/admin/departments", { success: "Department created" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      feedback("/admin/departments", { error: "A department with that name already exists" });
    }
    feedback("/admin/departments", { error: "Unable to create department" });
  }
}

export async function assignDepartmentHead(formData: FormData) {
  const { user, membership: actorMembership, organization } = await requireAdminOrganization();
  const departmentId = String(formData.get("departmentId") ?? "");
  const headMembershipId = String(formData.get("departmentHeadMembershipId") ?? "");
  if (!mongoose.isValidObjectId(departmentId)) feedback("/admin/departments", { error: "Invalid department" });
  try {
    const department = await Department.findOne({ _id: new mongoose.Types.ObjectId(departmentId), organizationId: organization._id });
    if (!department) throw new Error("Department not found");
    if (!headMembershipId) {
      department.departmentHeadMembershipId = null;
      await department.save();
    } else {
      if (!mongoose.isValidObjectId(headMembershipId)) throw new Error("Invalid Department Head");
      const head = await Membership.findOne({
        _id: new mongoose.Types.ObjectId(headMembershipId),
        organizationId: organization._id,
        role: "DEPARTMENT_HEAD",
        status: "ACTIVE",
      });
      if (!head) throw new Error("Department Head must be an active Department Head membership");
      head.departmentId = department._id;
      await head.save();
      department.departmentHeadMembershipId = head._id;
      await department.save();
    }
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: actorMembership._id,
      action: headMembershipId ? "DEPARTMENT_HEAD_ASSIGNED" : "DEPARTMENT_HEAD_REMOVED",
      entityType: "Department",
      entityId: department._id,
      description: headMembershipId
        ? `Admin assigned a Department Head to ${department.name}.`
        : `Admin removed the Department Head from ${department.name}.`,
    });
    feedback("/admin/departments", { success: headMembershipId ? "Department Head assigned" : "Department Head removed" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/admin/departments", { error: error instanceof Error ? error.message : "Unable to assign Department Head" });
  }
}

export async function updateDepartment(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  const departmentId = String(formData.get("departmentId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const parentDepartmentId = String(formData.get("parentDepartmentId") ?? "");
  if (!mongoose.isValidObjectId(departmentId)) feedback("/admin/departments", { error: "Invalid department" });
  if (name.length < 2 || name.length > 80) feedback("/admin/departments", { error: "Department name must be between 2 and 80 characters" });
  const departmentObjectId = new mongoose.Types.ObjectId(departmentId);
  const department = await Department.findOne({ _id: departmentObjectId, organizationId: organization._id });
  if (!department) feedback("/admin/departments", { error: "Department not found" });

  let parentId = null;
  if (parentDepartmentId) {
    if (!mongoose.isValidObjectId(parentDepartmentId)) feedback("/admin/departments", { error: "Invalid parent department" });
    const parentObjectId = new mongoose.Types.ObjectId(parentDepartmentId);
    if (parentObjectId.equals(departmentObjectId)) feedback("/admin/departments", { error: "A department cannot be its own parent" });
    const parent = await Department.findOne({
      _id: parentObjectId,
      organizationId: organization._id,
      status: "ACTIVE",
    });
    if (!parent) feedback("/admin/departments", { error: "Parent department not found or inactive" });

    let cursor = parent;
    while (cursor.parentDepartmentId) {
      if (cursor.parentDepartmentId.equals(departmentObjectId)) {
        feedback("/admin/departments", { error: "Department hierarchy cannot contain a cycle" });
      }
      const ancestor = await Department.findById(cursor.parentDepartmentId);
      if (!ancestor) break;
      cursor = ancestor;
    }
    parentId = parent._id;
  }

  department.name = name;
  department.description = description;
  department.parentDepartmentId = parentId;
  try {
    await department.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "DEPARTMENT_UPDATED",
      entityType: "Department",
      entityId: department._id,
      description: `Admin updated the ${department.name} department.`,
    });
    feedback("/admin/departments", { success: "Department updated" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback("/admin/departments", { error: "Unable to update department" });
  }
}

export async function setDepartmentStatus(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  const departmentId = String(formData.get("departmentId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!mongoose.isValidObjectId(departmentId)) feedback("/admin/departments", { error: "Invalid department" });
  if (!["ACTIVE", "INACTIVE"].includes(status)) feedback("/admin/departments", { error: "Invalid status" });
  const departmentObjectId = new mongoose.Types.ObjectId(departmentId);
  const department = await Department.findOne({ _id: departmentObjectId, organizationId: organization._id });
  if (!department) feedback("/admin/departments", { error: "Department not found" });
  if (status === "INACTIVE") {
    const [childCount, employeeCount] = await Promise.all([
      Department.countDocuments({ organizationId: organization._id, parentDepartmentId: departmentObjectId, status: "ACTIVE" }),
      Membership.countDocuments({ organizationId: organization._id, departmentId: departmentObjectId, status: "ACTIVE" }),
    ]);
    if (childCount > 0) feedback("/admin/departments", { error: "Reassign active child departments before deactivating" });
    if (employeeCount > 0) feedback("/admin/departments", { error: "Reassign active employees before deactivating" });
  }
  const result = await Department.updateOne(
    { _id: departmentObjectId, organizationId: organization._id },
    { $set: { status } }
  );
  if (result.matchedCount !== 1) feedback("/admin/departments", { error: "Department not found" });
  await createActivityLog({
    organizationId: organization._id,
    actorId: user.id,
    actorMembershipId: membership._id,
    action: status === "ACTIVE" ? "DEPARTMENT_ACTIVATED" : "DEPARTMENT_DEACTIVATED",
    entityType: "Department",
    entityId: departmentObjectId,
    description: `Admin ${status === "ACTIVE" ? "activated" : "deactivated"} the ${department.name} department.`,
  });
  feedback("/admin/departments", { success: status === "ACTIVE" ? "Department activated" : "Department deactivated" });
}
