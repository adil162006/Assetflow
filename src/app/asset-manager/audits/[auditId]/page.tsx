import mongoose from "mongoose";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { Asset } from "@/models/Asset";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { closeAssetAuditCycle, resolveAuditDiscrepancy, updateAssetAuditStatus, verifyAuditItem } from "../../actions";

export const instant = false;

export default async function AssetAuditDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ auditId: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const route = await params;
  const feedback = await searchParams;
  if (!mongoose.isValidObjectId(route.auditId)) return <main className="workspace-page">Audit not found.</main>;
  const cycle = await AssetAuditCycle.findOne({
    _id: new mongoose.Types.ObjectId(route.auditId),
    organizationId: organization._id,
  }).lean();
  if (!cycle) return <main className="workspace-page">Audit not found.</main>;
  const [items, memberships] = await Promise.all([
    AssetAuditItem.find({ organizationId: organization._id, auditCycleId: cycle._id }).sort({ createdAt: 1 }).lean(),
    Membership.find({ organizationId: organization._id }).lean(),
  ]);
  const assets = await Asset.find({ organizationId: organization._id, _id: { $in: items.map((item) => item.assetId) } }).lean();
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const pending = items.filter((item) => item.verificationStatus === "Pending").length;
  const discrepancies = items.filter((item) => ["Missing", "Damaged"].includes(item.verificationStatus));
  const pendingReview = discrepancies.filter((item) => ["Pending", "Reviewed"].includes(item.reviewStatus)).length;
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>Asset audit</p><h1>{cycle.name}</h1><span>{cycle.status} · {cycle.scopeType} · {items.length} checklist items</span></header>
      <section className="mb-6 grid gap-3 sm:grid-cols-3"><div className="rounded border p-4"><span className="text-[12px] text-[var(--color-muted)]">Pending verification</span><strong className="block text-2xl">{pending}</strong></div><div className="rounded border p-4"><span className="text-[12px] text-[var(--color-muted)]">Discrepancies</span><strong className="block text-2xl">{discrepancies.length}</strong></div><div className="rounded border p-4"><span className="text-[12px] text-[var(--color-muted)]">Pending review</span><strong className="block text-2xl">{pendingReview}</strong></div></section>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Lifecycle</h2><div className="flex flex-wrap gap-3">{cycle.status === "Draft" && <form action={updateAssetAuditStatus}><input type="hidden" name="cycleId" value={cycle._id.toString()} /><input type="hidden" name="status" value="Scheduled" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Schedule</button></form>} {cycle.status === "Scheduled" && <form action={updateAssetAuditStatus}><input type="hidden" name="cycleId" value={cycle._id.toString()} /><input type="hidden" name="status" value="In Progress" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Start audit</button></form>} {cycle.status === "In Progress" && <form action={updateAssetAuditStatus}><input type="hidden" name="cycleId" value={cycle._id.toString()} /><input type="hidden" name="status" value="Completed" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Complete audit</button></form>} {cycle.status === "Completed" && <form action={closeAssetAuditCycle}><input type="hidden" name="cycleId" value={cycle._id.toString()} /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Close audit</button></form>} {cycle.status === "Closed" && <p className="text-[13px] text-[var(--color-muted)]">Closed audits are locked and preserved.</p>}</div></section>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-2xl">Checklist</h2>{items.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No assets matched the audit scope.</p> : <div className="grid gap-4">{items.map((item) => {
        const asset = assetById.get(item.assetId.toString());
        const auditor = item.auditorId ? memberships.find((membership) => membership._id.toString() === item.auditorId?.toString()) : null;
        return (
          <article key={item._id.toString()} className="border-t py-4">
            <div className="mb-3 flex flex-wrap justify-between gap-3"><div><strong>{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unknown"}</strong><span className="block text-[13px] text-[var(--color-muted)]">Auditor {auditor ? userById.get(auditor.userId.toString())?.name ?? "Assigned" : "Unassigned"} · {item.verificationStatus} · {item.reviewStatus}</span></div></div>
            {cycle.status === "In Progress" && item.verificationStatus === "Pending" && <form action={verifyAuditItem} className="grid gap-3 md:grid-cols-2"><input type="hidden" name="itemId" value={item._id.toString()} /><label className="grid gap-1 text-[12px]">Verification<select className="h-10 rounded border px-2" name="verificationStatus" defaultValue="Verified"><option>Verified</option><option>Missing</option><option>Damaged</option></select></label><label className="grid gap-1 text-[12px]">Observed condition<select className="h-10 rounded border px-2" name="observedCondition" defaultValue=""><option value="">Not observed</option>{["Excellent","Good","Fair","Poor","Damaged"].map((condition) => <option key={condition}>{condition}</option>)}</select></label><label className="grid gap-1 text-[12px]">Observed location<input className="h-10 rounded border px-2" name="observedLocation" defaultValue={asset?.location ?? ""} /></label><label className="grid gap-1 text-[12px]">Attachments<textarea className="min-h-16 rounded border px-2 py-1" name="attachments" placeholder="URL per line" /></label><label className="grid gap-1 text-[12px] md:col-span-2">Notes<textarea className="min-h-16 rounded border px-2 py-1" name="notes" /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] md:col-span-2">Verify item</button></form>}
            {["Missing","Damaged"].includes(item.verificationStatus) && item.reviewStatus !== "Resolved" && item.reviewStatus !== "Dismissed" && <form action={resolveAuditDiscrepancy} className="mt-4 grid gap-3 md:grid-cols-2"><input type="hidden" name="itemId" value={item._id.toString()} /><label className="grid gap-1 text-[12px]">Resolution<select className="h-10 rounded border px-2" name="resolution"><option>Resolved</option><option>Dismissed</option></select></label><label className="grid gap-1 text-[12px]">Review notes<textarea className="min-h-16 rounded border px-2 py-1" name="reviewNotes" /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] md:col-span-2">Resolve discrepancy</button></form>}
          </article>
        );
      })}</div>}</section>
    </main>
  );
}
