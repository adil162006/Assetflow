import mongoose from "mongoose";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { Membership } from "@/models/Membership";
import { User as UserModel } from "@/models/User";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { ResourceBooking } from "@/models/ResourceBooking";
import { ActivityLog } from "@/models/ActivityLog";
import { syncResourceBookingStatuses } from "@/services/resource-booking.service";
import { ToastFeedback } from "@/components/ToastFeedback";
import { MaintenanceRequestForm } from "@/components/asset-manager/MaintenanceRequestForm";
import { createTransferRequest, requestAssetReturn, requestDepartmentAssetAllocation } from "./actions";

export default async function EmployeePage({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const { membership, user } = await requireOrganizationMembership();
  if (!["EMPLOYEE", "DEPARTMENT_HEAD"].includes(membership.role)) return <main className="workspace-page">Employee access required.</main>;
  const feedback = await searchParams;
  const organization = await Organization.findById(membership.organizationId).lean();
  await syncResourceBookingStatuses(membership.organizationId);
  const [allocations, assets, allocationRequests, transferRequests, maintenanceRequests, bookings, departmentMembers] = await Promise.all([
    AssetAllocation.find({ organizationId: membership.organizationId, employeeId: membership._id, status: { $in: ["Active", "Overdue"] } }).sort({ allocationDate: -1 }).lean(),
    Asset.find({ organizationId: membership.organizationId }).sort({ assetTag: 1 }).lean(),
    AssetAllocationRequest.find({ organizationId: membership.organizationId, requestedBy: membership._id }).sort({ createdAt: -1 }).lean(),
    AssetTransferRequest.find({ organizationId: membership.organizationId, requestedBy: new mongoose.Types.ObjectId(user.id) }).sort({ createdAt: -1 }).lean(),
    MaintenanceRequest.find({ organizationId: membership.organizationId, requestedBy: new mongoose.Types.ObjectId(user.id) }).sort({ createdAt: -1 }).limit(5).lean(),
    ResourceBooking.find({ organizationId: membership.organizationId, bookedBy: membership._id, status: { $in: ["Upcoming", "Ongoing"] } }).sort({ startAt: 1 }).limit(5).lean(),
    Membership.find({ organizationId: membership.organizationId, departmentId: membership.departmentId, status: "ACTIVE", _id: { $ne: membership._id } }).lean(),
  ]);
  const recentActivity = await ActivityLog.find({ organizationId: membership.organizationId, $or: [{ actorMembershipId: membership._id }, { assetId: { $in: allocations.map((allocation) => allocation.assetId) } }] }).sort({ createdAt: -1 }).limit(5).lean();
  const departmentUsers = await UserModel.find({ _id: { $in: departmentMembers.map((member) => member.userId) } }).lean();
  const nameByUserId = new Map(departmentUsers.map((person) => [person._id.toString(), person.name ?? person.email ?? "Member"]));
  const activeAssetIds = allocations.map((allocation) => allocation.assetId.toString());
  const allocatedAssets = assets.filter((asset) => activeAssetIds.includes(asset._id.toString()));
  const requestableAssets = assets.filter((asset) => asset.departmentId?.toString() === membership.departmentId?.toString() && asset.status === "Available" && !asset.isSharedBookable);
  const pendingReturns = allocations.filter((allocation) => allocation.returnRequestStatus === "Pending").length;
  const pendingTransfers = transferRequests.filter((request) => ["Pending", "Department Head Approved", "Asset Manager Approved", "Approved"].includes(request.status)).length;
  const combinedRequests = [
    ...allocationRequests.map((request) => ({ kind: "Allocation", status: request.status, createdAt: request.createdAt })),
    ...transferRequests.map((request) => ({ kind: "Transfer", status: request.status, createdAt: request.createdAt })),
    ...maintenanceRequests.map((request) => ({ kind: "Maintenance", status: request.status, createdAt: request.createdAt })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 6);
  return <main className="workspace-page">
    <ToastFeedback success={feedback.success} error={feedback.error} />
    <header className="workspace-heading"><p>{organization?.name ?? "Organization"}</p><h1>Employee dashboard</h1><span>Your assets, requests, and shared resource bookings.</span></header>
    <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[
      { label: "Allocated assets", value: allocations.length },
      { label: "Under maintenance", value: allocatedAssets.filter((asset) => asset.status === "Under Maintenance").length },
      { label: "Pending returns", value: pendingReturns },
      { label: "Pending transfers", value: pendingTransfers },
      { label: "Pending allocations", value: allocationRequests.filter((request) => ["Pending", "Department Head Approved", "Asset Manager Approved"].includes(request.status)).length },
      { label: "Active bookings", value: bookings.filter((booking) => booking.status === "Ongoing").length },
    ].map((metric) => <article key={metric.label} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-4 [box-shadow:var(--cast-stock)]"><p className="text-xs text-[var(--color-muted)]">{metric.label}</p><strong className="mt-2 block text-3xl">{metric.value}</strong></article>)}</section>
    <nav className="mb-6 flex flex-wrap gap-2" aria-label="Employee quick actions"><a className="rounded border px-3 py-2 text-sm" href="/employee/assets">My assets</a><a className="rounded border px-3 py-2 text-sm" href="/employee/requests">My requests</a><a className="rounded border px-3 py-2 text-sm" href="/employee/bookings">Book a resource</a></nav>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-2xl">My active assets</h2>{allocations.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No active allocations.</p> : <div className="grid gap-3">{allocations.map((allocation) => { const asset = allocatedAssets.find((item) => item._id.toString() === allocation.assetId.toString()); return <article key={allocation._id.toString()} className="grid gap-3 border-t py-4 md:grid-cols-[1fr_300px]"><div><a className="font-semibold underline" href={`/employee/assets/${asset?._id.toString()}`}>{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unknown"}</a><p className="text-sm text-[var(--color-muted)]">{allocation.status} · Allocated {allocation.allocationDate?.toLocaleDateString() ?? "—"} · Due {allocation.expectedReturnDate?.toLocaleDateString() ?? "—"} · Return: {allocation.returnRequestStatus}</p></div>{allocation.returnRequestStatus === "None" && <form action={requestAssetReturn} className="grid gap-2"><input type="hidden" name="allocationId" value={allocation._id.toString()} /><input className="h-9 rounded border px-2" name="reason" placeholder="Return reason" maxLength={500} required /><input className="h-9 rounded border px-2" name="remarks" placeholder="Additional remarks (optional)" maxLength={1000} /><button className="h-9 rounded border px-3">Request return</button></form>}</article>; })}</div>}</section>
      {requestableAssets.length > 0 && <section className="mb-6 rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Available department assets</h2><div className="grid gap-2 sm:grid-cols-2">{requestableAssets.map((asset)=><article key={asset._id.toString()} className="rounded border p-3 text-sm"><strong>{asset.assetTag} · {asset.name}</strong><p>{asset.location || "Location not set"} · {asset.condition} condition</p>{asset.description&&<p>{asset.description}</p>}</article>)}</div></section>}
    <div className="grid gap-6 xl:grid-cols-2">
      {membership.departmentId && <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Request an available department asset</h2>{requestableAssets.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No available assets to request.</p> : <form action={requestDepartmentAssetAllocation} className="grid gap-3"><label className="grid gap-1 text-sm">Asset<select className="h-10 rounded border px-2" name="assetId" required>{requestableAssets.map((asset) => <option key={asset._id.toString()} value={asset._id.toString()}>{asset.assetTag} · {asset.name}</option>)}</select></label><label className="grid gap-1 text-sm">Expected return date<input className="h-10 rounded border px-2" type="date" name="expectedReturnDate" /></label><label className="grid gap-1 text-sm">Reason or remarks (optional)<textarea className="min-h-16 rounded border p-2" name="reason" maxLength={1000} /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Send to Department Head</button></form>}</section>}
      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Raise maintenance request</h2><MaintenanceRequestForm assets={allocatedAssets.map((asset) => ({ _id: asset._id.toString(), assetTag: asset.assetTag, name: asset.name }))} /></section>
      {membership.departmentId && <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Request an asset transfer</h2>{allocatedAssets.length===0?<p className="text-sm text-[var(--color-muted)]">You have no active assets to transfer.</p>:departmentMembers.length===0?<p className="text-sm text-[var(--color-muted)]">There are no eligible recipients in your department.</p>:<form action={createTransferRequest} className="grid gap-3"><label className="grid gap-1 text-sm">Asset<select className="h-10 rounded border px-2" name="assetId" required>{allocatedAssets.map((asset)=><option key={asset._id.toString()} value={asset._id.toString()}>{asset.assetTag} · {asset.name}</option>)}</select></label><label className="grid gap-1 text-sm">Recipient<select className="h-10 rounded border px-2" name="requestedToId" required>{departmentMembers.map((member)=><option key={member._id.toString()} value={member._id.toString()}>{nameByUserId.get(member.userId.toString())} · {member.role}</option>)}</select></label><label className="grid gap-1 text-sm">Reason<textarea className="min-h-16 rounded border p-2" name="reason" maxLength={1000} required /></label><label className="grid gap-1 text-sm">Remarks (optional)<textarea className="min-h-16 rounded border p-2" name="remarks" maxLength={1000} /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Submit transfer request</button></form>}</section>}
    </div>
    <section className="mt-6 grid gap-6 xl:grid-cols-2"><div className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Recent requests</h2>{combinedRequests.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No requests yet.</p> : combinedRequests.map((request, i) => <p key={`${request.kind}-${i}`} className="border-t py-2 text-sm"><strong>{request.kind}</strong> · {request.status} · {new Date(request.createdAt).toLocaleDateString()}</p>)}<a className="mt-2 inline-block text-sm underline" href="/employee/requests">View all requests</a></div><div className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Upcoming bookings</h2>{bookings.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No upcoming bookings.</p> : bookings.map((booking) => <p key={booking._id.toString()} className="border-t py-2 text-sm">{booking.startAt.toLocaleString()} · {booking.purpose} · {booking.status}</p>)}<a className="mt-2 inline-block text-sm underline" href="/employee/bookings">Manage bookings</a></div></section>
    <section className="mt-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Recent activity</h2>{recentActivity.length === 0 ? <p className="text-sm text-[var(--color-muted)]">No recent activity.</p> : recentActivity.map((entry) => <p key={entry._id.toString()} className="border-t py-2 text-sm">{entry.description} · {entry.createdAt.toLocaleString()}</p>)}</section>
  </main>;
}
