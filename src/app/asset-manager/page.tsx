import Link from "next/link";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { ToastFeedback } from "@/components/ToastFeedback";
import { getAssetManagerDashboard } from "@/services/asset-manager.service";

export const instant = false;

function Kpi({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
      <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--color-muted)]">{label}</span>
      <strong className="mt-2 block text-3xl">{value}</strong>
    </Link>
  );
}

export default async function AssetManagerDashboard({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const feedback = await searchParams;
  const dashboard = await getAssetManagerDashboard(organization._id.toString());
  const ids = [
    ...dashboard.pendingTransferItems.map((item) => item.assetId),
    ...dashboard.pendingMaintenanceItems.map((item) => item.assetId),
    ...dashboard.pendingReturnItems.map((item) => item.assetId),
    ...dashboard.overdueReturnItems.map((item) => item.assetId),
    ...dashboard.upcomingReturnItems.map((item) => item.assetId),
    ...dashboard.recentAssets.map((item) => item._id),
  ];
  const assets = await Asset.find({ organizationId: organization._id, _id: { $in: ids } }).lean();
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  const kpis = dashboard.kpis;
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading">
        <p>{organization.name}</p>
        <h1>Asset Manager Overview</h1>
        <span>Operational asset lifecycle, allocation, maintenance and audit control.</span>
      </header>
      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Total assets" value={kpis.totalAssets} href="/asset-manager/assets" />
        <Kpi label="Available" value={kpis.availableAssets} href="/asset-manager/assets?status=Available" />
        <Kpi label="Allocated" value={kpis.allocatedAssets} href="/asset-manager/allocations" />
        <Kpi label="Under maintenance" value={kpis.underMaintenance} href="/asset-manager/maintenance" />
        <Kpi label="Pending transfers" value={kpis.pendingTransfers} href="/asset-manager/transfers?status=Pending" />
        <Kpi label="Pending maintenance" value={kpis.pendingMaintenance} href="/asset-manager/maintenance?status=Pending" />
        <Kpi label="Pending returns" value={kpis.pendingReturns} href="/asset-manager/returns" />
        <Kpi label="Overdue returns" value={kpis.overdueReturns} href="/asset-manager/returns" />
      </section>
      <section className="mb-6 flex flex-wrap gap-3">
        <Link className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 py-2 font-semibold text-[var(--color-board-type)]" href="/asset-manager/assets/new">Register asset</Link>
        <Link className="h-10 rounded-[8px] border border-[var(--color-rule)] px-4 py-2 font-semibold" href="/asset-manager/allocations">Allocate asset</Link>
        <Link className="h-10 rounded-[8px] border border-[var(--color-rule)] px-4 py-2 font-semibold" href="/asset-manager/transfers">View transfers</Link>
        <Link className="h-10 rounded-[8px] border border-[var(--color-rule)] px-4 py-2 font-semibold" href="/asset-manager/maintenance">View maintenance</Link>
        <Link className="h-10 rounded-[8px] border border-[var(--color-rule)] px-4 py-2 font-semibold" href="/asset-manager/audits">Start audit</Link>
      </section>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Pending transfers</h2>
          {dashboard.pendingTransferItems.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No pending transfer requests.</p> : dashboard.pendingTransferItems.map((item) => (
            <Link key={item._id.toString()} href="/asset-manager/transfers?status=Pending" className="block border-t py-3 text-[13px]">
              <strong>{assetById.get(item.assetId.toString())?.assetTag ?? "Asset"}</strong>
              <span className="block text-[var(--color-muted)]">{item.reason}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Pending maintenance approvals</h2>
          {dashboard.pendingMaintenanceItems.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No pending maintenance requests.</p> : dashboard.pendingMaintenanceItems.map((item) => (
            <Link key={item._id.toString()} href="/asset-manager/maintenance?status=Pending" className="block border-t py-3 text-[13px]">
              <strong>{assetById.get(item.assetId.toString())?.assetTag ?? "Asset"}</strong>
              <span className="block text-[var(--color-muted)]">{item.issueDescription}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Pending return approvals</h2>
          {dashboard.pendingReturnItems.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No pending return requests.</p> : dashboard.pendingReturnItems.map((item) => (
            <Link key={item._id.toString()} href="/asset-manager/returns" className="block border-t py-3 text-[13px]">
              <strong>{assetById.get(item.assetId.toString())?.assetTag ?? "Asset"}</strong>
              <span className="block text-[var(--color-muted)]">Return requested {item.returnRequestedAt?.toLocaleString() ?? ""}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Overdue returns</h2>
          {dashboard.overdueReturnItems.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No overdue returns.</p> : dashboard.overdueReturnItems.map((item) => (
            <Link key={item._id.toString()} href="/asset-manager/returns" className="block border-t py-3 text-[13px]">
              <strong>{assetById.get(item.assetId.toString())?.assetTag ?? "Asset"}</strong>
              <span className="block text-[var(--color-muted)]">Due {item.expectedReturnDate?.toLocaleDateString() ?? "—"}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Upcoming returns</h2>
          {dashboard.upcomingReturnItems.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No upcoming returns in 30 days.</p> : dashboard.upcomingReturnItems.map((item) => (
            <Link key={item._id.toString()} href="/asset-manager/returns" className="block border-t py-3 text-[13px]">
              <strong>{assetById.get(item.assetId.toString())?.assetTag ?? "Asset"}</strong>
              <span className="block text-[var(--color-muted)]">Due {item.expectedReturnDate?.toLocaleDateString() ?? "—"}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Recently registered</h2>
          {dashboard.recentAssets.map((asset) => (
            <Link key={asset._id.toString()} href={`/asset-manager/assets/${asset._id}`} className="block border-t py-3 text-[13px]">
              <strong>{asset.assetTag}</strong>
              <span className="block text-[var(--color-muted)]">{asset.name} · {asset.status}</span>
            </Link>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Recent activity</h2>
          {dashboard.recentActivity.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No activity yet.</p> : dashboard.recentActivity.map((event) => (
            <div key={event._id.toString()} className="border-t py-3 text-[13px]">
              <strong>{event.action}</strong>
              <span className="block text-[var(--color-muted)]">{event.description}</span>
            </div>
          ))}
        </section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-4 text-xl">Asset status distribution</h2>
          {dashboard.statusDistribution.map((item) => (
            <div key={item._id} className="mb-3">
              <div className="mb-1 flex justify-between text-[13px]"><span>{item._id}</span><strong>{item.count}</strong></div>
              <div className="h-2 rounded-full bg-[var(--color-rule)]"><div className="h-2 rounded-full bg-[var(--color-coral)]" style={{ width: `${kpis.totalAssets ? (item.count / kpis.totalAssets) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
