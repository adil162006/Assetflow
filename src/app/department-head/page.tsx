import Link from "next/link";
import { requireRole } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { Department } from "@/models/Department";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { ResourceBooking } from "@/models/ResourceBooking";
import { ActivityLog } from "@/models/ActivityLog";
import { ToastFeedback } from "@/components/ToastFeedback";
import { syncResourceBookingStatuses } from "@/services/resource-booking.service";

export const instant = false;
const card = "rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]";
export default async function DepartmentHeadPage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const { membership } = await requireRole("DEPARTMENT_HEAD");
  if (!membership.departmentId) return <main className="workspace-page">Department assignment required.</main>;
  const feedback = await searchParams;
  const org = membership.organizationId;
  const dept = membership.departmentId;
  const now = new Date();
  await syncResourceBookingStatuses(org, dept);
  const [organization, department, total, available, maintenance, pendingAllocations, pendingTransfers, activeBookings, upcomingBookingCount, upcomingBookings, overdue, requests, transfers, bookings, scopedAssets] = await Promise.all([
    Organization.findById(org).lean(), Department.findOne({ _id: dept, organizationId: org, status: "ACTIVE" }).lean(),
    Asset.countDocuments({ organizationId: org, departmentId: dept, status: "Allocated" }),
    Asset.countDocuments({ organizationId: org, departmentId: dept, status: "Available" }),
    Asset.countDocuments({ organizationId: org, departmentId: dept, status: "Under Maintenance" }),
    AssetAllocationRequest.countDocuments({ organizationId: org, departmentId: dept, status: "Pending" }),
    AssetTransferRequest.countDocuments({ organizationId: org, toDepartmentId: dept, status: "Pending" }),
    ResourceBooking.countDocuments({ organizationId: org, departmentId: dept, status: "Ongoing" }),
    ResourceBooking.countDocuments({ organizationId: org, departmentId: dept, status: "Upcoming", startAt: { $gte: now } }),
    ResourceBooking.find({ organizationId: org, departmentId: dept, status: "Upcoming", startAt: { $gte: now } }).sort({ startAt: 1 }).limit(5).lean(),
    AssetAllocation.countDocuments({ organizationId: org, departmentId: dept, status: "Overdue" }),
    AssetAllocationRequest.find({ organizationId: org, departmentId: dept, status: "Pending" }).sort({ createdAt: -1 }).limit(5).lean(),
    AssetTransferRequest.find({ organizationId: org, toDepartmentId: dept, status: "Pending" }).sort({ createdAt: -1 }).limit(5).lean(),
    ResourceBooking.find({ organizationId: org, departmentId: dept, status: { $in: ["Upcoming", "Ongoing"] } }).sort({ startAt: 1 }).limit(5).lean(),
    Asset.find({ organizationId: org, departmentId: dept }).select("_id").lean(),
  ]);
  const assetIds = [...requests.map((r) => r.assetId), ...transfers.map((r) => r.assetId), ...scopedAssets.map((a) => a._id)];
  const activity = await ActivityLog.find({ organizationId: org, assetId: { $in: scopedAssets.map((a) => a._id) } }).sort({ createdAt: -1 }).limit(6).lean();
  const assets = await Asset.find({ organizationId: org, _id: { $in: assetIds } }).select("assetTag name").lean();
  const assetName = new Map(assets.map((a) => [a._id.toString(), `${a.assetTag} · ${a.name}`]));
  return <main className="workspace-page"><ToastFeedback success={feedback.success} error={feedback.error} />
    <header className="workspace-heading"><p>{organization?.name ?? "Organization"} · {department?.name ?? "Department"}</p><h1>Department Overview</h1><span>Assets, approvals and shared resource bookings for your department.</span></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Allocated assets", total], ["Available assets", available], ["Under maintenance", maintenance], ["Overdue returns", overdue], ["Allocation approvals", pendingAllocations], ["Transfer approvals", pendingTransfers], ["Active bookings", activeBookings], ["Upcoming bookings", upcomingBookingCount]].map(([label, value]) => <article key={String(label)} className={card}><p className="text-sm text-[var(--color-muted)]">{label}</p><strong className="mt-2 block text-3xl">{value}</strong></article>)}</section>
    <nav className="my-6 flex flex-wrap gap-2">{[["Department assets", "/department-head/assets"], ["Allocation requests", "/department-head/requests"], ["Transfer requests", "/department-head/transfers"], ["Resource booking", "/department-head/bookings"]].map(([label, href]) => <Link key={href} className="rounded border px-4 py-2" href={href}>{label}</Link>)}</nav>
    <div className="grid gap-5 lg:grid-cols-2"><section className={card}><h2 className="mb-4 text-xl">Pending approvals</h2>{requests.length + transfers.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No requests need review.</p> : <ul className="grid gap-3">{requests.map((r) => <li key={r._id.toString()}><Link href="/department-head/requests">Allocation · {assetName.get(r.assetId.toString()) ?? "Asset"} · {r.createdAt.toLocaleDateString()}</Link></li>)}{transfers.map((r) => <li key={r._id.toString()}><Link href="/department-head/transfers">Transfer · {assetName.get(r.assetId.toString()) ?? "Asset"} · {r.createdAt.toLocaleDateString()}</Link></li>)}</ul>}</section>
      <section className={card}><h2 className="mb-4 text-xl">Upcoming bookings</h2>{upcomingBookings.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No upcoming bookings.</p> : upcomingBookings.map((b) => <p className="border-t py-2" key={b._id.toString()}>{b.startAt.toLocaleString()} – {b.endAt.toLocaleTimeString()} · {b.purpose}</p>)}</section>
      <section className={card}><h2 className="mb-4 text-xl">Recent department activity</h2>{activity.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No recent activity.</p> : activity.map((a) => <p className="border-t py-2" key={a._id.toString()}>{a.description} · {a.createdAt.toLocaleDateString()}</p>)}</section>
      <section className={card}><h2 className="mb-4 text-xl">Current bookings</h2>{bookings.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No active or upcoming bookings.</p> : bookings.map((b) => <p className="border-t py-2" key={b._id.toString()}>{b.status} · {b.startAt.toLocaleString()} · {b.purpose}</p>)}</section></div>
  </main>;
}
