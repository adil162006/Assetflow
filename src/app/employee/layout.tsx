import type { ReactNode } from "react";
import { requireRole } from "@/auth/permissions";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { AppShell } from "@/components/layout/AppShell";

export const instant = false;

export default async function EmployeeLayout({ children }: { children: ReactNode }) {
  await requireRole("EMPLOYEE");
  const { membership, user } = await requireOrganizationMembership();
  const organization = await Organization.findById(membership.organizationId).lean();
  return (
    <AppShell role="Employee" organizationName={organization?.name ?? "Organization"} userName={user.name ?? "User"} links={[
      { label: "Dashboard", href: "/employee" },
      { label: "My Assets", href: "/employee/assets" },
      { label: "Asset Requests", href: "/employee/requests" },
      { label: "Resource Booking", href: "/employee/bookings" },
    ]}>
      {children}
    </AppShell>
  );
}
