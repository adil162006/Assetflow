"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth/auth";
import { acceptEmployeeInvitation } from "@/services/invitation.service";

export async function acceptInvitation(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const token = String(formData.get("token") ?? "");
  try {
    const organizationId = await acceptEmployeeInvitation(token, session.user.id);
    (await cookies()).set("assetflow_active_org", organizationId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    redirect("/employee");
  } catch (error) {
    redirect(`/invite/${encodeURIComponent(token)}?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to accept invitation")}`);
  }
}
