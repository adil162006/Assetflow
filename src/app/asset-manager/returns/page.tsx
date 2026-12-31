import { requireAssetManagerOrganization } from "@/auth/permissions";
import { AssetAllocation } from "@/models/AssetAllocation";
import { Asset } from "@/models/Asset";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { approveAssetReturn, rejectAssetReturn } from "../actions";
import { flagOverdueAllocations } from "@/services/asset-manager.service";

export const instant = false;

export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const feedback = await searchParams;
  await flagOverdueAllocations(organization._id.toString());
  const [pending, overdue, history, memberships] = await Promise.all([
    AssetAllocation.find({ organizationId: organization._id, returnRequestStatus: "Pending" }).sort({ returnRequestedAt: -1 }).lean(),
    AssetAllocation.find({ organizationId: organization._id, status: "Overdue" }).sort({ expectedReturnDate: 1 }).lean(),
    AssetAllocation.find({ organizationId: organization._id, status: "Returned" }).sort({ actualReturnDate: -1 }).limit(50).lean(),
    Membership.find({ organizationId: organization._id }).lean(),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const assetIds = [...pending, ...overdue, ...history].map((allocation) => allocation.assetId);
  const assets = await Asset.find({ organizationId: organization._id, _id: { $in: assetIds } }).lean();
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Return Management</h1><span>Approve return requests, inspect condition and preserve return history.</span></header>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Pending return approvals</h2>
        {pending.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No pending return requests.</p> : pending.map((allocation) => {
          const employee = allocation.employeeId ? memberships.find((membership) => membership._id.toString() === allocation.employeeId?.toString()) : null;
          const employeeUser = employee ? userById.get(employee.userId.toString()) : null;
          return (
            <article key={allocation._id.toString()} className="grid gap-4 border-t py-5 md:grid-cols-[1fr_360px]">
              <div><h3 className="text-xl">{assetById.get(allocation.assetId.toString())?.assetTag ?? "Asset"} · {assetById.get(allocation.assetId.toString())?.name ?? "Unknown"}</h3><p className="mt-2 text-[13px] text-[var(--color-muted)]">Requested by {employeeUser?.name ?? employeeUser?.email ?? "Employee"} · {allocation.returnRequestedAt?.toLocaleString() ?? ""}</p><p className="mt-2 text-[13px]">Expected return: {allocation.expectedReturnDate?.toLocaleDateString() ?? "—"}</p><p className="mt-2 text-[13px]">Reason: {allocation.returnRequestReason || "—"}{allocation.returnRequestRemarks ? ` · ${allocation.returnRequestRemarks}` : ""}</p></div>
              <div className="grid content-start gap-4"><form action={approveAssetReturn} className="grid gap-3"><input type="hidden" name="allocationId" value={allocation._id.toString()} /><label className="grid gap-1 text-[12px]">Check-in condition<select className="h-10 rounded border px-2" name="returnCondition" defaultValue="Good">{["Excellent","Good","Fair","Poor","Damaged"].map((condition) => <option key={condition}>{condition}</option>)}</select></label><label className="grid gap-1 text-[12px]">Actual return date<input className="h-10 rounded border px-2" name="actualReturnDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label><label className="grid gap-1 text-[12px]">Check-in notes<textarea className="min-h-16 rounded border px-2 py-1" name="returnNotes" /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Approve and check in</button></form><form action={rejectAssetReturn} className="grid gap-2 border-t pt-3"><input type="hidden" name="allocationId" value={allocation._id.toString()} /><label className="grid gap-1 text-[12px]">Rejection reason<textarea className="min-h-16 rounded border px-2 py-1" name="reviewNotes" required maxLength={1000} /></label><button className="h-9 rounded-[8px] border px-3">Reject return request</button></form></div>
            </article>
          );
        })}
      </section>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-2xl">Overdue returns</h2>{overdue.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No overdue returns.</p> : overdue.map((allocation) => <div key={allocation._id.toString()} className="border-t py-3 text-[13px]"><strong>{assetById.get(allocation.assetId.toString())?.assetTag ?? "Asset"}</strong><span className="ml-3 text-[var(--color-muted)]">Due {allocation.expectedReturnDate?.toLocaleDateString() ?? "—"}</span></div>)}</section>
      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-2xl">Return history</h2>{history.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No return history.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-[14px]"><thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Asset</th><th className="border-b p-3">Returned</th><th className="border-b p-3">Condition</th><th className="border-b p-3">Notes</th></tr></thead><tbody>{history.map((allocation) => <tr key={allocation._id.toString()} className="border-b"><td className="p-3">{assetById.get(allocation.assetId.toString())?.assetTag ?? "—"}</td><td className="p-3">{allocation.actualReturnDate?.toLocaleDateString() ?? "—"}</td><td className="p-3">{allocation.returnCondition ?? "—"}</td><td className="p-3">{allocation.returnNotes || "—"}</td></tr>)}</tbody></table></div>}</section>
    </main>
  );
}
