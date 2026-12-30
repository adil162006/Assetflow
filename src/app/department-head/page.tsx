import { requireOrganizationMembership } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { Asset } from "@/models/Asset";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { ToastFeedback } from "@/components/ToastFeedback";
import { approveTransferRequest, rejectTransferRequest, verifyAuditItem } from "@/app/asset-manager/actions";

export const instant = false;

export default async function DepartmentHeadPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { membership } = await requireOrganizationMembership();
  if (membership.role !== "DEPARTMENT_HEAD") return <main className="workspace-page">Department Head access required.</main>;
  const feedback = await searchParams;
  const organization = await Organization.findById(membership.organizationId).lean();
  const [transfers, memberships, assets, auditItems] = await Promise.all([
    AssetTransferRequest.find({
      organizationId: membership.organizationId,
      status: "Pending",
      toDepartmentId: membership.departmentId,
    }).sort({ createdAt: -1 }).lean(),
    Membership.find({ organizationId: membership.organizationId }).lean(),
    Asset.find({ organizationId: membership.organizationId }).lean(),
    AssetAuditItem.find({
      organizationId: membership.organizationId,
      auditorId: membership._id,
      verificationStatus: "Pending",
    }).lean(),
  ]);
  const auditCycles = await AssetAuditCycle.find({
    organizationId: membership.organizationId,
    _id: { $in: auditItems.map((item) => item.auditCycleId) },
    status: "In Progress",
  }).lean();
  const auditItemsInProgress = auditItems.filter((item) =>
    auditCycles.some((cycle) => cycle._id.toString() === item.auditCycleId.toString())
  );
  const auditAssets = await Asset.find({
    organizationId: membership.organizationId,
    _id: { $in: auditItemsInProgress.map((item) => item.assetId) },
  }).lean();
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const membershipById = new Map(memberships.map((item) => [item._id.toString(), item]));
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization?.name ?? "Organization"}</p><h1>Department Transfer Approvals</h1><span>Approve or reject transfer requests entering your department.</span></header>
      <section className="grid gap-4">{transfers.length === 0 ? <p className="rounded border p-8 text-center text-[var(--color-muted)]">No pending transfers for your department.</p> : transfers.map((transfer) => {
        const requested = membershipById.get(transfer.requestedTo.toString());
        const requestedUser = requested ? userById.get(requested.userId.toString()) : null;
        return <article key={transfer._id.toString()} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]"><h2 className="text-xl">{assetById.get(transfer.assetId.toString())?.assetTag ?? "Asset"} · {assetById.get(transfer.assetId.toString())?.name ?? "Unknown"}</h2><p className="mt-2 text-[13px]">{transfer.reason}</p><p className="mt-2 text-[13px] text-[var(--color-muted)]">Requested recipient: {requestedUser?.name ?? requestedUser?.email ?? "Member"}</p><div className="mt-5 grid gap-3 md:grid-cols-2"><form action={approveTransferRequest} className="grid gap-2"><input type="hidden" name="transferId" value={transfer._id.toString()} /><label className="grid gap-1 text-[12px]">Review notes<textarea className="min-h-16 rounded border px-2 py-1" name="reviewNotes" /></label><button className="h-9 rounded-[8px] bg-[var(--color-board)] px-3 font-semibold text-[var(--color-board-type)]">Approve</button></form><form action={rejectTransferRequest} className="grid gap-2"><input type="hidden" name="transferId" value={transfer._id.toString()} /><label className="grid gap-1 text-[12px]">Review notes<textarea className="min-h-16 rounded border px-2 py-1" name="reviewNotes" /></label><button className="h-9 rounded-[8px] border px-3">Reject</button></form></div></article>;
      })}</section>
      <section className="mt-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Assigned audit verification</h2>
        {auditItemsInProgress.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No active audit items assigned to you.</p> : auditItemsInProgress.map((item) => {
          const asset = auditAssets.find((entry) => entry._id.toString() === item.assetId.toString());
          const cycle = auditCycles.find((entry) => entry._id.toString() === item.auditCycleId.toString());
          return <article key={item._id.toString()} className="border-t py-5"><h3 className="text-lg">{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unknown"}</h3><p className="mb-3 text-[13px] text-[var(--color-muted)]">{cycle?.name ?? "Audit"}</p><form action={verifyAuditItem} className="grid gap-3 md:grid-cols-2"><input type="hidden" name="itemId" value={item._id.toString()} /><label className="grid gap-1 text-[12px]">Verification<select className="h-10 rounded border px-2" name="verificationStatus" defaultValue="Verified"><option>Verified</option><option>Missing</option><option>Damaged</option></select></label><label className="grid gap-1 text-[12px]">Observed condition<select className="h-10 rounded border px-2" name="observedCondition"><option value="">Not observed</option>{["Excellent","Good","Fair","Poor","Damaged"].map((condition) => <option key={condition}>{condition}</option>)}</select></label><label className="grid gap-1 text-[12px]">Observed location<input className="h-10 rounded border px-2" name="observedLocation" defaultValue={asset?.location ?? ""} /></label><label className="grid gap-1 text-[12px]">Attachment URLs<textarea className="min-h-16 rounded border px-2 py-1" name="attachments" /></label><label className="grid gap-1 text-[12px] md:col-span-2">Notes<textarea className="min-h-16 rounded border px-2 py-1" name="notes" /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] md:col-span-2">Verify item</button></form></article>;
        })}
      </section>
    </main>
  );
}
