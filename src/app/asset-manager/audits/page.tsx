import Link from "next/link";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { createAssetAuditCycle } from "../actions";
import { getAssetAuditDashboard } from "@/services/asset-manager.service";

export const instant = false;

export default async function AssetAuditsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const feedback = await searchParams;
  const [dashboard, cycles, departments, memberships] = await Promise.all([
    getAssetAuditDashboard(organization._id.toString()),
    AssetAuditCycle.find({ organizationId: organization._id }).sort({ createdAt: -1 }).lean(),
    Department.find({ organizationId: organization._id, status: "ACTIVE" }).sort({ name: 1 }).lean(),
    Membership.find({ organizationId: organization._id, status: "ACTIVE" }).lean(),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Asset Audit Management</h1><span>Create scoped cycles, generate checklists and resolve discrepancies.</span></header>
      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[["Total cycles", dashboard.total], ["Scheduled", dashboard.scheduled], ["Active", dashboard.active], ["Completed / closed", dashboard.completed], ["Pending discrepancies", dashboard.pendingDiscrepancies]].map(([label, value]) => <div key={String(label)} className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 [box-shadow:var(--cast-stock)]"><span className="text-[12px] uppercase tracking-[0.08em] text-[var(--color-muted)]">{label}</span><strong className="mt-2 block text-3xl">{value}</strong></div>)}
      </section>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Create audit cycle</h2>
        <form action={createAssetAuditCycle} className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-[13px] font-medium">Audit name<input className="h-11 rounded border px-3" name="name" required /></label>
          <label className="grid gap-2 text-[13px] font-medium">Scope<select className="h-11 rounded border px-3" name="scopeType" defaultValue="Organization"><option>Organization</option><option>Department</option><option>Location</option></select></label>
          <label className="grid gap-2 text-[13px] font-medium">Start date<input className="h-11 rounded border px-3" name="startDate" type="date" required /></label>
          <label className="grid gap-2 text-[13px] font-medium">End date<input className="h-11 rounded border px-3" name="endDate" type="date" required /></label>
          <label className="grid gap-2 text-[13px] font-medium">Department<select className="h-11 rounded border px-3" name="departmentId"><option value="">Select department</option>{departments.map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}</select></label>
          <label className="grid gap-2 text-[13px] font-medium">Location<input className="h-11 rounded border px-3" name="location" placeholder="Exact location" /></label>
          <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Description<textarea className="min-h-20 rounded border px-3 py-2" name="description" /></label>
          <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Assigned auditors<select className="min-h-24 rounded border px-3" name="auditorIds" multiple>{memberships.map((membership) => <option key={membership._id.toString()} value={membership._id.toString()}>{userById.get(membership.userId.toString())?.name ?? "Member"} · {membership.role}</option>)}</select></label>
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-5 font-semibold text-[var(--color-board-type)] md:col-span-2" type="submit">Create audit and generate checklist</button>
        </form>
      </section>
      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-2xl">Audit cycles</h2>{cycles.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No audit cycles yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-[14px]"><thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Audit</th><th className="border-b p-3">Scope</th><th className="border-b p-3">Dates</th><th className="border-b p-3">Status</th><th className="border-b p-3">Auditors</th><th className="border-b p-3">Action</th></tr></thead><tbody>{cycles.map((cycle) => <tr key={cycle._id.toString()} className="border-b"><td className="p-3 font-semibold">{cycle.name}</td><td className="p-3">{cycle.scopeType}</td><td className="p-3">{cycle.startDate.toLocaleDateString()}–{cycle.endDate.toLocaleDateString()}</td><td className="p-3">{cycle.status}</td><td className="p-3">{cycle.assignedAuditors.length}</td><td className="p-3"><Link className="font-semibold underline" href={`/asset-manager/audits/${cycle._id}`}>View</Link></td></tr>)}</tbody></table></div>}</section>
    </main>
  );
}
