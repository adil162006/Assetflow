import Link from "next/link";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { Asset } from "@/models/Asset";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { approveTransferRequest, completeTransferRequest, rejectTransferRequest } from "../actions";

export const instant = false;

export default async function TransfersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const params = await searchParams;
  const status = params.status ?? "All";
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (status !== "All") filter.status = status;
  const [transfers, memberships, assets] = await Promise.all([
    AssetTransferRequest.find(filter).sort({ createdAt: -1 }).lean(),
    Membership.find({ organizationId: organization._id }).lean(),
    Asset.find({ organizationId: organization._id, _id: { $in: (await AssetTransferRequest.find(filter).select("assetId").lean()).map((item) => item.assetId) } }).lean(),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const membershipById = new Map(memberships.map((membership) => [membership._id.toString(), membership]));
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  const tabs = ["All", "Pending", "Department Head Approved", "Asset Manager Approved", "Rejected", "Completed"];
  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Transfer Management</h1><span>Approve, reject and safely complete asset transfers.</span></header>
      <nav className="mb-5 flex flex-wrap gap-2">{tabs.map((tab) => <Link key={tab} className={`rounded-[8px] border px-4 py-2 ${status === tab ? "bg-[var(--color-board)] text-[var(--color-board-type)]" : ""}`} href={`/asset-manager/transfers?status=${tab}`}>{tab}</Link>)}</nav>
      <section className="grid gap-4">
        {transfers.length === 0 ? <p className="rounded-[8px] border p-8 text-center text-[var(--color-muted)]">No transfer requests in this tab.</p> : transfers.map((transfer) => {
          const current = transfer.currentHolderId ? membershipById.get(transfer.currentHolderId.toString()) : null;
          const requested = membershipById.get(transfer.requestedTo.toString());
          const currentUser = current ? userById.get(current.userId.toString()) : null;
          const requestedUser = requested ? userById.get(requested.userId.toString()) : null;
          return (
            <article key={transfer._id.toString()} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
              <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                <div><h2 className="text-xl">{assetById.get(transfer.assetId.toString())?.assetTag ?? "Asset"} · {assetById.get(transfer.assetId.toString())?.name ?? "Unknown"}</h2><p className="mt-2 text-[13px] text-[var(--color-muted)]">{transfer.reason}</p></div>
                <strong>{transfer.status}</strong>
              </div>
              <dl className="mt-4 grid gap-3 text-[13px] sm:grid-cols-2 lg:grid-cols-4"><div><dt className="text-[var(--color-muted)]">Current holder</dt><dd>{currentUser?.name ?? currentUser?.email ?? "Department"}</dd></div><div><dt className="text-[var(--color-muted)]">Requested recipient</dt><dd>{requestedUser?.name ?? requestedUser?.email ?? "—"}</dd></div><div><dt className="text-[var(--color-muted)]">From department</dt><dd>{transfer.fromDepartmentId?.toString() ?? "—"}</dd></div><div><dt className="text-[var(--color-muted)]">To department</dt><dd>{transfer.toDepartmentId?.toString() ?? "—"}</dd></div></dl>
              {["Pending", "Department Head Approved"].includes(transfer.status) && <div className="mt-5 grid gap-3 md:grid-cols-2"><form action={approveTransferRequest} className="grid gap-2"><input type="hidden" name="transferId" value={transfer._id.toString()} /><label className="grid gap-1 text-[12px]">Review notes<textarea className="min-h-16 rounded border px-2 py-1" name="reviewNotes" /></label><button className="h-9 rounded-[8px] bg-[var(--color-board)] px-3 font-semibold text-[var(--color-board-type)]">{transfer.status === "Department Head Approved" ? "Asset Manager approve" : "Approve"}</button></form><form action={rejectTransferRequest} className="grid gap-2"><input type="hidden" name="transferId" value={transfer._id.toString()} /><label className="grid gap-1 text-[12px]">Review notes<textarea className="min-h-16 rounded border px-2 py-1" name="reviewNotes" /></label><button className="h-9 rounded-[8px] border px-3">Reject</button></form></div>}
              {transfer.status === "Asset Manager Approved" && <form action={completeTransferRequest} className="mt-5"><input type="hidden" name="transferId" value={transfer._id.toString()} /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Complete transfer</button></form>}
            </article>
          );
        })}
      </section>
    </main>
  );
}
