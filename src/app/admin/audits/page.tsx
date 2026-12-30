import { requireAdminOrganization } from "@/auth/permissions";
import { AuditCycle } from "@/models/AuditCycle";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { Department } from "@/models/Department";
import { createAudit } from "./actions";

export const instant = false;

export default async function AuditsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; scope?: string; search?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const params = await searchParams;
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (params.status) filter.status = params.status;
  if (params.scope) filter["scope.type"] = params.scope;
  if (params.search?.trim()) filter.name = { $regex: params.search.trim(), $options: "i" };
  const [audits, memberships, departments] = await Promise.all([
    AuditCycle.find(filter).sort({ createdAt: -1 }).lean(),
    Membership.find({ organizationId: organization._id, status: "ACTIVE" }).lean(),
    Department.find({ organizationId: organization._id }).sort({ name: 1 }).lean(),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));

  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading">
        <p>{organization.name}</p>
        <h1>Audit Management</h1>
        <span>Configure audit cycles. Completion remains gated by real asset verification records.</span>
      </header>

      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Create audit</h2>
        <form action={createAudit} className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-[13px] font-medium">Audit name<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" required /></label>
          <label className="grid gap-2 text-[13px] font-medium">Scope
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="scopeType" defaultValue="ORGANIZATION">
              <option value="ORGANIZATION">Organization-wide</option>
              <option value="DEPARTMENT">Departments</option>
              <option value="LOCATION">Locations</option>
            </select>
          </label>
          <label className="grid gap-2 text-[13px] font-medium">Start date<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="startDate" type="date" required /></label>
          <label className="grid gap-2 text-[13px] font-medium">End date<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="endDate" type="date" required /></label>
          <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Description<textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="description" /></label>
          <fieldset className="grid gap-2 rounded-[6px] border border-[var(--color-muted)] p-3 text-[13px] font-medium">
            <legend>Departments (department scope)</legend>
            {departments.length === 0 ? <span className="font-normal text-[var(--color-muted)]">No departments available.</span> : departments.map((department) => (
              <label key={department._id.toString()} className="flex items-center gap-2 font-normal"><input type="checkbox" name="departmentIds" value={department._id.toString()} />{department.name}</label>
            ))}
          </fieldset>
          <label className="grid gap-2 text-[13px] font-medium">Locations (comma-separated)<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="locations" placeholder="HQ, Warehouse 1" /></label>
          <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Eligible auditors
            <select className="min-h-24 rounded-[6px] border border-[var(--color-muted)] px-3" name="auditorIds" multiple>
              {memberships.map((membership) => {
                const auditor = userById.get(membership.userId.toString());
                return <option key={membership._id.toString()} value={membership._id.toString()}>{auditor?.name ?? "Member"} · {auditor?.email ?? "Email unavailable"} · {membership.role}</option>;
              })}
            </select>
          </label>
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] md:col-span-2" type="submit">Create audit</button>
        </form>
      </section>

      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
          <label className="grid min-w-52 gap-2 text-[13px]">Search<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="search" defaultValue={params.search ?? ""} /></label>
          <label className="grid gap-2 text-[13px]">Status<select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="status" defaultValue={params.status ?? ""}><option value="">All</option>{["DRAFT","SCHEDULED","IN_PROGRESS","COMPLETED","CLOSED","CANCELLED"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
          <label className="grid gap-2 text-[13px]">Scope<select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="scope" defaultValue={params.scope ?? ""}><option value="">All</option><option value="ORGANIZATION">Organization</option><option value="DEPARTMENT">Department</option><option value="LOCATION">Location</option></select></label>
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Apply</button>
        </form>
        {audits.length === 0 ? <p className="py-8 text-center text-[var(--color-muted)]">No audits match these filters.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[14px]">
              <thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Audit</th><th className="border-b p-3">Scope</th><th className="border-b p-3">Dates</th><th className="border-b p-3">Auditors</th><th className="border-b p-3">Status</th><th className="border-b p-3">Action</th></tr></thead>
              <tbody>{audits.map((audit) => (
                <tr key={audit._id.toString()} className="border-b">
                  <td className="p-3 font-semibold">{audit.name}</td>
                  <td className="p-3">{audit.scope?.type ?? "—"}</td>
                  <td className="p-3">{audit.startDate.toLocaleDateString()}–{audit.endDate.toLocaleDateString()}</td>
                  <td className="p-3">{audit.assignedAuditors.length}</td>
                  <td className="p-3">{audit.status}</td>
                  <td className="p-3"><a className="font-semibold underline" href={`/admin/audits/${audit._id.toString()}`}>View</a></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
