import { auth } from "@/auth/auth";
import { connectDB } from "@/lib/db";
import { Membership } from "@/models/Membership";
import mongoose from "mongoose";
import { cookies } from "next/headers";

export async function requireApiAssetManagerOrganization() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  await connectDB();
  const activeOrganizationId = (await cookies()).get("assetflow_active_org")?.value;
  if (!activeOrganizationId || !mongoose.isValidObjectId(activeOrganizationId)) {
    throw new Error("Unauthorized");
  }
  const membership = await Membership.findOne({
    userId: new mongoose.Types.ObjectId(session.user.id),
    organizationId: new mongoose.Types.ObjectId(activeOrganizationId),
    status: "ACTIVE",
    role: "ASSET_MANAGER",
  }).lean();
  if (!membership) throw new Error("Unauthorized");
  return {
    userId: session.user.id,
    membership,
    organizationId: activeOrganizationId,
  };
}

export type ApiUploadContext = "asset" | "maintenance" | "audit";

export async function requireApiUploadOrganization(context: ApiUploadContext) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  await connectDB();
  const activeOrganizationId = (await cookies()).get("assetflow_active_org")?.value;
  if (!activeOrganizationId || !mongoose.isValidObjectId(activeOrganizationId)) {
    throw new Error("Unauthorized");
  }
  const membership = await Membership.findOne({
    userId: new mongoose.Types.ObjectId(session.user.id),
    organizationId: new mongoose.Types.ObjectId(activeOrganizationId),
    status: "ACTIVE",
  }).lean();
  if (!membership) throw new Error("Unauthorized");
  const allowed =
    context === "asset"
      ? membership.role === "ASSET_MANAGER"
      : context === "maintenance"
        ? ["EMPLOYEE", "DEPARTMENT_HEAD"].includes(membership.role)
        : ["ASSET_MANAGER", "EMPLOYEE", "DEPARTMENT_HEAD"].includes(membership.role);
  if (!allowed) throw new Error("Unauthorized");
  return {
    userId: session.user.id,
    membership,
    organizationId: activeOrganizationId,
  };
}
