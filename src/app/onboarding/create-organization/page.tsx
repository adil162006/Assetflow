import { redirect } from "next/navigation";
import { auth } from "@/auth/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { CreateOrganizationForm } from "@/components/organization/CreateOrganizationForm";
import { connectDB } from "@/lib/db";
import { Membership } from "@/models/Membership";

export const instant = false;

export default async function CreateOrganizationPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  await connectDB();
  if (await Membership.exists({ userId: session.user.id, status: "ACTIVE" })) redirect("/start");

  return (
    <AuthShell eyebrow="One final step" title="Give your organization a home." description="Create the tenant workspace you’ll manage in AssetFlow.">
      <div className="auth-content">
        <p className="auth-mobile-brand"><span>AssetFlow</span></p>
        <h2>Create organization</h2>
        <CreateOrganizationForm />
      </div>
    </AuthShell>
  );
}
