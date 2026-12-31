import { requireAssetManagerOrganization } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { allocateAsset } from "../actions";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { approveAllocationRequestAsAssetManager } from "@/app/department-head/actions";
import { ToastFeedback } from "@/components/ToastFeedback";

export const instant = false;

export default async function AllocationsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const feedback = await searchParams;
  const [availableAssets, memberships, departments, recentAllocations, approvedRequests] = await Promise.all([
    Asset.find({ organizationId: organization._id, status: "Available" }).sort({ assetTag: 1 }).lean(),
    Membership.find({ organizationId: organization._id, status: "ACTIVE" }).sort({ role: 1 }).lean(),
    Department.find({ organizationId: organization._id, status: "ACTIVE" }).sort({ name: 1 }).lean(),
    AssetAllocation.find({ organizationId: organization._id }).sort({ allocationDate: -1 }).limit(30).lean(),
    AssetAllocationRequest.find({ organizationId: organization._id, status: "Department Head Approved" }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  const requestMemberships = await Membership.find({ organizationId: organization._id, _id: { $in: approvedRequests.map((r) => r.requestedBy) } }).lean();
  const users = await User.find({ _id: { $in: [...memberships, ...requestMemberships].map((membership) => membership.userId) } }).lean();
  const assetIds = recentAllocations.map((allocation) => allocation.assetId);
  const assets = await Asset.find({ organizationId: organization._id, _id: { $in: assetIds } }).lean();
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  const requestAssets = await Asset.find({ organizationId: organization._id, _id: { $in: approvedRequests.map((r) => r.assetId) } }).lean();
  const requestAssetById = new Map(requestAssets.map((asset) => [asset._id.toString(), asset]));
  const requestMemberById = new Map(requestMemberships.map((member) => [member._id.toString(), member]));
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-2xl">Department approved requests</h2>{approvedRequests.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No Department Head approvals are waiting.</p> : <div className="grid gap-3">{approvedRequests.map((request) => { const asset = requestAssetById.get(request.assetId.toString()); const requester = requestMemberById.get(request.requestedBy.toString()); const person = requester ? userById.get(requester.userId.toString()) : null; return <article className="grid gap-3 border-t py-3 sm:grid-cols-[1fr_auto]" key={request._id.toString()}><div><strong>{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unavailable"}</strong><p className="text-sm">Requested by {person?.name ?? person?.email ?? "Employee"} · {request.reason || "No reason provided"}</p><p className="text-xs text-[var(--color-muted)]">Expected return {request.expectedReturnDate?.toLocaleDateString() ?? "Not specified"}</p></div><form action={approveAllocationRequestAsAssetManager}><input type="hidden" name="requestId" value={request._id.toString()} /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Complete allocation</button></form></article>; })}</div>}</section>
      <header className="workspace-heading"><p>{organization.name}</p><h1>Asset Allocation</h1><span>Allocate available assets atomically to employees or departments.</span></header>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Allocate asset</h2>
        {availableAssets.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No available assets. Register an asset or return one before allocation.</p> : (
          <form action={allocateAsset} className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-[13px] font-medium">Asset<select className="h-11 rounded-[6px] border px-3" name="assetId" required><option value="">Select asset</option>{availableAssets.map((asset) => <option key={asset._id.toString()} value={asset._id.toString()}>{asset.assetTag} · {asset.name}</option>)}</select></label>
            <label className="grid gap-2 text-[13px] font-medium">Recipient type<select className="h-11 rounded-[6px] border px-3" name="recipientType" defaultValue="employee"><option value="employee">Employee</option><option value="department">Department</option></select></label>
            <label className="grid gap-2 text-[13px] font-medium">Employee<select className="h-11 rounded-[6px] border px-3" name="employeeId"><option value="">Select employee</option>{memberships.map((membership) => <option key={membership._id.toString()} value={membership._id.toString()}>{userById.get(membership.userId.toString())?.name ?? userById.get(membership.userId.toString())?.email ?? "Member"} · {membership.role}</option>)}</select></label>
            <label className="grid gap-2 text-[13px] font-medium">Department<select className="h-11 rounded-[6px] border px-3" name="departmentId"><option value="">Select department</option>{departments.map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}</select></label>
            <label className="grid gap-2 text-[13px] font-medium">Expected return date<input className="h-11 rounded-[6px] border px-3" name="expectedReturnDate" type="date" /></label>
            <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Allocation notes<textarea className="min-h-20 rounded-[6px] border px-3 py-2" name="allocationNotes" /></label>
            <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-5 font-semibold text-[var(--color-board-type)] md:col-span-2" type="submit">Confirm allocation</button>
          </form>
        )}
      </section>
      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-2xl">Recent allocation history</h2>{recentAllocations.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No allocations yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-[14px]"><thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Asset</th><th className="border-b p-3">Date</th><th className="border-b p-3">Expected return</th><th className="border-b p-3">Status</th></tr></thead><tbody>{recentAllocations.map((allocation) => <tr key={allocation._id.toString()} className="border-b"><td className="p-3">{assetById.get(allocation.assetId.toString())?.assetTag ?? "—"}</td><td className="p-3">{allocation.allocationDate.toLocaleDateString()}</td><td className="p-3">{allocation.expectedReturnDate?.toLocaleDateString() ?? "—"}</td><td className="p-3">{allocation.status}</td></tr>)}</tbody></table></div>}</section>
    </main>
  );
}
