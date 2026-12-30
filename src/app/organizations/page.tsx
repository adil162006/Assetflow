import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth/auth";
import { connectDB } from "@/lib/db";
import { Membership } from "@/models/Membership";
import { Organization } from "@/models/Organization";
import mongoose from "mongoose";

export const instant = false;

export default async function OrganizationsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectDB();
  const memberships = await Membership.find({ userId: session.user.id, status: "ACTIVE" }).lean();
  if (memberships.length === 0) redirect("/onboarding/create-organization");
  const organizations = await Organization.find({ _id: { $in: memberships.map((membership) => membership.organizationId) } }).lean();

  async function selectOrganization(formData: FormData) {
    "use server";
    const activeSession = await auth();
    if (!activeSession?.user?.id) redirect("/login");
    const organizationId = String(formData.get("organizationId") ?? "");
    if (!mongoose.isValidObjectId(organizationId)) redirect("/organizations");
    await connectDB();
    const membership = await Membership.exists({
      userId: activeSession.user.id,
      organizationId: new mongoose.Types.ObjectId(organizationId),
      status: "ACTIVE",
    });
    if (!membership) redirect("/organizations");
    (await cookies()).set("assetflow_active_org", organizationId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    redirect("/start");
  }

  return (
    <main className="auth-page organizations-page">
      <section className="organizations-panel">
        <p className="auth-kicker">Your organizations</p>
        <h1>Choose a workspace</h1>
        <form action={selectOrganization} className="organization-list">
          {organizations.map((organization) => (
            <button name="organizationId" value={organization._id.toString()} key={organization._id.toString()}>
              <strong>{organization.name}</strong>
              <span>{organization.slug}</span>
              <b aria-hidden="true">→</b>
            </button>
          ))}
        </form>
      </section>
    </main>
  );
}
