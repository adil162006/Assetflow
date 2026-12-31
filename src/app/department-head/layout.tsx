import type { ReactNode } from "react";
import { requireRole } from "@/auth/permissions";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { AppShell } from "@/components/layout/AppShell";

export const instant = false;

export default async function DepartmentHeadLayout({ children }: { children: ReactNode }) {
  await requireRole("DEPARTMENT_HEAD");
  const { membership, user } = await requireOrganizationMembership();
  const organization = await Organization.findById(membership.organizationId).lean();
  return (
    <AppShell role="Department Head" organizationName={organization?.name ?? "Organization"} userName={user.name ?? "User"} links={[
      { label: "Overview", href: "/department-head" },
      { label: "Department assets", href: "/department-head/assets" },
      { label: "Allocation requests", href: "/department-head/requests" },
      { label: "Transfer requests", href: "/department-head/transfers" },
      { label: "Resource booking", href: "/department-head/bookings" },
    ]}>
      {children}
    </AppShell>
  );
}
