import Link from "next/link";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { Asset } from "@/models/Asset";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { AttachmentGallery } from "@/components/asset-manager/AttachmentGallery";
import { approveMaintenance, assignTechnician, rejectMaintenance, resolveMaintenance, startMaintenance, updateMaintenanceProgress } from "../actions";

export const instant = false;

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const params = await searchParams;
  const status = params.status ?? "All";
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (status !== "All") filter.status = status;
  const [requests, memberships, assets] = await Promise.all([
    MaintenanceRequest.find(filter).sort({ createdAt: -1 }).lean(),
    Membership.find({ organizationId: organization._id, status: "ACTIVE" }).lean(),
    Asset.find({ organizationId: organization._id }).lean(),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const membershipById = new Map(memberships.map((membership) => [membership._id.toString(), membership]));
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  const tabs = ["All", "Pending", "Approved", "Technician Assigned", "In Progress", "Resolved", "Rejected"];
  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Maintenance Management</h1><span>Approve requests, assign technicians, track progress and resolve repairs.</span></header>
      <nav className="mb-5 flex flex-wrap gap-2">{tabs.map((tab) => <Link key={tab} className={`rounded-[8px] border px-3 py-2 text-[13px] ${status === tab ? "bg-[var(--color-board)] text-[var(--color-board-type)]" : ""}`} href={`/asset-manager/maintenance?status=${encodeURIComponent(tab)}`}>{tab}</Link>)}</nav>
      <section className="grid gap-4">{requests.length === 0 ? <p className="rounded-[8px] border p-8 text-center text-[var(--color-muted)]">No requests in this tab.</p> : requests.map((request) => {
        const technician = request.technicianId ? membershipById.get(request.technicianId.toString()) : null;
        return (
          <article key={request._id.toString()} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
            <div className="grid gap-3 md:grid-cols-[1fr_auto]"><div><h2 className="text-xl">{assetById.get(request.assetId.toString())?.assetTag ?? "Asset"} · {assetById.get(request.assetId.toString())?.name ?? "Unknown"}</h2><p className="mt-2 text-[13px]">{request.issueDescription}</p><p className="mt-2 text-[12px] text-[var(--color-muted)]">Priority {request.priority} · Requested {request.createdAt.toLocaleString()} · Technician {technician ? userById.get(technician.userId.toString())?.name ?? "Assigned" : "Not assigned"}</p></div><strong>{request.status}</strong></div>
            <AttachmentGallery attachments={request.attachments.map((attachment) => ({ secureUrl: attachment.secureUrl, originalFilename: attachment.originalFilename, fileName: attachment.fileName, format: attachment.format, bytes: attachment.bytes, resourceType: attachment.resourceType, uploadedAt: attachment.uploadedAt }))} />
            {request.status === "Pending" && <div className="mt-5 grid gap-3 md:grid-cols-2"><form action={approveMaintenance}><input type="hidden" name="requestId" value={request._id.toString()} /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Approve</button></form><form action={rejectMaintenance} className="grid gap-2"><input type="hidden" name="requestId" value={request._id.toString()} /><label className="grid gap-1 text-[12px]">Rejection reason<textarea className="min-h-16 rounded border px-2 py-1" name="rejectionReason" /></label><button className="h-9 rounded-[8px] border px-3">Reject</button></form></div>}
            {request.status === "Approved" && <form action={assignTechnician} className="mt-5 flex flex-wrap items-end gap-3"><input type="hidden" name="requestId" value={request._id.toString()} /><label className="grid gap-1 text-[12px]">Technician<select className="h-10 min-w-64 rounded border px-2" name="technicianId">{memberships.map((membership) => <option key={membership._id.toString()} value={membership._id.toString()}>{userById.get(membership.userId.toString())?.name ?? "Member"} · {membership.role}</option>)}</select></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Assign technician</button></form>}
            {request.status === "Technician Assigned" && <form action={startMaintenance} className="mt-5"><input type="hidden" name="requestId" value={request._id.toString()} /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Start maintenance</button></form>}
            {request.status === "In Progress" && <div className="mt-5 grid gap-4 md:grid-cols-2"><form action={updateMaintenanceProgress} className="grid gap-2"><input type="hidden" name="requestId" value={request._id.toString()} /><label className="grid gap-1 text-[12px]">Progress notes<textarea className="min-h-20 rounded border px-2 py-1" name="technicianNotes" defaultValue={request.technicianNotes} /></label><button className="h-9 rounded-[8px] border px-3">Update progress</button></form><form action={resolveMaintenance} className="grid gap-2"><input type="hidden" name="requestId" value={request._id.toString()} /><label className="grid gap-1 text-[12px]">Final condition<select className="h-10 rounded border px-2" name="condition" defaultValue="Good">{["Excellent","Good","Fair","Poor","Damaged"].map((condition) => <option key={condition}>{condition}</option>)}</select></label><label className="grid gap-1 text-[12px]">Resolution description<textarea className="min-h-20 rounded border px-2 py-1" name="resolutionDescription" /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Resolve maintenance</button></form></div>}
            {request.resolutionDescription && <p className="mt-4 border-t pt-4 text-[13px]"><strong>Resolution:</strong> {request.resolutionDescription}</p>}
          </article>
        );
      })}</section>
    </main>
  );
}
