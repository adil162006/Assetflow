import type { ReactNode } from "react";
import { requireAdminOrganization } from "@/auth/permissions";
import { AppShell } from "@/components/layout/AppShell";

export const instant = false;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { organization, user } = await requireAdminOrganization();
  return (
    <AppShell
      role="Admin"
      organizationName={organization.name}
      userName={user.name ?? "User"}
      links={[
        { label: "Overview", href: "/admin" },
        { label: "Employees", href: "/admin/employees" },
        { label: "Departments", href: "/admin/departments" },
        { label: "Asset Categories", href: "/admin/categories" },
        { label: "Audit Management", href: "/admin/audits" },
        { label: "Activity Logs", href: "/admin/activity" },
        { label: "Reports", href: "/admin/reports" },
        { label: "Organization Settings", href: "/admin/settings" },
      ]}
    >
      {children}
    </AppShell>
  );
}
