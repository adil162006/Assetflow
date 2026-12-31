import { requireRole } from "@/auth/permissions";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { Asset } from "@/models/Asset";
import { AssetCategory } from "@/models/AssetCategory";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { decideAllocationRequest } from "../actions";
import { ToastFeedback } from "@/components/ToastFeedback";

export default async function AllocationRequests({ searchParams }: { searchParams: Promise<{ status?: string; success?: string; error?: string }> }) {
  const { membership } = await requireRole("DEPARTMENT_HEAD");
  if (!membership.departmentId) return <main className="workspace-page">Department assignment required.</main>;
  const p = await searchParams; const status = p.status ?? "All";
  const filter: Record<string, unknown> = { organizationId: membership.organizationId, departmentId: membership.departmentId };
  if (["Pending", "Department Head Approved", "Asset Manager Approved", "Rejected", "Completed"].includes(status)) filter.status = status;
  const rows = await AssetAllocationRequest.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const [assets, members] = await Promise.all([Asset.find({ organizationId: membership.organizationId, _id: { $in: rows.map((r) => r.assetId) } }).lean(), Membership.find({ organizationId: membership.organizationId, _id: { $in: rows.map((r) => r.requestedBy) } }).lean()]);
  const [categories, users] = await Promise.all([AssetCategory.find({ organizationId: membership.organizationId }).lean(), User.find({ _id: { $in: members.map((m) => m.userId) } }).lean()]);
  const assetMap = new Map(assets.map((a) => [a._id.toString(), a])); const memberMap = new Map(members.map((m) => [m._id.toString(), m]));
  const userMap = new Map(users.map((u) => [u._id.toString(), u.name ?? u.email ?? "Employee"])); const categoryMap = new Map(categories.map((c) => [c._id.toString(), c.name]));
  return <main className="workspace-page"><ToastFeedback success={p.success} error={p.error} /><header className="workspace-heading"><p>Department operations</p><h1>Allocation Requests</h1><span>Approvals route to the Asset Manager for final allocation.</span></header>
    <nav className="mb-5 flex flex-wrap gap-2">{["All", "Pending", "Department Head Approved", "Rejected", "Completed"].map((s) => <a className="rounded border px-3 py-2" key={s} href={`/department-head/requests?status=${encodeURIComponent(s)}`}>{s}</a>)}</nav>
    <section className="grid gap-4">{rows.map((r) => { const asset = assetMap.get(r.assetId.toString()); const member = memberMap.get(r.requestedBy.toString()); const person = member ? userMap.get(member.userId.toString()) : "Employee"; return <article className="rounded border bg-[var(--color-cotton)] p-5" key={r._id.toString()}><div className="flex flex-wrap justify-between gap-2"><h2 className="text-lg">{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unavailable"}</h2><strong>{r.status}</strong></div><dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="text-[var(--color-muted)]">Requesting employee</dt><dd>{person}</dd></div><div><dt className="text-[var(--color-muted)]">Category</dt><dd>{asset ? categoryMap.get(asset.categoryId.toString()) ?? "—" : "—"}</dd></div><div><dt className="text-[var(--color-muted)]">Reason</dt><dd>{r.reason || "—"}</dd></div><div><dt className="text-[var(--color-muted)]">Requested</dt><dd>{r.createdAt.toLocaleString()}</dd></div><div><dt className="text-[var(--color-muted)]">Availability</dt><dd>{asset?.status ?? "Asset unavailable"}</dd></div><div><dt className="text-[var(--color-muted)]">Expected return</dt><dd>{r.expectedReturnDate?.toLocaleDateString() ?? "—"}</dd></div></dl>{r.status === "Pending" && <div className="mt-4 grid gap-3 md:grid-cols-2"><form action={decideAllocationRequest} className="grid gap-2"><input type="hidden" name="requestId" value={r._id.toString()} /><input type="hidden" name="decision" value="approve" /><textarea className="rounded border p-2" name="reviewNotes" placeholder="Approval remarks" /><button className="rounded bg-[var(--color-board)] px-3 py-2 text-[var(--color-board-type)]">Approve for Asset Manager</button></form><form action={decideAllocationRequest} className="grid gap-2"><input type="hidden" name="requestId" value={r._id.toString()} /><input type="hidden" name="decision" value="reject" /><textarea className="rounded border p-2" name="reviewNotes" placeholder="Rejection remarks" /><button className="rounded border px-3 py-2">Reject</button></form></div>}</article>; })}{rows.length === 0 && <p className="rounded border p-8 text-center">No allocation requests here.</p>}</section>
  </main>;
}
