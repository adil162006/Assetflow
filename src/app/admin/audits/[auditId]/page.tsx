import { requireAdminOrganization } from "@/auth/permissions";
import mongoose from "mongoose";
import { AuditCycle } from "@/models/AuditCycle";
import { AuditRecord } from "@/models/AuditRecord";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ActivityLog } from "@/models/ActivityLog";
import { ToastFeedback } from "@/components/ToastFeedback";
import { assignAuditAuditor, removeAuditAuditor, updateAudit, updateAuditLifecycle } from "../actions";

export const instant = false;

export default async function AuditDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ auditId: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const routeParams = await params;
  const feedback = await searchParams;
  if (!mongoose.isValidObjectId(routeParams.auditId)) return <main>Audit not found</main>;
  const audit = await AuditCycle.findOne({
    _id: new mongoose.Types.ObjectId(routeParams.auditId),
    organizationId: organization._id,
  }).lean();
  if (!audit) return <main>Audit not found</main>;

  const [memberships, records, timeline] = await Promise.all([
    Membership.find({ organizationId: organization._id, status: "ACTIVE" }).lean(),
    AuditRecord.find({ organizationId: organization._id, auditCycleId: audit._id }).lean(),
    ActivityLog.find({ organizationId: organization._id, entityId: audit._id }).sort({ createdAt: 1 }).lean(),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const editable = ["DRAFT", "SCHEDULED"].includes(audit.status);

  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading">
        <p>Audit details</p>
        <h1>{audit.name}</h1>
        <span>{audit.status}</span>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-5 text-2xl">Overview</h2>
          {editable ? (
            <form action={updateAudit} className="grid gap-4">
              <input type="hidden" name="auditId" value={audit._id.toString()} />
              <label className="grid gap-2 text-[13px] font-medium">Name<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" defaultValue={audit.name} required /></label>
              <label className="grid gap-2 text-[13px] font-medium">Description<textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="description" defaultValue={audit.description ?? ""} /></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-[13px] font-medium">Start date<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="startDate" type="date" defaultValue={audit.startDate.toISOString().slice(0, 10)} required /></label>
                <label className="grid gap-2 text-[13px] font-medium">End date<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="endDate" type="date" defaultValue={audit.endDate.toISOString().slice(0, 10)} required /></label>
              </div>
              <label className="grid gap-2 text-[13px] font-medium">Scope
                <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="scopeType" defaultValue={audit.scope?.type ?? "ORGANIZATION"}><option value="ORGANIZATION">Organization-wide</option><option value="DEPARTMENT">Departments</option><option value="LOCATION">Locations</option></select>
              </label>
              <label className="grid gap-2 text-[13px] font-medium">Department IDs (comma-separated; department scope)<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="departmentIds" defaultValue={audit.scope?.departmentIds?.map((id) => id.toString()).join(",") ?? ""} /></label>
              <label className="grid gap-2 text-[13px] font-medium">Locations (comma-separated; location scope)<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="locations" defaultValue={audit.scope?.locations?.join(", ") ?? ""} /></label>
              <button className="h-11 justify-self-start rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Save audit</button>
            </form>
          ) : (
            <dl className="grid gap-3 text-[14px]"><dt className="text-[var(--color-muted)]">Description</dt><dd>{audit.description || "No description"}</dd><dt className="text-[var(--color-muted)]">Dates</dt><dd>{audit.startDate.toLocaleDateString()}–{audit.endDate.toLocaleDateString()}</dd></dl>
          )}
        </section>

        <aside className="grid content-start gap-6">
          <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]">
            <h2 className="mb-4 text-xl">Lifecycle</h2>
            {audit.status === "DRAFT" && <form action={updateAuditLifecycle} className="grid gap-3"><input type="hidden" name="auditId" value={audit._id.toString()} /><input type="hidden" name="status" value="SCHEDULED" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-3 font-semibold text-[var(--color-board-type)]">Schedule audit</button></form>}
            {audit.status === "SCHEDULED" && <form action={updateAuditLifecycle} className="grid gap-3"><input type="hidden" name="auditId" value={audit._id.toString()} /><input type="hidden" name="status" value="IN_PROGRESS" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-3 font-semibold text-[var(--color-board-type)]">Start audit</button></form>}
            {audit.status === "IN_PROGRESS" && <form action={updateAuditLifecycle} className="grid gap-3"><input type="hidden" name="auditId" value={audit._id.toString()} /><input type="hidden" name="status" value="COMPLETED" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-3 font-semibold text-[var(--color-board-type)]">Complete audit</button></form>}
            {audit.status === "COMPLETED" && <form action={updateAuditLifecycle} className="grid gap-3"><input type="hidden" name="auditId" value={audit._id.toString()} /><input type="hidden" name="status" value="CLOSED" /><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-3 font-semibold text-[var(--color-board-type)]">Close audit</button></form>}
            {["DRAFT", "SCHEDULED"].includes(audit.status) && <form action={updateAuditLifecycle} className="mt-3 grid gap-2"><input type="hidden" name="auditId" value={audit._id.toString()} /><input type="hidden" name="status" value="CANCELLED" /><label className="grid gap-1 text-[12px]">Reason<input className="h-9 rounded-[6px] border px-2" name="reason" /></label><button className="h-9 rounded-[8px] border px-3">Cancel audit</button></form>}
            {["COMPLETED", "CLOSED", "CANCELLED"].includes(audit.status) && <p className="text-[13px] text-[var(--color-muted)]">This audit is in a terminal state.</p>}
          </section>

          {records.length === 0 && <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5"><h2 className="mb-2 text-xl">Verification progress</h2><p className="text-[13px] text-[var(--color-muted)]">Awaiting asset verification integration. No AuditRecord documents are generated automatically.</p></section>}
        </aside>
      </div>

      <section className="mt-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Assigned auditors</h2>
        {editable && <form action={assignAuditAuditor} className="mb-5 flex items-end gap-3"><input type="hidden" name="auditId" value={audit._id.toString()} /><label className="grid gap-2 text-[13px]">Auditor<select className="h-11 min-w-64 rounded-[6px] border px-3" name="membershipId">{memberships.map((membership) => <option key={membership._id.toString()} value={membership._id.toString()}>{userById.get(membership.userId.toString())?.name ?? "Member"} — {membership.role}</option>)}</select></label><button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Assign</button></form>}
        {audit.assignedAuditors.length === 0 ? <p className="text-[var(--color-muted)]">No auditors assigned.</p> : <div className="grid gap-2">{audit.assignedAuditors.map((auditor) => <article key={auditor.membershipId.toString()} className="flex items-center justify-between border-t py-3"><span>{memberships.find((membership) => membership._id.toString() === auditor.membershipId.toString()) ? userById.get(memberships.find((membership) => membership._id.toString() === auditor.membershipId.toString())!.userId.toString())?.name ?? "Member" : auditor.membershipId.toString()}</span>{editable && <form action={removeAuditAuditor}><input type="hidden" name="auditId" value={audit._id.toString()} /><input type="hidden" name="membershipId" value={auditor.membershipId.toString()} /><button className="h-9 rounded-[8px] border px-3">Remove</button></form>}</article>)}</div>}
      </section>
      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-5 text-2xl">Timeline</h2>
          {timeline.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No recorded audit activity yet.</p> : (
            <ol className="grid gap-3">{timeline.map((event) => <li key={event._id.toString()} className="border-l-2 border-[var(--color-rule-2)] pl-4"><time className="block text-[12px] text-[var(--color-muted)]">{event.createdAt.toLocaleString()}</time><strong className="block text-[13px]">{event.action}</strong><span className="text-[13px]">{event.description}</span></li>)}</ol>
          )}
        </div>
        <div className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-2 text-2xl">Discrepancy report</h2>
          {records.filter((record) => record.verificationStatus === "MISSING" || record.verificationStatus === "DAMAGED").length === 0 ? (
            <p className="text-[13px] text-[var(--color-muted)]">No real discrepancy records are available. Asset verification is pending integration; no counts or records are fabricated.</p>
          ) : (
            <div />
          )}
        </div>
      </section>
    </main>
  );
}
