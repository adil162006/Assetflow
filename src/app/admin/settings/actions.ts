"use server";

import { redirect } from "next/navigation";
import { requireAdminOrganization } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { createActivityLog } from "@/services/activity-log.service";

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

export async function updateOrganizationSettings(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const normalizedSlug = slug.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (name.length < 2 || name.length > 120) redirect("/admin/settings?error=Organization name must be between 2 and 120 characters");
  if (!normalizedSlug || normalizedSlug.length > 120) redirect("/admin/settings?error=Provide a valid organization slug");
  try {
    const existing = await Organization.findOne({ slug: normalizedSlug, _id: { $ne: organization._id } }).lean();
    if (existing) redirect("/admin/settings?error=That organization slug is already in use");
    await Organization.updateOne(
      { _id: organization._id },
      { $set: { name, slug: normalizedSlug } }
    );
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ORGANIZATION_UPDATED",
      entityType: "Organization",
      entityId: organization._id,
      description: `Admin updated organization settings for ${name}.`,
    });
    redirect("/admin/settings?success=Organization settings updated");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      redirect("/admin/settings?error=That organization slug is already in use");
    }
    redirect("/admin/settings?error=Unable to update organization settings");
  }
}
