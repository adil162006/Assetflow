import { requireAdminOrganization } from "@/auth/permissions";
import { ReportsClient } from "@/components/admin/ReportsClient";

export const instant = false;

export default async function ReportsPage() {
  const { organization } = await requireAdminOrganization();
  return (
    <main className="workspace-page">
      <header className="workspace-heading"><p>{organization.name}</p><h1>Reports & Analytics</h1><span>Explore illustrative reports and export the currently selected sample dataset.</span></header>
      <ReportsClient />
    </main>
  );
}
