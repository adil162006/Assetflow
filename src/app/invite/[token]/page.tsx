import Link from "next/link";
import { auth } from "@/auth/auth";
import { getInvitationByToken } from "@/services/invitation.service";
import { Organization } from "@/models/Organization";
import { Department } from "@/models/Department";
import { User } from "@/models/User";
import { acceptInvitation } from "./actions";
import { ToastFeedback } from "@/components/ToastFeedback";

export const instant = false;

export default async function InvitationAcceptancePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const invitation = await getInvitationByToken(token);
  if (!invitation) {
    return <main className="invitation-status"><h1>Invitation unavailable</h1><p>This invitation was not found.</p><Link href="/login">Go to sign in</Link></main>;
  }

  const organization = await Organization.findById(invitation.organizationId).lean();
  const department = invitation.departmentId ? await Department.findById(invitation.departmentId).lean() : null;
  const inviter = await User.findById(invitation.invitedBy).lean();
  const session = await auth();
  const valid = invitation.status === "PENDING" && invitation.expiresAt > new Date();

  return (
    <main className="invitation-status">
      <ToastFeedback error={query.error} />
      <section>
        <p className="directory-eyebrow">AssetFlow invitation</p>
        <h1>{valid ? `Join ${organization?.name ?? "the organization"}` : "Invitation unavailable"}</h1>
        {valid ? (
          <>
            <p>{invitation.name}, {inviter?.name ?? "An AssetFlow administrator"} invited you to join as an Employee{department ? ` in ${department.name}` : ""}.</p>
            <p className="invitation-meta">This invitation expires {invitation.expiresAt.toLocaleString()} and is intended for {invitation.email}.</p>
            {!session?.user ? (
              <div className="invitation-actions">
                <Link href={`/login?callbackUrl=${encodeURIComponent(`/invite/${encodeURIComponent(token)}`)}`}>Sign in</Link>
                <Link href={`/signup?callbackUrl=${encodeURIComponent(`/invite/${encodeURIComponent(token)}`)}`}>Create account</Link>
              </div>
            ) : (
              <form action={acceptInvitation}>
                <input type="hidden" name="token" value={token} />
                <button type="submit">Accept invitation</button>
              </form>
            )}
          </>
        ) : (
          <p>This invitation is {invitation.status.toLowerCase()}.</p>
        )}
      </section>
    </main>
  );
}
