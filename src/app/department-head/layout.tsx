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
    ]}>
      {children}
    </AppShell>
  );
}
