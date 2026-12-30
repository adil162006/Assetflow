import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { auth } from "./auth";
import { connectDB } from "@/lib/db";
import { Membership } from "@/models/Membership";
import mongoose from "mongoose";
import { selectMembershipForOrganization } from "./membership-policy";
import { Organization } from "@/models/Organization";

export type AssetFlowRole = "ADMIN" | "ASSET_MANAGER" | "DEPARTMENT_HEAD" | "EMPLOYEE";

export type AssetFlowPermission =
  | "asset:create"
  | "asset:read"
  | "asset:update"
  | "asset:allocate"
  | "asset:transfer:approve"
  | "asset:return:approve"
  | "maintenance:approve"
  | "maintenance:manage"
  | "audit:manage"
  | "audit:discrepancy:resolve"
  | "asset:history:read"
  | "asset:transfer:request"
  | "asset:return:request"
  | "maintenance:create";

export const ASSET_MANAGER_PERMISSIONS: AssetFlowPermission[] = [
  "asset:create",
  "asset:read",
  "asset:update",
  "asset:allocate",
  "asset:transfer:approve",
  "asset:return:approve",
  "maintenance:approve",
  "maintenance:manage",
  "audit:manage",
  "audit:discrepancy:resolve",
  "asset:history:read",
];

const rolePermissions: Record<AssetFlowRole, AssetFlowPermission[]> = {
  ADMIN: [...ASSET_MANAGER_PERMISSIONS],
  ASSET_MANAGER: ASSET_MANAGER_PERMISSIONS,
  DEPARTMENT_HEAD: ["asset:read", "asset:history:read", "asset:transfer:approve", "asset:transfer:request", "asset:return:request", "maintenance:create"],
  EMPLOYEE: ["asset:read", "asset:history:read", "asset:transfer:request", "asset:return:request", "maintenance:create"],
};

export function hasPermission(role: AssetFlowRole, permission: AssetFlowPermission) {
  return rolePermissions[role]?.includes(permission) ?? false;
}

export async function requireAuthenticatedUser() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return session.user;
}

export async function getUserMembership(userId: string, organizationId?: string) {
  await connectDB();
  if (organizationId) {
    return Membership.findOne({
      userId,
      organizationId: new mongoose.Types.ObjectId(organizationId),
      status: "ACTIVE",
    }).lean();
  }
  return Membership.findOne({ userId, status: "ACTIVE" }).lean();
}

export async function requireOrganizationMembership() {
  const user = await requireAuthenticatedUser();
  await connectDB();
  const memberships = await Membership.find({ userId: user.id, status: "ACTIVE" }).lean();
  if (memberships.length === 0) redirect("/onboarding/create-organization");

  const activeOrganizationId = (await cookies()).get("assetflow_active_org")?.value;
  const membership = selectMembershipForOrganization(memberships, activeOrganizationId);
  if (!membership) redirect("/organizations");
  return { user, membership };
}

export async function requireRole(role: AssetFlowRole) {
  const { user, membership } = await requireOrganizationMembership();
  if (membership.role !== role) redirect("/unauthorized");
  return { user, membership };
}

export async function requirePermission(permission: AssetFlowPermission) {
  const { user, membership } = await requireOrganizationMembership();
  if (!hasPermission(membership.role as AssetFlowRole, permission)) redirect("/unauthorized");
  return { user, membership };
}

export async function requireAssetManagerOrganization() {
  const { user, membership } = await requireRole("ASSET_MANAGER");
  await connectDB();
  const organization = await Organization.findById(membership.organizationId).lean();
  if (!organization) redirect("/onboarding/create-organization");
  return { user, membership, organization };
}

export async function requireAdminOrganization() {
  const { user, membership } = await requireOrganizationMembership();
  if (membership.role !== "ADMIN") redirect("/unauthorized");
  await connectDB();
  const organization = await Organization.findById(membership.organizationId).lean();
  if (!organization) redirect("/onboarding/create-organization");
  return { user, membership, organization };
}
