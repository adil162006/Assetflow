import { adminDashboardMockData } from "@/lib/mock-data/admin-dashboard.mock";
import { DepartmentAnalytics } from "@/components/analytics/DepartmentAnalytics";
import { AdminDashboardCharts } from "@/components/analytics/AdminDashboardCharts";

export default function AdminDashboard() {
  const kpis = [
    ["Total employees", adminDashboardMockData.kpis.totalEmployees],
    ["Active employees", adminDashboardMockData.kpis.activeEmployees],
    ["Departments", adminDashboardMockData.kpis.totalDepartments],
    ["Asset categories", adminDashboardMockData.kpis.totalAssetCategories],
    ["Active audits", adminDashboardMockData.kpis.activeAudits],
    ["Pending audits", adminDashboardMockData.kpis.pendingAudits],
    ["Total assets", adminDashboardMockData.kpis.totalAssets],
    ["Available assets", adminDashboardMockData.kpis.availableAssets],
    ["Allocated assets", adminDashboardMockData.kpis.allocatedAssets],
    ["Under maintenance", adminDashboardMockData.kpis.maintenanceAssets],
  ];
  return (
    <main className="workspace-page">
      <div className="workspace-heading">
        <p>Admin overview</p>
        <h1>Organization administration</h1>
        <span>Manage your organization, people and departments.</span>
      </div>
      <p className="mb-4 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] px-4 py-3 text-[13px] text-[var(--color-muted)]">Sample data — dashboard values and charts are illustrative and are not organization database aggregates.</p>
      <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map(([label, value]) => (
          <article key={String(label)} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-4 [box-shadow:var(--cast-stock)]">
            <strong className="block text-[28px] tracking-[-0.03em]">{value}</strong>
            <span className="text-[13px] text-[var(--color-muted)]">{label}</span>
          </article>
        ))}
      </section>
      <DepartmentAnalytics />
      <AdminDashboardCharts />
    </main>
  );
}
