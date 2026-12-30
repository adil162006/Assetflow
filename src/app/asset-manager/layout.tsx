import type { ReactNode } from "react";
import { requireRole } from "@/auth/permissions";
import { AppShell } from "@/components/layout/AppShell";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Organization } from "@/models/Organization";

export const instant = false;

export default async function AssetManagerLayout({ children }: { children: ReactNode }) {
  await requireRole("ASSET_MANAGER");
  const { membership, user } = await requireOrganizationMembership();
  const organization = await Organization.findById(membership.organizationId).lean();
  return (
    <AppShell role="Asset Manager" organizationName={organization?.name ?? "Organization"} userName={user.name ?? "User"} links={[
      { label: "Overview", href: "/asset-manager" },
    ]}>
      {children}
    </AppShell>
  );
}
