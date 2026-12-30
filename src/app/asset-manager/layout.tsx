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
      { label: "Assets", href: "/asset-manager/assets" },
      { label: "Allocations", href: "/asset-manager/allocations" },
      { label: "Transfers", href: "/asset-manager/transfers" },
      { label: "Returns", href: "/asset-manager/returns" },
      { label: "Maintenance", href: "/asset-manager/maintenance" },
      { label: "Audits", href: "/asset-manager/audits" },
      { label: "Notifications", href: "/asset-manager/notifications" },
      { label: "Activity", href: "/asset-manager/activity" },
    ]}>
      {children}
    </AppShell>
  );
}
