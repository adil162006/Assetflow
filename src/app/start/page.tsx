import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import mongoose from "mongoose";
import { auth } from "@/auth/auth";
import { connectDB } from "@/lib/db";
import { Membership } from "@/models/Membership";

export const instant = false;

export default async function StartPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectDB();
  const memberships = await Membership.find({ userId: session.user.id, status: "ACTIVE" }).lean();
  if (memberships.length === 0) redirect("/onboarding/create-organization");
  if (memberships.length > 1) {
    const activeOrganizationId = (await cookies()).get("assetflow_active_org")?.value;
    const activeMembership = activeOrganizationId && mongoose.isValidObjectId(activeOrganizationId)
      ? memberships.find((membership) => membership.organizationId.toString() === activeOrganizationId)
      : undefined;
    if (!activeMembership) redirect("/organizations");
  }

  const activeOrganizationId = (await cookies()).get("assetflow_active_org")?.value;
  const membership = memberships.length === 1
    ? memberships[0]
    : memberships.find((item) => item.organizationId.toString() === activeOrganizationId);
  if (!membership) redirect("/organizations");

  const roleRoutes = {
    ADMIN: "/admin",
    ASSET_MANAGER: "/asset-manager",
    DEPARTMENT_HEAD: "/department-head",
    EMPLOYEE: "/employee",
  } as const;
  redirect(roleRoutes[membership.role as keyof typeof roleRoutes]);
}
